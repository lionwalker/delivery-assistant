// Delivery Assistant V2.2 — private standalone Apps Script project.
const TZ = 'Europe/Helsinki';
// Configure only an employer-approved HTTPS origin in private Script Properties.
function base_(){const url=String(props_().getProperty('FALCON_BASE_URL')||'').replace(/\/$/,'');if(!/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(url))throw Error('Configure an approved FALCON_BASE_URL.');return url;}
const PAPERS = ['HS','KEU','HBL','KAUL','Bundle','SISA','VKO'];
// The original sheet ID is private configuration, not source code.
const TABS = {
  'App Assignments': ['Date','Original routes JSON','Current routes JSON','Revision'],
  'App Paper Counts': ['Date','Route ID','Revision','Status','Counts JSON','Retrieved at'],
  'App Shifts': ['Date','Delivered routes JSON','On-hand quantities JSON','Inventory confirmed'],
  'App Completed': ['Date','Applied prices JSON','Saved at','WhatsApp sent'],
  'App Billing': ['Period start','Period end','WhatsApp sent','Paid']
};
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index').setTitle('Delivery Assistant')
    .addMetaTag('viewport','width=device-width, initial-scale=1, viewport-fit=cover');
}
function props_(){ return PropertiesService.getScriptProperties(); }
function book_(){
  const id=props_().getProperty('SPREADSHEET_ID');
  if(!id) throw Error('Configure SPREADSHEET_ID first.');
  if(id===props_().getProperty('ORIGINAL_SPREADSHEET_ID') && props_().getProperty('ALLOW_LIVE_SHEET')!=='YES') throw Error('Use a spreadsheet copy for testing.');
  return SpreadsheetApp.openById(id);
}
function local_(fmt){return Utilities.formatDate(new Date(),TZ,fmt);}
function date_(d){
  if(d instanceof Date) return Utilities.formatDate(d,TZ,'yyyy-MM-dd');
  const s=String(d||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s) throw Error('Invalid delivery date.');
  return s;
}
function shiftDate_(d,n){ const x=new Date(date_(d)+'T12:00:00Z'); x.setUTCDate(x.getUTCDate()+n); return x.toISOString().slice(0,10); }
function deliveryDateAt_(stamp, rolloverHour){const [today,time]=stamp.split(' ');return Number(time.slice(0,2))>=rolloverHour?shiftDate_(today,1):today;}
function activeDate_(){return deliveryDateAt_(local_('yyyy-MM-dd HH:mm'),13);}
// Keep the previous completion cutoff independent of the dashboard display.
function latestFinalizableDate_(){return deliveryDateAt_(local_('yyyy-MM-dd HH:mm'),18);}
function cutoff_(){const c=props_().getProperty('APP_CUTOVER_DATE'); if(!c)throw Error('Set APP_CUTOVER_DATE in Script Properties.');return date_(c);}
function ts_(){return new Date().toISOString();}
function zero_(){return Object.fromEntries(PAPERS.map(p=>[p,0]));}
function json_(v,fallback){return v===''||v==null?fallback:JSON.parse(String(v));}
const readMemo_ = new Map();
function rows_(b,n){ if(readMemo_.has(n))return readMemo_.get(n); const s=b.getSheetByName(n); if(!s)throw Error('Run initializeApp first: '+n); const last=s.getLastRow(); const data=last<2?[]:s.getRange(2,1,last-1,TABS[n]?.length||s.getLastColumn()).getValues(); readMemo_.set(n,data);return data; }
function keyDate_(v){try{return date_(v);}catch(e){return '';}}
function upsert_(b,n,values,match){const s=b.getSheetByName(n);const i=rows_(b,n).findIndex(match);const row=i<0?s.getLastRow()+1:i+2;if(row>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),50);s.getRange(row,1,1,values.length).setValues([values]);readMemo_.delete(n);}
function locked_(fn){const l=LockService.getScriptLock();if(!l.tryLock(25000))throw Error('Another operation is running. Please retry.');try{return fn();}finally{SpreadsheetApp.flush();l.releaseLock();}}
function priceMap_(b){
  const s=b.getSheetByName('Prices');if(!s)throw Error('Prices tab missing.');
  const rows=s.getLastRow()>1?s.getRange(2,1,s.getLastRow()-1,3).getValues():[];
  const map={};for(const r of rows){const id=String(r[0]).trim();if(!id)continue;if(!/^\d{7}$/.test(id))throw Error('Invalid route ID in Prices: '+id);if(map[id])throw Error('Duplicate route in Prices: '+id);map[id]={id,legacy:money_(r[1]),price:money_(r[2])};}return map;
}
function money_(v){if(v===''||v===null||typeof v==='boolean')return null;const n=Number(v);return Number.isFinite(n)&&n>=0?Math.round(n*100)/100:null;}
function routeList_(list,map){if(!Array.isArray(list))throw Error('Routes must be a list.');const a=[...new Set(list.map(String))];if(a.length>50||a.some(id=>!/^\d{7}$/.test(id)||!map[id]))throw Error('Unknown route. Add it to Prices first.');return a;}
function same_(a,b){return JSON.stringify([...a].sort())===JSON.stringify([...b].sort());}
function assignment_(b,d){const r=rows_(b,'App Assignments').find(r=>keyDate_(r[0])===d);return r?{original:json_(r[1],[]),current:json_(r[2],[]),revision:Number(r[3])}:{original:[],current:[],revision:0};}
function progress_(b,d){const r=rows_(b,'App Shifts').find(r=>keyDate_(r[0])===d);return r?{done:json_(r[1],[]),inventory:json_(r[2],zero_()),confirmed:r[3]===true}:{done:[],inventory:zero_(),confirmed:false};}
function completed_(b,d){const r=rows_(b,'App Completed').find(r=>keyDate_(r[0])===d);return r?{items:json_(r[1],[]),savedAt:String(r[2]),sent:r[3]===true}:null;}
function inventory_(obj){const out=zero_();for(const p of PAPERS){const v=obj&&obj[p];if(!Number.isSafeInteger(v)||v<0||v>100000)throw Error('Enter a nonnegative whole count for '+p);out[p]=v;}return out;}
function view_(b,d){
  const a=assignment_(b,d), c=completed_(b,d), map=priceMap_(b);
  const records=rows_(b,'App Paper Counts').filter(r=>keyDate_(r[0])===d&&Number(r[2])===a.revision);
  const perRoute=a.current.map(id=>{const r=records.find(r=>String(r[1])===id);if(!r)return {id,status:'NOT_SYNCED',counts:null,at:null};const counts=json_(r[4],null);const valid=counts&&PAPERS.every(k=>Number.isSafeInteger(counts[k])&&counts[k]>=0);return {id,status:r[3]==='RETRIEVED'&&!valid?'REFRESH_REQUIRED':String(r[3]),counts:valid?counts:null,at:String(r[5])};});
  const pending=perRoute;
  const ready=perRoute.length>0&&perRoute.every(r=>r.status==='RETRIEVED');
  const pendingReady=pending.every(r=>r.status==='RETRIEVED');
  const required=zero_();if(pendingReady)for(const r of pending)for(const k of PAPERS)required[k]+=r.counts[k];
  return {date:d,activeDate:activeDate_(),latestFinalizableDate:latestFinalizableDate_(),pushConfigured:Boolean(props_().getProperty('PUSHOVER_TOKEN')&&props_().getProperty('PUSHOVER_USER')),today:local_('yyyy-MM-dd'),routes:Object.values(map),assignment:a,completed:c,perRoute,ready,pendingReady,required:pendingReady?required:null,phone:props_().getProperty('SUPERVISOR_PHONE')||'',cutover:cutoff_(),dailyMessage:c?dailyMessage_(d,c.items.map(x=>x.id)):null};
}
function dailyMessage_(d,ids){return d.split('-').reverse().join('/')+'\n\n'+ids.join('\n')+'\n\nEnd';}
function initializeApp(){return locked_(()=>{
  const b=book_();cutoff_();const s=b.getSheetByName('Prices');if(!s)throw Error('Missing Prices tab.');
  const h=String(s.getRange('C1').getValue());if(h&&h!=='App Price')throw Error('Prices column C is already in use.');
  const n=s.getLastRow()-1;
  if(!h){if(n>0&&s.getRange(2,3,n,1).getValues().some(r=>r[0]!==''))throw Error('Prices column C contains data.');s.getRange('C1').setValue('App Price');if(n>0)s.getRange(2,3,n,1).setValues(s.getRange(2,2,n,1).getValues());}
  for(const [name,headers] of Object.entries(TABS)){
    let t=b.getSheetByName(name);if(!t){t=b.insertSheet(name);t.getRange(1,1,1,headers.length).setValues([headers]).setFontWeight('bold').setBackground('#18334b').setFontColor('#ffffff');t.setFrozenRows(1);t.getRange('A:A').setNumberFormat('@');if(name==='App Paper Counts'||name==='App Billing')t.getRange('B:B').setNumberFormat('@');}
    else if(JSON.stringify(t.getRange(1,1,1,headers.length).getValues()[0])!==JSON.stringify(headers))throw Error('Unexpected header in '+name);
  }
  console.log('Initialized '+b.getName()+'. Legacy columns and formulas unchanged.');return true;
});}
function saveAssignments_(b,p){
  const from=date_(p.date), to=date_(p.end||p.date);if(from<cutoff_())throw Error('Date is before app cutover.');
  const days=[];if(Array.isArray(p.dates)){for(const d of [...new Set(p.dates.map(date_))].sort()){if(d<cutoff_())throw Error('Date is before app cutover.');days.push(d);}}else{for(let d=from;d<=to;d=shiftDate_(d,1)){days.push(d);if(days.length>31)throw Error('Choose a maximum 31-day range.');}}if(!days.length||days.length>31)throw Error('Choose 1–31 dates.');
  const ids=routeList_(p.routes,priceMap_(b));const candidates=days.map(d=>({d,a:assignment_(b,d),p:progress_(b,d),c:completed_(b,d)}));
  for(const x of candidates){if(x.c)throw Error('Already finalized: '+x.d);if(x.p.done.some(id=>!ids.includes(id)))throw Error('Cannot remove a delivered route: '+x.d);}
  for(const x of candidates){if(same_(x.a.current,ids)&&x.a.revision)continue;upsert_(b,'App Assignments',[x.d,JSON.stringify(x.a.revision?x.a.original:ids),JSON.stringify(ids),x.a.revision+1],r=>keyDate_(r[0])===x.d);}
  return {...view_(b,from),week:schedule_(b,from)};
}
function saveProgress_(b,p){const d=date_(p.date),a=assignment_(b,d);if(d<cutoff_()||completed_(b,d))throw Error('Shift is not editable.');if(Number(p.revision)!==a.revision)throw Error('Assignments changed; reload first.');const done=routeList_(p.done,priceMap_(b));if(done.some(id=>!a.current.includes(id)))throw Error('Delivered routes must be assigned.');const inventory=inventory_(p.inventory);upsert_(b,'App Shifts',[d,JSON.stringify(done),JSON.stringify(inventory),p.confirmed===true],r=>keyDate_(r[0])===d);return view_(b,d);}
function finalize_(b,p){const d=date_(p.date);if(d<cutoff_())throw Error('Before cutover.');if(d>latestFinalizableDate_())throw Error('Cannot finalize a future shift.');const c=completed_(b,d);if(c)return view_(b,d);const a=assignment_(b,d),map=priceMap_(b);if(Number(p.revision)!==a.revision)throw Error('Assignments changed; reload first.');const done=p.allowPartial===true?routeList_(p.done,map):a.current;if(!done.length||done.some(id=>!a.current.includes(id)))throw Error('Select valid delivered routes.');const items=done.map(id=>{const price=map[id]?.price;if(price==null)throw Error('Missing App Price: '+id);return {id,price};});upsert_(b,'App Completed',[d,JSON.stringify(items),ts_(),false],r=>keyDate_(r[0])===d);return view_(b,d);}
function markDaily_(b,d){const c=completed_(b,d);if(!c)throw Error('Finish shift first.');upsert_(b,'App Completed',[d,JSON.stringify(c.items),c.savedAt,true],r=>keyDate_(r[0])===d);return view_(b,d);}

// Read-only Falcon integration: no delivery start/end/delay operations.
function request_(path,method,jar,payload){const options={method,followRedirects:false,muteHttpExceptions:true,headers:{Cookie:Object.entries(jar).map(([k,v])=>k+'='+v).join('; '),'Accept-Language':'en','Cache-Control':'no-cache'}};if(method==='post'){options.contentType='application/x-www-form-urlencoded';options.payload=payload;options.headers.Origin=base_();options.headers.Referer=base_()+'/login/';}const response=UrlFetchApp.fetch(base_()+path,options);const headers=response.getAllHeaders();const k=Object.keys(headers).find(k=>k.toLowerCase()==='set-cookie');if(k)for(const x of [].concat(headers[k])){const pair=String(x).split(';')[0],i=pair.indexOf('=');if(i>0){const name=pair.slice(0,i).trim(),value=pair.slice(i+1).trim();if(name==='PHPSESSID'||name==='lang'){if(value)jar[name]=value;else delete jar[name];}}}return response;}
function login_(){const p=props_();if(p.getProperty('FALCON_AUTOMATION_APPROVED')!=='YES')throw Error('Falcon automation must be approved and enabled first.');if(p.getProperty('FALCON_PAUSED')==='YES')throw Error('Falcon login paused. Review credentials/access, then reset from editor.');const username=p.getProperty('FALCON_USERNAME'),password=p.getProperty('FALCON_PASSWORD');if(!username||!password)throw Error('Falcon credentials not configured.');const jar={lang:'en'};const initial=request_('/login/','get',jar);if(initial.getResponseCode()!==200)throw Error('Falcon login page unavailable.');const response=request_('/login/?','post',jar,{inputEmail:username,inputPassword:password});if(![302,303].includes(response.getResponseCode())||!jar.PHPSESSID){p.setProperty('FALCON_PAUSED','YES');throw Error('Falcon login not confirmed; automatic attempts paused.');}return jar;}
function session_(){const cached=CacheService.getScriptCache().get('falconSession');return cached?JSON.parse(cached):login_();}
function resetFalconLogin(){props_().deleteProperty('FALCON_PAUSED');CacheService.getScriptCache().remove('falconSession');console.log('Falcon login pause cleared.');}
function plain_(s){return String(s).replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').trim();}
function cells_(s,tag){return [...s.matchAll(new RegExp('<'+tag+'\\b[^>]*>([\\s\\S]*?)<\\/'+tag+'>','gi'))].map(m=>plain_(m[1]));}
function parseSummary_(html,d,id){
  const head=html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);const lead=html.match(/<p\b[^>]*class=["'][^"']*\blead\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
  if(!head||plain_(head[1])!=='Delivery '+d||!lead||plain_(lead[1]).split(/\s+/)[0]!==id)throw Error('Route/date mismatch');
  const tables=[...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map(m=>m[1]);
  const t=tables.find(x=>{const h=x.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i);return h&&JSON.stringify(cells_(h[1],'th').map(x=>x.toUpperCase()))===JSON.stringify(['TITLES','COPIES']);});
  if(!t)throw Error('Product table missing');const body=t.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i),foot=t.match(/<tfoot\b[^>]*>([\s\S]*?)<\/tfoot>/i);if(!foot)throw Error('Total missing');const f=cells_(foot[1],'td');if(f.length!==2||f[0].toUpperCase()!=='TOTAL'||!/^\d+$/.test(f[1]))throw Error('Invalid total');
  const counts=zero_(),map=Object.fromEntries(PAPERS.map(p=>[p.toUpperCase(),p]));let total=0;const rs=body?[...body[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]:[];
  for(const row of rs){const c=cells_(row[1],'td');if(c.length!==2||!c[0]||!/^\d+$/.test(c[1]))throw Error('Invalid product row');const n=Number(c[1]);if(!Number.isSafeInteger(n))throw Error('Invalid quantity');total+=n;const paper=map[c[0].toUpperCase()];if(paper)counts[paper]+=n;}
  if(total!==Number(f[1]))throw Error('Total mismatch');if(total===0)return {status:'PENDING_PUBLICATION',counts:null};return {status:'RETRIEVED',counts};
}
function fetchSummary_(jar,d,id){const depot=props_().getProperty('FALCON_DEPOT')||'';if(!/^\d+$/.test(depot))throw Error('Invalid depot');const path='/summary.php?depot='+encodeURIComponent(depot)+'&round_id='+encodeURIComponent(id)+'&delivery_date='+encodeURIComponent(d);const r=request_(path,'get',jar);const code=r.getResponseCode(),html=code===200?r.getContentText():'';if([302,303,401].includes(code)||/name=["']inputPassword["']/i.test(html))return {status:'AUTH_EXPIRED',counts:null};if(code!==200)return {status:'HTTP_'+code,counts:null};try{return parseSummary_(html,d,id);}catch(e){return {status:'VALIDATION_FAILED',counts:null};}}
function sync_(b,d){const a=assignment_(b,d);if(!a.current.length||completed_(b,d))return view_(b,d);if(props_().getProperty('FALCON_AUTOMATION_APPROVED')!=='YES')throw Error('Falcon automation approval not enabled.');if(props_().getProperty('FALCON_PAUSED')==='YES')throw Error('Falcon login paused. Review access and reset in editor.');for(const id of a.current)upsert_(b,'App Paper Counts',[d,id,a.revision,'REFRESH_PENDING','',ts_()],x=>keyDate_(x[0])===d&&String(x[1])===id);const hadSession=Boolean(CacheService.getScriptCache().get('falconSession'));let jar=session_(),retried=!hadSession;
  for(const id of a.current){let r=fetchSummary_(jar,d,id);if(r.status==='AUTH_EXPIRED'&&!retried){retried=true;CacheService.getScriptCache().remove('falconSession');jar=login_();r=fetchSummary_(jar,d,id);}if(r.status==='AUTH_EXPIRED'||r.status==='HTTP_403'){props_().setProperty('FALCON_PAUSED','YES');CacheService.getScriptCache().remove('falconSession');}upsert_(b,'App Paper Counts',[d,id,a.revision,r.status,r.counts?JSON.stringify(r.counts):'',ts_()],x=>keyDate_(x[0])===d&&String(x[1])===id);if(props_().getProperty('FALCON_PAUSED')==='YES')break;}
  if(props_().getProperty('FALCON_PAUSED')!=='YES')CacheService.getScriptCache().put('falconSession',JSON.stringify(jar),1200);return view_(b,d);
}
function period_(date,previous){let d=date_(date);let start=d.slice(0,8)+(Number(d.slice(8))<=15?'01':'16');if(previous){d=shiftDate_(start,-1);start=d.slice(0,8)+(Number(d.slice(8))<=15?'01':'16');}const next= start.endsWith('-01')?start.slice(0,8)+'16':shiftDate_(new Date(Date.UTC(Number(start.slice(0,4)),Number(start.slice(5,7)),1)).toISOString().slice(0,10),0);return {start,end:shiftDate_(next,-1)};}
function billing_(b,reference,previous){
  const period=period_(reference,previous), map=priceMap_(b), cutoff=cutoff_(), entries={},warnings=[];const inPeriod=d=>d>=period.start&&d<=period.end;
  for(const r of rows_(b,'App Completed')){const d=keyDate_(r[0]);if(!inPeriod(d))continue;for(const x of json_(r[1],[])){const key=d+'|'+x.id;if(entries[key])warnings.push('Duplicate app entry: '+key);entries[key]={date:d,id:x.id,price:x.price};}}
  const legacy=b.getSheetByName('Form responses 1');if(!legacy)throw Error('Legacy form tab missing.');const n=legacy.getLastRow()-1;const seen=new Set();
  if(n>0)for(const r of legacy.getRange(2,2,n,2).getValues()) {const d=keyDate_(r[0]);if(!inPeriod(d))continue;for(const id of String(r[1]||'').split(',').map(x=>x.trim()).filter(Boolean)){const key=d+'|'+id;if(seen.has(key)){warnings.push('Duplicate legacy route: '+key);continue;}seen.add(key);if(entries[key])continue;if(d>=cutoff){warnings.push('Legacy-only route after cutover: '+key+' — record in app before billing');continue;}const price=map[id]?.legacy;if(price==null){warnings.push('Missing legacy price: '+key);continue;}entries[key]={date:d,id,price};}}
  for(const r of rows_(b,'App Assignments')){const d=keyDate_(r[0]);if(inPeriod(d)&&d<local_('yyyy-MM-dd')&&json_(r[2],[]).length&&!completed_(b,d))warnings.push('Unfinished assignment: '+d);}
  const values=Object.values(entries),byRoute={};let cents=0;for(const x of values){if(money_(x.price)==null){warnings.push('Invalid saved price: '+x.id);continue;}byRoute[x.id]=(byRoute[x.id]||0)+1;cents+=Math.round(x.price*100);}
  const month=['January','February','March','April','May','June','July','August','September','October','November','December'][Number(period.start.slice(5,7))-1]+' '+period.start.slice(0,4);const label=period.start.endsWith('-01')?'1st - 15th':'16th - End';const message='Delivery Report: '+month+' ('+label+')\n\n'+(Object.entries(byRoute).map(([id,count])=>id+': '+count+' times').join('\n')||'⚠️ No routes logged')+'\n\nTotal Amount: €'+(cents/100).toFixed(2);
  const saved=rows_(b,'App Billing').find(r=>keyDate_(r[0])===period.start);return {...period,total:cents/100,message,warnings:[...new Set(warnings)],count:values.length,sent:saved?.[2]===true,paid:saved?.[3]===true,closed:period.end<local_('yyyy-MM-dd')};
}
function markBilling_(b,p){const bill=billing_(b,date_(p.date),Boolean(p.previous));if(!bill.closed||bill.warnings.length)throw Error('Billing period is open or has unresolved warnings.');if(p.paid&&!bill.sent)throw Error('Mark sent first.');upsert_(b,'App Billing',[bill.start,bill.end,true,Boolean(p.paid)||bill.paid],r=>keyDate_(r[0])===bill.start);return billing_(b,date_(p.date),Boolean(p.previous));}
function schedule_(b,d){const weekday=new Date(d+'T12:00:00Z').getUTCDay();const start=shiftDate_(d,-((weekday+6)%7));return Array.from({length:7},(_,i)=>{const date=shiftDate_(start,i);const a=assignment_(b,date);return {date,routes:a.current,completed:!!completed_(b,date),editable:date>=cutoff_()&&!completed_(b,date)};});}
function app(action,p){p=p||{};const run=()=>{const b=book_();switch(action){case 'view':{const d=p.date?date_(p.date):activeDate_();return {...view_(b,d),week:schedule_(b,d)};}case 'assign':return saveAssignments_(b,p);case 'schedule':return schedule_(b,date_(p.date));case 'progress':throw Error('Inventory tracking is disabled in V2.');case 'sync':{const d=date_(p.date),v=sync_(b,d);if(v.ready&&d===activeDate_()&&!v.completed)notify_('ready_'+d+'_'+v.assignment.revision,'Delivery Assistant: paper counts retrieved','Open Delivery Assistant to review the latest paper counts before pickup.');return v;}case 'finish':return finalize_(b,p);case 'dailySent':return markDaily_(b,date_(p.date));case 'billing':return billing_(b,p.date?date_(p.date):local_('yyyy-MM-dd'),Boolean(p.previous));case 'billingSent':return markBilling_(b,p);default:throw Error('Unknown action.');}};return ['view','schedule','billing'].includes(action)?run():locked_(run);}
function installAutomation(){if(props_().getProperty('FALCON_AUTOMATION_APPROVED')!=='YES')throw Error('Enable approved automation first.');book_();removeAutomation();ScriptApp.newTrigger('automationTick').timeBased().everyMinutes(10).create();console.log('10-minute trigger installed.');}
function removeAutomation(){for(const t of ScriptApp.getProjectTriggers())if(t.getHandlerFunction()==='automationTick')ScriptApp.deleteTrigger(t);}
function push_(title,message){const p=props_(),token=p.getProperty('PUSHOVER_TOKEN'),user=p.getProperty('PUSHOVER_USER');if(!token||!user)throw Error('Configure PUSHOVER_TOKEN and PUSHOVER_USER.');const r=UrlFetchApp.fetch('https://api.pushover.net/1/messages.json',{method:'post',payload:{token,user,title,message},followRedirects:false,muteHttpExceptions:true});if(r.getResponseCode()!==200||JSON.parse(r.getContentText()).status!==1)throw Error('Push delivery rejected. Check private configuration.');}
function testPushNotification(){push_('Delivery Assistant','Test notification. Your push connection is working.');console.log('Push request accepted. Verify on iPhone.');}
function notify_(key,subject,body){const p=props_(),email=p.getProperty('NOTIFY_EMAIL');key='notify_'+p.getProperty('SPREADSHEET_ID')+'_'+key;for(const channel of ['push','email']){const k=key+'_'+channel;if(p.getProperty(k)==='YES'||p.getProperty(key)==='YES')continue;try{if(channel==='push'){if(!p.getProperty('PUSHOVER_TOKEN')||!p.getProperty('PUSHOVER_USER'))continue;push_(subject,body);}else{if(!email)continue;MailApp.sendEmail(email,subject,body);}p.setProperty(k,'YES');}catch(e){console.warn('Notification failed: '+channel);}}}
function automationTick(){return locked_(()=>{const b=book_(),p=props_(),today=local_('yyyy-MM-dd'),time=local_('HH:mm');if(p.getProperty('FALCON_AUTOMATION_APPROVED')==='YES'&&p.getProperty('FALCON_PAUSED')!=='YES'&&(time>='20:30'||time<'03:00')){const d=activeDate_();if(d>=cutoff_()){let v=view_(b,d);if(v.assignment.current.length&&!v.completed&&!v.ready){try{v=sync_(b,d);}catch(e){if(p.getProperty('FALCON_PAUSED')==='YES')notify_('authPaused_'+today,'Delivery Assistant: Falcon login paused','Review the private Apps Script project. No additional login attempts will be made until reset.');}}if(p.getProperty('FALCON_PAUSED')==='YES')notify_('authPaused_'+today,'Delivery Assistant: Falcon login paused','Review the private Apps Script project and reset only after resolving the issue.');if(v.ready){notify_('ready_'+d+'_'+v.assignment.revision,'Delivery Assistant: paper counts retrieved for '+d,'All assigned summaries were retrieved. Refresh and verify in the app before collection.');}}}
  if(time>='08:00'&&['01','16'].includes(today.slice(8))){const bill=billing_(b,today,true);notify_('billing_'+bill.start,'Delivery Assistant: billing report reminder','Review the previous billing cycle '+bill.start+' to '+bill.end+' in the app, resolve any warnings, and send to your supervisor.');}
});}
