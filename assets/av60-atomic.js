/* JP Workspace AV60 RC6 — reconciliacao atomica, ambiente de homologacao exclusivamente.
 * Core puro + um commit autoritativo na raiz de estado do Firebase RTDB.
 * Restrito a premios mestre, cotas mensais e destinacoes ligadas.
 * Nao atua em resultados historicos, devolucoes ou migracao legada.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.JPAV60Atomic=api;
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const CHANNELS=['ar','rs','rua','camarote','camarim','reservado'];
 const sum=(rows,fn)=>rows.reduce((s,r)=>s+fn(r),0);
 const deep=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
 function int(v,label){const n=Number(v);if(!Number.isSafeInteger(n)||n<0)throw Error(label+': QUANTIDADE INVALIDA');return n;}
 function error(code,detail){const e=new Error(code+(detail?' — '+detail:''));e.code=code;throw e;}
 function monthRows(db,key){
   const x=db.months&&db.months[key];
   if(!x)return [];
   const items=x.distributions||[];
   if(Array.isArray(items))return items.filter(Boolean);
   if(typeof items==='object')return Object.values(items).filter(Boolean);
   return [];
 }
 function monthLinked(db,id,key){return monthRows(db,key).filter(d=>d.masterPrizeId===id);}
 // RC10: compare Firebase node values, not JavaScript insertion order.
 // RTDB omits null/empty containers and may represent indexed nodes as objects.
 function comparableNode(value){
   if(value===null||value===undefined)return null;
   if(typeof value!=='object')return value;
   const entries=Object.keys(value).sort().map(key=>[key,comparableNode(value[key])]).filter(([,v])=>v!==null);
   return entries.length?Object.fromEntries(entries):null;
 }
 function linkSignatures(db,id){
   const signatures={};
   for(const [key,m] of Object.entries(db.months||{})){
     for(const d of monthRows(db,key).filter(d=>d.masterPrizeId===id)){
       const ref=key+'|'+d.id;
       signatures[ref]=JSON.stringify(comparableNode(d));
     }
   }
   return signatures;
 }
 function normalizedPlan(rule){
   const out={};
   for(const key of CHANNELS){
     const p=rule?.deliveryPlan?.[key]||{qty:0,unit:'unit'};
     const unit=p.unit==='pair'?'pair':'unit',qty=int(p.qty??0,'DESTINACAO '+key);
     out[key]={unit,qty,physical:qty*(unit==='pair'?2:1)};
   }
   return out;
 }
 function commitments(m,id){
   const records=[...(Array.isArray(m?.items)?m.items:Object.values(m?.items||{})),...(Array.isArray(m?.promos)?m.promos:Object.values(m?.promos||{}))];
   return records.some(row=>row&&row.distributionId===id);
 }
 function compareSignatures(current,expected){
   const keys=[...new Set([...Object.keys(current),...Object.keys(expected||{})])].sort();
   for(const key of keys)if(current[key]!==expected?.[key])error('CONFLITO_DISTRIBUICAO',key);
 }
 function calendar(first,offset){
   if(!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(first))error('COMPETENCIA_INVALIDA');
   const [year,month]=first.split('-').map(Number);
   const end=new Date(Date.UTC(year,month+offset,0)).toISOString().slice(0,10);
   if(end.startsWith('+'))error('COMPETENCIA_INVALIDA');
   return {key:end.slice(0,7),startDate:end.slice(0,7)+'-01',endDate:end};
 }
 // Só o mês aberto recebe a redistribuição. A leitura de compromissos
 // precisa corresponder ao snapshot usado para calcular o limite inferior.
 function quickSignature(db,key,id){
   const m=db.months?.[key],linked=x=>Object.values(x||{}).filter(r=>r?.distributionId===id);
   const rows=monthRows(db,key).filter(d=>d.id===id);
   return JSON.stringify(comparableNode([rows,linked(m?.items),Object.values(db.months||{}).flatMap(x=>linked(x?.promos)).sort((a,b)=>String(a.id).localeCompare(String(b.id)))]));
 }
 function redistribute(root,r){
   const key=r.monthKey,id=r.distId;
   if(!root?.months?.[key]||root.systemMeta?.closedMonths?.[key])error('Mês fechado ou indisponível');
   if(quickSignature(root,key,id)!==r.signature)error('Distribuição alterada em outra sessão. Confira e tente novamente.');
   const db=deep(root),rows=monthRows(db,key).filter(x=>x.id===id);
   if(rows.length!==1)error('Distribuição inválida');
   const d=rows[0],m=d.masterPrizeId?db.prizeMasters?.[d.masterPrizeId]:null,rule=m?.months?.[key];
   if(d.masterPrizeId&&(!rule||m.updatedAt!==r.version||m.revision!==r.revision||Number(rule.quota)!==Number(d.total)))error('Cota alterada. Atualize a tabela.');
   const keys=Object.keys(r.values);
   if(!keys.length||keys.some(k=>!['app','ar','rs','rua','camarim','camarote'].includes(k)))error('Segmento inválido');
   let used=int(r.consumption,'CONSUMO'),delta=0;
   const now=r.now||new Date().toISOString();
   for(const k of keys){
     const value=int(r.values[k],k),before=int(d[k]||0,k),factor=r.factors[k];
     if(![1,2].includes(factor))error('Modalidade inválida');
     if(value<before&&value<int(r.minimum[k],k))error('Quantidade mínima já comprometida no segmento • '+r.minimum[k]);
     delta+=(value-before)*factor;
     d[k]=value;
     if(rule&&k!=='app'){
       rule.deliveryPlan||={};rule.allocations||={};
       rule.deliveryPlan[k]={unit:factor===2?'pair':'unit',qty:value,physical:value*factor};
       rule.allocations[k]=value*factor;
     }
   }
   if(delta>0&&used+delta>int(d.total,'COTA'))error('Cota excedida. Libere unidades em outro segmento primeiro.');
   if(rule){
     const planned=sum(CHANNELS,c=>int(rule.allocations?.[c]??rule.deliveryPlan?.[c]?.physical??0,c));
     if(planned+Number(d.app||0)*(r.factors.app||1)>Number(rule.quota)&&delta>0)error('O plano mensal excede a cota.');
     m.revision=(m.revision||0)+1;m.updatedAt=rule.updatedAt=now;
   }
   d.monthlyEdited=d.monthlyAdjusted=true;d.monthlyRevision=Math.max(1,Number(d.monthlyRevision)||1)+1;
   d.updatedAt=d.monthlyUpdatedAt=now;
   if(r.audit){
     const log=Object.values(db.auditLog||{});
     log.push({...r.audit,after:r.values,createdAt:now,targetId:id});
     db.auditLog=log.slice(-2500);
   }
   return {state:db,master:m};
 }
 function change(rootState,request){
   if(request?.quick)return redistribute(rootState,request);
   const result=changeOne(rootState,request);
   if(!request.annual)return result;
   const {state:db,master:m}=result,first=request.monthKey,rule=m.months[first];
   if(rootState.prizeMasters?.[m.id]||rule.quota<=0||rule.quota!==m.stockTotal||!String(m.title||'').trim())error('CONTRATO_INVALIDO');
   const name=t=>String(t||'').trim().replace(/\s+/g,' ').toUpperCase();
   const others=Object.values(rootState.prizeMasters||{});
   const contract={id:m.id,start:first,end:calendar(first,11).key,quantity:rule.quota};
   for(let i=0;i<12;i++){
     const {key,startDate,endDate}=calendar(first,i),id=i?m.id+'_'+key:m.id;
     if(db.systemMeta?.closedMonths?.[key])error('MÊS FECHADO',key);
     if((i&&db.prizeMasters[id])||others.some(x=>x?.months?.[key]&&name(x.title)===name(m.title)))error('PRÊMIO JÁ CADASTRADO',key);
     const copy=deep(m);
     copy.id=id;copy.contract=contract;
     copy.months={[key]:{...copy.months[first],startDate,endDate}};
     copy.stockMovements[0].movementId=id+'_INITIAL';
     db.prizeMasters[id]=copy;
   }
   result.master=db.prizeMasters[m.id];
   return result;
 }
 function changeOne(rootState,request){
   if(!request||!request.master||!request.monthKey||!request.master.id)error('COMANDO_INVALIDO');
   if(rootState===null||!rootState||typeof rootState!=='object'||!rootState.months)error('BASE_NAO_CARREGADA');
   const db=deep(rootState),requested=deep(request.master),id=requested.id,key=request.monthKey;
   if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(key))error('COMPETENCIA_INVALIDA');
   if(!db.prizeMasters||typeof db.prizeMasters!=='object')db.prizeMasters={};
   const old=db.prizeMasters[id];
   delete requested.contract;
   delete requested.copyHistory;
   if(old && (old.title!==requested.title || (old.studioTitle||old.title)!==(requested.studioTitle||requested.title) || (old.description||'')!==(requested.description||''))){
     requested.copyHistory={...(old.copyHistory||{}),['v'+(old.revision||0)]:{
       name:old.title,title:old.studioTitle||old.title,description:old.description||'',stamp:old.updatedAt||old.createdAt||''
     }};
   }
   if(old?.contract&&(!old.months?.[key]||old.title!==requested.title||old.kind!==requested.kind||db.systemMeta?.closedMonths?.[key]))error('CONTRATO_MENSAL_PROTEGIDO');
   const version=old?.updatedAt||null;
   if((request.expectedMasterVersion||null)!==version)error('CONFLITO_PREMIO_MESTRE');
   // RC7: a revisão numérica detecta concorrência até quando updatedAt coincide
   // no mesmo milissegundo. O versionamento do legado permanece compatível.
   const currentRevision=Number.isSafeInteger(old?.revision)&&old.revision>=0?old.revision:null;
   if(Object.prototype.hasOwnProperty.call(request,'expectedMasterRevision') &&
      request.expectedMasterRevision!==currentRevision)error('CONFLITO_REVISAO_PREMIO');
   compareSignatures(linkSignatures(db,id),request.expectedLinks||{});
   const draftRule=requested.months?.[key];
   if(!draftRule)error('COTA_MENSAL_AUSENTE');
   const stock=int(requested.stockTotal,'ESTOQUE FISICO'),quota=int(draftRule.quota,'COTA MENSAL');
   const plan=normalizedPlan(draftRule),now=request.now||new Date().toISOString();
   const origin=String(request.movementOrigin||'').trim();
   const start=draftRule.startDate,end=draftRule.endDate;
   if(!start||!end||start>end||start.slice(0,7)!==key||end.slice(0,7)!==key)error('VIGENCIA_INVALIDA');
   const allocated=sum(CHANNELS,c=>plan[c].physical);
   if(old&&stock<int(old.stockTotal,'ESTOQUE ANTERIOR'))error('REDUCAO_ESTOQUE_VETADA');
   if(allocated>quota||quota>stock)error('ESTOQUE_INSUFICIENTE');
   const newRule={...draftRule,quota,allocations:Object.fromEntries(CHANNELS.map(c=>[c,plan[c].physical])),deliveryPlan:plan,updatedAt:now};
   const rules={...(old?.months||{}),[key]:newRule};
   if(sum(Object.values(rules),r=>int(r.quota||0,'COTA'))>stock)error('COTAS_EXCEDEM_LOTE');
   if(old){
     if(stock<int(old.stockTotal,'ESTOQUE ANTERIOR'))error('REDUCAO_ESTOQUE_VETADA');
     if(quota<int(old.months?.[key]?.quota||0,'COTA ANTERIOR'))error('REDUCAO_COTA_VETADA');
     if(stock>Number(old.stockTotal)&&!origin)error('ACRESCIMO_SEM_ORIGEM');
   }
   const linked=Object.values(db.months||{}).flatMap((m)=>monthRows({months:{x:m}},'x').filter(d=>d.masterPrizeId===id));
   if(old&&linked.length){
     if((requested.studioTitle||requested.title)!==(old.studioTitle||old.title)||requested.title!==old.title||requested.kind!==old.kind)error('IDENTIDADE_VINCULADA_IMUTAVEL');
   }
   const movement=Array.isArray(old?.stockMovements)?deep(old.stockMovements):[];
   if(old&&!movement.length&&int(old.stockTotal||0,'SALDO LEGADO')>0){
     movement.push({movementId:id+'_LEGACY_SNAPSHOT',type:'LEGACY_SNAPSHOT',physicalDelta:int(old.stockTotal,'LEGADO'),origin:old.origin||'SNAPSHOT LEGADO',createdAt:old.createdAt||now});
   }
   if(!old&&stock>0)movement.push({movementId:id+'_INITIAL',type:'INITIAL',physicalDelta:stock,origin:origin||requested.origin||'HOMOLOGACAO',createdAt:now});
   if(old&&stock>Number(old.stockTotal))movement.push({movementId:request.operationId||id+'_IN_'+now,type:'INCREMENT',physicalDelta:stock-Number(old.stockTotal),origin,createdAt:now});
   db.prizeMasters[id]={...(old||{}),...requested,stockTotal:stock,stockUnit:'unit',unit:'unit',months:rules,stockMovements:movement,createdAt:old?.createdAt||now,updatedAt:now,revision:(currentRevision??0)+1,version:'60.7'};
   const oldRule=old?.months?.[key],oldPlan=normalizedPlan(oldRule||{});
   let reconciled=0;
   for(const [monthKey,m] of Object.entries(db.months||{})){
     const coll=m.distributions;
     if(!coll)continue;
     const entries=Array.isArray(coll)?coll.map((d,i)=>[i,d]):Object.entries(coll);
     const matched=entries.filter(([,d])=>d?.masterPrizeId===id);
     if(matched.length>1)error('DUPLICIDADE_MESTRE_COMPETENCIA',monthKey);
     for(const [index,d] of matched){
       const next={...d};
       next.campaignStockTotal=stock;next.masterTotal=stock;
       next.stockModelVersion=3;
       if(monthKey===key){
         if(d.startDate<start||d.endDate>end)error('VIGENCIA_PREEXISTENTE_INCOMPATIVEL');
         const anyCommit=commitments(m,d.id),reservations=Array.isArray(d.reservas)?d.reservas:[];
         let reservedMode=d.ticketUnits?.reservado||'unit';
         if(reservedMode==='mixed'&&reservations.length){
           const modes=new Set(reservations.map(r=>r.unit));
           if(modes.size===1&&['unit','pair'].includes(reservations[0].unit)&&
              reservations.every(r=>Number.isSafeInteger(r.qty)&&r.qty>=0)&&
              sum(reservations,r=>r.qty)===Number(d.reservado||0))reservedMode=reservations[0].unit;
         }
         if(CHANNELS.some(c=>Number(d[c]||0)>0&&(c==='reservado'?reservedMode:d.ticketUnits?.[c])==='mixed'))error('MODALIDADE_AMBIGUA_LEGADA');
         const previousReserved=int(d.reservado||0,'RESERVADO'),newReserved=plan.reservado.qty;
         if(previousReserved!==newReserved||(reservedMode!==plan.reservado.unit&&previousReserved>0)){
           if(reservations.length||previousReserved>0)error('RESERVADO_EXIGE_TRANSFERENCIA_ESPECIFICA');
           if(newReserved>0)error('RESERVADO_EXIGE_CADASTRO_DE_RESERVA');
         }
         if(int(d.app||0,'LEGADO APP')+allocated>quota)error('ESTOQUE_LEGADO_NAO_CONCILIADO');
         for(const chan of CHANNELS.filter(c=>c!=='reservado')){
           const priorMode=d.ticketUnits?.[chan]||d.ticketDefaultUnit||'unit';
           if(d[chan]>0&&anyCommit&&(plan[chan].qty<int(d[chan],'DESTINACAO EXISTENTE')||priorMode!==plan[chan].unit))error('COMPROMISSO_EXISTENTE_BLOQUEIA_REDUCAO',chan);
           next[chan]=plan[chan].qty;
           next.ticketUnits={...(next.ticketUnits||{}),[chan]:plan[chan].unit};
         }
         next.total=quota;
         next.monthlyEdited=true;
         next.monthlyAdjusted=true;
         next.monthlyRevision=Math.max(1,Number(d.monthlyRevision)||1)+1;
         next.monthlyUpdatedAt=now;
         if(d.description!==requested.description){
           if(anyCommit)error('HISTORICO_EXISTENTE_NAO_ALTERAR_TEXTO');
           next.description=requested.description;
           next.notes=requested.description;
         }
       }
       next.updatedAt=now;
       if(Array.isArray(coll))coll[index]=next;else coll[index]=next;
       reconciled++;
     }
   }
   return {state:db,master:db.prizeMasters[id],reconciled,operationId:request.operationId};
 }
 async function commit(runtime,request){
   if(!runtime||!runtime.firebaseRef)error('FIREBASE_AUSENTE');
   if(runtime.projectId!=='jp-workspace-av60-hml'||runtime.databaseURL!=='https://jp-workspace-av60-hml-default-rtdb.firebaseio.com')error('PROJETO_NAO_HOMOLOGACAO');
   if(runtime.operatorUid!=='g7D94SmTtWYnCB3K7q9uB7SE8vB3')error('OPERADOR_NAO_AUTORIZADO');
   let lastError=null;const input=deep(request),ref=runtime.firebaseRef;
   let rootListener=null,readTimer=null;
   try{
     // RC8: keep the root cached until the transaction completes. A one-shot
     // read can release that cache before the first transaction callback.
     if(typeof ref.on==='function'&&typeof ref.off==='function'){
       await new Promise((resolve,reject)=>{
         readTimer=setTimeout(()=>reject(Error('TEMPO_ESGOTADO_CARREGAMENTO_BASE')),15000);
         rootListener=snapshot=>{
           const value=snapshot.val();
           clearTimeout(readTimer);
           if(!value||typeof value!=='object'||!value.months){reject(Error('BASE_NAO_CARREGADA'));return;}
           resolve();
         };
         ref.on('value',rootListener,reject);
       });
     }
     const result=await ref.transaction(current=>{
       try{
         lastError=null;
         if(input.quick&&runtime.normalizeQuick){
           const normalized=runtime.normalizeQuick(deep(current));
           if(quickSignature(normalized,input.monthKey,input.distId)!==input.signature)error('Distribuição alterada em outra sessão. Confira e tente novamente.');
           return change(current,{...input,signature:quickSignature(current,input.monthKey,input.distId)}).state;
         }
         return change(current,input).state;
       }catch(e){lastError=e;return undefined;}
     },undefined,false);
     if(!result?.committed)throw lastError||Error('COMMIT_NAO_CONFIRMADO');
     const confirmed=result.snapshot?.val?.();
     if(request.quick){
       const row=monthRows(confirmed,request.monthKey).find(d=>d.id===request.distId);
       if(!row||Object.entries(request.values).some(([k,v])=>row[k]!==v))error('Redistribuição não confirmada');
       return {state:confirmed};
     }
     if(!confirmed?.prizeMasters?.[request.master.id])error('ACK_SEM_PREMIO_CONFIRMADO');
     return {state:confirmed,master:confirmed.prizeMasters[request.master.id]};
   }finally{
     clearTimeout(readTimer);
     if(rootListener)ref.off('value',rootListener);
   }
 }
 return {quickSignature,calendar,change,commit,linkSignatures,normalizedPlan};
});
