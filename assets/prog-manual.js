/* JP WORKSPACE AV58.1.19 — PROGRAMACAO MANUAL — sem gravação fora da ação SALVAR */
(function(){
  'use strict';
  const el=id=>document.getElementById(id);
  const clean=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const rows=v=>Array.isArray(v)?v.filter(Boolean):Object.values(v||{}).filter(Boolean);
  const cloneJSON=v=>JSON.parse(JSON.stringify(v));
  const iso=()=>typeof todayISO==='function'?todayISO():new Date().toISOString().slice(0,10);
  const okDate=v=>/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(v||'');
  const goldenKey=s=>String(s||'').startsWith('GB:');
  const targetKey=i=>jpIsGolden(i)?'GB:'+i.goldenBreakTime:slot(i.slot);
  const targetMinutes=s=>goldenKey(s)?jpGoldenMinutes(s.slice(3)):slotOrder(s)*60;
  const targetTitle=s=>goldenKey(s)?s.slice(3):s;
  const targetAnchor=s=>goldenKey(s)?jpGoldenAnchor(s.slice(3)):s;
  const targetProgram=s=>goldenKey(s)?jpGoldenProgram(date,s.slice(3),station):programFromSchedule(date,s,station);
  let extraGolden=new Set();
  function goldenTargets(){return [...new Set([...jpGoldenConfiguredSlots(date,station),...extraGolden,...draft.items.filter(jpIsGolden).map(targetKey)])].filter(s=>goldenKey(s)&&Number.isFinite(targetMinutes(s)));}
  function targetAllowed(s){return goldenKey(s)?goldenTargets().includes(s)&&!!targetProgram(s)&&!!targetAnchor(s):officialSlots(date,station).includes(s);}
  function goldenFuture(s){if(date>iso())return true;if(date<iso())return false;return Math.floor(targetMinutes(s)/60)>=new Date().getHours();}
  function validGoldenShape(i){return !jpIsGolden(i)||Number.isFinite(jpGoldenMinutes(i.goldenBreakTime))&&jpGoldenAnchor(i.goldenBreakTime)===slot(i.slot)&&!!jpGoldenProgram(i.date,i.goldenBreakTime,itemStation(i));}
  const shortSlot=v=>String(v||'').replace('H',':').replace(/:$/,'').padStart(2,'0');
  const slot=v=>typeof normalizeSlot==='function'?normalizeSlot(v):v;
  const qty=v=>Math.max(0,Number(v)||0);
  const liveItem=i=>i&&normalizeChannel(i.channel)==='RÁDIO'&&!['CANCELADO','CANCELADA'].includes(String(i.status||'').toUpperCase());
  // Novos lançamentos retroativos podem ser corrigidos enquanto são rascunho.
  // Após gravar no Firebase, tornam-se históricos imutáveis como os demais.
  const unsavedRetroDraft=i=>!!(i?.manualRetroactive&&i?.manualCreated&&draft&&!draft.originalsMap?.has(i.id));
  const locked=i=>jpIsGolden(i)?(!canRemove(i)||i.date<iso()):!!(i&&(currentPrizeHour(i)?!canRemove(i):(['REALIZADO','NO AR'].includes(String(i.status||'').toUpperCase())||i.resultAt||i.winnerName||(i.winnerNames||[]).length||i.resultName||i.deliveredAt||i.sourceType==='promo-result'||(i.date<iso()&&!unsavedRetroDraft(i))||(i.date===iso()&&slotOrder(i.slot)<(new Date().getHours()+new Date().getMinutes()/60)&&!unsavedRetroDraft(i)))));
  // JP BOARD: a hora transcorrida não comprova realização. Edição/movimento históricos seguem protegidos.
  const hasOutcome=i=>!!(i&&(['REALIZADO','PARCIAL','ENTREGUE','RETIRADO'].includes(String(i.status||'').toUpperCase())||i.resultAt||i.winnerName||rows(i.winnerNames).some(Boolean)||i.resultName||rows(i.resultNames).some(Boolean)||rows(i.resultWinners).some(Boolean)||i.deliveredAt||rows(i.winnerDeliveries).some(Boolean)||i.winnerOperationId||i.sourceType==='promo-result'||i.promoId));
  const hasReuse=i=>!!(i&&(i.returnedReuse||i.returnedFrom||rows(i.returnSourceIds).length||i.reuseStatus||i.returnTransferId||i.reusedItemId));
  const canRemove=i=>!!(i&&!hasOutcome(i)&&!hasReuse(i));
  // O término da hora bloqueia movimento e quantidade, mas permite ajustar o roteiro.
  function pastModeOnly(i){
    return !!i && !jpIsGolden(i) && canRemove(i) && manualSlotIsPast('prize',i.date,i.slot);
  }
  function canEditPrize(i){return !!i && (!locked(i)||pastModeOnly(i));}
  function onlyModeChanged(before,after){
    if(!pastModeOnly(before)||!after||!canRemove(after))return false;
    const fixed=({...item})=>{
      for(const key of ['broadcastMode','radioDebit','characterName','updatedAt'])delete item[key];
      return item;
    };
    return manualDataEqual(fixed(before),fixed(after));
  }
  function manualPrizeStatus(i){
    if(i.deliveredAt||rows(i.winnerDeliveries).some(w=>w?.deliveredAt))return 'RETIRADO';
    if(hasOutcome(i)){const n=rows(i.winnerNames).filter(Boolean).length||String(i.winnerName||'').split(',').filter(v=>v.trim()).length;return n>0&&n<Math.max(1,qty(i.winnerCapacity||i.qty))?'RESULTADO PARCIAL':n||i.resultAt?'REALIZADO':'RESULTADO A CONFERIR / BLOQUEADO';}
    if(hasReuse(i))return 'VÍNCULO DE SOBRA / BLOQUEADO';
    const now=new Date(),t=slotOrder(i.slot),h=now.getHours()+now.getMinutes()/60+now.getSeconds()/3600;
    if(jpIsGolden(i)){if(i.date>iso()||i.date===iso()&&targetMinutes(targetKey(i))>h*60)return 'PROGRAMADO';return 'RESULTADO PENDENTE';}
    if(i.date<iso())return 'NÃO SORTEADO';
    if(i.date>iso()||t>h)return 'PROGRAMADO';
    const next=officialSlots(i.date,itemStation(i)).map(slotOrder).filter(n=>n>t).sort((a,b)=>a-b)[0];
    return h<Math.min(t+.5,next??Infinity)?'NO AR':'NÃO SORTEADO';
  }
  function validPrizeSlots(before,after){
    const keys=new Set(after.filter(i=>{const old=before.find(o=>o.id===i.id);return !old||targetKey(old)!==targetKey(i)||old.distributionId!==i.distributionId||(jpIsGolden(i)&&qty(old.qty)!==qty(i.qty));}).map(targetKey));
    for(const k of keys){const group=after.filter(i=>targetKey(i)===k);if(goldenKey(k)){if(group.length>1||group.some(i=>!validGoldenShape(i)))return 'GOLDEN BREAK '+targetTitle(k)+': HORÁRIO INVÁLIDO OU JÁ OCUPADO.';}else if(group.length>2||new Set(group.map(jpBoardPrizeKey)).size!==group.length)return 'HORÁRIO '+k+': MÁXIMO DE DOIS PRÊMIOS DISTINTOS. ESCOLHA OUTRO HORÁRIO.';}
    return '';
  }
  function canPlacePrize(i,to,excludeId=''){const group=draft.items.filter(o=>o.id!==excludeId&&targetKey(o)===to);return goldenKey(to)?group.length===0:jpBoardSlotCanAdd(i,group);}
  function bankAllowsRemoval(bank,removed){
    if(!bank||bank.initialized!==true)return false;
    const refs=new Set(removed.map(i=>'ITEM:'+i.id));
    return !rows(bank.records).some(w=>refs.has(String(w?.sourceRef||'')));
  }

  // JP BOARD: edição em curso, sem resultado. A identidade anterior nunca é
  // reutilizada para uma configuração alterada enquanto o Estúdio pode confirmá-la.
  function currentPrizeHour(i,now=new Date()){
    const hour=slotOrder(i?.slot);
    return !!i&&i.date===iso()&&Number.isFinite(hour)&&Math.floor(hour)===now.getHours();
  }
  function manualCanonical(v){
    if(v===null||typeof v!=='object')return JSON.stringify(v);
    return '{'+Object.keys(v).filter(k=>v[k]!==null&&v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+manualCanonical(v[k])).join(',')+'}';
  }
  function manualDataEqual(a,b){return manualCanonical(a)===manualCanonical(b);}
  function prepareCurrentPrizeEdits(base,desired){
    const originals=new Map(base.map(i=>[i.id,i])),ids=new Set([...base,...desired].map(i=>i.id));
    return desired.map(i=>{
      const before=originals.get(i.id);
      if(!before||manualDataEqual(before,i)||(!jpIsGolden(before)&&!jpIsGolden(i)&&!currentPrizeHour(before)&&!currentPrizeHour(i)))return i;
      if(!canRemove(before)||!canRemove(i))throw new Error('PRÊMIO COM RESULTADO OU VÍNCULO DE SOBRA. ALTERAÇÃO BLOQUEADA.');
      if(locked(before)&&!currentPrizeHour(before))throw new Error('O HORÁRIO ORIGINAL JÁ PASSOU. REABRA A PROGRAMAÇÃO.');
      const next=cloneJSON(i);
      if(qty(before.qty)!==qty(next.qty)){
        if(!Number.isSafeInteger(next.qty)||next.qty<1)throw new Error('QUANTIDADE INVÁLIDA.');
        if(before.winnerCapacity!=null){
          if(Number(before.winnerCapacity)!==qty(before.qty))throw new Error('CAPACIDADE DE GANHADORES PERSONALIZADA. CONFIRA O CADASTRO.');
          next.winnerCapacity=next.qty;
        }
        if(before.stockUnits!=null){
          const unit=Number(before.stockUnits)/qty(before.qty);
          if(![1,2].includes(unit)||(before.returnUnitsPerWinner!=null&&Number(before.returnUnitsPerWinner)!==unit))throw new Error('UNIDADE FÍSICA DIVERGENTE. CONFIRA A DISTRIBUIÇÃO.');
          next.stockUnits=next.qty*unit;
        }
      }
      do{next.id='BRMAN_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,9);}while(ids.has(next.id));
      ids.add(next.id);next.updatedAt=new Date().toISOString();next.manualOverride=true;
      return next;
    });
  }
  function hasExportMetadata(v){
    if(!v||typeof v!=='object')return false;
    return Object.keys(v).some(k=>k==='.priority'||k==='.value'||k==='.sv'||hasExportMetadata(v[k]));
  }
  // A transação SDK no ancestral comum excede o limite de 16 MiB da aplicação.
  // REST condicional mantém a mesma proteção entre os dois nós, sem PUT cego:
  // somente o ETag da leitura oficial autoriza o commit. Não há fallback inseguro.
  async function commitManualWithBank(sharedRoot,targetMonth,removed,applyMonth,wrapped,assertReady){
    const base=new URL(sharedRoot.toString()),stateUrl=new URL(firebaseRef.toString());
    if(base.protocol!=='https:'||base.origin!==stateUrl.origin||base.username||base.password||base.search||base.hash||
      stateUrl.pathname.replace(/\/+$/,'')!==base.pathname.replace(/\/+$/,'')+'/state')throw new Error('RAIZ OFICIAL DO FIREBASE NÃO CONFERIU.');
    const endpoint=base.origin+base.pathname.replace(/\/+$/,'')+'.json';
    const cap=96*1024*1024;
    for(let attempt=0;attempt<2;attempt++){
      assertReady();
      const response=await fetch(endpoint+'?format=export',{method:'GET',headers:{'X-Firebase-ETag':'true'},cache:'no-store',credentials:'omit',redirect:'error'});
      if(!response.ok)throw new Error('NÃO FOI POSSÍVEL CONFERIR A BASE OFICIAL (HTTP '+response.status+'). NENHUMA ALTERAÇÃO APLICADA.');
      const etag=response.headers.get('ETag');
      if(!etag||etag==='null_etag'||etag==='*'||etag.startsWith('W/'))throw new Error('VERSÃO OFICIAL DO FIREBASE INDISPONÍVEL. GRAVAÇÃO BLOQUEADA.');
      const raw=await response.text();
      if(new TextEncoder().encode(raw).byteLength>cap)throw new Error('BASE ACIMA DO LIMITE DE SEGURANÇA DESTA OPERAÇÃO. NENHUMA ALTERAÇÃO APLICADA.');
      const scope=JSON.parse(raw);
      if(!scope||typeof scope!=='object'||Array.isArray(scope)||!bankAllowsRemoval(scope.winnerBank,removed))throw new Error('BANCO DE GANHADORES INDISPONÍVEL OU RESULTADO JÁ VINCULADO. EXCLUSÃO BLOQUEADA.');
      const actualState=wrapped?scope.state?.state:scope.state;
      const original=actualState?.months?.[targetMonth];
      if(!original||typeof original!=='object'||Array.isArray(original))throw new Error('COMPETÊNCIA OFICIAL NÃO CONFERIU.');
      if(hasExportMetadata(original)||hasExportMetadata(scope.winnerBank))throw new Error('METADADOS ESPECIAIS NO REGISTRO. GRAVAÇÃO BLOQUEADA PARA PRESERVAÇÃO.');
      const next=applyMonth(cloneJSON(original));
      if(!next)return {committed:false};
      const allowed=new Set(['items','promos','manualProgramHistory','recordedActions']);
      for(const k of new Set([...Object.keys(original),...Object.keys(next)])){
        if(!allowed.has(k)&&!manualDataEqual(original[k],next[k]))throw new Error('ALTERAÇÃO FORA DO ESCOPO. GRAVAÇÃO BLOQUEADA.');
      }
      actualState.months[targetMonth]=next;
      const body=JSON.stringify(scope);
      if(new TextEncoder().encode(body).byteLength>cap)throw new Error('OPERAÇÃO ACIMA DO LIMITE DE SEGURANÇA.');
      assertReady();
      let result;
      try{
        result=await fetch(endpoint+'?print=silent',{method:'PUT',headers:{'Content-Type':'application/json','If-Match':etag},body,cache:'no-store',credentials:'omit',redirect:'error'});
      }catch(error){throw new Error('RESPOSTA DA GRAVAÇÃO NÃO RECEBIDA. CONFIRA O FIREBASE ANTES DE REPETIR; NÃO HOUVE RETENTATIVA AUTOMÁTICA.');}
      if(result.status===412){try{await result.body?.cancel();}catch(error){}continue;}
      if(!result.ok)throw new Error('FIREBASE NÃO CONFIRMOU A GRAVAÇÃO (HTTP '+result.status+'). CONFIRA ANTES DE REPETIR.');
      return {committed:true};
    }
    throw new Error('A BASE MUDOU DURANTE A GRAVAÇÃO. PROGRAMAÇÃO NÃO APLICADA. CONFIRA OS RESULTADOS E TENTE NOVAMENTE.');
  }

  let mode='grade',date=iso(),station='JP1017',draft=null,busy=false,pending=null;
  let prizeQuery='',pautaQuery='',merchanQuery='',manualTab='prizes';
  function countryDate(d){return d.split('-').reverse().join('/');}
  function officialSlots(dateKey,stationKey,stepMinutes=30){
    const set=new Set(),w=new Date(`${dateKey}T12:00:00`).getDay();
    (typeof programSchedules==='function'?programSchedules():[]).filter(p=>sameStation(p.station||'JP1017',stationKey)&&dayValuesFromRule(scheduleDays(p)).includes(w)).forEach(p=>{
      const first=Math.ceil(scheduleStartMinutes(p)/stepMinutes)*stepMinutes,stop=scheduleEndMinutes(p);
      for(let min=first;min<stop&&min<1440;min+=stepMinutes){set.add(`${String(Math.floor(min/60)).padStart(2,'0')}H${min%60===30?'30':''}`);}
      const start=scheduleStartMinutes(p);if(start%60===30)set.add(`${String(Math.floor(start/60)).padStart(2,'0')}H30`);
    });
    const m=state.months?.[dateKey.slice(0,7)];
    rows(m?.items).filter(i=>!jpIsGolden(i)&&i.date===dateKey&&itemStation(i)===stationKey&&liveItem(i)).forEach(i=>{if(programFromSchedule(dateKey,i.slot,stationKey))set.add(slot(i.slot));});
    return [...set].filter(s=>!!programFromSchedule(dateKey,s,stationKey)).sort((a,b)=>slotOrder(a)-slotOrder(b));
  }
  function promoPool(){
    const map=new Map(),currentMonth=date.slice(0,7);
    Object.entries(state.months||{}).forEach(([monthKey,m])=>rows(m?.promos).forEach(p=>{
      if(!p?.id)return;
      const old=map.get(p.id);
      if(!old || (monthKey===currentMonth&&old.monthKey!==currentMonth) ||
        (monthKey!==currentMonth&&old.monthKey!==currentMonth&&String(p.updatedAt||'')>String(old.p.updatedAt||'')))map.set(p.id,{p,monthKey});
    }));
    return [...map.values()].map(x=>x.p).filter(p=>{
      if(!p||p.opecArchived||p.opecForceEnded||p.opecPaused||p.opecPublicationStatus==='draft')return false;
      const status=String(p.status||'').toUpperCase();if(['CANCELADO','CANCELADA'].includes(status))return false;
      const kind=String(p.kind||p.promoKind||p.type||'').toLowerCase();if(!['pauta','promo','promoção','promocao','merchan','merchandising'].includes(kind))return false;
      if(!sameStation(p.station||'JP1017',station))return false;
      const start=p.startDate||p.drawDate||'',end=p.endDate||p.drawDate||start;
      return (!start||date>=start)&&(!end||date<=end);
    }).sort((a,b)=>String(a.name||a.title).localeCompare(String(b.name||b.title),'pt-BR'));
  }
  function prizeTitle(d){return String(d?.title||d?.prize||distributionLabel(d)||'SEM PRÊMIO').trim();}
  function annualRows(key){
    return typeof openContractQuotas==='function'&&!state.systemMeta?.closedMonths?.[key]?openContractQuotas(key):[];
  }
  function monthDistribution(d,monthKey=date.slice(0,7)){
    return rows(state.months?.[monthKey]?.distributions).find(x=>x.id===d?.id)||annualRows(monthKey).find(x=>x.id===d?.id)||null;
  }
  function prizes(){
    const monthKey=date.slice(0,7),candidate=new Map();
    Object.values(state.months||{}).forEach(m=>rows(m?.distributions).forEach(d=>{
      if(!d?.id)return;
      if(date<distStartDate(d)||date>distEndDate(d))return;
      if(!candidate.has(d.id)||d.snapshotMonth===monthKey)candidate.set(d.id,d);
    }));
    for(const d of annualRows(monthKey))if(date>=d.startDate&&date<=d.endDate)candidate.set(d.id,d);
    // AV58.1.36: ordens calculadas no stockRows (saldo e título cadastrado).
    return [...candidate.values()].map(d=>monthDistribution(d,monthKey)||d);
  }
  // Sem baixa fica fora de items, a fonte de estoque, resultados e recepção.
  function freeRecording(i){return !!i?.broadcastMode && i.radioDebit===false;}
  const scheduled=m=>[...rows(m?.items),...rows(m?.recordedActions).filter(freeRecording)];
  function refreshRecording(){
    const mode=el('jpRecMode').querySelector('input:checked').value,recorded=mode!=='normal',charge=el('jpRecDebit').value==='yes';
    el('jpRecExtra').hidden=!recorded;
    el('jpRecPerson').hidden=mode!=='recording';
    if(!pending)return;
    const amount=Number(el('jpManualQtyInput').value),left=pending.limit;
    el('jpRecBalance').textContent='Saldo de rádio  ·  '+pending.before+' → '+(charge?left-amount:left)+(charge?'  ·  Com baixa':'  ·  Sem baixa');
    el('jpRecBalance').classList.toggle('debit',charge);
    el('jpManualQtyInput').max=String(recorded&&!charge?Number.MAX_SAFE_INTEGER:left);
  }
  function setupRecording(d,item){
    const enabled=!goldenKey(pending.to)&&(!item||(!hasReuse(item)&&item.sourceType!=='promo-result'&&!hasOutcome(item)));
    pending.limit=balance(d)+(item&&!freeRecording(item)?qty(item.qty):0);
    pending.before=balance(d);
    const choice=enabled&&item?.broadcastMode||'normal';
    for(const radio of el('jpRecMode').querySelectorAll('input'))radio.checked=radio.value===choice;
    el('jpRecMode').disabled=!enabled;
    el('jpRecReason').hidden=enabled;
    el('jpRecReason').textContent=enabled?'':goldenKey(pending.to)?'Golden Break tem sorteio próprio.':'Este prêmio tem vínculo ou resultado que impede trocar a modalidade.';
    el('jpRecName').value=item?.characterName||'';
    el('jpRecDebit').value=item?.radioDebit?'yes':'no';
    pending.modeOnly=pastModeOnly(item);
    el('jpManualQtyInput').readOnly=pending.modeOnly;
    if(pending.modeOnly)el('jpManualQtyHint').textContent+=' · HORÁRIO PASSADO · ALTERE SOMENTE A MODALIDADE';
    el('jpManualQtyInput').value=item?.qty||1;
    el('jpManualQtyConfirm').textContent=item?'APLICAR':'ADICIONAR';
    refreshRecording();
  }
  function sourceDayItems(){return scheduled(state.months?.[date.slice(0,7)]).filter(i=>i.date===date&&itemStation(i)===station&&liveItem(i)).map(cloneJSON);}
  function manualSlots(p){return rows(p?.manualReadAssignments).filter(a=>a.date===date&&sameStation(a.station||p.station||'JP1017',station));}
  function pautaAlreadyRead(promoId,plannedSlot){
    const p=promoPool().find(p=>p.id===promoId);if(!p)return false;
    const hour=String(slot(plannedSlot)).match(/^\d{2}/)?.[0]||'';
    const match=log=>log?.date===date&&sameStation(log.station||p.station||'JP1017',station)&&String(slot(log.slot||log.scheduledHour||'')).startsWith(hour);
    return rows(p.readLog).some(match)||rows(p.missedLog).some(match);
  }

  function snapshot(){
    const originals=sourceDayItems();const originalsMap=new Map(originals.map(i=>[i.id,cloneJSON(i)]));
    const ps=promoPool();
    const pautas=ps.flatMap(p=>manualSlots(p).map(a=>({key:a.key||`${p.id}_${date}_${a.slot}_${station}`,promoId:p.id,slot:slot(a.slot),date,station,program:a.program||programFromSchedule(date,a.slot,station)})));
    return {date,station,items:originals,pautas,originalPautas:cloneJSON(pautas),originalsMap,promoBaseline:new Map(ps.map(p=>[p.id,JSON.stringify(p)])),originalItemJson:JSON.stringify(originals)};
  }
  function changeDate(v){
    if(!okDate(v))return;
    if(draft&&hasChanges()&&!confirm('EXISTEM ALTERAÇÕES NÃO SALVAS. DESCARTÁ-LAS?')){if(el('jpManualDate'))el('jpManualDate').value=date;return;}
    date=v;extraGolden.clear();draft=snapshot();paint();
  }
  function hasChanges(){if(!draft)return false;return JSON.stringify(draft.items)!==draft.originalItemJson||JSON.stringify(draft.pautas)!==JSON.stringify(draft.originalPautas);}
  function currentPrizes(){return draft?.items||[];}
  function used(d){
    const month=date.slice(0,7);
    let count=0;
    const seenOther=new Set();Object.values(state.months||{}).forEach((m)=>rows(m?.items).forEach(i=>{
      if(i?.distributionId===d.id&&String(i.date||'').slice(0,7)===month&&i.date!==date&&liveItem(i)&&!seenOther.has(i.id)){seenOther.add(i.id);count+=qty(i.qty);}
    }));
    draft.items.filter(i=>!freeRecording(i)&&i.distributionId===d.id&&liveItem(i)).forEach(i=>count+=qty(i.qty));
    return count;
  }
  // AV58.1.37: a Distribuição e a PROG MANUAL consomem a mesma regra.
  function officialReturnStatus(distId,monthData=state.months?.[date.slice(0,7)],itemsOverride=null){
    const distribution=rows(monthData?.distributions).find(d=>d.id===distId)||monthDistribution({id:distId});
    if(!distribution)return {radioQuota:0,credits:0,available:0,returnedAvailable:0,issues:[]};
    return JPReturnBalance.compute({month:monthData||{},distribution,monthKey:date.slice(0,7),today:iso(),itemsOverride});
  }
  function radioReturnCredits(distId,monthData=state.months?.[date.slice(0,7)]){
    return officialReturnStatus(distId,monthData).credits;
  }
  function totalAvailable(d){
    // Par/individual já estão representados na unidade operacional d.ar.
    const current=monthDistribution(d);
    return Math.max(0,qty(current?.ar??d.ar));
  }
  function balance(d){return totalAvailable(d)+radioReturnCredits(d.id)-used(d);}
  function validity(d){return `${countryDate(distStartDate(d))} — ${countryDate(distEndDate(d))}`;}
  function itemCards(s){
    const entries=draft.items.filter(i=>targetKey(i)===s).sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
    const pautas=goldenKey(s)?[]:draft.pautas.filter(p=>slot(p.slot)===s);
    return [...entries.map(i=>{
      const d=prizes().find(d=>d.id===i.distributionId),title=i.title||i.prize||distributionLabel(d)||'PRÊMIO';
      return `<div class="jpManualEntry ${i.broadcastMode?'jpRecCard':''} ${jpIsGolden(i)?'jpGoldenManualCard':''}" data-card="${clean(i.id)}" draggable="${!locked(i)}" data-drag-type="item" data-drag-id="${clean(i.id)}"><span class="icon">${jpIsGolden(i)?'ϟ':'♔'}</span><div><strong>${clean(title)}</strong><small>${i.broadcastMode?clean((i.broadcastMode==='recording'?'GRAVADA':'DIVULGAÇÃO')+' · '+(i.radioDebit?'COM':'SEM')+' BAIXA'+(i.characterName?' · PERSONAGEM FICTÍCIO: '+i.characterName:'')):(jpIsGolden(i)?'GOLDEN BREAK':'PRÊMIO')} · ${qty(i.qty)} ${qty(i.qty)===1?'UNIDADE':'UNIDADES'}${i.broadcastMode?'':' · '+clean(manualPrizeStatus(i))}</small></div><div class="jpManualEntryActions"><button type="button" data-edit-qty="${clean(i.id)}" ${canEditPrize(i)?'':'disabled'} aria-label="${pastModeOnly(i)?'Editar modalidade':'Editar quantidade e modalidade'}" title="${pastModeOnly(i)?'Editar modalidade':'Editar quantidade e modalidade'}" >✎ Editar</button><button type="button" data-remove-item="${clean(i.id)}" ${canRemove(i)?'':'disabled'} aria-label="REMOVER PRÊMIO">×</button></div></div>`;
    }),...pautas.map(p=>{
      const promo=promoPool().find(x=>x.id===p.promoId);return `<div class="jpManualEntry pauta" data-card="${clean(p.key)}" draggable="${!pautaAlreadyRead(p.promoId,p.slot)}" data-drag-type="assigned-pauta" data-drag-id="${clean(p.key)}"><span class="icon">♧</span><div><strong>${clean(promo?.name||promo?.title||'PAUTA')}</strong><small>${['merchan','merchandising'].includes(String(promo?.kind||'').toLowerCase())?'MERCHAN':'PAUTA PROMOCIONAL'} · LEITURA MANUAL</small></div><button type="button" data-remove-pauta="${clean(p.key)}" ${pautaAlreadyRead(p.promoId,p.slot)?'disabled':''} aria-label="REMOVER PAUTA">×</button></div>`;
    })].join('');
  }
  function renderPeriods(){
    const official=officialSlots(date,station);
    // Mantém visíveis os lançamentos anteriores mesmo se a grade oficial mudou.
    const archived=draft.items.filter(i=>!jpIsGolden(i)&&manualSlotIsPast('prize',i.date,i.slot)).map(targetKey);
    const allSlots=[...new Set([...official,...archived,...goldenTargets()])].sort((a,b)=>targetMinutes(a)-targetMinutes(b)||Number(goldenKey(a))-Number(goldenKey(b)));
    const periods=[['manha','MANHÃ','☀','00H ÀS 12H'],['tarde','TARDE','☼','12H ÀS 18H'],['noite','NOITE','☾','18H ÀS 24H']];
    if(!allSlots.length)return '<div class="jpManualEmpty">NÃO HÁ HORÁRIOS OFICIAIS CADASTRADOS PARA ESTA DATA E EMISSORA.</div>';
    return '<button type="button" class="jpManualBtn jpGoldenAdd" data-golden-add>ϟ ADICIONAR BREAK COMERCIAL</button>'+periods.map(([key,label,glyph,r])=>{
      const all=allSlots.filter(s=>periodKey(targetAnchor(s))===key);if(!all.length)return '';
      return '<section class="jpManualPeriod"><div class="jpManualPeriodName"><span class="periodGlyph">'+glyph+'</span><b>'+label+'</b><small>'+r+'</small></div><div class="jpManualSlots">'+all.map(s=>'<div class="jpManualSlot '+(goldenKey(s)?'jpGoldenManualSlot':'')+'" data-slot="'+clean(s)+'"><strong class="jpManualSlotTime">'+clean(goldenKey(s)?targetTitle(s):s.replace('H',':').replace(/:$/,'H00').replace(/:(\d+)/,'H$1'))+'</strong><div class="jpManualSlotBody">'+itemCards(s)+(!goldenKey(s)&&!official.includes(s)?'':'<div class="jpManualDrop"" data-target="'+clean(s)+'" title="SOLTE UM '+(goldenKey(s)?'PRÊMIO':'PRÊMIO OU PAUTA')+' AQUI" aria-label="ÁREA PARA SOLTAR ITEM EM '+clean(targetTitle(s))+'">+ &nbsp; '+(goldenKey(s)?'ϟ GOLDEN BREAK · ARRASTE UM PRÊMIO':'ARRASTE UM PRÊMIO OU PAUTA AQUI')+'</div>')+'</div></div>').join('')+'</div></section>';
    }).join('');
  }
  function stockRows(){
    // A seleção filtra a vigência. O alerta conta dias corridos a partir de hoje.
    const today=iso(),last=new Date(today+'T00:00:00Z');
    last.setUTCDate(last.getUTCDate()+7);
    const limit=last.toISOString().slice(0,10);
    const query=prizeQuery.toLocaleLowerCase('pt-BR');
    const entries=prizes().filter(d=>[prizeTitle(d),d.prize||''].some(name=>name.toLocaleLowerCase('pt-BR').includes(query))).map(d=>{
      const available=balance(d),hasQuota=!!monthDistribution(d),end=distEndDate(d);
      const group=!hasQuota||available<=0?3:end<today?2:end<=limit?0:1;
      return {d,available,hasQuota,end,group,name:d.masterPrizeId&&d.prize?d.prize:prizeTitle(d)};
    });
    entries.sort((a,b)=>a.group-b.group||a.end.localeCompare(b.end)||a.name.localeCompare(b.name,'pt-BR',{sensitivity:'base',numeric:true}));
    const monthLabel=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
    let previous='';
    return entries.map(({d,available,hasQuota,end,group,name})=>{
      const disabled=group===3;
      const label=disabled?'SEM SALDO DISPONÍVEL':group===0?'VENCE EM ATÉ 7 DIAS':group===2?'VIGÊNCIA ENCERRADA':'VENCE EM '+monthLabel.format(new Date(end+'T00:00:00Z')).toLocaleUpperCase('pt-BR');
      const header=label===previous?'':'<div class="jpExpiryGroup'+(group===0?' soon':'')+'"><strong>'+clean(label)+'</strong><span>SALDO</span></div>';
      previous=label;
      const hint=disabled?(hasQuota?'SEM SALDO DISPONÍVEL':'SEM COTA NO MÊS'):'ARRASTE OU CLIQUE PARA ESCOLHER HORÁRIO E MODALIDADE';
      return header+`<div class="jpManualStockRow jpPrizeLine ${disabled?'disabled':''}" draggable="${!disabled}" data-drag-type="prize" data-drag-id="${clean(d.id)}" role="button" aria-disabled="${disabled}" tabindex="${disabled?-1:0}" title="${hint}"><span class="dragDots" aria-hidden="true">⠿</span><div class="jpPrizeCopy"><strong>${clean(name)}</strong><small>${clean(validity(d))}</small></div><b class="jpPrizeQty" aria-label="Saldo ${available}">${available}</b></div>`;
    }).join('')||'<div class="jpManualEmpty">NENHUM PRÊMIO DISPONÍVEL NA VIGÊNCIA.</div>';
  }
  function isMerchanRecord(p){return ['merchan','merchandising'].includes(String(p.kind||p.promoKind||p.type||'').toLowerCase());}
  function pautaRows(group='pautas'){
    const isMerchanTab=group==='merchans',query=(isMerchanTab?merchanQuery:pautaQuery).toLowerCase();
    return promoPool().filter(p=>isMerchanRecord(p)===isMerchanTab&&String(p.name||p.title).toLowerCase().includes(query)).map(p=>{
      const count=draft.pautas.filter(a=>a.promoId===p.id).length;
      return `<div class="jpManualStockRow" draggable="true" data-drag-type="pauta" data-drag-id="${clean(p.id)}" role="button" tabindex="0" title="ARRASTE OU CLIQUE PARA ESCOLHER HORÁRIO E MODALIDADE"><span class="dragDots">⠿</span><div><strong>${clean(p.name||p.title||(isMerchanTab?'MERCHAN':'PAUTA'))}</strong><small>${clean(isMerchanTab?'MERCHAN · ':'PAUTA · ')}${clean(countryDate(p.startDate||date))} — ${clean(countryDate(p.endDate||date))}</small></div><div class="counts"><span>${count} NESTE DIA</span><b>${p.promoReadMethod==='manual'?'MANUAL':'REFORÇO'}</b></div></div>`;
    }).join('')||`<div class="jpManualEmpty">${isMerchanTab?'NENHUM MERCHAN':'NENHUMA PAUTA'} NA VIGÊNCIA / BUSCA.</div>`;
  }
  function renderSidebar(){
    const group=manualTab==='merchans'?'merchans':manualTab==='pautas'?'pautas':'prizes';
    const showPrizes=group==='prizes',showMerchans=group==='merchans';
    const pool=promoPool(),prizeCount=prizes().length,pautaCount=pool.filter(p=>!isMerchanRecord(p)).length,merchanCount=pool.filter(isMerchanRecord).length;
    const searchId=showPrizes?'jpPrizeSearch':showMerchans?'jpMerchanSearch':'jpPautaSearch';
    const searchValue=showPrizes?prizeQuery:showMerchans?merchanQuery:pautaQuery;
    const searchPlaceholder=showPrizes?'BUSCAR PRÊMIO...':showMerchans?'BUSCAR MERCHAN...':'BUSCAR PAUTA...';
    const stockId=showPrizes?'jpPrizeStock':showMerchans?'jpMerchanStock':'jpPautaStock';
    const content=showPrizes?stockRows():pautaRows(group);
    return `<aside class="jpManualPaper jpManualAvailablePane" aria-label="MATERIAIS DISPONÍVEIS"><div class="jpManualStockHead"><strong>ITENS DISPONÍVEIS</strong><button type="button" popovertarget="jpStockHelp" class="jpHelpBtn">? &nbsp; Ajuda</button></div><div class="jpManualTabs" role="tablist" aria-label="TIPO DE ITEM"><button type="button" class="${showPrizes?'active':''}" data-manual-tab="prizes" role="tab" aria-selected="${showPrizes?'true':'false'}">♔ PRÊMIOS (${prizeCount})</button><button type="button" class="${group==='pautas'?'active':''}" data-manual-tab="pautas" role="tab" aria-selected="${group==='pautas'?'true':'false'}">♧ PAUTAS (${pautaCount})</button><button type="button" class="${showMerchans?'active':''}" data-manual-tab="merchans" role="tab" aria-selected="${showMerchans?'true':'false'}">♧ MERCHAN (${merchanCount})</button></div><section class="jpManualStockGroup singleTab"><input class="jpManualSearch" id="${searchId}" placeholder="${searchPlaceholder}" value="${clean(searchValue)}" aria-label="${searchPlaceholder}"><div id="${stockId}" class="jpManualMaterialList">${content}</div></section><div popover id="jpStockHelp"><div><strong>Itens disponíveis</strong><button type="button" aria-label="Fechar ajuda" popovertarget="jpStockHelp" popovertargetaction="hide">×</button></div><p>Arraste um item para o horário oficial ou clique nele para escolher o horário. Escolha Ação gravada para informar um nome fictício e decidir se haverá baixa no saldo. Para mudar a modalidade, use Editar no horário programado.</p><p>Os saldos são uma prévia. Salve a programação para atualizar os outros painéis. Itens realizados não podem ser movidos ou removidos.</p><p>Para regularizar datas passadas, informe a justificativa e confira o saldo. O registro de ganhadores é feito no Estúdio.</p></div></aside>`;
  }
  function paint(){
    if(mode!=='manual'||!draft||!el('programManualMount'))return;
    const oldScroll=el('jpManualScheduleScroll')?.scrollTop||0;
    const oldList=document.querySelector('#programManualMount .jpManualMaterialList');const oldStockScroll=oldList?.scrollTop||0;
    const total= draft.items.length+draft.pautas.length,dirty=hasChanges();
    el('programManualMount').innerHTML=`<div class="jpManualShell"><section class="jpManualPaper jpManualProgramPane" aria-label="GRADE DE HORÁRIOS"><header class="jpManualTop"><div class="jpManualDate"><strong>${clean(countryDate(date))}</strong><span>${clean(dayName(date))}</span></div><div class="jpManualControls"><label class="visuallyHidden" for="jpManualStation">EMISSORA</label><select id="jpManualStation" aria-label="EMISSORA"><option value="JP1017" ${station==='JP1017'?'selected':''}>JOVEM PAN 101,7</option><option value="JPNEWS983" ${station==='JPNEWS983'?'selected':''}>JPNEWS 98,3</option></select><label class="visuallyHidden" for="jpManualDate">DATA</label><input id="jpManualDate" type="date" value="${date}"><button type="button" class="jpManualBtn" id="jpManualReset">DESCARTAR</button><button type="button" class="jpManualBtn primary" id="jpManualSave" ${(!dirty||busy)?'disabled':''}>${busy?'SALVANDO...':'SALVAR PROGRAMAÇÃO'}</button></div></header><div class="jpManualSummary"><span>PROGRAMAÇÃO MANUAL · ${clean(stationLabel(station))}${date<iso()?' · REGULARIZAÇÃO DE DATA PASSADA':''}</span><span><b>${total}</b> ITENS NESTE DIA ${dirty?' · ALTERAÇÕES NÃO SALVAS':''}</span></div><div id="jpManualScheduleScroll" class="jpManualScheduleScroll" role="region" tabindex="0" aria-label="ROLAGEM DOS HORÁRIOS DA PROGRAMAÇÃO">${renderPeriods()}</div></section>${renderSidebar()}</div>`;
    if(el('jpManualScheduleScroll'))el('jpManualScheduleScroll').scrollTop=oldScroll;
    if(oldList&&el(oldList.id))el(oldList.id).scrollTop=oldStockScroll;
  }
  function reject(msg){window.alert(msg);return false;}
  // AV58.1.35: inserções de pauta/merchan podem ser feitas durante a HORA ATUAL,
  // inclusive depois de seu minuto inicial (15H às 15h09, por exemplo).
  // HOTFIX 2026-11-12: prêmios NOVOS podem regularizar datas anteriores com auditoria.
  // Pautas, merchans, itens já gravados e resultados seguem protegidos.
  function manualSlotIsPast(type,targetDate,targetSlot,now=new Date()){
    const localDate=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    if(targetDate<localDate)return true;
    if(targetDate>localDate)return false;
    const order=slotOrder(targetSlot);
    if(!Number.isFinite(order))return true;
    if(type==='pauta'||type==='assigned-pauta')return Math.floor(order)<now.getHours();
    return Math.floor(order)<now.getHours();
  }
  function add(type,idValue,to){
    if(busy)return false;
    if(goldenKey(to)){
      if(!['prize','item'].includes(type)||!targetAllowed(to)||!goldenFuture(to))return reject('GOLDEN BREAK: USE UM PRÊMIO E UM BREAK VÁLIDO DA HORA ATUAL OU FUTURA.');
    }else if(!officialSlots(date,station,['pauta','assigned-pauta'].includes(type)?60:30).includes(to))return reject('ESSE HORÁRIO NÃO PERTENCE À GRADE OFICIAL PARA ESTE TIPO DE ITEM.');
    if(date<iso()&&type!=='prize')return reject('EM DATAS PASSADAS É PERMITIDA APENAS A INCLUSÃO DE NOVOS PRÊMIOS NA PROG MANUAL. PAUTAS, MERCHANS E REMANEJAMENTOS HISTÓRICOS CONTINUAM BLOQUEADOS.');
    if(!goldenKey(to)&&manualSlotIsPast(type,date,to)&&type!=='prize')return reject('NÃO É PERMITIDO INSERIR PAUTAS, MERCHANS OU REMANEJAMENTOS EM HORÁRIOS ANTERIORES. A REGULARIZAÇÃO RETROATIVA É EXCLUSIVA PARA NOVOS PRÊMIOS.');
    if(type==='prize'){
      const d=prizes().find(d=>d.id===idValue);if(!d||balance(d)<1||!monthDistribution(d))return reject('PRÊMIO SEM SALDO OU SEM COTA CONFIGURADA NESTE MÊS.');
      if(!canPlacePrize({distributionId:d.id,title:prizeTitle(d)},to))return reject('MÁXIMO DE DOIS PRÊMIOS DISTINTOS NO MESMO HORÁRIO.');
      pending={type,idValue,to,retroactive:!goldenKey(to)&&manualSlotIsPast(type,date,to)};showQtyDialog(d);return true;
    }
    if(type==='pauta'){
      const p=promoPool().find(p=>p.id===idValue);if(!p)return false;
      if(draft.pautas.some(a=>a.promoId===idValue&&slot(a.slot)===to))return reject('ESTA PAUTA JÁ ESTÁ NESTE HORÁRIO.');
      draft.pautas.push({key:`MAN_${idValue}_${date}_${to}_${station}`,promoId:idValue,date,slot:to,station,program:programFromSchedule(date,to,station)});
      paint();return true;
    }
    if(type==='item'){
      const item=draft.items.find(i=>i.id===idValue);if(!item||locked(item))return reject('ITEM REALIZADO OU BLOQUEADO NÃO PODE SER MOVIDO.');
      if(item.broadcastMode&&goldenKey(to))return reject('AÇÃO SEM SORTEIO NÃO PODE VIRAR GOLDEN BREAK.');
      if(!canPlacePrize(item,to,item.id))return reject('MÁXIMO DE DOIS PRÊMIOS DISTINTOS NO MESMO HORÁRIO.');
      item.slot=targetAnchor(to);item.program=targetProgram(to);if(goldenKey(to)){item.drawMode='golden-break';item.goldenBreakTime=targetTitle(to);}else{delete item.drawMode;delete item.goldenBreakTime;}item.updatedAt=new Date().toISOString();item.manualOverride=true;paint();return true;
    }
    if(type==='assigned-pauta'){
      const assignment=draft.pautas.find(p=>p.key===idValue);if(!assignment)return false; if(pautaAlreadyRead(assignment.promoId,assignment.slot))return reject('PAUTA JÁ LIDA OU JUSTIFICADA. ALTERAÇÃO BLOQUEADA PARA PRESERVAR O HISTÓRICO.');
      if(draft.pautas.some(a=>a.key!==idValue&&a.promoId===assignment.promoId&&slot(a.slot)===to))return reject('ESTA PAUTA JÁ ESTÁ NESTE HORÁRIO.');
      assignment.slot=to;assignment.key=`MAN_${assignment.promoId}_${date}_${to}_${station}`;assignment.program=programFromSchedule(date,to,station);paint();return true;
    }
    return false;
  }
  function showQtyDialog(d,item){
    const dlg=el('jpManualQtyDialog');if(!dlg)return;
    el('jpManualQtyTitle').textContent=`PROGRAMAR · ${distributionLabel(d)}`;
    el('jpManualQtyHint').textContent=`HORÁRIO ${goldenKey(pending.to)?'GOLDEN BREAK '+targetTitle(pending.to):pending.to} · SALDO ${balance(d)} ${distributionDeliveryUnit(d)==='pair'?'PARES':'UNIDADES'} NO CANAL RÁDIO`;
    el('jpManualQtyInput').max=String(balance(d));el('jpManualQtyInput').value='1';if(pending?.retroactive)el('jpManualQtyHint').textContent+=' · REGULARIZAÇÃO DE '+countryDate(date)+'. MOTIVO OBRIGATÓRIO. ESTE CADASTRO NÃO REGISTRA GANHADOR.';setupRecording(d,item);dlg.hidden=false;el('jpManualQtyInput').focus();
  }
  function closeQty(){el('jpManualQtyDialog').hidden=true;pending=null;}
  function confirmQty(){
    if(busy||!pending)return;
    const d=prizes().find(x=>x.id===pending.idValue),amount=Number(el('jpManualQtyInput').value),max=pending.limit;
    const editing=pending.editId?draft.items.find(i=>i.id===pending.editId):null;
    if(!d||(pending.editId&&!canEditPrize(editing)))return reject('REABRA A PROGRAMAÇÃO.');
    const mode=el('jpRecMode').disabled?'normal':el('jpRecMode').querySelector('input:checked').value;
    const charge=mode==='normal'||el('jpRecDebit').value==='yes';
    const meta=mode==='normal'?{}:{broadcastMode:mode,radioDebit:charge,characterName:mode==='recording'?el('jpRecName').value.trim():''};
    if(!Number.isSafeInteger(amount)||amount<1||(charge&&amount>max))return reject(`INFORME UMA QUANTIDADE ENTRE 1 E ${max}.`);
    if(goldenKey(pending.to)&&(!targetAllowed(pending.to)||!goldenFuture(pending.to)))return reject('GOLDEN BREAK: HORÁRIO NÃO ESTÁ MAIS DISPONÍVEL.');
    if(!d||!canPlacePrize({distributionId:d.id,title:prizeTitle(d)},pending.to,pending.editId))return reject(goldenKey(pending.to)?'GOLDEN BREAK JÁ OCUPADO.':'MÁXIMO DE DOIS PRÊMIOS DISTINTOS NO MESMO HORÁRIO.');
    let retroReason='';
    if(pending.retroactive){
      if(date>iso())return reject('REGULARIZAÇÃO RETROATIVA EXIGE DATA OU HORÁRIO JÁ PASSADO.');
      const answer=window.prompt('REGULARIZAÇÃO RETROATIVA — '+countryDate(date)+' · '+pending.to+'\n\nINFORME O MOTIVO DO CADASTRO POSTERIOR AO HORÁRIO ORIGINAL (OBRIGATÓRIO):','');
      if(answer===null)return;
      retroReason=String(answer).trim().slice(0,240);
      if(!retroReason)return reject('INFORME O MOTIVO DO LANÇAMENTO RETROATIVO.');
      if(!window.confirm('REGULARIZAR O PRÊMIO EM '+countryDate(date)+' ÀS '+pending.to+'?\n\nESTE LANÇAMENTO NÃO REALIZA SORTEIOS, NÃO ATRIBUI GANHADORES E NÃO ALTERA RESULTADOS EXISTENTES. DEPOIS DE SALVAR, CONFIRA O HISTÓRICO PELO FLUXO OFICIAL DO ESTÚDIO.'))return;
    }
    const stamp=new Date().toISOString();
    if(editing){
      if(pending.modeOnly!==pastModeOnly(editing))return reject('O HORÁRIO MUDOU. REABRA A PROGRAMAÇÃO.');
      delete editing.broadcastMode;delete editing.characterName;delete editing.radioDebit;
      Object.assign(editing,meta,{updatedAt:stamp});
      if(!pending.modeOnly)Object.assign(editing,{qty:amount,manualOverride:true});
      closeQty();paint();return;
    }
    draft.items.push({...meta,id:`BRMAN_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,9)}`,date,day:dayName(date),week:weekLabel(date),slot:targetAnchor(pending.to),station,program:targetProgram(pending.to),...(goldenKey(pending.to)?{drawMode:'golden-break',goldenBreakTime:targetTitle(pending.to)}:{}),distributionId:d.id,prize:d.prize||distributionLabel(d),title:d.title||distributionLabel(d),description:d.description||'',qty:amount,channel:'RÁDIO',status:'PENDENTE',sourceType:'manual',manualOverride:true,manualCreated:true,manualRetroactive:!!pending.retroactive,manualRetroactiveReason:retroReason,manualRetroactiveRegisteredAt:pending.retroactive?stamp:'',createdAt:stamp,updatedAt:stamp});
    closeQty();paint();
  }
  function onEvents(){
    const host=el('programManualMount');if(!host)return;
    host.addEventListener('change',e=>{
      if(busy){if(e.target.id==='jpManualDate')e.target.value=date;if(e.target.id==='jpManualStation')e.target.value=station;return;}
      if(e.target.id==='jpManualDate')changeDate(e.target.value);
      if(e.target.id==='jpManualStation'){
        if(hasChanges()&&!confirm('DESCARTAR ALTERAÇÕES NÃO SALVAS?')){e.target.value=station;return;}
        station=e.target.value;extraGolden.clear();draft=snapshot();paint();
      }
    });
    host.addEventListener('input',e=>{
      if(e.target.id==='jpPrizeSearch'){prizeQuery=e.target.value;el('jpPrizeStock').innerHTML=stockRows();}
      if(e.target.id==='jpPautaSearch'){pautaQuery=e.target.value;el('jpPautaStock').innerHTML=pautaRows('pautas');}
      if(e.target.id==='jpMerchanSearch'){merchanQuery=e.target.value;el('jpMerchanStock').innerHTML=pautaRows('merchans');}
    });
    // AV58.1.26: cards anunciados como botões devem responder também a Enter e Espaço.
    // Usa a mesma rota de clique já existente, sem gravar nem contornar validações.
    host.addEventListener('keydown',e=>{
      const row=e.target.closest('.jpManualStockRow[role="button"]');
      if(!row||e.target!==row||!['Enter',' '].includes(e.key))return;
      e.preventDefault();
      if(!row.classList.contains('disabled'))row.click();
    });
    host.addEventListener('dragstart',e=>{
      const source=e.target.closest('[data-drag-type]');if(!source||source.classList.contains('disabled')||source.draggable===false){e.preventDefault();return;}
      e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',JSON.stringify({type:source.dataset.dragType,id:source.dataset.dragId}));
    });
    host.addEventListener('dragover',e=>{const target=e.target.closest('[data-target]');if(!target)return;e.preventDefault();e.dataTransfer.dropEffect='move';target.classList.add('dragOver');});
    host.addEventListener('dragleave',e=>{const target=e.target.closest('[data-target]');if(target&&!target.contains(e.relatedTarget))target.classList.remove('dragOver');});
    host.addEventListener('drop',e=>{const target=e.target.closest('[data-target]');if(!target)return;e.preventDefault();target.classList.remove('dragOver');try{const data=JSON.parse(e.dataTransfer.getData('text/plain'));add(data.type,data.id,target.dataset.target);}catch(err){console.warn('ITEM INVÁLIDO PARA ARRASTE',err);}});
    host.addEventListener('click',e=>{
      if(busy)return;
      if(e.target.closest('#jpManualSave')){save();return;}
      if(e.target.closest('[data-golden-add]')){const value=prompt('HORÁRIO DO BREAK COMERCIAL (HH:MM):','15:20');if(value===null)return;const t=jpGoldenTime(jpGoldenMinutes(value)),key='GB:'+t;if(!t||!jpGoldenProgram(date,t,station)||!goldenFuture(key))return reject('INFORME UM HORÁRIO VÁLIDO NA GRADE ATUAL OU FUTURA.');extraGolden.add(key);paint();return;}
      const tabBtn=e.target.closest('[data-manual-tab]');if(tabBtn){manualTab=['prizes','pautas','merchans'].includes(tabBtn.dataset.manualTab)?tabBtn.dataset.manualTab:'prizes';paint();return;}
      if(e.target.closest('#jpManualReset')){if(!hasChanges()||confirm('DESCARTAR ALTERAÇÕES NÃO SALVAS?')){draft=snapshot();paint();}return;}
      const editQty=e.target.closest('[data-edit-qty]');
      if(editQty){
        const i=draft.items.find(i=>i.id===editQty.dataset.editQty);if(!canEditPrize(i))return;
        const d=prizes().find(d=>d.id===i.distributionId);if(!d)return reject('DISTRIBUIÇÃO DO PRÊMIO NÃO LOCALIZADA.');
        pending={type:'prize',idValue:d.id,to:targetKey(i),editId:i.id,retroactive:false};
        showQtyDialog(d,i);return;
      }
      const remove=e.target.closest('[data-remove-item]');if(remove){const item=draft.items.find(i=>i.id===remove.dataset.removeItem);if(item&&canRemove(item)&&confirm('REMOVER ESTA PROGRAMAÇÃO SEM RESULTADO? A EXCLUSÃO E A LIBERAÇÃO DE SALDO SERÃO VALIDADAS AO SALVAR.')){draft.items=draft.items.filter(i=>i.id!==item.id);paint();}return;}
      const removeP=e.target.closest('[data-remove-pauta]');if(removeP){const target=draft.pautas.find(p=>p.key===removeP.dataset.removePauta);if(!target||pautaAlreadyRead(target.promoId,target.slot))return reject('LEITURA REALIZADA: USE O HISTÓRICO PARA CONFERIR.');draft.pautas=draft.pautas.filter(p=>p.key!==removeP.dataset.removePauta);paint();return;}
      const src=e.target.closest('.jpManualStockRow');if(src){if(src.classList.contains('disabled'))return;const choices=src.dataset.dragType==='prize'?[...officialSlots(date,station),...goldenTargets()]:officialSlots(date,station),answer=prompt(`EM QUAL HORÁRIO PROGRAMAR?\n${choices.join(' · ')}\nUSE GB:15H20 PARA GOLDEN BREAK.`,choices[0]||'');if(answer!==null){const chosen=goldenKey(answer.toUpperCase())?'GB:'+jpGoldenTime(jpGoldenMinutes(answer.slice(3))):slot(answer);add(src.dataset.dragType,src.dataset.dragId,chosen);}return;}
    });
  }
  // HOTFIX 2026-11-03 / AV58.1.42: only edit the promotions whose assignments changed.
  // A promotion valid across month boundaries may be in the source month but
  // missing the destination month snapshot; never fabricate one from local cache.
  function changedManualPromoIds(before,after){
    const ids=new Set([...before,...after].map(a=>a.promoId).filter(Boolean));
    return [...ids].filter(id=>
      JSON.stringify(before.filter(a=>a.promoId===id))!==JSON.stringify(after.filter(a=>a.promoId===id)));
  }
  function promoReadLogsForDate(p,field){
    return rows(p?.[field]).filter(row=>String(row?.date||'')===date);
  }
  function manualPromoActiveOnDay(p){
    if(!p||!p.id||p.opecArchived||p.opecForceEnded||p.opecPaused||
       p.opecPublicationStatus==='draft'||['CANCELADO','CANCELADA'].includes(String(p.status||'').toUpperCase()))return false;
    if(!sameStation(p.station||'JP1017',station))return false;
    const start=p.startDate||p.drawDate||'',end=p.endDate||p.drawDate||start;
    return (!start||date>=start)&&(!end||date<=end);
  }
  function snapshotPromoForManualMonth(source,sourceMonth,monthKey){
    const next=cloneJSON(source),now=new Date().toISOString();
    next.originMonth=source.originMonth||sourceMonth;
    next.snapshotMonth=monthKey;
    next.monthlySnapshotVersion=2;
    next.monthlyRevision=1;
    next.snapshotCreatedAt=now;
    next.monthlyUpdatedAt=now;
    // Strictly limit operational state to the destination month; preserve
    // source-month logs and winners untouched in the source record.
    for(const field of ['manualReadAssignments','readLog','missedLog']){
      next[field]=rows(source[field]).filter(x=>String(x?.date||'').slice(0,7)===monthKey);
    }
    for(const field of ['readByHour','resultByHour','resultWinnersByHour']){
      const original=source[field]||{};
      next[field]=Object.fromEntries(Object.entries(original).filter(([k])=>String(k).slice(0,7)===monthKey));
    }
    if(Array.isArray(source.occurrences))next.occurrences=source.occurrences.filter(x=>!x?.date||String(x.date).slice(0,7)===monthKey).map(cloneJSON);
    for(const field of ['resultWinners','resultName','resultNames','resultAt','resultAtLabel','resultDate','resultSlot','winnerName','winnerNames','deliveredAt','deliveredAtLabel','readAt','readAtLabel']){
      delete next[field];
    }
    delete next.opecHistory;
    return next;
  }
  // Compare somente os registros editados, usando a mesma representação do painel.
  function manualItemView(i){
    if(!i)return i;
    return {...i,channel:normalizeChannel(i.channel),status:normalizeStatus(i.status)};
  }
  function alertCollision(baseItems,basePautas,remote,desiredPautas,itemsChanged=true,pautasChanged=true,changedIds){
    const oldItems=rows(remote?.items).concat(rows(remote?.recordedActions).filter(freeRecording));
    if(itemsChanged)for(const id of changedIds){
      const before=baseItems.find(i=>i.id===id),matches=oldItems.filter(i=>i.id===id);
      if(matches.length!==(before?1:0)||!manualDataEqual(manualItemView(matches[0]),before)||
         (before&&hasOutcome(matches[0])))
        return 'OUTRA SESSÃO ALTEROU O PRÊMIO EDITADO. RECARREGUE O RASCUNHO.';
    }
    if(!pautasChanged)return '';
    const touchedIds=changedManualPromoIds(basePautas,desiredPautas);
    for(const id of touchedIds){
      const p=rows(remote?.promos).find(p=>p.id===id),current=promoPool().find(p=>p.id===id);
      if(!p||!current)return 'PAUTA SEM REGISTRO VALIDADO NA COMPETÊNCIA '+date.slice(0,7)+'. NÃO FOI ALTERADA.';
      const wanted=basePautas.filter(a=>a.promoId===id),actual=rows(p.manualReadAssignments).filter(a=>a.date===date&&sameStation(a.station||p.station||'JP1017',station)).map(a=>({key:a.key||`${id}_${date}_${a.slot}_${station}`,promoId:id,slot:slot(a.slot),date,station,program:a.program||programFromSchedule(date,a.slot,station)}));
      if(JSON.stringify(actual)!==JSON.stringify(wanted))return 'OUTRA SESSÃO MODIFICOU AS PAUTAS DESSE DIA.';
      if(date<(p.startDate||date)||date>(p.endDate||date)||['CANCELADO','CANCELADA'].includes(String(p.status||'').toUpperCase())||p.opecArchived||p.opecForceEnded)return 'VIGÊNCIA OU STATUS DA PAUTA ALTERADOS EM OUTRA SESSÃO.';
      const baseline=JSON.parse(draft.promoBaseline.get(id)||'{}');
      if(JSON.stringify(promoReadLogsForDate(p,'readLog'))!==JSON.stringify(promoReadLogsForDate(baseline,'readLog'))||JSON.stringify(promoReadLogsForDate(p,'missedLog'))!==JSON.stringify(promoReadLogsForDate(baseline,'missedLog')))return 'AS LEITURAS DESTA DATA FORAM MODIFICADAS EM OUTRA SESSÃO. ATUALIZE ANTES DE SALVAR.';
    }
    return '';
  }
  async function save(){
    if(busy||!draft||!hasChanges())return;
    if(typeof firebaseStateRootRef!=='function'||!firebaseConnected||!firebaseServerLoaded||firebasePendingSave||!firebaseReady)return reject('O FIREBASE AINDA NÃO ESTÁ CONECTADO OU HÁ OUTRA GRAVAÇÃO EM ANDAMENTO. NADA FOI ALTERADO.');
    // HOTFIX: o botão SALVAR executa imediatamente, sem segundo alerta de confirmação.
    busy=true;paint();
    let failure='';
    try{
    const editDate=date,editStation=station,targetMonth=date.slice(0,7),baseItems=cloneJSON([...draft.originalsMap.values()]),basePautas=cloneJSON(draft.originalPautas),desiredItems=prepareCurrentPrizeEdits(baseItems,cloneJSON(draft.items)),desiredPautas=cloneJSON(draft.pautas);
    const assertReady=()=>{if(date!==editDate||station!==editStation||!firebaseConnected||!firebaseServerLoaded||firebasePendingSave||!firebaseReady)throw new Error('A SESSÃO OU A CONEXÃO MUDOU. GRAVAÇÃO BLOQUEADA.');};
    const itemsChanged=JSON.stringify(desiredItems)!==JSON.stringify(baseItems);
    const pautasChanged=JSON.stringify(desiredPautas)!==JSON.stringify(basePautas);
    const originalById=new Map(baseItems.map(i=>[i.id,i])),plannedById=new Map(desiredItems.map(i=>[i.id,i]));
    const removed=baseItems.filter(i=>!plannedById.has(i.id));
    const touchedPrizeIds=new Set(),changedIds=new Set();
    for(const id of new Set([...originalById.keys(),...plannedById.keys()])){
      const before=originalById.get(id),after=plannedById.get(id);
      if(manualDataEqual(before,after))continue;
      changedIds.add(id);
      if(before?.distributionId)touchedPrizeIds.add(before.distributionId);
      if(after?.distributionId)touchedPrizeIds.add(after.distributionId);
    }
      const root=firebaseStateRootRef();if(!root)throw new Error('RAIZ OFICIAL DO FIREBASE INDISPONÍVEL.');
      const monthRef=root.child('months').child(targetMonth);
      // Avoid aborting on a cold RTDB transaction cache at month rollover.
      const opening=annualRows(targetMonth).filter(d=>desiredItems.some(i=>changedIds.has(i.id)&&i.distributionId===d.id&&!originalById.has(i.id)));
      if(opening.length){
        if(removed.length)throw Error('Salve a remoção separadamente antes do primeiro horário do contrato.');
        const closed=(await root.child('systemMeta/closedMonths/'+targetMonth).get()).val();
        if(closed)throw Error('Mês fechado.');
        for(const d of opening){
          const master=(await root.child('prizeMasters/'+d.masterPrizeId).get()).val();
          const live=contractQuotaRow(master,targetMonth);
          if(!live||!manualDataEqual(live,d))throw Error('A cota mudou. Reabra a programação.');
        }
        assertReady();
      }
      const first=await monthRef.get();
      const remoteMonth=first.val()??(opening.length?{label:targetMonth}:null);
      if(!remoteMonth||typeof remoteMonth!=='object'||Array.isArray(remoteMonth)){
        throw new Error('MÊS '+targetMonth+' INEXISTENTE OU NÃO CARREGADO NO FIREBASE. NADA FOI ALTERADO.');
      }
      if(!remoteMonth.distributions&&!opening.length){
        throw new Error('MÊS '+targetMonth+' SEM DISTRIBUIÇÕES. CADASTRE PRÊMIOS ANTES DE SALVAR.');
      }
      // If a valid promo comes from a prior month but is absent today, obtain
      // an authenticated, read-only source snapshot before the transaction.
      const changedPromoIds=pautasChanged?changedManualPromoIds(basePautas,desiredPautas):[];
      const missingPromoIds=changedPromoIds.filter(id=>!rows(remoteMonth.promos).some(p=>p.id===id));
      const verifiedCrossMonth=new Map();
      for(const promoId of missingPromoIds){
        const sources=Object.entries(state.months||{}).flatMap(([sourceMonth,m])=>
          rows(m?.promos).filter(p=>p?.id===promoId&&sourceMonth!==targetMonth).map(p=>({sourceMonth,p})));
        const source=sources.sort((a,b)=>String(b.p?.updatedAt||'').localeCompare(String(a.p?.updatedAt||'')))[0];
        if(!source)throw new Error('PAUTA '+promoId+' SEM CADASTRO EM NENHUMA COMPETÊNCIA. NADA FOI GRAVADO.');
        const actualSource=await root.child('months').child(source.sourceMonth).child('promos').get();
        const trusted=rows(actualSource.val()).find(p=>p?.id===promoId);
        if(!trusted||!manualPromoActiveOnDay(trusted))throw new Error('PAUTA '+promoId+' NÃO ESTÁ MAIS VIGENTE OU FOI ALTERADA NA ORIGEM. ATUALIZE OS DADOS.');
        if(String(source.p.updatedAt||'')!==String(trusted.updatedAt||''))throw new Error('PAUTA '+promoId+' MUDOU EM OUTRA SESSÃO. ATUALIZE ANTES DE SALVAR.');
        if(trusted.distributionId&&!rows(remoteMonth.distributions).some(d=>d?.id===trusted.distributionId)){
          throw new Error('PAUTA '+promoId+' SEM DISTRIBUIÇÃO CORRESPONDENTE EM '+targetMonth+'. NÃO FOI INSERIDA.');
        }
        verifiedCrossMonth.set(promoId,snapshotPromoForManualMonth(trusted,source.sourceMonth,targetMonth));
      }
      const applyMonth=month=>{
        failure='';
        if(date!==editDate||station!==editStation){failure='A SESSÃO MUDOU. GRAVAÇÃO BLOQUEADA.';return;}
        if(opening.length&&month==null)month={label:targetMonth};
        if(!month||typeof month!=='object'||Array.isArray(month)){
          failure='COMPETÊNCIA '+targetMonth+' AINDA NÃO CADASTRADA NO FIREBASE. CADASTRE A DISTRIBUIÇÃO DO MÊS ANTES DE PROGRAMAR.';
          return;
        }
        if(opening.length){
          const list=rows(month.distributions).slice();
          for(const d of opening){
            if(state.systemMeta?.closedMonths?.[targetMonth]||!annualRows(targetMonth).some(x=>manualDataEqual(x,d))||
                list.some(x=>x.id===d.id||x.masterPrizeId===d.masterPrizeId)){
              failure='A cota já foi usada ou alterada. Atualize a programação.';return;
            }
            list.push(cloneJSON(d));
          }
          month={...month,distributions:list};
        }
        // FIX VIRADA DE MES: coleções vazias são omitidas no Realtime Database.
        // A ausência de "items" ou "distributions" não significa mês inexistente.
        // rows(undefined) representa [] sem inventar prêmios nem regravar coleções.
        // O loop de touchedPrizeIds segue exigindo distribuição real para cada prêmio.
        // Prepare missing snapshots solely for promotions being edited. This
        // staging is discarded if any later quota/conflict check aborts.
        if(verifiedCrossMonth.size){
          const already=rows(month.promos);
          for(const [promoId,copy] of verifiedCrossMonth){
            if(!already.some(p=>p.id===promoId))already.push(cloneJSON(copy));
          }
          month.promos=already;
        }
        failure=alertCollision(baseItems,basePautas,month,desiredPautas,itemsChanged,pautasChanged,changedIds);if(failure)return;
        const storedItems=scheduled(month),storedDist=rows(month.distributions),storedPromos=rows(month.promos);
        const currentPrizeSet=new Map(storedDist.map(d=>[d.id,d]));
        // Alterações de pauta/merchan não regravam nem revalidam prêmios já distribuídos.
        // Isso preserva programação automática e resultados existentes.
        const itemIds=new Set(baseItems.map(i=>i.id));
        const revised=itemsChanged?[
          ...storedItems.flatMap(i=>{
            if(!itemIds.has(i.id))return [i];
            const after=plannedById.get(i.id);
            if(!after)return [];
            return [manualDataEqual(originalById.get(i.id),after)?i:cloneJSON(after)];
          }),
          ...desiredItems.filter(i=>!itemIds.has(i.id)).map(cloneJSON)
        ]:storedItems;
        if(removed.some(i=>!canRemove(storedItems.find(o=>o.id===i.id)))){failure='RESULTADO OU VÍNCULO EXISTENTE: EXCLUSÃO BLOQUEADA.';return;}
        if(itemsChanged){
          const day=list=>list.map(manualItemView).filter(i=>i.date===date&&itemStation(i)===station&&liveItem(i));
          failure=validPrizeSlots(day(storedItems),day(revised));if(failure)return;
        }
        for(const id of touchedPrizeIds){
          const remote=currentPrizeSet.get(id);
          if(!remote){failure='PRÊMIO SEM SNAPSHOT NESTE MÊS. CONFIRA A DISTRIBUIÇÃO GERAL.';return;}
          if(date<distStartDate(remote)||date>distEndDate(remote)){failure=`VIGÊNCIA ALTERADA: ${distributionLabel(remote)}`;return;}
          const count=items=>items.filter(i=>!freeRecording(i)&&i.distributionId===id&&String(i.date||'').slice(0,7)===targetMonth&&liveItem(i)).reduce((sum,i)=>sum+qty(i.qty),0);
          const previous=count(storedItems),spent=count(revised);
          // Crédito de SOBRA precisa existir no snapshot REMOTO da competência,
          // não apenas na prévia local. A transação impede consumo duplo
          // e recusa uma sobra cancelada/retirada por outra estação.
          const authoritative=JPReturnBalance.compute({month,distribution:remote,monthKey:targetMonth,today:iso(),itemsOverride:storedItems.filter(i=>!freeRecording(i)),promosOverride:storedPromos});
          const limit=authoritative.radioQuota+authoritative.credits;
          // Carimba a origem de cada nova reprogramação que utiliza retorno.
          // O vínculo permite bloquear cancelamento posterior da devolução utilizada.
          if(itemsChanged&&spent>previous&&spent>authoritative.radioQuota){
            const previousLinks=new Set(storedItems.filter(i=>liveItem(i)).flatMap(i=>[
              ...rows(i.returnSourceIds).filter(x=>typeof x==='string'),...(i.returnedFrom?[i.returnedFrom]:[])
            ]));
            const freeOrigins=authoritative.returns.filter(r=>r.status==='sobra'&&!previousLinks.has(r.sourceId));
            // Registros de versões anteriores podem ter consumido retornos sem
            // vínculo. Reservamos conservadoramente essa quantidade antes das novas inclusões.
            const legacySpent=Math.max(0,previous-authoritative.radioQuota-previousLinks.size);
            freeOrigins.splice(0,legacySpent);
            let toLink=Math.min(Math.max(0,spent-Math.max(previous,authoritative.radioQuota)),freeOrigins.length);
            for(const item of revised){
              if(toLink<=0)break;
              if(freeRecording(item)||item.distributionId!==id||!liveItem(item)||item.sourceType==='promo-result')continue;
              const before=storedItems.find(old=>old.id===item.id);
              const added=Math.max(0,qty(item.qty)-(freeRecording(before)?0:qty(before?.qty)));
              const sources=freeOrigins.splice(0,Math.min(added,toLink)).map(r=>r.sourceId);
              if(!sources.length)continue;
              item.returnSourceIds=[...new Set([...rows(item.returnSourceIds),...sources])];
              if(qty(item.qty)===1&&sources.length===1)item.returnedFrom=sources[0];
              item.returnedReuse=true;
              toLink-=sources.length;
            }
            if(toLink>0){failure='NÃO FOI POSSÍVEL VINCULAR A ORIGEM DAS SOBRAS. ATUALIZE A PROGRAMAÇÃO.';return;}
          }
          // Não libera retorno ambíguo (modalidade divergente, vários ganhadores legados,
          // premiação fora da vigência ou sem origem física verificável).
          // Excesso anterior é sinalizado na lista de saldo, mas só bloqueia
          // alterações que AUMENTEM o excesso. Mover/reduzir continua permitido.
          if(spent>limit&&spent>previous){failure=`SALDO INSUFICIENTE: ${distributionLabel(remote)}. TOTAL PROGRAMADO ${spent} / COTA RÁDIO ${limit}`;return;}
        }
        const audit={id:`MP_${date}_${station}_${Date.now()}`,date,station,at:new Date().toISOString(),source:'PROG_MANUAL',before:baseItems.map(i=>({id:i.id,slot:i.slot,qty:i.qty,distributionId:i.distributionId,broadcastMode:i.broadcastMode||'normal',radioDebit:!freeRecording(i)})),after:desiredItems.map(i=>({id:i.id,slot:i.slot,qty:i.qty,distributionId:i.distributionId,broadcastMode:i.broadcastMode||'normal',radioDebit:!freeRecording(i)})),beforePautas:basePautas.map(a=>({id:a.promoId,slot:a.slot})),afterPautas:desiredPautas.map(a=>({id:a.promoId,slot:a.slot}))};
        const retroEntries=desiredItems.filter(i=>i.manualRetroactive&&!originalById.has(i.id));
        for(const before of baseItems){
          const after=plannedById.get(before.id);
          if(after && !jpIsGolden(before) && manualSlotIsPast('prize',before.date,before.slot) &&
             !manualDataEqual(before,after) && !onlyModeChanged(before,after)){
            failure='HORÁRIO PASSADO: SOMENTE A MODALIDADE DE PRÊMIOS SEM RESULTADO PODE SER ALTERADA.';return;
          }
        }
        if(date<iso()){
          const originalKept=baseItems.every(before=>{const after=plannedById.get(before.id);return after?(manualDataEqual(before,after)||onlyModeChanged(before,after)):canRemove(before);});
          const onlyNewRetro=desiredItems.filter(i=>!originalById.has(i.id)).every(i=>i.manualRetroactive&&i.manualCreated&&i.sourceType==='manual');
          if(!originalKept||!onlyNewRetro||pautasChanged){
            failure='DATA PASSADA: PERMITIDAS INCLUSÕES JUSTIFICADAS, EDIÇÃO DE MODALIDADE E EXCLUSÃO DE PRÊMIOS SEM RESULTADO.';return;
          }
        }
        if(retroEntries.length){
          if(date>iso()||retroEntries.some(i=>!i.manualRetroactiveReason?.trim()||!i.manualRetroactiveRegisteredAt||!i.manualCreated||i.sourceType!=='manual'||i.status!=='PENDENTE'||i.resultAt||i.winnerName||i.resultName||i.deliveredAt)){
            failure='REGULARIZAÇÃO RETROATIVA INVÁLIDA. REABRA A GRADE E CONFIRA OS REGISTROS.';return;
          }
          audit.source='PROG_MANUAL_REGULARIZACAO_RETROATIVA';
          audit.retroactiveEntries=retroEntries.map(i=>({id:i.id,date:i.date,slot:i.slot,distributionId:i.distributionId,qty:i.qty,reason:i.manualRetroactiveReason,registeredAt:i.manualRetroactiveRegisteredAt}));
        }
        if(removed.length){audit.removedItems=removed.map(cloneJSON);audit.removalReason='DESPROGRAMAÇÃO SEM RESULTADO · BANCO DE GANHADORES CONFERIDO';}
        month.manualProgramHistory=[...rows(month.manualProgramHistory),audit].slice(-300);
        if(itemsChanged){
          month.items=revised.filter(i=>!freeRecording(i));
          const recorded=revised.filter(freeRecording);
          if(recorded.length)month.recordedActions=recorded;else delete month.recordedActions;
        }
        const touched=new Set(changedPromoIds);
        if(pautasChanged)month.promos=storedPromos.map(p=>{
          if(!touched.has(p.id))return p;
          const other=rows(p.manualReadAssignments).filter(a=>a.date!==date||!sameStation(a.station||p.station||'JP1017',station));
          const mine=desiredPautas.filter(a=>a.promoId===p.id).map(a=>({key:a.key,date:a.date,station:a.station,slot:a.slot,program:a.program,source:'PROG_MANUAL'}));
          return {...p,manualReadAssignments:[...other,...mine],updatedAt:new Date().toISOString()};
        });
        return month;
      };
      // Exclusões/revisões em curso: CAS no ancestral comum, sem ultrapassar o limite do SDK.
      let tx;
      if(removed.length){
        if(typeof firebaseRef==='undefined'||!firebaseRef?.parent||typeof firebaseUsesWrappedState==='undefined')throw new Error('RAIZ COMUM DO FIREBASE INDISPONÍVEL. EXCLUSÃO NÃO REALIZADA.');
        tx=await commitManualWithBank(firebaseRef.parent,targetMonth,removed,applyMonth,firebaseUsesWrappedState===true,assertReady);
      }else tx=await monthRef.transaction(applyMonth,undefined,false);
      if(!tx?.committed)throw new Error(failure||'ALTERAÇÃO NÃO CONFIRMADA. O BANCO PERMANECE PRESERVADO.');
      // Verify server readback after transaction ACK: a success toast is not enough.
      const checked=await monthRef.get(),verifiedMonth=checked.val();
      if(!verifiedMonth||typeof verifiedMonth!=='object')throw new Error('SALVO, MAS SEM CONFERÊNCIA. VERIFIQUE ANTES DE REPETIR.');
      for(const d of opening){
        const matches=rows(verifiedMonth.distributions).filter(x=>x.masterPrizeId===d.masterPrizeId);
        if(matches.length!==1||matches[0].id!==d.id)throw Error('Cota não confirmada. Confira antes de repetir.');
      }
      const verifiedItems=scheduled(verifiedMonth);
      if(itemsChanged){
        const wantedIds=new Set(desiredItems.map(i=>i.id));
        for(const desired of desiredItems){
          if(!changedIds.has(desired.id))continue;
          const actual=verifiedItems.filter(i=>i?.id===desired.id);
          const keys=['date','slot','station','distributionId','qty','drawMode','goldenBreakTime','program','broadcastMode','characterName','radioDebit'];
          const statusOk=actual.length===1&&(normalizeStatus(actual[0].status)===normalizeStatus(desired.status)||(!hasOutcome(desired)&&hasOutcome(actual[0])));
          if(actual.length!==1||!statusOk||keys.some(k=>String(actual[0][k]??'')!==String(desired[k]??''))){
            throw new Error('GRAVAÇÃO NÃO CONFERIU PARA UM PRÊMIO. VERIFIQUE NO FIREBASE ANTES DE REPETIR.');
          }
        }
        for(const before of baseItems){
          if(!wantedIds.has(before.id)&&verifiedItems.some(i=>i?.id===before.id)){
            throw new Error('EXCLUSÃO NÃO CONFERIU NO FIREBASE. NÃO REPITA SEM CONFERIR.');
          }
        }
      }
      if(pautasChanged){
        for(const promoId of changedPromoIds){
          const promo=rows(verifiedMonth.promos).find(p=>p.id===promoId);
          const expected=desiredPautas.filter(a=>a.promoId===promoId).map(a=>({date:a.date,slot:slot(a.slot),station:a.station,key:a.key}));
          const saved=rows(promo?.manualReadAssignments).filter(a=>a.date===date&&sameStation(a.station||promo.station||'JP1017',station))
            .map(a=>({date:a.date,slot:slot(a.slot),station:a.station||promo?.station||'JP1017',key:a.key}));
          if(!promo||JSON.stringify(expected)!==JSON.stringify(saved))
            throw new Error('PAUTA '+promoId+' NÃO CONFERIU NO FIREBASE. VERIFIQUE ANTES DE REPETIR.');
        }
      }
      state.months[targetMonth]=typeof firebaseNormalizeMonthValue==='function'
        ?firebaseNormalizeMonthValue(targetMonth,verifiedMonth)
        :{...verifiedMonth,items:rows(verifiedMonth.items),promos:rows(verifiedMonth.promos),distributions:rows(verifiedMonth.distributions)};
      if(firebaseBaselineState?.months)firebaseBaselineState.months[targetMonth]=cloneJSON(state.months[targetMonth]);
      draft=snapshot();render();paint();
      if(typeof toast==='function')toast('PROGRAMAÇÃO SALVA E CONFERIDA NO FIREBASE.');
    }catch(err){
      console.error('PROG MANUAL · SAVE',err);
      const reason=String(failure||err?.message||err||'FALHA NÃO IDENTIFICADA');
      const access=String(err?.code||'').toUpperCase().includes('PERMISSION_DENIED')?' ACESSO NEGADO NO FIREBASE.':'';
      window.alert('PROGRAMAÇÃO NÃO CONFIRMADA.\n\nMOTIVO: '+reason+access+'\n\nNÃO ATUALIZE A PÁGINA; O RASCUNHO CONTINUA NA TELA. VERIFIQUE O REGISTRO ANTES DE REPETIR.');
    }
    finally{busy=false;paint();}
  }
  function enter(){
    const grade=el('programGradeContainer'),mount=el('programManualMount');if(!mount||!grade)return;
    const visible=mode==='manual';grade.hidden=visible;mount.hidden=!visible;
    document.querySelectorAll('[data-jp-prog-mode]').forEach(btn=>{const active=btn.dataset.jpProgMode===mode;btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',active?'true':'false');});
    if(visible){if(!draft||(!busy&&!hasChanges()))draft=snapshot();paint();}
  }
  document.addEventListener('click',e=>{const btn=e.target.closest('[data-jp-prog-mode]');if(!btn)return;const next=btn.dataset.jpProgMode;if(next===mode)return;mode=next;enter();});
  const initializeManual=()=>{onEvents();
    for(const id of ['jpRecMode','jpRecDebit','jpManualQtyInput'])el(id)?.addEventListener('input',refreshRecording);
    el('jpManualQtyCancel')?.addEventListener('click',closeQty);el('jpManualQtyConfirm')?.addEventListener('click',confirmQty);el('jpManualQtyInput')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();confirmQty();}});};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initializeManual,{once:true});else initializeManual();
  function openQuota(id){
    if(busy)return;
    const d=annualRows(state.currentMonth).find(row=>row.masterPrizeId===id);
    if(!d)return reject('Cota alterada. Confira o mês selecionado.');
    if(draft&&hasChanges()&&!confirm('Descartar alterações não salvas para abrir esta cota?'))return;
    date=iso()>=d.startDate&&iso()<=d.endDate?iso():d.startDate;
    extraGolden.clear();manualTab='prizes';prizeQuery='';mode='manual';draft=null;
    setView('programacao');
  }
  window.JPManual={openQuota,enter,refreshIfOpen(){if(mode==='manual'&&el('view-programacao')?.classList.contains('active')){if(draft&&!hasChanges())draft=snapshot();paint();}}, get mode(){return mode;},test:{officialSlots,qty,radioReturnCredits,prizeTitle,validPrizeSlots,targetKey}};
})();
