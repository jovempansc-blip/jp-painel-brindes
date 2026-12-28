(function(){
 const blocked=()=>Promise.reject(Error('Demonstração sem gravação.'));
 const db={ref(){return this},child(){return this},goOnline(){},goOffline(){},on(){},off(){},once(){return Promise.resolve({val:()=>null,exists:()=>false})},set:blocked,update:blocked,remove:blocked,transaction:blocked};
 const config=Object.freeze({projectId:'jp-demo-local'});
 const adapter={apps:[{options:config}],app:()=>({options:config}),database:()=>db};
 Object.defineProperty(window,'firebase',{value:adapter,configurable:false,writable:false});
 window.JP_AV60_HML_CONFIG=config;
 window.jpDemoSeed=()=>{
 const now=new Date(),fmt=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),d=fmt(now),month=d.slice(0,7),end=fmt(new Date(now.getFullYear(),now.getMonth()+1,0)),m={items:[],distributions:[],promos:[]};state={currentMonth:month,months:{[month]:m},programSchedules:[],schedules:[]};
 let titles=['Kit de verão','Camarote Floripa','Passeio de escuna','Cinema para dois','Verão no P12','Festival de música','Clube do livro','Espetáculo de teatro'];
 titles.forEach((prize,j)=>{let id='d'+j,station=j>=6?'JPNEWS983':'JP1017',program=j>=6?'Jornal da Tarde':'Hits da Pan',slot=['08H','09H','10H','12H','14H','16H','14H','15H'][j],description=j===6?'A Jovem Pan News vai sortear um kit com três livros de autores catarinenses. Para participar, envie a palavra LEITURA pelo WhatsApp da rádio. O resultado sai no fim desta edição.':'Quer curtir o verão em Jurerê? A Jovem Pan Floripa vai levar você e um acompanhante para o P12. Mande a palavra VERÃO no nosso WhatsApp e participe. O resultado sai ainda nesta hora!';
 m.distributions.push({id,title:prize,prize,description,monthKey:month,startDate:month+'-01',endDate:end,total:20+j*2,ar:10+j,rs:4,reservado:2,rua:4+j,unit:'unit',stockTotal:20+j*2});
 m.items.push({id:'i'+j,date:d,program,slot,prize,title:prize,station,description,channel:'RÁDIO',distributionId:id,qty:1,status:j<4?'REALIZADO':'PENDENTE',winnerName:j<4?'OUVINTE '+['ALFA','BETA','GAMA','DELTA'][j]:'',deliveredAt:j===1?d+'T13:00:00Z':''})});
 for(let station of ['JP1017','JPNEWS983']){let program=station==='JP1017'?'Hits da Pan':'Jornal da Tarde';state.programSchedules.push({station,name:program,program,id:station,startTime:'12:00',endTime:'18:00',days:[1,2,3,4,5]});for(let [i,name] of [station==='JP1017'?'Especial de verão':'Roteiro cultural','Agenda cultural','Festival de cinema'].entries())m.promos.push({id:station+i,name,title:name,client:name,kind:i?'merchan':'promo',station,program,readMode:'selected',readHours:['14H'],startDate:d,endDate:end,drawDate:end,text:'Confira a agenda cultural de Florianópolis na programação da Jovem Pan.',description:'Confira a agenda cultural de Florianópolis na programação da Jovem Pan.'})}
 
 if(document.getElementById('pautaPanel')&&now.getHours()!==14){
  const slot=String(now.getHours()).padStart(2,'0')+'H';
  m.items=m.items.filter(i=>i.slot!==slot);
  for(const i of m.items.filter(i=>i.slot==='14H'))i.slot=slot;
  for(const p of m.promos)p.readHours=[slot];
 }
 if(typeof currentMonth!=='undefined')currentMonth=month;
 if(document.getElementById('dateFilter'))document.getElementById('dateFilter').value=d;
 if(document.getElementById('view-premios')){
  winnerBankRecords=m.items.filter(i=>i.winnerName).map(i=>({id:i.id,program:i.program,station:i.station,name:i.winnerName,date:d,prize:i.prize}));
  firebaseBaselineState=clone(state);
 }
 render();
 function setStatus(){
  for(const id of ['mainHeaderUpdated','updated','saveState','syncBadge','syncStatusText']){
   const node=document.getElementById(id);
   if(node&&node.textContent!=='MODO LOCAL')node.textContent='MODO LOCAL';
  }
 }
 setStatus();
 for(const id of ['mainHeaderUpdated','updated','saveState','syncBadge','syncStatusText']){
  const node=document.getElementById(id);
  if(node)new MutationObserver(setStatus).observe(node,{childList:true,characterData:true,subtree:true});
 }

 };
})();
