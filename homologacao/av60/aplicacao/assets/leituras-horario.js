/* A seleção das leituras e a confirmação continuam no Studio. */
window.jpLeiturasHorario=(()=>{
 const svg=path=>'<svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>';
 const icons={
  note:svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/>'),
  mic:svg('<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 1 0 14 0M12 18v4M9 22h6"/>'),
  bell:svg('<path d="M6 9a6 6 0 1 1 12 0c0 5 3 6 3 8H3c0-2 3-3 3-8ZM10 21h4M12 1v2"/>'),
  ok:svg('<path d="M4 12l5 5L20 6"/>'),arrow:svg('<path d="m9 6 6 6-6 6"/>'),
  clock:svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')
 };
 function minuteFor(p,item,progress,hour){
  const program=upper(programFromSchedule(item.date,item.slot,STUDIO_STATION)||item.program||'');
  const matches=row=>(!row.program||upper(row.program)===program)&&(!row.station||['ALL',STUDIO_STATION].includes(normalizeStationValue(row.station)));
  const manual=studioRows(p.manualReadAssignments).filter(row=>row.date===item.date&&matches(row)).map(row=>row.slot);
  const configs=studioRows(p.opecPrograms).length?studioRows(p.opecPrograms):studioRows(p.programs);
  const slots=configs.length?configs.filter(matches).flatMap(row=>studioRows(row.hours||row.readHours)):studioRows(p.readHours);
  const minutes=values=>values.map(value=>String(value).trim().match(/^(\d{1,2})(?:[h:]?(\d\d)|h)?$/i))
    .filter(m=>m&&Number(m[1])===hour).map(m=>Number(m[2]||0)).filter(n=>n<60).sort((a,b)=>a-b);
  let list=minutes(manual);
  if(!list.length&&p.promoReadMethod!=='manual'&&studioAV57Mode(p)==='fixed')list=minutes(slots);
  // Uma hora cheia é uma janela de leitura. Nunca deduzir minutos de rodízios ou repetições.
  if(list.length!==progress.required)return 0;
  return list[progress.done+progress.missed]||0;
 }
 const stateBySide={};
 function render(kind,item){
  const right=kind==='merchan',root=document.getElementById(right?'studioSideMerchanRail':'studioSidePromoRail');
  if(!root)return;
  const {base,rows}=studioSideRailEntries(kind,item);
  const title=right?'Merchans':'Promoções e pautas';
  root.className='jpReads '+(right?'right':'left');
  root.setAttribute('aria-label',title);
  root.hidden=!rows.length;
  if(!rows.length){root.innerHTML='';return;}
  const now=new Date(),hour=Number(timeToHHMM(base.slot).slice(0,2));
  const key=base.date+'T'+pad(hour);
  const live=key===dateISO(now)+'T'+pad(now.getHours());
  const past=key<dateISO(now)+'T'+pad(now.getHours());
  let total=0,done=0,due=0;
  const entries=rows.map(({p,item})=>{
   const progress=studioAV57Progress(p,item);
   const {remaining,required,missed}=progress;
   total+=required;done+=progress.done;due+=remaining;
   const minute=right?minuteFor(p,item,progress,hour):0;
   const delta=minute-now.getMinutes();
   const name=studioSideRailName(p,kind);
   const label=right?(minute?pad(hour)+':'+pad(minute):'Merchan'):(upper(p.kind||p.promoKind||p.type||'')==='PAUTA'?'Pauta':'Promoção');
   let state='',status='',icon=right?'clock':'note',rank=1;
   if(!remaining){
    rank=missed?3:2;
    const time=readTimeLabel(readTimestampForHour(p,item)).replace('FEITA ','');
    state=missed?'missed':'read';icon=missed?'clock':'ok';
    status=missed?missed+' não realizada'+(missed>1?'s':''):(right?'Lido':'Lida')+(time?' às '+time:'');
   }else if(!live){
    status=past?'Sem confirmação':'Agendada';
   }else if(right){
    status=minute?(delta>0?'Em '+delta+' min':delta===0?'Ler agora':'Pendente'):'Ler neste horário';
    if(!minute||delta<=5){state='alert';icon='bell';rank=0;}
   }else status='Ler neste horário';
   const info=required>1?'<span class="jrDetail">'+progress.done+' de '+required+' realizadas'+(missed?' · '+missed+' sem leitura':'')+'</span>':'';
   return {rank,minute,html:`<button type="button" class="jrCard ${state}" data-promo-id="${esc(p.id)}" aria-pressed="${selectedPromoId===p.id}">
    <span class="jrMeta">${icons[icon]}<span>${esc(label)}</span><small>${esc(status)}</small></span>
    <span class="jrName"><strong>${esc(name)}</strong>${remaining?icons.arrow:''}</span>${info}</button>`};
  }).sort((a,b)=>a.rank-b.rank||a.minute-b.minute);
  if(stateBySide[kind]?.key!==key){studioSideRailState[kind]=true;stateBySide[kind]={key,scroll:0};}
  const open=studioSideRailState[kind],id='studioSideRailList-'+kind;
  const side=stateBySide[kind];
  root.innerHTML=`<button type="button" class="jrTitle" aria-expanded="${open}" aria-controls="${id}">
   ${right?icons.mic:icons.note}<span>${title}</span><b class="${right&&due&&live?'warn':''}" aria-label="${due} leituras pendentes">${due}</b></button>
   <div id="${id}" class="jrList" ${open?'':'hidden'}>${entries.map(e=>e.html).join('')}</div>
   <div class="jrFoot"><span>${pad(hour)}h – ${pad((hour+1)%24)}h</span><b>${done} de ${total} ${total===1?'concluída':'concluídas'}</b></div>
   <div class="jrTrack"><i style="width:${total?100*done/total:0}%"></i></div>`;
  const list=root.querySelector(".jrList");
  list.scrollTop=side.scroll;list.onscroll=()=>{side.scroll=list.scrollTop;};
  root.querySelector('.jrTitle').onclick=()=>studioToggleSideRail(kind);
  root.querySelectorAll('.jrCard').forEach(btn=>btn.onclick=e=>studioPautaItemClick(e,btn.dataset.promoId));
 }
 return render;
})();
