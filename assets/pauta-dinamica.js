(()=>{
'use strict';
const paths={
 person:'<circle cx="9" cy="7" r="3.6"/><path d="M2.5 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M19 8v7m-3.5-3.5h7"/>',
 ok:'<path d="m5 12 4.5 4.5L19 7"/>',
 edit:'<path d="m4 16 12-12 4 4-12 12-5 1zM13 7l4 4"/>',
 back:'<path d="M4 9h11a6 6 0 0 1 0 12h-4M10 3l-6 6 6 6"/>',
 left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 history:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2"/>',
 ticket:'<path d="M3 5h18v5a2 2 0 1 0 0 4v5H3v-5a2 2 0 1 0 0-4zm12 1v2m0 3v2m0 3v2"/>',
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8"/>'
};
const icon=k=>'<svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[k]+'</svg>';
const node=(tag,cls,txt='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=txt;return el};
function tabs(group,item){
 if(group.length<2)return '';
 const nav=node('nav','jpHourTabs');nav.setAttribute('aria-label','Prêmios do horário');
 const labels=group.map(row=>{
  const full=(typeof jpMultiShortName==='function'?jpMultiShortName(row):itemTitle(row))||row.prize||'Prêmio';
  const brief=full.replace(/^PAR DE INGRESSOS\s*[-–—:·]?\s*/i,'').replace(/\s+\d{1,2}\/[A-ZÇ]{3}$/i,'').trim();
  const parts=brief.split(/\s*\/\s*(?=[A-Za-zÀ-ÿ])/);
  const short=parts.length===2 && parts[0].length>14 && parts[1].length>=5 ? parts[1] : brief;
  return {full,short:short||full};
 });
 for(const [index,row] of group.entries()){
  const btn=node('button','jpSlot'),clock=timeToHHMM(row.slot).replace(':','h');
  const count=existingWinnerNames(row).length,capacity=Math.max(1,Number(row.winnerCapacity||row.qty||1)||1);
  const done=count>=capacity;
  const status=row.broadcastMode?'Sem sorteio':done?'Confirmado':count?'Parcial '+count+' de '+capacity:'Pendente';
  const {full:label,short}=labels[index];
  const caption=labels.some((x,i)=>i!==index&&x.short===short)?label:short;
  btn.type='button';btn.dataset.slotMs=String(itemDateTime(row).getTime());btn.dataset.studioSelectPrize=row.id;btn.setAttribute('aria-pressed',String(row.id===item.id));
  btn.title=clock+' · '+label+' · '+status;btn.setAttribute('aria-label',btn.title);
  const mark=node('span',done?'jpChecked':'jpWaiting');
  if(done)mark.innerHTML=icon('ok');else if(count)mark.textContent=count+'/'+capacity;
  btn.append(node('b','',clock),node('span','jpSlotName',caption),row.broadcastMode?node('b','',row.broadcastMode==='recording'?'GRAVADA':'DIVULGAÇÃO'):mark);nav.append(btn);
 }
 return nav.outerHTML;
}
function install(item,promo){
 const panel=document.getElementById('pautaPanel'),find=q=>panel.querySelector(q);
 const head=find('.pautaHead'),context=find('.studioContextBar'),time=find('#studioTimeSelect'),date=find('#studioDateSelect'),program=find('.pautaProgram');
 if(!head||!time||!date||!context||!program)return;
 const golden=item.drawMode==='golden-break';
 const outside=studioConsultOtherDate();
 const dt=itemDateTime(item),now=new Date();
 const minutes=typeof studioPrizeWindowMinutes==='function'?studioPrizeWindowMinutes(item):(dt.getMinutes()===0?60:30);
 const isOther=!golden&&!item.__virtual&&!promo&&Number.isFinite(dt.getTime())&&(dt>now||dt.getTime()+minutes*60000<=now.getTime());
 const earlierSlot=!!studioSelectedPrizeId&&[...panel.querySelectorAll('.jpSlot')].some(el=>Number(el.dataset.slotMs)>dt.getTime()&&Number(el.dataset.slotMs)<=now.getTime());
 const consult=earlierSlot||manual||outside||isOther;
 const holder=node('div','jpWhen'+(consult?' consulting':''));
 time.replaceWith(holder);
 const meta=node('div','jpMeta');
 const caption=golden?'Golden Break':item.__virtual||promo?'Horário da pauta':'Horário do prêmio';
 meta.append(node('small','',caption),node('b','',outside?'Outro dia':consult?'Em consulta':golden?'Ação especial':'Horário atual'));
 if(consult){
  const back=node('button','jpReturn');
  back.type='button';back.innerHTML=icon('back')+'Voltar para agora';
  back.onclick=()=>{studioSelectedPrizeId='';if(golden&&typeof jpGoldenClose==='function')jpGoldenClose();returnStudioToNow()};
  meta.append(back);
 }
 holder.append(time,meta);
 const station=node('div','jpStation');
 station.append(node('span','',studioFullStationLabel()),date);program.append(station);
 for(const el of [...context.children]){
  if(el.matches('.manualConsult,.returnNowBtn')||el.tagName==='SPAN'&&!el.className)el.remove();
 }
 context.hidden=!context.childElementCount;
 head.classList.add('jpHead');
 for(const [id,key] of [['promoListBtn','ticket'],['merchanListBtn','mic'],['historyListBtn','history'],['prevItem','left'],['nextItem','right']]){
   const button=find('#'+id);if(!button)continue;
   (button.querySelector('.studioShortcutGlyph')||button).innerHTML=icon(key);
 }
 const winner=find('#markWinnerBtn');
 if(winner){
  const has=existingWinnerNames(item).length>0;
  winner.innerHTML=icon(has?'edit':'person');
  winner.title=has?'Corrigir ganhador':'Registrar ganhador';
  winner.setAttribute('aria-label',winner.title);
  winner.parentElement.classList.add('jpWinnerAction');
  if(has){
   const box=find('.winnerBox');
   if(box){box.classList.add('jpDone');winner.parentElement.prepend(box);}
  }
 }
}
window.JPStudioLayout={install,tabs};
})();
