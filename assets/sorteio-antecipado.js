// Apenas prêmios de rádio da grade, sem liberar as demais ações de consulta.
function futureDraw(item){
  return !!item && item.date>todayISO() && item.date===studioConsultationDate() &&
    !item.__virtual && item.sourceType!=='promo-result' && item.drawMode!=='golden-break' &&
    !!item.id && !!slotParts(item.slot) && isScheduledStudioPrize(item) &&
    !['CANCELADA','CANCELADO','ENTREGUE','RETIRADO','RETIRADA'].includes(upper(item.status)) &&
    !item.deliveredAt && !(item.winnerDeliveries||[]).length &&
    !state.systemMeta?.closedMonths?.[item.date.slice(0,7)];
}
function futureLabel(item){
  if(!futureDraw(item))return '';
  const done=existingWinnerNames(item).length>0;
  const label=done?'SORTEIO ANTECIPADO · CONFIRMADO':'PROGRAMAÇÃO FUTURA';
  return '<div role="status" style="font:800 14px/1.45 Inter,Arial,sans-serif;text-align:center;margin:10px auto 0;color:'+(done?'#087456':'#975300')+'">'+label+' · '+formatBR(item.date)+' · '+formatStudioTime(item.slot)+'</div>';
}
function drawSignature(i){
  return JSON.stringify([i.id,i.date,i.slot,i.station,i.channel,i.distributionId,i.title,i.prize,i.qty,i.stockUnits,i.drawMode,i.status,i.winnerOperationId,i.resultAt,existingWinnerNames(i),winnerCapacity(i),!!i.deliveredAt,i.winnerDeliveries||[]]);
}
let futureDraft='';
function bindFutureDraw(item){
  futureDraft=futureDraw(item)?drawSignature(item):'';
  if(futureDraft)$('winnerModalTitle').textContent=(existingWinnerNames(item).length?'Corrigir':'Antecipar')+' · '+formatBR(item.date)+' · '+formatStudioTime(item.slot);
}
function drawReady(){
  const item=currentItemRecord();
  if(!futureDraft && !studioConsultOtherDate())return true;
  if(futureDraft && futureDraw(item) && futureDraft===drawSignature(item))return true;
  alert('A programação mudou ou está em consulta. Reabra o prêmio para conferir o horário.');
  return false;
}
function drawPatch(item,now){
  if(!futureDraw(item))return {};
  const original=existingWinnerNames(item).length && item.resultAt || now.toISOString();
  return {advanceDraw:true,resultAt:original,resultAtLabel:new Date(original).toLocaleString('pt-BR'),...(existingWinnerNames(item).length?{winnerCorrectedAt:now.toISOString()}:{})};
}
