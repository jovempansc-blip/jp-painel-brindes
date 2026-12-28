(()=>{
 const clock=document.querySelector('#jpClock');
 const format=new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 const tick=()=>{clock.textContent=format.format(new Date())};
 tick();setInterval(tick,1000);
})();
