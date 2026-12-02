/* JP BOARD — recuperação pontual de saldos 01/12/2026.
   Não modifica o banco ao carregar. Não implementa a vigência permanente.
   Somente o snapshot auditado é aceito. Nenhum cadastro pessoal neste arquivo. */
(function(rootWindow){
'use strict';
const DATE='2026-12-01';
const EXPECTED='2f6030f03f673bff94801bc029c9ffc2e2f436994c79a32aaaf97a0916e3afe9';
const list=v=>Object.values(v||{}).filter(Boolean);
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
function activeIds(months){
 const found=new Set();
 for(const m of Object.values(months||{}))for(const d of list(m.distributions)){
  const start=d.startDate||d.date||'',end=d.endDate||d.startDate||d.date||'';
  if(d.id&&start&&end&&start<=DATE&&DATE<=end)found.add(d.id);
 }
 if(found.size!==7)throw Error('O conjunto de prêmios vigentes mudou desde a auditoria. Nenhum dado alterado.');
 return [...found];
}
function capture(months,ids){
 const out={};
 for(const [k,m] of Object.entries(months||{}).sort(([a],[b])=>a.localeCompare(b))){
  const d=Object.entries(m.distributions||{}).filter(([_,x])=>x&&ids.includes(x.id));
  const items=Object.entries(m.items||{}).filter(([_,x])=>x&&ids.includes(x.distributionId));
  const promos=Object.entries(m.promos||{}).filter(([_,x])=>x&&ids.includes(x.distributionId));
  if(d.length||items.length||promos.length)out[k]={d,items,promos};
 }
 return out;
}
function plan(captured,ids){
 const patch={},rollback={},report=[];
 const fields=['app','camarote','camarim','rua','rs','reservado','reservadoReal','clientes','outros'];
 const num=v=>Number(v||0);
 const mult=d=>(d.ticketUnits?.ar||d.ticketDefaultUnit)==='pair'?2:1;
 for(const id of ids){
  const recs=Object.entries(captured).flatMap(([month,m])=>m.d.filter(([k,d])=>d.id===id).map(([k,d])=>({month,k,d})));
  const dec=recs.find(r=>r.month==='2026-12');
  if(!dec||recs.some(r=>!['2026-11','2026-12'].includes(r.month)))throw Error('Competência inesperada '+id);
  const master=num(dec.d.campaignStockTotal);
  if(recs.some(r=>r.d.stockModelVersion!==3||num(r.d.campaignStockTotal)!==master||mult(r.d)!==mult(dec.d)||list(r.d.stockLedger).length)||recs.reduce((n,r)=>n+num(r.d.total),0)!==master)throw Error('Estoque inconsistente '+id);
  const radio=recs.reduce((n,r)=>n+num(r.d.ar),0);
  const seen=new Set(),counts={};
  for(const [month,m] of Object.entries(captured)){
   if(m.promos.some(([_,p])=>p.distributionId===id))throw Error('Promoção vinculada '+id);
   for(const [_,i] of m.items.filter(([_,i])=>i.distributionId===id)){
    if(!i.id||seen.has(i.id)||i.channel!=='RÁDIO'||i.reuseStatus||i.returnedReuse||i.returnedFrom||i.sourceType==='promo-result'||i.returnTransferId||list(i.returnSourceIds).length||list(i.winnerDeliveries).some(w=>w.reuseStatus||w.returnTransferId)||!['REALIZADO','PENDENTE','CANCELADO'].includes(i.status)||i.date.slice(0,7)!==month)throw Error('Movimentação exige conferência '+id);
    seen.add(i.id);
    if(i.status==='CANCELADO'){
      if(i.winnerName||list(i.winnerNames).length||i.resultAt||i.deliveredAt||i.resultName||list(i.winnerDeliveries).length)throw Error('Cancelamento com resultado '+id);
      continue;
    }
    if(!Number.isSafeInteger(i.qty)||i.qty<1||(i.stockUnits!=null&&i.stockUnits!==i.qty*mult(dec.d)))throw Error('Unidade inconsistente '+id);
    counts[month]=(counts[month]||0)+i.qty;
   }
  }
  const prior=counts['2026-11']||0,current=counts['2026-12']||0;
  if(prior+current>radio||radio*mult(dec.d)>master)throw Error('Déficit '+id);
  let released=0;
  for(const r of recs){
   for(const k of fields.slice(0,5))released+=num(r.d[k])*((r.d.ticketUnits?.[k]||r.d.ticketDefaultUnit)==='pair'?2:1);
   released+=num(r.d.reservadoReal);
   const target=r.month==='2026-11'?prior:radio-prior;
   const total=r.month==='2026-11'?prior*mult(dec.d):master-prior*mult(dec.d);
   const delta={total,ar:target,...Object.fromEntries(fields.map(k=>[k,0])),reservas:null,reservadoNote:'',monthlyEdited:true,monthlyAdjusted:total!==num(r.d.monthlyInitialTotal),monthlyRevision:Math.max(1,num(r.d.monthlyRevision))+1};
   for(const [k,v] of Object.entries(delta)){
    if((r.d[k]??null)===v)continue;
    const path='months/'+r.month+'/distributions/'+r.k+'/'+k;
    patch[path]=v;rollback[path]=r.d[k]??null;
   }
  }
  report.push({id,prize:dec.d.prize,master,radio,mult:mult(dec.d),prior,current,available:radio-prior-current,free:master-radio*mult(dec.d),released});
 }
 return {patch,rollback,report};
}
const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(x))))).map(n=>n.toString(16).padStart(2,'0')).join('');
function assertReady(){
 if(location.origin!=='https://jovempansc-blip.github.io'||!location.pathname.startsWith('/jp-painel-brindes/'))throw Error('Abra o painel oficial.');
 if(typeof firebaseStateRootRef!=='function'||!firebaseReady||!firebaseConnected||!firebaseServerLoaded||firebasePendingSave||firebaseImmediateSavePromise||firebaseSaveInFlight||firebaseApplyingRemote)throw Error('Painel indisponível ou gravação pendente. Confira a conexão.');
}
let running=false;
async function run(){
 if(running)return;
 running=true;
 const button=document.getElementById('jpRecoverBalances20261201');
 if(button)button.disabled=true;
 let attempted=false;
 try{
  assertReady();
  const root=firebaseStateRootRef();if(!root)throw Error('Raiz indisponível.');
  const readMonths=async()=>(await root.child('months').get()).val();
  const initial=await readMonths(),ids=activeIds(initial),first=capture(initial,ids);
  if(await hash(first)!==EXPECTED)throw Error('Os registros não correspondem ao backup auditado de 01/12 às 20h50. Pode já ter sido aplicado ou ter ocorrido uma nova movimentação. Nenhum dado alterado. Exporte novo JSON se necessário.');
  const p=plan(first,ids);
  const sum=p.report.reduce((a,x)=>({master:a.master+x.master,radio:a.radio+x.radio*x.mult,free:a.free+x.free,released:a.released+x.released}),{master:0,radio:0,free:0,released:0});
  if(sum.master!==660||sum.radio!==508||sum.free!==152||sum.released!==40||Object.keys(p.patch).length!==91)throw Error('Totais divergem da auditoria. Nenhum dado alterado.');
  const detail=p.report.map(r=>r.prize+': RÁDIO '+r.available+(r.mult===2?' PARES':' UNID.')+' · LIVRE '+r.free+' UNID.').join('\n');
  if(!confirm('RECUPERAÇÃO PONTUAL — NÃO É A CORREÇÃO PERMANENTE\n\n'+detail+'\n\nESTOQUE: '+sum.master+' · RÁDIO: '+sum.radio+' · LIVRE: '+sum.free+' UNIDADES.\n\nConfirme SOMENTE com as outras sessões de edição fechadas (incluindo promoções e recepção). Será baixado um diário de reversão. A operação altera só as destinações dos sete prêmios; mantém programação e ganhadores.\n\nOK para aplicar. Cancelar para sair sem gravar.'))return;
  const secondMonths=await readMonths(),secondIds=activeIds(secondMonths),second=capture(secondMonths,secondIds);
  if(await hash(second)!==EXPECTED)throw Error('Registros alterados durante a conferência. Nenhum dado alterado.');
  assertReady();
  const now=new Date().toISOString();
  for(const [month,m] of Object.entries(second))for(const [k,d] of m.d)for(const field of ['updatedAt','monthlyUpdatedAt']){
   const path='months/'+month+'/distributions/'+k+'/'+field;
   p.rollback[path]=d[field]??null;p.patch[path]=now;
  }
  const journal={createdAt:now,backup:'2026-12-01T23:50:55.060Z',note:'Rollback somente após conferência de ausência de novas movimentações. Não importar o backup inteiro.',before:p.rollback,after:p.patch,report:p.report};
  const blob=new Blob([JSON.stringify(journal,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='JP_DIARIO_RECUPERACAO_SALDOS.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  assertReady();
  attempted=true;
  await root.update(p.patch);
  const after=capture(await readMonths(),ids);
  for(const [path,value] of Object.entries(p.patch)){
   const [,month,,key,field]=path.split('/');
   const row=after[month]?.d.find(([k])=>k===key)?.[1];
   if(!row||stable(row[field]??null)!==stable(value))throw Error('Divergência na leitura posterior: '+path);
  }
  for(const [month,m] of Object.entries(second)){
   if(stable(after[month]?.items)!==stable(m.items)||stable(after[month]?.promos)!==stable(m.promos))throw Error('Programação ou promoções mudaram durante a operação.');
  }
  alert('RECUPERAÇÃO PONTUAL CONFIRMADA NO FIREBASE.\n152 unidades livres para redistribuição e rádio preservada. Recarregue o painel e guarde o diário de reversão.');
 }catch(e){
  console.error('JP recuperação:',e);
  alert('JP: '+(attempted?'Gravação iniciada; confira o Firebase e o diário antes de repetir. ':'')+e.message);
 }finally{running=false;if(button)button.disabled=false;}
}
rootWindow.JPRecoverBalances20261201=Object.freeze({run});
})(window);
