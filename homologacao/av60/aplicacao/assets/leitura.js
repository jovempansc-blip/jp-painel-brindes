(()=>{
 'use strict';
 const clock=document.querySelector('#jpClock');
 if(clock){
  const format=new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const dial=document.createElement('span'),hm=document.createElement('span'),sec=document.createElement('span');
  dial.className='jpDial';hm.className='jpMinutes';sec.className='jpSeconds';
  dial.setAttribute('aria-hidden','true');
  clock.append(dial,hm,sec);
  function tick(){
   const now=new Date(),time=format.format(now);
   if(hm.textContent!==time.slice(0,5))hm.textContent=time.slice(0,5);
   sec.textContent=time.slice(-2);
   clock.dateTime=time;clock.setAttribute('aria-label',time);
   dial.style.setProperty('--angle',(now.getSeconds()*6)+'deg');
  }
  tick();setInterval(tick,1000);
 }
 const panel=document.getElementById('pautaPanel');
 if(!panel)return;
 const selector='.pautaBody > .titleBox > .title';
 // A régua não participa do layout da pauta nem da observação de mudanças.
 const measure=document.createElement('span');
 measure.setAttribute('aria-hidden','true');
 measure.style.cssText='all:initial;position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;white-space:nowrap;width:max-content;line-height:1;z-index:-1';
 document.body.appendChild(measure);
 let host=null,lastKey='',lastSize=0;
 function fit(){
  const title=panel.querySelector(selector),next=title?.parentElement;
  if(next!==host){observer?.disconnect();host=next;if(host)observer?.observe(host);}
  if(!title)return;
  const style=getComputedStyle(title),text=title.textContent.replace(/\s+/g,' ').trim();
  const room=title.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-3;
  if(!text||room<=0)return;
  const description=panel.querySelector('.pautaBody > .descBox > .desc');
  const bodySize=description?parseFloat(getComputedStyle(description).fontSize):20;
  const base=Math.min(64,Math.max(32,bodySize*1.55,parseFloat(title.style.fontSize)||34));
  const key=[text,room,base,style.fontFamily,style.fontWeight,style.fontStyle,style.textTransform].join('|');
  if(key!==lastKey){
   Object.assign(measure.style,{fontFamily:style.fontFamily,fontWeight:style.fontWeight,fontStyle:style.fontStyle,textTransform:style.textTransform,letterSpacing:'-.03em'});
   measure.textContent=text;
   let lo=1,hi=base;
   for(let i=0;i<10;i++){
    const mid=(hi+lo)/2;
    measure.style.fontSize=mid+'px';
    if(measure.getBoundingClientRect().width<=room*.96)lo=mid;else hi=mid;
   }
   lastKey=key;lastSize=Math.floor(lo*10)/10;
  }
  const value=lastSize+'px';
  if(host.style.getPropertyValue('--jp-fit')!==value)host.style.setProperty('--jp-fit',value);
 }
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(fit):null;
 new MutationObserver(changes=>{
  if(changes.some(r=>r.target===panel||r.target===host||r.target.parentElement===host||r.target.parentElement?.matches(selector)||r.target.matches?.(selector)||[...r.addedNodes].some(n=>n.querySelector?.(selector))))fit();
 }).observe(panel,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['class','style']});
 const reload=()=>{lastKey='';fit();};
 document.fonts?.ready.then(reload);
 document.fonts?.addEventListener?.('loadingdone',reload);
 window.addEventListener('resize',fit,{passive:true});
 fit();
})();
