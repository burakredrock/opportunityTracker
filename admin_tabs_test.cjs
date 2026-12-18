// Run with Node; exercises the real inline admin script without external services.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];
function setup() {
  const nodes = new Map();
  const values = {method:'latest',limit:'10',costDays:'30',revenueDays:'30',revenueMode:'test',manageStatus:'all',manageQuery:'',capacity:''};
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
    return {json:async()=>await next.result};
  }});
  const run = cmd => vm.runInContext(cmd,ctx);
  run(script.slice(0,script.lastIndexOf('    selectWorkspace("live");')));
  run('selectWorkspace("live");updateAnalysisHeading();');
  const node = id=>document.getElementById(id);
  function visible(expected,nav) {
    assert.deepEqual(['analysisWorkspace','management','costDashboard','revenueDashboard'].filter(id=>!node(id).hidden),[expected]);
    assert.deepEqual(['live','demo','history','management','cost','revenue'].filter(id=>node('nav-'+id).attrs['aria-selected']==='true'),[nav]);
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
  assert.equal(node('compare').hidden,true);
  assert.equal(node('reloadDataset').textContent,'Load 3 examples');
  await run('openDataset("live")');
  visible('analysisWorkspace','live');
  assert.equal(node('info').textContent,'Previous run complete');
  assert.equal(run('tab'),0);
  queue.push({op:'history',result:[]});
  await run('openDataset("history")');
  visible('analysisWorkspace','history');
  assert.equal(node('compare').hidden,false);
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
