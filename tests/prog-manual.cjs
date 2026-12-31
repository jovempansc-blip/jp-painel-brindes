const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..');
const admin=fs.readFileSync(path.join(root,'index.html'),'utf8');
const js=fs.readFileSync(path.join(root,'assets/prog-manual.js'),'utf8');
const css=fs.readFileSync(path.join(root,'assets/prog-manual.css'),'utf8');
assert(admin.includes('data-jp-prog-mode="grade"')&&admin.includes('data-jp-prog-mode="manual"'));
assert(admin.includes('id="programManualMount"')&&admin.includes('id="programGradeContainer"'));
assert(admin.includes('src="assets/prog-manual.js?v=JP_MODO_PASSADO_3112"')); // Recurso atualizado deve vencer o cache
assert(admin.includes('href="assets/prog-manual.css?v=JP_MODO_PASSADO_3112"'));
assert(js.includes("const monthRef=root.child('months').child(targetMonth)")&&js.includes("monthRef.transaction(applyMonth,undefined,false)"));
assert(js.includes('const oldItems=rows(remote?.items)'),'Deve comparar gravações concorrentes');
assert(js.includes("if(!tx?.committed)throw"),'Não deve informar sucesso sem confirmação');
assert(js.includes("locked(item)"),'Registros confirmados não devem ser movidos');
assert(js.includes('totalAvailable(d)+radioReturnCredits(d.id)-used(d)')&&js.includes('JPReturnBalance.compute'),'A mesma regra oficial deve fornecer os créditos de sobra');
assert(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
function functionSource(text,name){const start=text.indexOf(`function ${name}(`);assert(start>=0,name);let pos=text.indexOf('{',start),depth=0,quote='',escape=false;for(let i=pos;i<text.length;i++){const c=text[i];if(quote){if(escape)escape=false;else if(c==='\\')escape=true;else if(c===quote)quote='';continue;}if(c==='\''||c==='"'||c==='`'){quote=c;continue;}if(c==='{')depth++;if(c==='}'&&--depth===0)return text.slice(start,i+1);}throw Error('malformed '+name);}
for(const file of ['painel_pauta_estudio_jovem_pan_GITHUB_API.html','painel_pauta_estudio_jovem_pan_news.html']){
 const html=fs.readFileSync(path.join(root,file),'utf8');
 const source=functionSource(html,'studioRequiredReadsForHour');
 const sandbox={STUDIO_STATION:file.includes('news')?'JPNEWS983':'JP1017',studioAV57Visible:()=>true,stationAllowed:()=>true,programFromSchedule:()=> 'ROCK N POP',upper:v=>String(v).toUpperCase(),studioAV57HourSlot:v=>String(v).match(/\d{2}/)?.[0]+'H',normalizeStationValue:v=>v,studioRequiredReadsAutomatic:()=>0};
 vm.createContext(sandbox);vm.runInContext(source,sandbox);
 const p={promoReadMethod:'manual',manualReadAssignments:[{date:'2026-10-16',station:sandbox.STUDIO_STATION,slot:'08H',program:'ROCK N POP'}]};
 assert.strictEqual(sandbox.studioRequiredReadsForHour(p,{date:'2026-10-16',slot:'08H',program:'ROCK N POP'}),1);
 assert.strictEqual(sandbox.studioRequiredReadsForHour(p,{date:'2026-10-16',slot:'09H',program:'ROCK N POP'}),0);
 assert(html.includes('studioMultiPrizeMarkup(rows,item)'),'Estúdio permite escolher diversos prêmios na hora');
}
console.log('PASS: UI/links locais, transação e modo manual nos dois estúdios (verificação isolada)');
// Regressão: o RTDB omite mapas/listas vazios e pode devolver as chaves em outra ordem.
const checks={norm:s=>s,normalizeStatus:s=>s||'PENDENTE',normalizeChannel:c=>c==='AR'?'RÁDIO':c,
  rows:v=>Object.values(v||{}),hasOutcome:i=>!!i.winnerName};
vm.createContext(checks);
for(const name of ['firebaseComparableTree','sameValue','firebaseRowEqual'])
  vm.runInContext(functionSource(admin,name),checks);
for(const name of ['manualCanonical','manualDataEqual','manualItemView','freeRecording','alertCollision'])
  vm.runInContext(functionSource(js,name),checks);
const item={id:'a',channel:'RÁDIO',slot:'15H',status:'PENDENTE'};
const legacy={slot:'15H',id:'a',channel:'AR'};
assert(checks.firebaseRowEqual({...item,history:[],style:{}},legacy,'months/2026-12/items'));
assert(!checks.firebaseRowEqual(item,{...legacy,qty:0},'months/2026-12/items'));
const conflict=items=>checks.alertCollision([item,{...item,id:'b'}],[],{items},[],true,false,new Set(['a']));
assert.strictEqual(conflict([legacy,{id:'b',winnerName:'TESTE'}]),'');
assert(conflict([{...legacy,winnerName:'TESTE'}]));
assert(conflict([{...legacy,slot:'16H'}]));
assert(conflict([legacy,legacy]));
assert(conflict([]));
console.log('PASS: equivalência RTDB, edições independentes e proteção contra conflitos.');
// Listas com lacunas não podem deslocar o destino da atualização multimês.
const patch={};
Object.assign(checks,{
  clone:v=>JSON.parse(JSON.stringify(v)),distributionConflictCanonical:v=>v,
  firebaseStateRootRef:()=>({child(path){return {
    once:async()=>({val:()=>remote[path]}),update:async value=>Object.assign(patch,value)
  }},update:async()=>{}}),
  refreshFirebaseBaselineAfterSave(){},window:{firebase:{database:{ServerValue:{TIMESTAMP:1}}}}
});
const row={id:'alvo',title:'ANTES'},other={id:'outro',title:'MANTER'};
const remote={'months/2026-12/distributions':[null,other,null,row],'months/2027-01/distributions':{5:row}};
const base={currentMonth:'2026-12',months:{'2026-12':{distributions:[other,row]},'2027-01':{distributions:[row]}}};
checks.firebaseBaselineState=base;
const saved=checks.clone(base);
for(const m of Object.values(saved.months))m.distributions.find(x=>x.id==='alvo').title='DEPOIS';
for(const name of ['firebaseList','recordIdentity','collectionPlan','diffNode','applyNodeDiff','applyCollectionPlanToRows','distributionConflictSame','validateDistinctPrizeMasters','persistGranularState']){
  vm.runInContext((name==='persistGranularState'?'async ':'')+functionSource(admin,name),checks);
}
checks.persistGranularState(saved).then(()=>{
  assert.deepStrictEqual(patch,{'2026-12/distributions/3/title':'DEPOIS','2027-01/distributions/5/title':'DEPOIS'});
  console.log('PASS: índices reais para campanha com lacunas em duas competências.');
}).catch(e=>{console.error(e);process.exitCode=1});

// Ordenação por vigência, inclusive na virada do ano.
{
  const data=[
    {title:'Oito',end:'2027-01-05',qty:4},
    {title:'Zero',end:'2026-12-28',qty:0},
    {title:'Sete',end:'2027-01-04',qty:2},
    {title:'Hoje',end:'2026-12-28',qty:1}
  ];
  const panel={iso:()=>'2026-12-28',prizes:()=>data,prizeQuery:'',prizeTitle:d=>d.title,
    balance:d=>d.qty,monthDistribution:d=>d,distEndDate:d=>d.end,validity:d=>d.end,clean:String};
  const html=vm.runInNewContext(functionSource(js,'stockRows')+';stockRows()',panel);
  assert.strictEqual(html.match(/VENCE EM ATÉ 7 DIAS/g)?.length,1);
  assert.match(html,/VENCE EM ATÉ 7 DIAS.*Hoje.*Sete.*JANEIRO DE 2027.*Oito.*SEM SALDO DISPONÍVEL.*draggable="false".*Zero/);
  assert(!html.includes('SOBRA +')&&!html.includes('PROG.'));
  console.log('PASS: vencimento em 0, 7 e 8 dias e prêmio esgotado.');
}

// A gravação avulsa usa a mesma grade, sem entrar no consumo de rádio.
{
  const free={id:'free',distributionId:'d',qty:2,broadcastMode:'recording',radioDebit:false};
  const charged={...free,id:'charged',radioDebit:true};
  const normal={id:'normal',distributionId:'d',qty:1};
  const context={draft:{items:[free,charged,normal]},date:'2026-12-28',state:{months:{}},liveItem:()=>true,qty:Number};
  vm.createContext(context);
  for(const key of ['freeRecording','used'])vm.runInContext(functionSource(js,key),context);
  assert.strictEqual(context.used({id:'d'}),3);
  charged.radioDebit=false;
  assert.strictEqual(context.used({id:'d'}),1);
  const saved={...item,...free};
  assert.strictEqual(checks.alertCollision([saved],[],{recordedActions:[saved]},[],true,false,new Set(['free'])),'');
  assert(checks.alertCollision([saved],[],{recordedActions:[{...saved,characterName:'Outro'}]},[],true,false,new Set(['free'])));
}
for(const value of ['normal','recording','spot']){
  assert(admin.includes('type="radio" name="jpMode" value="'+value+'"'));
}
assert(admin.includes('Ação gravada<small>Nome fictício</small>'));
assert(js.includes('Editar quantidade e modalidade'));
{
  const past={jpIsGolden:i=>!!i.golden,canRemove:i=>!i.resultAt&&!i.returnedReuse,manualSlotIsPast:()=>true,locked:()=>true};
  vm.createContext(past);
  for(const key of ['manualCanonical','manualDataEqual','pastModeOnly','canEditPrize','onlyModeChanged'])
    vm.runInContext(functionSource(js,key),past);
  const old={id:'p',date:'2026-12-27',slot:'12H',qty:1};
  const changed={...old,broadcastMode:'recording',radioDebit:false,characterName:'Teste'};
  assert(past.canEditPrize(old)&&past.onlyModeChanged(old,changed));
  for(const field of [{qty:2},{slot:'14H'},{date:'2026-12-29'},{winnerName:'Teste'}])
    assert(!past.onlyModeChanged(old,{...changed,...field}));
  for(const field of [{resultAt:'2026-12-27'},{returnedReuse:true},{golden:true}])
    assert(!past.canEditPrize({...old,...field}));
  console.log('PASS: edição de modalidade em horário passado, com proteção de resultado e quantidade');
}
