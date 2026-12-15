const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const index=read('index.html'),ui=read('assets/operations-ui.js'),addon=read('api/private-app-with-turnovers.js');
const legacy=index.slice(index.indexOf('function exportReportPDF(){'),index.indexOf('// ── EXPORT / IMPORT'));
const dateRange=addon.match(/<script data-maintenanceai-owner-report-date-range>([\s\S]*?)<\/script>/)[1];
const patch=ui.slice(ui.indexOf('  function pmTable('),ui.indexOf('  window.generateReport='))+ui.slice(ui.indexOf('  const originalPDF='),ui.indexOf('  window.maiSyncStatus='));
test('owner export works with a blocked popup, preserves date-range notes, totals and PM dates without mutating records',()=>{
  const report={property:'Example property',month:'2026-12-01 to 2026-12-14',text:'Example owner summary',total:2,workOrders:[
    {id:'WO-A',issue_summary:'Sink repair',unit:'101',vendor:{name:'Example vendor'},status:'completed',estimatedCost:'$125',statusNotes:'Done',notes_for_vendor:'Inspect drain'},
    {id:'WO-B',issue_summary:'Door repair',unit:'102',vendor:{name:'Example vendor'},status:'pending',estimatedCost:'$50-$100'}],
    pmTasks:[{task:'Example PM',lastCompletedDate:'2026-11-01',next:'2026-12-01',vendor:'PM vendor'}],bidJobs:[]};
  const original=JSON.stringify(report),originalRows=report.workOrders;
  let popupCalls=0,markup='',notice='';
  const blocked=()=>{popupCalls++;return null;};
  const ctx={_lastReport:report,open:blocked,renderReport(){},showOwnerReportPrintView(html){markup=html;},notify(s){notice=s;},C:{displayDate:s=>s,month:()=>false},esc:s=>String(s??''),console,alert(){throw Error('Unexpected alert');}};
  ctx.window=ctx;vm.createContext(ctx);vm.runInContext(legacy+'\n'+dateRange+'\n'+patch,ctx);
  ctx.exportReportPDF();
  assert.equal(notice,'');assert.equal(popupCalls,0);assert.equal(ctx.open,blocked);assert.equal(report.workOrders,originalRows);assert.equal(JSON.stringify(report),original);
  for(const value of ['Example property','Example owner summary','WO-A','WO-B','Status note: Done','Job notes: Inspect drain','Completed total: $125','Estimated total: $50 - $100','Last completed','2026-11-01','2026-12-01','PM vendor'])assert.ok(markup.includes(value),value);
  ctx._lastReport=null;ctx.exportReportPDF();assert.equal(notice,'Generate a fresh report first.');assert.equal(popupCalls,0);
});
test('preview provides a genuine PDF download and file sharing without window.print',()=>{
  const view=ui.slice(ui.indexOf('  function showOwnerReportPrintView('),ui.indexOf('  const originalPDF='));
  assert.match(view,/body\.mai-owner-report-printing > :not\(#mai-owner-report-print\)/);
  assert.match(view,/@media screen and \(max-width:600px\)/);
  assert.match(view,/@media print/);
  assert.doesNotMatch(view,/window\.print\(/);
  assert.match(view,/pdf\.render\(report/);
  assert.match(view,/URL\.createObjectURL\(blob\)/);
  assert.match(view,/download\.href=url;download\.download=filename/);
  assert.match(view,/navigator\.share\(\{files:\[file\]/);
  assert.match(view,/back\.addEventListener\('click',closePreview\)/);
  assert.match(view,/document\.title=previousTitle/);
  assert.match(read('api/operations-app.js'),/operations-ui\.js\?v=20261214-direct/);
});
