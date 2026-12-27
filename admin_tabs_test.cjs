// Run with Node; exercises the real inline admin script without external services.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];
function setup() {
  const nodes = new Map();
  const values = {method:'latest',limit:'10',costDays:'30',revenueDays:'30',revenueMode:'test',manageStatus:'all',manageQuery:'',capacity:'',memberMode:'test',memberStatus:'all',eventDays:'7',eventCategory:'all',eventLevel:'all'};
  for (const [,id] of html.matchAll(/\bid="([^"]+)"/g)) {
    nodes.set(id,{value:values[id]||'',hidden:false,disabled:false,textContent:'',innerHTML:'',dataset:{},attrs:{},setAttribute(k,v){this.attrs[k]=v},querySelectorAll(){return []}});
  }
  const document = {getElementById(id){assert.ok(nodes.has(id),id);return nodes.get(id)},querySelectorAll(){return []}};
  const queue = [];
  const ctx = vm.createContext({document, fetch:async(_,req)=>{
    const data = JSON.parse(req.body);
    const next = queue.shift();
    assert.ok(next, 'Unexpected API: '+data.op);
    assert.equal(data.op,next.op);
    if(next.check) next.check(data);
    return {json:async()=>await next.result};
  }});
  const run = cmd => vm.runInContext(cmd,ctx);
  run(script.slice(0,script.lastIndexOf('    selectWorkspace("live");')));
  run('selectWorkspace("live");updateAnalysisHeading();');
  const node = id=>document.getElementById(id);
  function visible(expected,nav) {
    assert.deepEqual(['analysisWorkspace','management','costDashboard','revenueDashboard','memberDashboard','eventDashboard','trafficDashboard'].filter(id=>!node(id).hidden),[expected]);
    assert.deepEqual(['live','demo','history','management','cost','revenue','members','events','traffic'].filter(id=>node('nav-'+id).attrs['aria-selected']==='true'),[nav]);
  }
  return {run,node,queue,visible};
}
test('independent views, return to previous dataset and explicit reload',async()=>{
  const {run,node,queue,visible} = setup();
  queue.push({op:'live',result:[]});
  await run('load("live")');
  run('info("Previous run complete");tab=0;');
  queue.push({op:'revenue_dashboard',result:{active:1,mrrPence:3999,arrPence:47988,paidPence:3999,plans:{},statuses:{},daily:{}}});
  await run('openRevenue()');
  visible('revenueDashboard','revenue');
  assert.match(node('revenueResults').innerHTML,/Active paying companies/);
  queue.push({op:'demo',result:[]});
  await run('openDataset("demo")');
  visible('analysisWorkspace','demo');
  assert.equal(node('historyFilters').hidden,true);
  assert.equal(node('reloadDataset').textContent,'Load 3 examples');
  await run('openDataset("live")');
  visible('analysisWorkspace','live');
  assert.equal(node('info').textContent,'Previous run complete');
  assert.equal(run('tab'),0);
  queue.push({op:'history',result:{rows:[],counts:{all:0,accepted:0,rejected:0},page:1,pages:1,total:0}});
  await run('openDataset("history")');
  visible('analysisWorkspace','history');
  assert.equal(node('historyFilters').hidden,false);
  assert.equal(node('analysisSettings').hidden,true);
  assert.equal(node('scope').hidden,true);
  assert.match(node('historyPagination').innerHTML,/Page 1 of 1/);
  assert.equal(node('go').hidden,true);
  queue.push({op:'opportunities',result:{rows:[],count:0}});
  await run('openManagement()');
  visible('management','management');
  assert.equal(queue.length,0);
});
test('pending analysis and stale revenue requests never change active view',async()=>{
  const {run,node,queue,visible}=setup();
  let finish;
  queue.push({op:'live',result:new Promise(r=>finish=r)});
  const pending=run('load("live")');
  assert.equal(node('nav-demo').disabled,true);
  assert.equal(node('nav-revenue').disabled,false);
  let oldRevenue;
  queue.push({op:'revenue_dashboard',result:new Promise(r=>oldRevenue=r)});
  const old=run('openRevenue()');
  const revenue={active:2,mrrPence:13998,arrPence:167976,paidPence:13998,plans:{},statuses:{},daily:{}};
  queue.push({op:'revenue_dashboard',result:revenue});
  await run('openRevenue()');
  const latest=node('revenueResults').innerHTML;
  oldRevenue({...revenue,active:99});
  await old;
  assert.equal(node('revenueResults').innerHTML,latest);
  visible('revenueDashboard','revenue');
  finish([]);
  await pending;
  visible('revenueDashboard','revenue');
  assert.equal(node('nav-demo').disabled,false);
  assert.equal(node('workspaceStatus').textContent,'Ready');
  run('openDataset("live")');
  visible('analysisWorkspace','live');
  assert.match(node('dataset').textContent,/Last 24 hours/);
});

test('history filters are sent with pagination and outcome, not AI settings',async()=>{
  const {run,node,queue,visible}=setup();
  const empty={rows:[],counts:{all:301,accepted:250,rejected:51},page:1,pages:13,total:301};
  queue.push({op:'history',result:empty,check:d=>assert.equal(d.outcome,'all')});
  await run('openDataset("history")');
  visible('analysisWorkspace','history');
  node('historyFrom').value='2026-01-01'; node('historyTo').value='2026-12-18';
  node('historySector').value='Cleaning and hygiene'; node('historyRegion').value='UKI';
  queue.push({op:'history',result:empty,check:d=>{
    assert.equal(d.from,'2026-01-01'); assert.equal(d.to,'2026-12-18');
    assert.equal(d.sector,'Cleaning and hygiene'); assert.equal(d.region,'UKI');
  }});
  await run('applyHistoryFilters()');
  queue.push({op:'history',result:{...empty,page:2},check:d=>{assert.equal(d.page,2); assert.equal(d.outcome,'accepted')}});
  await run('loadHistory(2,0)');
  assert.match(node('historyPagination').innerHTML,/Page 2 of 13/);
  assert.match(node('tabs').innerHTML,/Accepted · 250/);
  queue.push({op:'history',result:empty,check:d=>{assert.equal(d.from,'');assert.equal(d.region,'');assert.equal(d.sector,'')}});
  await run('clearHistoryFilters()');
  assert.equal(queue.length,0);
});

test('member and event panels remain isolated',async()=>{const {run,node,queue,visible}=setup();queue.push({op:'members',result:{rows:[],total:0,page:1,pages:1,mode:'test'}});await run('openMembers()');visible('memberDashboard','members');assert.match(node('memberResults').innerHTML,/No members/);queue.push({op:'system_events',result:{rows:[{at:'2026-12-18T12:00:00Z',category:'openai',level:'error',action:'analysis_failed',source:'admin'}],total:1}});await run('openEvents()');visible('eventDashboard','events');assert.match(node('eventResults').innerHTML,/analysis failed/);});

test('history summaries link to exact saved runs and detail reuses the full article',async()=>{
  const {run,node,queue,visible}=setup();
  const a={id:'notice-1',date:'2026-12-18T10:00:00Z',tender:{title:'Supply & install',description:'Full tender scope'},buyer:{name:'Council'},awards:[{suppliers:[{name:'Contractor'}]}]};
  const accepted={n:42,a,stage:'UK7',analysed_at:'2026-12-18T11:00:00Z',result:{reason:'Full acceptance reason',cards:[{offer:'Parts',sectors:['Cleaning and hygiene'],sale:{min_gbp:2000,max_gbp:6000,confidence:'low',band:'Small',period:'one_off'},rationale:'Full rationale',evidence:'Full evidence'}]},note:'Existing note'};
  const rejected={n:41,a:{...a,id:'notice-2'},stage:'UK6',result:{reason:'No external purchase',cards:[]}};
  queue.push({op:'history',result:{rows:[accepted,rejected],counts:{all:2,accepted:1,rejected:1},page:1,pages:1,total:2}});
  await run('openDataset("history")');
  assert.equal(node('items').dataset.layout,'history');
  const list=node('items').innerHTML;
  assert.match(list,/href="\/\?run=42" target="_blank" rel="noopener"/);
  assert.match(list,/href="\/\?run=41" target="_blank"/);
  assert.match(list,/data-status="accepted"/);
  assert.match(list,/data-status="rejected"/);
  assert.match(list,/£2,000 – £6,000/);
  assert.match(list,/No external purchase/);
  assert.doesNotMatch(list,/Raw API data|Full tender scope|Full rationale/);
  queue.push({op:'history_detail',check:d=>assert.equal(d.n,42),result:accepted});
  await run('loadHistoryDetail(42)');
  visible('analysisWorkspace','history');
  assert.equal(node('items').dataset.layout,'detail');
  assert.equal(node('historyFilters').hidden,true);
  assert.equal(node('historyBack').hidden,false);
  assert.match(node('items').innerHTML,/Raw API data/);
  assert.match(node('items').innerHTML,/Full tender scope/);
  assert.match(node('items').innerHTML,/Full rationale/);
  assert.match(node('items').innerHTML,/Existing note/);
  assert.match(node('items').innerHTML,/Save note/);
  queue.push({op:'history_detail',check:d=>assert.equal(d.n,42),result:accepted});
  await run('load("history")');
  assert.equal(queue.length,0);
});

test('website analytics tab uses dates and reports pricing visits',async()=>{
  const {run,node,queue,visible}=setup();
  const totals={visitors:2,sessions:3,pageViews:5,pricingVisitors:1,pricingSessions:2,pricingViews:3};
  node('trafficFrom').value='2026-12-01'; node('trafficTo').value='2026-12-27';
  queue.push({op:'traffic_dashboard',check:d=>{assert.equal(d.from,'2026-12-01');assert.equal(d.to,'2026-12-27');},result:{from:'2026-12-01',to:'2026-12-27',totals,daily:[{date:'2026-12-27',...totals}]}});
  await run('openTraffic()');
  visible('trafficDashboard','traffic');
  assert.match(node('trafficResults').innerHTML,/Pricing unique visitors/);
  assert.match(node('trafficResults').innerHTML,/2026-12-27/);
});
