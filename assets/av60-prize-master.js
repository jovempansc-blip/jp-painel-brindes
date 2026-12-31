/* JP Workspace AV60 • Cadastro de prêmios integrado à aplicação. */
(function(){'use strict';
const SEG=[['ar','RÁDIO'],['rs','REDES SOCIAIS'],['rua','EXTERNA'],['camarote','CAMAROTE'],['camarim','CAMARIM'],['reservado','RESERVADO']];
const $=id=>document.getElementById(id),n=v=>Number(v)||0,V=id=>$(id)?.value||'',qty=v=>{const x=Number(v);if(!Number.isSafeInteger(x)||x<0)throw Error('QUANTIDADES DEVEM SER INTEIRAS NÃO NEGATIVAS.');return x;},all=()=>state.prizeMasters||{},mk=()=>V('av60Month')||state.currentMonth;
let busy=false,editingVersion=null,editingRevision=null,editingLinks={};
const notify=(message,bad)=>{const t=$('av60Feedback');if(t){t.textContent=message;t.style.color=bad?'#bc3152':'#147c59';}};
function related(id,m){return(state.months?.[m]?.distributions||[]).filter(d=>d.masterPrizeId===id);}
function plan(){return Object.fromEntries(SEG.map(([key])=>{const unit=V('av60Unit_'+key)==='pair'?'pair':'unit',count=qty(V('av60Qty_'+key));return[key,{unit,qty:count,physical:count*(unit==='pair'?2:1)}];}));}
const total=p=>Object.values(p).reduce((s,x)=>s+x.physical,0);
function persistedPlan(master,rule){
 return Object.fromEntries(SEG.map(([key])=>{
  const entry=rule?.deliveryPlan?.[key];
  if(entry){const unit=entry.unit==='pair'?'pair':'unit',count=qty(entry.qty??entry.quantity??0);return[key,{unit,qty:count,physical:count*(unit==='pair'?2:1)}];}
  const physical=qty(rule?.allocations?.[key]||0),unit=master.unit==='pair'?'pair':'unit',factor=unit==='pair'?2:1;
  if(physical%factor)throw Error('COTA HISTÓRICA COM MODO DE ENTREGA INCOMPATÍVEL.');
  return[key,{unit,qty:physical/factor,physical}];
 }));
}
function updateTotals(){
 try{const p=plan(),used=total(p),quota=qty(V('av60Quota')||0);
  SEG.forEach(([k])=>{const e=$('av60Physical_'+k);if(e)e.textContent='CONSUMO: '+p[k].physical+' UNIDADES FÍSICAS';});
  showBalance(quota-used);
 }catch(e){showBalance(null);}
}
function showBalance(value){
 const out=$('pzBalance');if(!out)return;
 const invalid=value===null,over=invalid||value<0;
 out.textContent=invalid?'—':value.toLocaleString('pt-BR');
 $('pzBalanceBox').classList.toggle('over',over);
 $('pzWarning').hidden=!over;
 $('pzWarning').textContent=invalid?'Use quantidades inteiras e positivas.':over?'Distribuição acima da cota. Ajuste as quantidades.':'';
 $('av60Save').disabled=busy||over;
}
// O contrato define a vigência global. O estoque e a programação usam
// apenas a interseção com a competência selecionada.
function contractDates(master,month,start,end,rule){
 const api=window.JPAV60Atomic,{start:first,end:last}=master.contract;
 const from=api.calendar(first,0).startDate,to=api.calendar(last,0).endDate;
 const valid=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 if(!valid(start)||!valid(end)||start>end)throw Error('Confira as datas de início e término.');
 if(start<from||end>to)throw Error('Vigência fora do contrato de '+formatBR(from)+' a '+formatBR(to)+'.');
 const current=api.calendar(month,0);
 let lo=current.startDate,hi=current.endDate;
 if(rule?.startDate>lo)lo=rule.startDate;
 if(rule?.endDate<hi)hi=rule.endDate;
 const startDate=start>lo?start:lo,endDate=end<hi?end:hi;
 if(startDate>endDate)throw Error('O período informado não inclui a cota de '+fmt(month)+'. Selecione a competência correspondente.');
 return {startDate,endDate};
}
function read(){
 const id=V('av60Id')||'PZ_'+Date.now()+'_'+Math.random().toString(36).slice(2,7),old=all()[id];
 const title=norm(V('av60Title')),stock=qty(V('av60Stock')),quota=qty(V('av60Quota')),month=mk();
 let start=V('av60Start'),end=V('av60End');
 const origin=textNorm(V('av60Origin'));
 if(old?.contract)({startDate:start,endDate:end}=contractDates(old,month,start,end));
 const d=plan(),allocations=Object.fromEntries(SEG.map(([k])=>[k,d[k].physical]));
 if(!title)throw Error('INFORME O PRÊMIO.');
 if(!/^\d{4}-\d{2}$/.test(month)||!start||!end||start>end||start.slice(0,7)!==month||end.slice(0,7)!==month)throw Error('VIGÊNCIA DEVE ESTAR DENTRO DA COMPETÊNCIA.');
 if(old&&stock<n(old.stockTotal))throw Error('ESTOQUE FÍSICO NÃO PODE DIMINUIR POR EDIÇÃO DIRETA.');
 if(old&&Object.keys(state.months||{}).some(k=>related(id,k).length>0)){
  if(title!==norm(old.title))throw Error('PRÊMIO VINCULADO: NOME IMUTÁVEL.');
  if(V('av60Kind')!==old.kind)throw Error('PRÊMIO VINCULADO: TIPO IMUTÁVEL.');
 }
 if(old&&quota<n(old.months?.[month]?.quota))throw Error('COTA MENSAL NÃO PODE DIMINUIR POR EDIÇÃO DIRETA.');
 if(quota>stock||total(d)>quota)throw Error('DESTINAÇÕES NÃO PODEM EXCEDER COTA NEM ESTOQUE FÍSICO.');
 if(old&&stock>n(old.stockTotal)&&!origin)throw Error('ACRÉSCIMO EXIGE ORIGEM REGISTRADA.');
 // RC6: a consistencia Mestre+Distribuicao e validada atomicamente
 // sobre o snapshot efetivo no servidor; nenhuma mutacao local antecipada.
 const months={...old?.months,[month]:{quota,allocations,deliveryPlan:d,startDate:start,endDate:end,updatedAt:new Date().toISOString()}};
 if(Object.values(months).reduce((s,x)=>s+qty(x.quota||0),0)>stock)throw Error('COTAS MENSAIS SOMADAS EXCEDEM O ESTOQUE FÍSICO.');
 // RC6: compromisso real, snapshot e concorrencia sao checados dentro da transacao autoritativa.
 const timestamp=new Date().toISOString();
 const stockMovements=Array.isArray(old?.stockMovements)?old.stockMovements.slice():[];
 // Dados RC4 pré-ledger recebem snapshot do saldo existente, nunca crédito novo.
 if(old&&!stockMovements.length&&n(old.stockTotal)>0)stockMovements.push({movementId:id+'_LEGACY_SNAPSHOT',type:'LEGACY_SNAPSHOT',physicalDelta:n(old.stockTotal),origin:old.origin||'SALDO LEGADO SEM DOCUMENTO DE ENTRADA',createdAt:old.createdAt||timestamp});
 if(!old&&stock>0)stockMovements.push({movementId:id+'_INITIAL',type:'INITIAL',physicalDelta:stock,origin:origin||'ORIGEM INICIAL NÃO INFORMADA',createdAt:timestamp});
 if(old&&stock>n(old.stockTotal))stockMovements.push({movementId:id+'_IN_'+Date.now(),type:'INCREMENT',physicalDelta:stock-n(old.stockTotal),origin,createdAt:timestamp});
 return{id,title,studioTitle:norm(V("av60StudioTitle"))||title,stockTotal:stock,unit:'unit',stockUnit:'unit',kind:V('av60Kind'),description:jpDistReadingText(V('av60Description')).trim(),origin:old?.origin||(origin||'ORIGEM NÃO INFORMADA'),stockMovements,months,createdAt:old?.createdAt||timestamp,updatedAt:timestamp,version:'60.6'};
}
// A conexão e as regras de acesso são as mesmas do painel principal.
// O resultado é confirmado na raiz da sessão antes de atualizar a interface.
function distributionConflictStableValue(value){
  if(Array.isArray(value))return value.map(distributionConflictStableValue);
  if(value&&typeof value==='object'){
    const sorted={};
    Object.keys(value).sort().forEach(key=>sorted[key]=distributionConflictStableValue(value[key]));
    return sorted;
  }
  return value;
}
// Um contrato novo só cria prêmios mestre. A distribuição é gerada depois.
function sameSavedPrize(a,b){
 return !!a&&!!b&&JSON.stringify(firebaseComparableTree(a))===JSON.stringify(firebaseComparableTree(b));
}
async function confirmAfterDisconnect(root,expected){
 const url=root.child('prizeMasters').toString().replace(/\/$/,'')+'.json';
 const message='Conexão interrompida. Confira a aba Prêmios antes de repetir. Os campos foram mantidos.';
 try{
  const response=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error'});
  if(response.ok){
   const saved=await response.json();
   if(expected.length&&expected.every(row=>sameSavedPrize(saved?.[row.id],row)))return saved;
  }
 }catch(_){}
 throw Error(message);
}
async function createAnnual(root,request){
 const api=window.JPAV60Atomic,ref=root.child('prizeMasters'),id=request.master.id;
 const keys=Array.from({length:12},(_,i)=>api.calendar(request.monthKey,i).key);
 const ids=keys.map((k,i)=>i?id+'_'+k:id);
 const warm=()=>{};
 let failure,expected=[],saved;
 ref.on('value',warm);
 try{
  await ref.get();
  const closed=(await root.child('systemMeta/closedMonths').get()).val()||{};
  const now=new Date().toISOString();
  let tx;
  try{
   tx=await ref.transaction(current=>{
    failure=null;
    try{
     if(!firebaseConnected||firebasePendingSave||firebaseSaveInFlight)throw Error('Aguarde a sincronização do painel.');
     for(const key of keys)if(closed[key]||state.systemMeta?.closedMonths?.[key])throw Error('MÊS FECHADO — '+key);
     if(current!=null&&(typeof current!=='object'||Array.isArray(current)))throw Error('Cadastro de prêmios inválido.');
     if(ids.some(k=>current?.[k]||Object.keys(api.linkSignatures(state,k)).length))throw Error('Identificador de prêmio já utilizado.');
     const next=api.change({months:{},prizeMasters:current||{},systemMeta:{closedMonths:closed}},{...request,now}).state.prizeMasters;
     expected=ids.map(k=>next[k]);
     return next;
    }catch(e){failure=e;return undefined;}
   },undefined,false);
  }catch(e){
   if(!/disconnect|network|unavailable/i.test(String(e?.code)+' '+e?.message))throw e;
   saved=await confirmAfterDisconnect(root,expected);
  }
  if(!saved){
   if(!tx?.committed)throw failure||Error('Contrato não confirmado.');
   saved=tx.snapshot.val();
  }
  if(expected.length!==12||!expected.every(row=>sameSavedPrize(saved?.[row.id],row)))throw Error('Confira as 12 cotas na aba Prêmios antes de repetir.');
  // Não reaplicar uma fotografia antiga dos meses sobre eventos recebidos durante a gravação.
  for(const target of [state,firebaseBaselineState]){
   if(!target)continue;
   target.prizeMasters ||= {};
   for(const row of expected){
    const live=target.prizeMasters[row.id];
    if(!live||live.revision<=row.revision)target.prizeMasters[row.id]=clone(saved[row.id]);
   }
  }
  return {state,master:saved[id],applied:true};
 }finally{ref.off('value',warm);}
}
// Uma competência já cadastrada pode ter distribuições vinculadas. Para esta
// edição, confira a versão comum e preserve as chaves originais da exportação.
async function editContract(root,request,prepare){
 const base=FIREBASE_CONFIG.databaseURL+'/'+FIREBASE_ROOT_PATH+(firebaseUsesWrappedState?'/state':'');
 const id=request.master.id,opts={cache:'no-store',credentials:'omit',redirect:'error'};
 const ready=()=>{
  if(firebaseStateRootRef()?.toString().replace(/\/$/,'')!==base||!firebaseConnected||firebasePendingSave||firebaseSaveInFlight)
   throw Error('Aguarde a sincronização do painel.');
 };
 ready();
 const res=await fetch(base+'.json?format=export',{...opts,headers:{'X-Firebase-ETag':'true'}});
 const tag=res.headers.get('ETag');
 if(!res.ok||!tag||tag==='null_etag'||tag==='*'||tag.startsWith('W/'))throw Error('Versão do contrato indisponível. Edição cancelada.');
 const raw=await res.text();
 if(new TextEncoder().encode(raw).length>96*1024*1024||/"\.(priority|value|sv)"\s*:/.test(raw))throw Error('Base incompatível com a edição segura.');
 const data=JSON.parse(raw);
 if(!data?.months||!data.prizeMasters?.[id]?.contract)throw Error('Contrato não encontrado. Reabra o cadastro.');
 const months={};
 for(const [k,m] of Object.entries(data.months)){
  if(!Object.values(m?.distributions||{}).some(d=>d?.masterPrizeId===id))continue;
  months[k]={distributions:m.distributions,items:[...firebaseList(m.items),...firebaseList(m.recordedActions)],promos:m.promos||[]};
 }
 const next=prepare(deletionSdkView({months,systemMeta:data.systemMeta,passportCampaigns:data.passportCampaigns,prizeMasters:{[id]:data.prizeMasters[id]}}));
 const master=next.prizeMasters[id];
 data.prizeMasters[id]=master;
 for(const [k,m] of Object.entries(months)){
  for(const [index,d] of Object.entries(m.distributions)){
   if(d?.masterPrizeId===id)data.months[k].distributions[index]=next.months[k].distributions[index];
  }
 }
 const body=JSON.stringify(data);
 if(new TextEncoder().encode(body).length>96*1024*1024)throw Error('Edição acima do limite seguro.');
 ready();
 let response;
 try{
  response=await fetch(base+'.json?print=silent',{...opts,method:'PUT',headers:{'Content-Type':'application/json','If-Match':tag},body});
 }catch(e){await confirmAfterDisconnect(root,[master]);}
 if(response?.status===412)throw Error('A base mudou durante a edição. Confira os dados antes de salvar novamente.');
 if(response&&!response.ok)throw Error('O Firebase não confirmou a edição (HTTP '+response.status+').');
 // Não substituir outros meses ou o histórico em memória pelo conteúdo do GET.
 for(const target of [state,firebaseBaselineState]){
  const live=target?.prizeMasters?.[id];
  if(live&&live.updatedAt===request.expectedMasterVersion&&(live.revision??null)===request.expectedMasterRevision)
   target.prizeMasters[id]=clone(master);
 }
 return {state,master,applied:true};
}
async function commitWorkspace(request){
 const api=window.JPAV60Atomic,root=firebaseStateRootRef();
 if(!root||!firebaseConnected||!firebaseServerLoaded||firebaseSaveInFlight||firebasePendingSave||
    FIREBASE_ROOT_PATH!=='jp-painel-brindes/state'||FIREBASE_CONFIG.projectId!=='jp-painel-brindes'||
    firebase.app().options.databaseURL!==FIREBASE_CONFIG.databaseURL)throw Error('Aguarde a sincronização do painel.');
 if(request.annual)return createAnnual(root,request);
 const key=request.monthKey,masterId=request.master?.id;
 const prepare=current=>{
    if(!current?.months||current.systemMeta?.closedMonths?.[key])throw Error('Mês indisponível ou fechado.');
    const normalized=normalizePanelState(clone(current),{hydrateSnapshots:false});
    let req={...request};
    if(req.quick){
     if(api.quickSignature(normalized,key,req.distId)!==req.signature)throw Error('Os dados mudaram. Confira a distribuição.');
     req.signature=api.quickSignature(current,key,req.distId);
    }else{
     const links=api.linkSignatures(normalized,masterId);
     if(JSON.stringify(distributionConflictStableValue(links))!==JSON.stringify(distributionConflictStableValue(req.expectedLinks)))throw Error('Os vínculos mudaram. Reabra o prêmio.');
     req.expectedLinks=api.linkSignatures(current,masterId);
    }
    const next=api.change(current,req).state;
    for(const row of Object.values(next.months[key]?.distributions||{})){
     if(!row||(req.quick?row.id!==req.distId:row.masterPrizeId!==masterId))continue;
     if(!window.JPPassportCore)throw Error('Passaportes indisponíveis.');
     const check=window.JPPassportCore.assertDistributionChange(current,key,row);
     if(!check.ok)throw Error(check.reason);
     if(Object.keys(row.externalActions||{}).length){
      const ext=window.JPExternalCore,prior=normalized.months[key].distributions.find(d=>d.id===row.id);
      if(!ext||ext.externalUnit(row)!==ext.externalUnit(prior)||ext.quotaUnits(row)<ext.actionReservedUnits(prior))throw Error('Há ações externas vinculadas a essa cota.');
     }
    }
    return next;
 };
 if(!request.quick&&all()[masterId]?.contract)return editContract(root,request,prepare);
 let failure;
 const warm=()=>{};
 root.on('value',warm);
 try{
  const initial=await root.once('value');
  if(!initial.val()?.months)throw Error('Base indisponível.');
  const result=await root.transaction(current=>{
   try{
    failure=null;
    return prepare(current);
   }catch(e){failure=e;return undefined;}
  },undefined,false);
  if(!result.committed)throw failure||Error('Alteração não confirmada.');
  const saved=result.snapshot.val();
  if(request.quick){
   const d=Object.values(saved.months[key].distributions||{}).find(x=>x?.id===request.distId);
   if(!d||Object.entries(request.values).some(([k,v])=>d[k]!==v))throw Error('Confira os destinos na tabela.');
  }else if(!saved.prizeMasters?.[masterId])throw Error('Cadastro não confirmado.');
  return {state:saved,master:saved.prizeMasters?.[masterId]};
 }finally{root.off('value',warm);}
}

async function save(e){
 e.preventDefault();if(busy)return;busy=true;$('av60Save').disabled=true;
 try{
  const local=isDemo();if(!local&&(!firebaseReady||!firebaseConnected||!firebaseServerLoaded||firebasePendingSave||firebaseSaveInFlight))throw Error('SINCRONIZAÇÃO PENDENTE: AGUARDE CONFIRMAÇÃO DO FIREBASE.');
  const m=read(),present=all()[m.id],key=mk();
  const selectedId=V('av60Id');
  const expectedVersion=selectedId?editingVersion:null;
  const expectedRevision=selectedId?editingRevision:null;
  const expectedLinks=selectedId?editingLinks:{};
  if(selectedId&&expectedVersion===null)throw Error('REABRA O PRÊMIO ANTES DE EDITAR.');
  const req={master:m,monthKey:key,expectedMasterVersion:expectedVersion,expectedMasterRevision:expectedRevision,expectedLinks,operationId:'AV60_RC7_'+Date.now()+'_'+m.id,movementOrigin:textNorm(V('av60Origin'))};
  req.annual=annual();
  let response;
  if(local){
   response=window.JPAV60Atomic.change(state,req);
   state.prizeMasters=response.state.prizeMasters;
   state.months=response.state.months;
  }else{
  notify('Confirmando cadastro…');
  response=await commitWorkspace(req);
  if(!response.applied)applyRemoteFirebaseState(response.state);
  }
  $('av60Id').value=m.id;editingVersion=response.master.updatedAt;editingRevision=response.master.revision??null;
  editingLinks=window.JPAV60Atomic.linkSignatures(response.state,m.id);
  notify('GRAVADO EM UMA ÚNICA TRANSAÇÃO. PRÊMIOS E DISTRIBUIÇÃO CONCILIADOS.');
  const viaDistribution=fromDistribution;
  fromDistribution=false;
  $('prizeBox').close();
  $('pzResult').dataset.month=state.currentMonth;
  $('pzResult').textContent=(local?'Simulação local • ':'Salvo • ')+m.title+' · '+(req.annual?m.stockTotal+' por mês até '+fmt(response.master.contract.end):fmt(key));
  clear();render();
  if(viaDistribution){
   renderDistribuicao();
   const msg='Contrato salvo em Prêmios · '+m.stockTotal+' unidades por mês até '+fmt(response.master.contract.end)+'. Gere a distribuição na aba Prêmios.';
   window.JPDistEditor?.status('saved',msg);
   toast(msg);
  }
 }catch(err){
  const messages={
   HISTORICO_EXISTENTE_NAO_ALTERAR_TEXTO:'Há programação ou histórico ligado a esta cota. O texto foi preservado.',
   CONFLITO_PREMIO_MESTRE:'O prêmio foi alterado em outra sessão. Reabra o cadastro.',
   CONFLITO_REVISAO_PREMIO:'A versão do prêmio mudou. Reabra o cadastro.',
   CONTRATO_MENSAL_PROTEGIDO:'Confira se a competência está aberta e pertence ao contrato.'
  };
  const detail=messages[err.code]||String(err.message||err);
  notify('NÃO CONFIRMADO: '+(/disconnect|network_error/i.test(detail)?'Conexão interrompida. Confira a aba Prêmios antes de repetir. Os campos foram mantidos.':detail),true);
 }finally{busy=false;updateTotals();}
}
function clear(){
 $('av60Form')?.reset();$('av60Id').value='';$('av60Month').value=state.currentMonth;editingVersion=null;editingRevision=null;editingLinks={};
 SEG.forEach(([k])=>$('av60Qty_'+k).value='0');notify('NOVO PRÊMIO — AINDA NÃO GRAVADO.');updateTotals();
}
function edit(id,month){
 const master=all()[id],rule=master?.months?.[month];if(!rule)return;
 editingVersion=master.updatedAt||null;editingRevision=master.revision??null;editingLinks=window.JPAV60Atomic?.linkSignatures(state,id)||{};
 const set=(id,v)=>{if($(id))$(id).value=v??'';},d=persistedPlan(master,rule);
 set('av60Id',id);set('av60Title',master.title);set('av60StudioTitle',master.studioTitle||master.title);set('av60Description',master.description);set('av60Kind',master.kind);
 set('av60Stock',master.stockTotal);set('av60Quota',rule.quota);set('av60Month',month);
 set('av60Start',rule.startDate);set('av60End',rule.endDate);set('av60Origin','');
 SEG.forEach(([k])=>{set('av60Unit_'+k,d[k].unit);set('av60Qty_'+k,d[k].qty);});
 show(master);
}
function generate(id,month){
 const master=all()[id],rule=master?.months?.[month];
 if(!rule)throw Error('PRÊMIO SEM COTA NO MÊS.');
 const old=related(id,month);if(old.length){setView('distribuicao');openDistributionDetail(old[0].id);return;}
 if(state.currentMonth!==month)throw Error('ALTERE A COMPETÊNCIA ATIVA PARA '+month);
 const d=persistedPlan(master,rule);if(!total(d))throw Error('DEFINA PRIMEIRO DESTINAÇÕES.');
 clearDistForm();const set=(id,v)=>{if($(id))$(id).value=v??'';};
 set('distMasterPrizeId',id);set('distPrize',master.title);set('distTitle',master.studioTitle||master.title);set('distShow',master.title);set('distDescription',master.description);
 set('distPrizeType',master.kind);set('distTicketDefaultUnit','unit');set('distDate',rule.startDate);
 set('distStartDate',rule.startDate);set('distEndDate',rule.endDate);set('distTotal',rule.quota);set('distMasterTotal',master.stockTotal);
 renderDistDestinations(SEG.filter(([k])=>d[k].qty>0).map(([k])=>({key:k,qty:d[k].qty,unit:d[k].unit,note:''})));
 updateDistPairsPreview();setView('distribuicao');openDrawer('distDrawer');
}
function validateDistribution(d,existing={}){
 if(existing?.id&&!existing.masterPrizeId)return true;
 const id=existing?.masterPrizeId||V('distMasterPrizeId');
 if(!id)return existing?.id?true:'NOVAS DISTRIBUIÇÕES DEVEM COMEÇAR NA ABA PRÊMIOS.';
 const master=all()[id],rule=master?.months?.[state.currentMonth];if(!rule)return 'PRÊMIO MESTRE SEM COTA DESTE MÊS.';
 if(existing?.id&&existing.masterPrizeId&&existing.masterPrizeId!==id)return 'VÍNCULO DO PRÊMIO MESTRE É IMUTÁVEL.';
 if(related(id,state.currentMonth).some(x=>x.id!==d.id))return 'DISTRIBUIÇÃO DESTE PRÊMIO JÁ EXISTE NESTE MÊS.';
 if(d.ticketDefaultUnit!=='unit')return 'ESTOQUE FÍSICO É UNITÁRIO. ESCOLHA PAR SOMENTE NA DESTINAÇÃO DE CADA SEGMENTO.';
 if(norm(d.prize)!==norm(master.title)||norm(d.title||d.prize)!==norm(master.studioTitle||master.title))return 'TÍTULO DIFERENTE DO PRÊMIO MESTRE.';
 if(existing?.id&&n(V('distMasterTotal'))!==n(master.stockTotal))return 'Faça o ajuste de estoque pelo cadastro do prêmio.';
 if(n(d.total)!==n(rule.quota))return 'COTA DE DISTRIBUIÇÃO DIFERENTE DA COTA MESTRE.';
 if(master.contract){
  try{
   const range=contractDates(master,state.currentMonth,d.startDate,d.endDate,rule);
   Object.assign(d,range,{date:range.startDate});
  }catch(e){return e.message;}
 }else if(d.startDate<rule.startDate||d.endDate>rule.endDate)return 'VIGÊNCIA FORA DO CADASTRO.';
 const p=persistedPlan(master,rule);
 if(existing?.id&&SEG.some(([k])=>num(d[k])!==num(existing[k])))return 'Altere as quantidades na Distribuição detalhada.';
 for(const[k,label]of SEG){
  const count=k==='reservado'?n(d.reservado):n(d[k]);
  const mode=k==='reservado'?(()=>{const modes=new Set((d.reservas||[]).filter(x=>n(x.qty)>0).map(x=>x.unit==='pair'?'pair':'unit'));return modes.size===1?[...modes][0]:'mixed';})():(d.ticketUnits?.[k]||d.ticketDefaultUnit||'unit');
  if(count>0&&mode!==p[k].unit)return 'MODALIDADE DE '+label+' DIFERE DO CADASTRO.';
  const consumed=k==='reservado'?reservationConsumed(d):count*ticketMultiplier(d,k);
  if(count>p[k].qty||consumed>p[k].physical)return 'DESTINAÇÃO DE '+label+' EXCEDE O AUTORIZADO.';
 }
 d.masterPrizeId=id;d.masterMonth=state.currentMonth;d.prizeMasterVersion='60.3';return true;
}
function render(){
 if(!$('av60MasterRows'))return;
 if(!$('prizeBox')?.open&&!$('av60Id')?.value&&$('av60Month')&&$('av60Month').value!==state.currentMonth){$('av60Month').value=state.currentMonth;}
 const active=Object.values(all()).filter(m=>m?.contract&&m.months?.[state.currentMonth]);
 $('pzSummary').textContent='Contratos em '+fmt(state.currentMonth)+'  •  '+active.length+'  |  Cota dos contratos  •  '+active.reduce((v,m)=>v+m.months[state.currentMonth].quota,0)+' unidades';
 if($('pzResult').dataset.month!==state.currentMonth)$('pzResult').textContent='';
 $('av60MasterRows').innerHTML=Object.values(all()).filter(x=>x?.id&&(!x.contract||x.months?.[state.currentMonth])).sort((a,b)=>String(a.title).localeCompare(String(b.title),'pt-BR')).map(m=>{
  const month=m.months?.[state.currentMonth]?state.currentMonth:Object.keys(m.months||{})[0],rule=m.months?.[month]||{};let p;try{p=persistedPlan(m,rule)}catch(err){return '<tr><td>'+esc(m.title)+'</td><td colspan="5">REVISÃO NECESSÁRIA · '+esc(err.message||String(err))+'</td></tr>';} 
  const detail=SEG.filter(([k])=>p[k].qty).map(([k,label])=>label+' '+p[k].qty+(p[k].unit==='pair'?' PARES':' IND.')+' = '+p[k].physical+' UN.').join(' · ')||'SEM DESTINAÇÃO';
  const linked=related(m.id,month),already=linked.length,needsReconcile=linked.some(d=>n(d.total)!==n(rule.quota)||n(d.campaignStockTotal)!==n(m.stockTotal));
  return'<tr><td><b>'+esc(m.title)+'</b>'+(m.contract?'<br>Mensal até '+esc(fmt(m.contract.end)):'')+'</td><td>'+n(m.stockTotal)+'</td><td>'+esc(month)+' · '+n(rule.quota)+'</td><td>'+esc(detail)+'</td><td>'+(needsReconcile?'RECONCILIAR':already?'GERADA':'PENDENTE')+'</td><td><button type="button" class="btn small" data-av60act="edit" data-id="'+esc(m.id)+'" data-month="'+esc(month)+'">EDITAR</button><button type="button" class="btn small red" data-av60act="generate" data-id="'+esc(m.id)+'" data-month="'+esc(month)+'">'+(already?'ABRIR':'GERAR DISTRIBUIÇÃO')+'</button></td></tr>';
 }).join('')||'<tr><td colspan="6">CADASTRE O PRIMEIRO PRÊMIO ACIMA.</td></tr>';
}
const isDemo=()=>false;
const fmt=k=>k.split('-').reverse().join('/');
const annual=()=>!V('av60Id')&&V('period')==='annual';
function focusForm(){setView('premios');if(!$('av60Form'))init();clear();show();}
const historyFields=['av60StudioTitle','av60Description'];
let groups=new Map(),dirty=new Set(),activeName='';
function collectHistory(){
 const rows=[];
 function add(name,title,description,stamp,order=0){
  const key=prizeCatalogPlain(name);
  if(!key)return;
  rows.push({key,name,title:title||name,description:description||'',stamp:String(stamp||''),order});
 }
 for(const m of Object.values(all()).reverse()){
  if(!m)continue;
  add(m.title,m.studioTitle,m.description,m.updatedAt||m.createdAt,2);
  for(const v of Object.values(m.copyHistory||{}))if(v)add(v.name,v.title,v.description,v.stamp,1);
 }
 for(const x of Object.values(state.prizeCatalog||{})){
  if(x)add(x.prize||x.title,x.title,x.description,x.updatedAt||x.lastUsedDate,x.manualDescription?3:1);
 }
 for(const [month,m] of Object.entries(state.months||{})){
  for(const d of Object.values(m?.distributions||{})){
   if(d)add(d.prize||d.title,d.title,d.description||d.notes,d.updatedAt||d.createdAt||d.date||d.startDate||month);
  }
 }
 groups=new Map();
 rows.sort((a,b)=>b.stamp.localeCompare(a.stamp)||b.order-a.order);
 for(const row of rows){
  if(!groups.has(row.key))groups.set(row.key,[]);
  const variants=groups.get(row.key);
  if(!variants.some(v=>norm(v.title)===norm(row.title)&&norm(v.description)===norm(row.description)))variants.push(row);
 }
 const list=$('pzNames');list.replaceChildren();
 for(const variants of groups.values()){
  const option=document.createElement('option');option.value=variants[0].name;list.append(option);
 }
}
function useWords(v){
 const words=[v.title,v.description];
 historyFields.forEach((id,i)=>{if(!dirty.has(id))$(id).value=words[i];});
 sync(false);
}
function findWords(){
 if(V('av60Id'))return;
 const key=prizeCatalogPlain(V('av60Title'));
 if(key===activeName)return;
 activeName=key;
 const variants=groups.get(key)||[],list=$('pzVersions');
 $('pzHistory').hidden=!variants.length;
 list.replaceChildren();
 historyFields.forEach(id=>{if(!dirty.has(id))$(id).value='';});
 if(!variants.length)return;
 variants.forEach((v,i)=>{
  const date=v.stamp.slice(0,10).split('-').reverse().join('/');
  const caption=[date,v.title,v.description].filter(Boolean).join(' · ');
  list.add(new Option(caption,String(i)));
 });
 $('pzHistoryLabel').textContent=variants.length===1?'1 versão no histórico':variants.length+' versões no histórico';
 useWords(variants[0]);
}
function setupHistory(){
 $('pzApply').onclick=()=>{
  const v=groups.get(activeName)?.[Number(V('pzVersions'))];if(!v)return;
  if(dirty.size&&!confirm('Substituir o título e o texto que você editou pela versão selecionada?'))return;
  dirty.clear();useWords(v);notify('Versão aplicada ao novo cadastro.');
 };
 $('av60Form').addEventListener('input',e=>{
  if(V('av60Id'))return;
  if(historyFields.includes(e.target.id))dirty.add(e.target.id);
  if(e.target.id==='av60Title')findWords();
 });
}
function resetHistory(){
 dirty.clear();activeName='';$('pzHistory').hidden=true;
}

let fromDistribution=false;
function openAnnual(){
 if(busy||$('prizeBox').open||V('distId')||V('distMasterPrizeId')||V('distEventMode')==='event')return;
 const rows=distDestRows();
 const data=rows.map(r=>({key:r.dataset.key,unit:r.querySelector('.destUnit').value,
  qty:r.querySelector('.destQty').value,note:r.querySelector('.destReserveNote')?.value.trim()}));
 if(data.some(r=>!SEG.some(([k])=>k===r.key)||r.note)||new Set(data.map(r=>r.key)).size!==data.length){
  alert('O contrato anual não aceita App, reservas com observação ou destinos repetidos. A ficha avulsa foi preservada.');return;
 }
 clear();
 fromDistribution=true;
 show();
 $('period').value='annual';
 $('pzMode').hidden=true;
 $('pzHeading').textContent='Contrato anual';
 $('av60Save').textContent='Salvar contrato';
 $('av60Title').value=V('distPrize');
 if(V('distPrize'))findWords();
 for(const [source,target] of [['distTitle','av60StudioTitle'],['distDescription','av60Description']]){
   if(V(source).trim()){$(target).value=V(source);dirty.add(target);}
 }
 $('av60Kind').value=V('distPrizeType');
 const first=V('distStartDate').slice(0,7);
 $('av60Month').value=first&&V('distStartDate')!==todayISO()?first:state.currentMonth;
 $('av60Quota').value=Number(V('distTotal'))>0?V('distTotal'):'';
 for(const r of data){
   $('av60Qty_'+r.key).value=r.qty||'0';
   $('av60Unit_'+r.key).value=r.unit;
 }
 sync(true);
 closeDrawer('distDrawer');
 $('av60Title').focus();
}
function show(master){
 resetHistory();
 if(!master)collectHistory();
 $('av60Title').setAttribute('list',master?'':'pzNames');
 const linked=master&&related(master.id,mk()).length;
 $('av60Title').readOnly=!!(master?.contract||linked);
 $('av60Kind').disabled=$('av60Title').readOnly;
 $('av60StudioTitle').readOnly=!!linked;
 $('av60Month').disabled=!!master?.contract;
 $('pzMode').hidden=!!master;
 $('samples').hidden=!!master||!isDemo();
 $('period').value='once';
 $('pzHeading').textContent=master?'Editar prêmio':'Novo prêmio';
 $('av60Save').textContent=isDemo()?'Simular cadastro':'Salvar prêmio';
 stage(false);sync(!master);
 $('prizeBox').showModal();$('av60Title').focus();
}
function stage(next){
 $('pzData').hidden=next;$('pzTo').hidden=!next;
 $('av60Save').hidden=!next;$('forward').hidden=next;
 $('backPz').textContent=next?'Voltar':'Cancelar';
 $('pzStep').textContent=next?'02 / 02     •     Destinos':'01 / 02     •     Prêmio e estoque';
 notify('');$('prizeBox').scrollTop=0;
}
function sync(dates){
 const a=annual(),q=Number(V('av60Quota')),month=V('av60Month'),m=all()[V('av60Id')];
 if(a)$('av60Stock').value=q;
 if((a||dates)&&month){
  const r=window.JPAV60Atomic.calendar(month,0);
  $('av60Start').value=r.startDate;$('av60End').value=r.endDate;
 }
 $('onceFields').hidden=a;$('qtyCaption').textContent=a?'Unidades por mês':'Cota do mês';
 $('monthCaption').textContent=a?'Primeiro mês':'Competência';
 $('pzCount').textContent=q.toLocaleString('pt-BR');
 $('pzInfo').textContent=a&&!month?'Selecione o primeiro mês':a?'12 meses  •  '+fmt(month)+' a '+fmt(window.JPAV60Atomic.calendar(month,11).key)+'  •  '+(q*12).toLocaleString('pt-BR')+' unidades no contrato':m?.contract?'Contrato de '+fmt(m.contract.start)+' a '+fmt(m.contract.end)+' • Edição só de '+fmt(month):'Cadastro avulso';
 $('pzHint').textContent=a?'A cota recomeça todo mês, sem acumular sobras. Os destinos escolhidos serão repetidos por 12 meses.':'Cada par consome duas unidades da cota.';
 updateTotals();
}
function init(){
 const node=$('view-premios')?.querySelector('.panelBody');if(!node||$('av60Form'))return;
  const table='<div class="av60-table"><table class="promoMainTable"><thead><tr><th>PRÊMIO</th><th>ESTOQUE</th><th>COTA</th><th>DESTINOS</th><th>STATUS</th><th>AÇÕES</th></tr></thead><tbody id="av60MasterRows"></tbody></table></div>';

 node.insertAdjacentHTML('afterbegin','<section id="av60MasterPanel"><div style="display:flex;align-items:center;gap:16px;margin-bottom:16px"><span id="pzSummary"></span><strong id="pzResult" role="status"></strong></div><div style="overflow:auto">'+table+'</div></section><h4>Catálogo histórico</h4>');
 document.body.insertAdjacentHTML('beforeend',`<dialog id="prizeBox"><form id="av60Form" novalidate>
 <header><div><b id="pzStep"></b><h2 id="pzHeading"></h2></div><button type="button" aria-label="Fechar" id="pzX">×</button></header>
 <main><section id="pzData">
 <input type="hidden" id="av60Id">
 <div id="samples">Testar exemplo <button type="button" id="cin">Cinema · 120</button> <button type="button" id="bet">Beto Carrero · 36</button></div>
 <div class="two"><label>Nome interno<input id="av60Title" autocomplete="off" placeholder="Digite ou selecione um prêmio" required></label><label>Tipo<select id="av60Kind"><option value="ingresso">Ingresso</option><option value="brinde">Brinde</option></select></label></div>
 <datalist id="pzNames"></datalist>
 <div id="pzHistory" hidden><label for="pzVersions" id="pzHistoryLabel"></label><div><select id="pzVersions"></select><button type="button" id="pzApply">Usar versão</button></div></div>
 <label>Título para o locutor<input id="av60StudioTitle" placeholder="Como vai aparecer no estúdio" required></label>
 <label>Texto para o locutor<textarea id="av60Description" rows="2" placeholder="Orientações para anunciar o prêmio"></textarea></label>
 <div id="pzMode"><label>Frequência<select id="period"><option value="once">Avulso</option><option value="annual">Contrato anual • Renovação mensal</option></select></label></div>
 <div class="two"><label><span id="monthCaption"></span><input type="month" id="av60Month" required></label><label><span id="qtyCaption"></span><input type="number" min="1" required id="av60Quota"></label></div>
 <div class="three" id="onceFields"><label>Estoque físico<input type="number" id="av60Stock" min="0" required></label><label>Início<input type="date" id="av60Start" required></label><label>Fim<input type="date" id="av60End" required></label></div>
 <details><summary>Origem do prêmio</summary><input id="av60Origin" aria-label="Origem do prêmio" placeholder="Fornecedor ou referência do contrato"></details>
 </section>
 <section id="pzTo" hidden><h3>Destinos da cota mensal</h3><p>Escolha os canais agora ou deixe para depois.</p>
 ${SEG.map(([k,label])=>`<details id="channel_${k}"><summary>${label}</summary><div class="two"><label>Modalidade<select id="av60Unit_${k}"><option value="unit">Individual</option><option value="pair">Par</option></select></label><label>Entregas<input type="number" min="0" value="0" id="av60Qty_${k}"></label></div><small id="av60Physical_${k}"></small></details>`).join('')}
 </section>
 <aside><div class="quota"><div class="pzNumbers"><div><b>Cota mensal</b><strong id="pzCount"></strong>unidades</div><div id="pzBalanceBox" aria-live="polite" aria-atomic="true"><b>Saldo</b><strong id="pzBalance"></strong>unidades</div><small id="pzWarning" role="alert" hidden></small></div><h4 id="pzInfo"></h4><p id="pzHint"></p></div><button id="seeStudio" type="button">Ver no estúdio ↗</button></aside></main>
 <footer><span role="status" id="av60Feedback"></span><button type="button" id="backPz"></button><button type="button" id="forward">Destinos →</button><button id="av60Save" type="submit"></button></footer></form></dialog>`);
 const css=document.createElement('link');css.rel='stylesheet';css.href='assets/contratos.css';document.head.appendChild(css);

 document.body.insertAdjacentHTML('beforeend','<dialog id="airDialog"><div><b>Prévia do locutor</b><select aria-label="Estúdio" id="airStation"><option value="GITHUB_API">Jovem Pan 101,7</option><option value="news">Jovem Pan News</option></select><button type="button" id="airBack">Voltar ao cadastro</button></div><iframe id="airFrame" title="Prévia do estúdio" tabindex="-1"></iframe></dialog>');
 const air=$('airDialog'),frame=$('airFrame');
 function loadAir(){frame.src='homologacao/av60/aplicacao/painel_pauta_estudio_jovem_pan_'+V('airStation')+'.html?leitura=1';}
 $('seeStudio').onclick=()=>{air.showModal();loadAir();};
 $('airStation').onchange=loadAir;
 $('airBack').onclick=()=>air.close();
 air.onclose=()=>frame.src='about:blank';
 window.addEventListener('message',event=>{
  if(air.open&&event.source===frame.contentWindow&&event.data==='jp-studio-ready'){
   frame.contentWindow.postMessage({preview:true,title:norm(V('av60StudioTitle'))||'TÍTULO DO PRÊMIO',description:jpDistReadingText(V('av60Description')).trim()||'SEM DESCRIÇÃO CADASTRADA.'},location.protocol==='file:'?'*':location.origin);
  }
 });
 const box=$('prizeBox'),form=$('av60Form');
 const cancel=()=>{if(!busy){
   box.close();clear();
   if(fromDistribution){fromDistribution=false;openDrawer('distDrawer');$('distAnnual')?.focus();}
 }};
 const nav=document.querySelector('#distEditorLayout .deNav');
 if(nav){
   const annualButton=document.createElement('button');
   annualButton.type='button';
   annualButton.id='distAnnual';
   annualButton.textContent='Contrato anual';
   annualButton.title='Renovação mensal por 12 meses';
   annualButton.onclick=openAnnual;
   nav.append(annualButton);
   const note=document.createElement('div');
   note.id='contractPeriodNote';
   note.style.cssText='font-size:12px;line-height:1.4;color:#475569;margin:0 0 8px';
   $('deBasic').prepend(note);
   const visibility=()=>{
     const id=V('distMasterPrizeId')||(V('distId')&&distributionById(V('distId'))?.masterPrizeId);
     const master=all()[id],contract=master?.contract,month=state.currentMonth;
     note.hidden=!contract;
     if(contract){
       try{
         const r=contractDates(master,month,V('distStartDate'),V('distEndDate'),master.months?.[month]);
         note.textContent='Contrato de '+fmt(contract.start)+' a '+fmt(contract.end)+' • Distribuição deste mês de '+formatBR(r.startDate)+' a '+formatBR(r.endDate);
       }catch(e){note.textContent=e.message;}
     }
     annualButton.hidden=!!V('distId')||!!V('distMasterPrizeId')||V('distEventMode')==='event';
   };
   new MutationObserver(visibility).observe($('distDrawer'),{attributes:true,attributeFilter:['aria-hidden']});
   $('distEventMode').addEventListener('change',visibility);
   for(const key of ['distStartDate','distEndDate'])$(key).addEventListener('change',visibility);
   visibility();
 }
 box.oncancel=e=>{e.preventDefault();cancel();};
 $('pzX').onclick=cancel;
 $('backPz').onclick=()=>{$('pzData').hidden?stage(false):cancel();};
 $('forward').onclick=()=>{
  if(!form.reportValidity())return;
  if(+V('av60Stock')>all()[V('av60Id')]?.stockTotal&&!V('av60Origin').trim()){
   $('av60Origin').parentElement.open=true;$('av60Origin').focus();return notify('Informe a origem do acréscimo.',true);
  }
  if(!V('av60StudioTitle').trim())return notify('Preencha o título para o locutor.',true);
  if(+V('av60Quota')>+V('av60Stock'))return notify('A cota excede o estoque físico.',true);
  SEG.forEach(([k])=>$('channel_'+k).open=+V('av60Qty_'+k)>0);
  stage(true);
 };
 form.oninput=e=>{
  if(e.target.id==='period'&&annual())delete $('av60Stock').dataset.manual;
  if(e.target.id==='av60Quota'&&!V('av60Id')&&!annual()&&!$('av60Stock').dataset.manual)$('av60Stock').value=e.target.value;
  if(e.target.id==='av60Stock')$('av60Stock').dataset.manual='1';
  sync(e.target.id==='av60Month');
 };
 setupHistory();
 form.onreset=()=>{resetHistory();delete $('av60Stock').dataset.manual;form.querySelectorAll('details').forEach(d=>d.open=false);};
 form.onsubmit=e=>{e.preventDefault();if($('pzData').hidden)save(e);else $('forward').click();};
 for(const [k,name,q] of [['cin','Cinema',120],['bet','Beto Carrero',36]]){
  $(k).onclick=()=>{
   clear();$('period').value='annual';$('av60Title').value=name+' • Contrato anual';
   $('av60StudioTitle').value=k==='cin'?'Cinema com a Jovem Pan':'Beto Carrero World com a Pan';
   $('av60Description').value=k==='cin'?'Valendo um par de ingressos para você curtir o cinema com um acompanhante!':'Valendo um par de passaportes para o Beto Carrero World!';
   $('av60Quota').value=q;$('av60Unit_ar').value='pair';$('av60Qty_ar').value=q/2;notify('');if(groups.has(prizeCatalogPlain(name+' • Contrato anual')))findWords();sync(true);
  };
 }
 $('av60MasterRows').addEventListener('click',e=>{const b=e.target.closest('button[data-av60act]');if(!b)return;try{if(b.dataset.av60act==='edit')edit(b.dataset.id,b.dataset.month);else generate(b.dataset.id,b.dataset.month);}catch(err){alert(String(err.message||err));}});
 clear();render();
}
const pending=new Map();
let chain=Promise.resolve();
function quickInput(input,flush=false){
 const id=input.dataset.distId,key=input.dataset.key,month=state.currentMonth,token=month+'|'+id;
 const d=distributionById(id);if(!d)return;
 let task=pending.get(token);
 if(!task&&flush)return;
 if(!task){task={values:{},month,id,token,expected:{}};pending.set(token,task);}
 clearTimeout(task.timer);
 if(!flush){
  task.expected[key]??=Number(input.dataset.expectedValue??num(d[key]));
  task.values[key]=input.value===''||!input.validity.valid?null:Number(input.value);
  const draft={...d,...task.values},row=input.closest('tr');
  const stack=input.closest('.distNumStack');
  if(stack && typeof ticketUnitSelect==='function'){
   stack.querySelectorAll('.distUnitBadge,.ticketConsumptionHint').forEach(el=>el.remove());
   input.insertAdjacentHTML('afterend',ticketUnitSelect(draft,key));
  }
  const cell=row?.querySelector('[data-saldo-id]');
  if(cell)cell.innerHTML=distributionBalanceCell(draft,true);
  const pairs=row?.querySelector('[data-pairs-id]');
  if(pairs)pairs.innerHTML=ticketPairsCell(draft);
  const quota=row?.querySelector('[data-quota-summary]');
  if(quota&&typeof distQuotaSummary==='function')quota.innerHTML=distQuotaSummary(draft);
  const left=num(d.total)-allocated(draft);
  $('quickStatus').textContent='Saldo da cota • '+left+' un.   ·   '+(left<0?'Acima da cota':'Atualizando…');
 }
 const run=()=>{
  if(!pending.delete(token))return;
  chain=chain.then(()=>quickSave(task)).catch(err=>{toast(String(err.message||err));});
 };
 if(flush)run();else task.timer=setTimeout(run,400);
}
async function quickSave({month,id,values,expected}){
 const api=window.JPAV60Atomic,db=state,dist=db.months?.[month]?.distributions?.find(d=>d.id===id);
 const status=$('quickStatus');
 try{
  if(!dist)throw Error('Distribuição indisponível.');
  if(Object.keys(values).some(k=>num(dist[k])!==expected[k]))throw Error("Segmento alterado por outro operador. Confira os valores.");
  if(Object.values(values).some(v=>v===null||!Number.isSafeInteger(v)||v<0))throw Error('Informe uma quantidade inteira a partir de zero.');
  if(Object.keys(values).every(k=>num(dist[k])===values[k])){status.textContent='';return;}
  const master=db.prizeMasters?.[dist.masterPrizeId],local=isDemo();
  const req={quick:true,monthKey:month,distId:id,signature:api.quickSignature(db,month,id),values,version:master?.updatedAt,revision:master?.revision,consumption:allocated(dist),minimum:{},factors:{}};
  for(const [k,label] of CHANNELS){
   req.factors[k]=ticketMultiplier(dist,k);
   req.minimum[k]=programmedForMonth(id,label,month)+segmentPromoCommitment(id,k,'',month);
  }
  const operator=currentOperatorIdentity(),now=new Date();
  req.now=now.toISOString();
  req.audit={id:'LOG'+Date.now()+'_'+Math.random().toString(36).slice(2),action:'REDISTRIBUIÇÃO DE SEGMENTOS',target:distributionLabel(dist),before:Object.fromEntries(Object.keys(values).map(k=>[k,num(dist[k])])),origin:'DISTRIBUIÇÃO DETALHADA',operatorName:operator.name,operatorSector:operator.sector,note:month,createdAtLabel:now.toLocaleString('pt-BR')};
  const response=api.change(db,req);
  if(local){
   state.auditLog=response.state.auditLog;
   state.months[month].distributions=response.state.months[month].distributions;
   if(response.master)state.prizeMasters[response.master.id]=response.master;
  }else{
   if(!firebaseReady||!firebaseConnected||!firebaseServerLoaded||firebasePendingSave||firebaseSaveInFlight)throw Error('Sincronização pendente. Tente novamente.');
   const confirmed=await commitWorkspace(req);
   applyRemoteFirebaseState(confirmed.state);
  }
  status.textContent=(local?'Simulação local':'Salvo')+' • Saldo da cota '+(num(dist.total)-allocated({...dist,...values}))+' un.';
 }catch(e){status.textContent=e.message;toast(e.message);}
 finally{
  if(month===state.currentMonth){
   for(const input of document.querySelectorAll('#distTable .distInlineNum'))if(input.dataset.distId===id&&input.dataset.key in values)input.dataset.distStopRestore='1';
   const a=document.activeElement,focus=a?.matches('.distInlineNum')?[a.dataset.distId,a.dataset.key]:null;
   invalidateGlobalSearchIndex();renderDistribuicao();renderStats();render();
   for(const el of document.querySelectorAll('#distTable .distInlineNum')){
    const t=pending.get(month+'|'+el.dataset.distId);
    if(t&&el.dataset.key in t.values)el.value=t.values[el.dataset.key]??'';
    if(focus&&focus[0]===el.dataset.distId&&focus[1]===el.dataset.key)el.focus({preventScroll:true});
   }
  }
 }
}

window.JPPrizeMasterV60={quickInput,init,read,plan,render,generate,validateDistribution,focusForm,related,total};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();