(function(){'use strict';
const PROJECT='jp-workspace-av60-hml',DB='https://jp-workspace-av60-hml-default-rtdb.firebaseio.com',UID='g7D94SmTtWYnCB3K7q9uB7SE8vB3';
const OPT={projectId:PROJECT,databaseURL:DB,authDomain:PROJECT+'.firebaseapp.com',storageBucket:PROJECT+'.firebasestorage.app',messagingSenderId:'722389223986',appId:'1:722389223986:web:60dd8bac4f4587f8574a2b'};
const $=id=>document.getElementById(id);
const loadScript=src=>new Promise((resolve,reject)=>{
 const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=()=>reject(Error('Arquivo indisponível: '+src));document.head.appendChild(el);
});
async function restoreSession(){
 if(!/^https?:$/.test(location.protocol))return false;
 const k=localStorage.getItem('av60_hml_public_key');
 if(!/^AIza[A-Za-z0-9_-]{30,}$/.test(k||''))return false;
 for(const lib of ['app','auth','database'])await loadScript('https://www.gstatic.com/firebasejs/12.15.0/firebase-'+lib+'-compat.js');
 const app=firebase.initializeApp({...OPT,apiKey:k});
 if(app.options.projectId!==PROJECT||app.options.databaseURL!==DB)return false;
 const auth=firebase.auth(app);
 const result=await new Promise((resolve,reject)=>{
  const stop=auth.onAuthStateChanged(user=>{stop();resolve({user})},reject)
 });
 if(!result.user||result.user.uid!==UID)return false;
 await firebase.database(app).ref('jp-painel-brindes/state').once('value');
 return app;
}
async function start(){
 const preview=window.parent!==window&&$('pautaPanel')&&location.search==='?leitura=1';
 let app=false,timer;
 try{
  if(!preview)app=await Promise.race([restoreSession(),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),6500)})]);
 }catch(error){console.warn('Sessão HML indisponível',error.code||'offline')}finally{clearTimeout(timer)}
 const badge=document.createElement('div');badge.id='jpSessionState';
 badge.style.cssText='text-align:center;display:block;padding:7px 10px;font:700 10px Arial;letter-spacing:.06em;background:#203450;color:white';
 badge.textContent=app?'AV.60 • HOMOLOGAÇÃO':'DEMONSTRAÇÃO • DADOS FICTÍCIOS • SEM GRAVAÇÃO';
 document.body.prepend(badge);
 if(app){
  window.JP_AV60_HML_CONFIG=Object.freeze({...app.options});
  firebase.auth(app).onAuthStateChanged(user=>{if(user?.uid!==UID)location.reload()});
 }else{
  await loadScript('assets/demonstracao.js');
 }
 const main=document.createElement('script');main.textContent=$('av60-original').textContent;document.body.appendChild(main);
 for(const deferred of document.querySelectorAll('[data-av60-src]'))await loadScript(deferred.dataset.av60Src);
 if($('view-premios')){
  await loadScript('assets/av60-atomic.js');
  await loadScript('assets/av60-prize-master.js');
  if(app)await loadScript('assets/av60-hml-fixtures.js');
 }
 document.dispatchEvent(new Event('DOMContentLoaded'));
 if(!app)window.jpDemoSeed();
 if(preview){
  badge.remove();
  document.body.inert=true;
  window.addEventListener('message',ev=>{
   if(ev.source!==parent||(location.protocol!=='file:'&&ev.origin!==location.origin)||ev.data?.preview!==true)return;
   const {title,description}=ev.data;
   if(typeof title!=='string'||typeof description!=='string')return;
   const m=monthData();
   for(const row of [...m.items,...m.distributions])Object.assign(row,{title,description,prize:title});
   render();
  });
  parent.postMessage('jp-studio-ready','*');
 }
 document.documentElement.dataset.jpMode=app?'hml':'demo';
}
function begin(){start().catch(error=>{console.error(error);const msg=document.createElement('p');msg.textContent='Falha ao abrir o painel. Confira se a pasta assets foi extraída junto com o HTML.';document.body.prepend(msg)})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',begin,{once:true});else begin();
})();
