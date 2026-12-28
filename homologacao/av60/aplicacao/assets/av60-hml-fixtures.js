/* AV60 Testes: cria prêmios fictícios SOMENTE após clique e confirmação no banco HML */
(function(){'use strict';
const PROJECT='jp-workspace-av60-hml',DB='https://jp-workspace-av60-hml-default-rtdb.firebaseio.com';
const KEYS=['ar','rs','rua','camarote','camarim','reservado'];const pad=v=>String(v).padStart(2,'0');
function month(){const key=/^\d{4}-\d{2}$/.test(state.currentMonth||'')?state.currentMonth:new Date().toISOString().slice(0,7),parts=key.split('-').map(Number);return{key,start:key+'-01',end:key+'-'+pad(new Date(parts[0],parts[1],0).getDate())};}
function prize(id,title,stock,quota,segments,kind){
 const m=month(),deliveryPlan={},allocations={};
 KEYS.forEach(k=>{const row=segments[k]||{unit:'unit',qty:0},unit=row.unit==='pair'?'pair':'unit',count=Number(row.qty||0),physical=count*(unit==='pair'?2:1);deliveryPlan[k]={unit,qty:count,physical};allocations[k]=physical;});
 if(Object.values(allocations).reduce((a,b)=>a+b,0)>quota||quota>stock)throw Error('Cenário de teste excede estoque!');
 return{id:'QA_AV60_'+id+'_'+m.key.replace('-',''),title,stockTotal:stock,stockUnit:'unit',unit:'unit',kind,description:'TESTE FICTÍCIO AV60 — NÃO É PREMIAÇÃO REAL',origin:'LOTE FICTÍCIO DE HOMOLOGAÇÃO',months:{[m.key]:{quota,allocations,deliveryPlan,startDate:m.start,endDate:m.end}},qaFixture:true,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),version:'60.3'};
}
function examples(){return[
 prize('MISTO','QA AV60 — TESTE MISTO POR SEGMENTO',100,100,{ar:{qty:20,unit:'pair'},rs:{qty:15,unit:'unit'},rua:{qty:10,unit:'pair'}},'ingresso'),
 prize('IND','QA AV60 — CONTROLE INDIVIDUAL',40,40,{ar:{qty:12,unit:'unit'},rs:{qty:5,unit:'pair'}},'brinde'),
 prize('RESERV','QA AV60 — RESERVADO EM PARES',30,30,{ar:{qty:10,unit:'unit'},reservado:{qty:5,unit:'pair'}},'ingresso')
];}
async function create(){
 if(!confirm('Criar 3 PRÊMIOS FICTÍCIOS SOMENTE NO FIREBASE DE HOMOLOGAÇÃO jp-workspace-av60-hml?'))return;
 const btn=document.getElementById('av60CreateFixtures'),info=document.getElementById('av60FixturesStatus');btn.disabled=true;
 try{
  const configured=window.JP_AV60_HML_CONFIG;const app=firebase.app();const user=firebase.auth(app).currentUser;
  if(!configured||configured.projectId!==PROJECT||configured.databaseURL!==DB||app.options.projectId!==PROJECT||app.options.databaseURL!==DB)throw Error('Configuração não é homologação.');
  if(!user||user.uid!=='g7D94SmTtWYnCB3K7q9uB7SE8vB3')throw Error('Usuário não autorizado.');
  if(!firebaseReady||!firebaseConnected||!firebaseServerLoaded||firebasePendingSave)throw Error('Firebase não está sincronizado.');
  const expected=examples();
  const masterRef=firebaseStateRootRef().child('prizeMasters');
  // UMA transação para os três registros, sem alterar a tela ANTES do ACK.
  // Outro operador que execute a mesma operação não duplica prêmios.
  info.textContent='Aguardando a transação do Firebase de homologação...';
  const result=await masterRef.transaction(current=>{
   const next=current&&typeof current==='object'&&!Array.isArray(current)?{...current}:{};
   expected.forEach(item=>{if(!Object.prototype.hasOwnProperty.call(next,item.id))next[item.id]=item;});
   return next;
  },undefined,false);
  if(!result?.committed)throw Error('TRANSAÇÃO NÃO FOI CONFIRMADA PELO FIREBASE.');
  const confirmed=result.snapshot?.val?.();
  if(!confirmed||expected.some(item=>!Object.prototype.hasOwnProperty.call(confirmed,item.id)))throw Error('FIREBASE NÃO CONFIRMOU TODOS OS PRÊMIOS.');
  state.prizeMasters=JSON.parse(JSON.stringify(confirmed));
  if(firebaseBaselineState?.months)firebaseBaselineState.prizeMasters=JSON.parse(JSON.stringify(confirmed));
  info.style.color='#17724e';
  info.textContent='3 prêmios verificados após ACK do Firebase. Pressione F5 para conferir a leitura.';
  window.JPPrizeMasterV60?.render();
 }catch(e){info.textContent='NÃO GRAVADO: '+String(e.message||e);info.style.color='#bb2045';}
 finally{btn.disabled=false;}
}
function init(){
 const form=document.getElementById('av60Form');if(!form||document.getElementById('av60CreateFixtures'))return;
 const btn=document.createElement('button');btn.id='av60CreateFixtures';btn.type='button';btn.className='btn';btn.textContent='CRIAR 3 PRÊMIOS FICTÍCIOS NO FIREBASE DE TESTES';btn.style.cssText='margin:12px 0;padding:11px;background:#e6faef;color:#126a4a;border:1px solid #27855d;border-radius:8px;font-weight:900';
 const info=document.createElement('div');info.id='av60FixturesStatus';info.setAttribute('role','status');info.style.cssText='min-height:18px;font-size:12px;font-weight:bold';
 document.getElementById('av60MasterPanel').after(btn,info);btn.addEventListener('click',create);
}
window.JPAV60Fixtures={examples};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
