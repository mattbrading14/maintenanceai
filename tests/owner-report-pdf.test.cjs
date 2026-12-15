const test=require('node:test'),assert=require('node:assert/strict');
const PDF=require('../assets/owner-report-pdf.js');
function cell(text,span=1){return {text,span};}
function row(header,cells){return {header,cells:cells.map(x=>typeof x==='string'?cell(x):x)};}
const model={title:'Example Property',subtitle:'Maintenance Report · December 2026',metrics:[{label:'Work orders',value:'2'},{label:'Completed',value:'1'}],blocks:[
  {type:'heading',text:'Owner summary'},{type:'summary',text:'First line\nSecond line — café ✓'},
  {type:'heading',text:'Work order log'},{type:'table',rows:[row(true,['WO #','Issue','Unit','Vendor','Status','Cost','Status Notes']),row(false,['WO-A','Repair faucet','101','Example Vendor','Completed','$125','Status note: Done\nJob notes: Inspect drain']),row(false,['WO-B','Repair door','102','Example vendor','Pending','$50-$100','Long note '+Array.from({length:2200},(_,i)=>'word'+i).join(' ')+' ENDNOTE']),row(false,[cell('Active Bid Requests',7)]),row(false,[cell('BID-1 — Roof',2),'Roof','1/2 bids',cell('Open',2),''])]},
  {type:'total',text:'Completed total: $125'},{type:'total',text:'Estimated total: $50 - $100'},
  {type:'heading',text:'Preventive maintenance'},{type:'table',rows:[row(true,['Task','Last completed','Next due','Vendor']),row(false,['Example service','2026-11-01','2026-12-01','PM Vendor'])]},
  {type:'footer',text:'MaintenanceAI · Example Property\nExample contact'}
]};
test('renders real PDF bytes, all report sections and long notes on multiple pages without changing report data',async()=>{
  const before=JSON.stringify(model),drawn=[];
  const canvas={width:1224,height:1584,getContext(){return {font:'10px Arial',setTransform(){},fillRect(){},strokeRect(){},fillText(s){drawn.push(s);},measureText(s){const size=Number(this.font.match(/([\d.]+)px/)[1]);return {width:s.length*size*.53};}};},toDataURL(){return 'data:image/jpeg;base64,/9j/2Q==';}};
  const blob=PDF.render(model,()=>canvas);assert.equal(blob.type,'application/pdf');
  const pdf=Buffer.from(await blob.arrayBuffer()).toString('latin1');assert.ok(pdf.startsWith('%PDF-1.4'));assert.match(pdf,/\/Count [2-9][0-9]* /);assert.match(pdf,/startxref\n\d+\n%%EOF/);
  const content=drawn.join(' ');for(const value of ['Example Property','First line','Second line — café ✓','Repair faucet','Inspect drain','ENDNOTE','Active Bid Requests','BID-1 — Roof','Completed total: $125','Estimated total: $50 - $100','2026-11-01','2026-12-01','Example contact'])assert.ok(content.includes(value),value);
  assert.equal(JSON.stringify(model),before);assert.equal(canvas.width,1);
});
test('file name preserves report identity and uses safe PDF extension',()=>{assert.equal(PDF.filename('146 Main St, Los Altos','2026-12-01 to 2026-12-14'),'146 Main St- Los Altos Owner Report 2026-12-01 to 2026-12-14.pdf');});
module.exports={model};
