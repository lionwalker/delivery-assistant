// Run locally with Node.js. Does not contact Falcon or Google.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({console,Date});vm.runInContext(fs.readFileSync(__dirname+'/Code.gs','utf8'),ctx);
const call=(name,...args)=>ctx[name](...args);const normal=x=>JSON.parse(JSON.stringify(x));
function summary(rows,total,route='1000002',date='2026-12-09'){return `<main><h1>Delivery ${date}</h1><p class="text-center lead">${route} Demo Route 2</p><table><thead><tr><th>Titles</th><th>Copies</th></tr></thead><tbody>${rows.map(([a,b])=>`<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody><tfoot><tr><td>TOTAL</td><td>${total}</td></tr></tfoot></table></main>`;}
let result=normal(call('parseSummary_',summary([['HS',16],['KEU',11],['HBL',1],['EP57',77]],105),'2026-12-09','1000002'));assert.equal(result.status,'RETRIEVED');assert.deepEqual(result.counts,{HS:16,KEU:11,HBL:1,KAUL:0,Bundle:0,SISA:0,VKO:0});
assert.equal(call('parseSummary_',summary([],0),'2026-12-09','1000002').status,'PENDING_PUBLICATION');
assert.throws(()=>call('parseSummary_',summary([['HS',16]],15),'2026-12-09','1000002'),/Total mismatch/);
assert.throws(()=>call('parseSummary_',summary([['HS',16]],16),'2026-12-10','1000002'),/Route\/date mismatch/);
assert.throws(()=>call('parseSummary_',summary([['HS',16]],16),'2026-12-09','1000001'),/Route\/date mismatch/);
assert.equal(call('parseSummary_',summary([['Bundle',2],['HS',1]],3),'2026-12-09','1000002').counts.Bundle,2);
assert.deepEqual(normal(call('period_','2027-01-01',true)),{start:'2026-12-16',end:'2026-12-31'});
assert.deepEqual(normal(call('period_','2027-01-16',true)),{start:'2027-01-01',end:'2027-01-15'});
assert.deepEqual(normal(call('period_','2028-02-28',false)),{start:'2028-02-16',end:'2028-02-29'});
assert.equal(call('shiftDate_','2026-12-31',1),'2027-01-01');
assert.equal(call('dailyMessage_','2026-12-09',['1000001','1000002']),'09/12/2026\n\n1000001\n1000002\n\nEnd');
if(process.argv[2]){result=normal(call('parseSummary_',fs.readFileSync(process.argv[2],'utf8'),'2026-12-09','1000002'));assert.equal(result.status,'RETRIEVED');assert.equal(result.counts.HS,16);assert.equal(result.counts.KEU,11);assert.equal(result.counts.HBL,1);console.log('Supplied HTML fixture passed.');}
assert.equal(call('parseSummary_',summary([['VKO',7],['HS',1]],8),'2026-12-09','1000002').counts.VKO,7);
console.log('All local parser, date, and message tests passed.');
// V2.1 default delivery date and separate completion cutoff.
for(const [stamp,expected] of [['2026-12-09 00:00','2026-12-09'],['2026-12-09 12:59','2026-12-09'],['2026-12-09 13:00','2026-12-10'],['2026-12-09 23:59','2026-12-10'],['2026-12-10 00:00','2026-12-10'],['2026-12-31 13:00','2027-01-01'],['2028-02-28 13:00','2028-02-29']])assert.equal(call('deliveryDateAt_',stamp,13),expected);
assert.equal(call('deliveryDateAt_','2026-12-09 13:00',18),'2026-12-09');
assert.equal(call('deliveryDateAt_','2026-12-09 18:00',18),'2026-12-10');
const html=fs.readFileSync(__dirname+'/Index.html','utf8');
const uiCtx=vm.createContext({Date,Intl});
vm.runInContext(html.match(/const shift=\(d,n\)=>\{[^}]+\};/)[0]+'\n'+html.match(/function localDashboardDate\([\s\S]*?\n\}/)[0],uiCtx);
for(const [utc,expected] of [['2026-12-09T10:59:00Z','2026-12-09'],['2026-12-09T11:00:00Z','2026-12-10'],['2026-07-09T09:59:00Z','2026-07-09'],['2026-07-09T10:00:00Z','2026-07-10'],['2026-12-31T11:00:00Z','2027-01-01'],['2026-12-09T22:00:00Z','2026-12-10']])assert.equal(uiCtx.localDashboardDate(new Date(utc)),expected);
console.log('V2.1 rollover: 13:00, winter/summer Finnish time, midnight, year boundary and completion cutoff passed.');
// Billing migration and price snapshots: mock only the sheet adapter.
ctx.priceMap_=()=>({'1000001':{legacy:15,price:25},'1000002':{legacy:13,price:27}});
ctx.cutoff_=()=> '2027-01-03';ctx.local_=()=> '2027-01-16';
ctx.rows_=(b,n)=>n==='App Completed'?[['2027-01-03','[{"id":"1000001","price":17}]','',false]]:[];
const fakeBook={getSheetByName:()=>({getLastRow:()=>4,getRange:()=>({getValues:()=>[['2027-01-02','1000001'],['2027-01-03','1000001'],['2026-01-02','1000002']]})})};
result=normal(call('billing_',fakeBook,'2027-01-16',true));assert.equal(result.total,32);assert.equal(result.count,2);assert.equal(result.warnings.length,0);assert.match(result.message,/January 2027/);assert.match(result.message,/1000001: 2 times/);
console.log('Mock billing: cutover, duplicate overlap, year filter, and frozen price passed.');
// V2 one-action finalization, price snapshot and revision guards (mocked storage).
let saved=null;ctx.activeDate_=()=> '2027-01-03';ctx.latestFinalizableDate_=()=> '2027-01-03';ctx.assignment_=()=>({current:['1000001','1000002'],revision:4});ctx.completed_=()=>saved;ctx.view_=()=>saved;ctx.upsert_=(b,n,values)=>{assert.equal(n,'App Completed');saved={items:JSON.parse(values[1])};};
assert.throws(()=>call('finalize_',{}, {date:'2027-01-03',revision:3}),/Assignments changed/);
assert.throws(()=>call('finalize_',{}, {date:'2027-01-04',revision:4}),/future shift/);
result=normal(call('finalize_',{}, {date:'2027-01-03',revision:4}));assert.deepEqual(result.items,[{id:'1000001',price:25},{id:'1000002',price:27}]);
ctx.priceMap_=()=>({'1000001':{legacy:15,price:50},'1000002':{legacy:13,price:60}});assert.equal(call('finalize_',{}, {date:'2027-01-03',revision:4}).items[0].price,25);
saved=null;assert.throws(()=>call('finalize_',{}, {date:'2027-01-03',revision:4,allowPartial:true,done:[]}),/valid delivered/);
result=normal(call('finalize_',{}, {date:'2027-01-03',revision:4,allowPartial:true,done:['1000002']}));assert.deepEqual(result.items,[{id:'1000002',price:60}]);
saved=null;const dates=normal(call('schedule_',{},'2027-01-03'));assert.equal(dates[0].date,'2026-12-28');assert.equal(dates[6].date,'2027-01-03');
// Selected, nonconsecutive dates. Mock sheet writes and existing progress.
ctx.progress_=()=>({done:[]});ctx.assignment_=()=>({current:[],original:[],revision:0});let writes=[];ctx.upsert_=(b,n,values)=>{assert.equal(n,'App Assignments');writes.push(values);};
call('saveAssignments_',{}, {date:'2027-01-03',dates:['2027-01-03','2027-01-05'],routes:['1000001']});assert.deepEqual(writes.map(r=>r[0]),['2027-01-03','2027-01-05']);
console.log('V2 mock tests: finalize all/partial, stale revision, frozen prices, week rollover, selected dates passed.');
