import test from 'node:test';
import assert from 'node:assert/strict';
import {WorkCalendar} from '../private-app/calendar.js';
import {blank} from '../private-app/domain.js';
const originalFetch=globalThis.fetch;
test('calendar requires explicit owned calendar selection and deduplicates meeting exports',async()=>{
 const calls=[];let created=false;
 globalThis.fetch=async(url,opts={})=>{
  calls.push({url,opts});let status=200;let data={};
  if(url.includes('calendarList'))data={items:[{id:'work@example.test',summary:'Work',accessRole:'owner'},{id:'shared',accessRole:'reader'}]};
  else if(opts.method==='POST'){status=created?409:200;created=true;}
  else if(!opts.method)data={items:[{summary:'Upcoming',status:'confirmed'},{summary:'Cancelled',status:'cancelled'}]};
  return {ok:status===200,status,json:async()=>data};
 };
 try{
  const calendar=new WorkCalendar();await calendar.connect({token:'test-only',uid:'owner'});
  assert.equal(calendar.calendars.length,1);assert.equal(calendar.calendar,null);
  await assert.rejects(()=>calendar.select('shared'));await calendar.select('work@example.test');assert.equal(calendar.events.length,1);
  const record={...blank('meeting'),id:'m1',title:'Review',body:'Confidential discussion',files:[{name:'private.pdf',key:'private-file'}],due:'2027-01-01T10:00'};
  await calendar.exportMeeting(record);await calendar.exportMeeting({...record,title:'Updated review'});
  const posts=calls.filter(c=>c.opts.method==='POST');const patches=calls.filter(c=>c.opts.method==='PATCH');
  for(const {opts} of [...posts,...patches]){
    const {id,summary,start,end,...extra}=JSON.parse(opts.body);
    assert.deepEqual(extra,{});
    assert.deepEqual(start,{dateTime:new Date(record.due).toISOString()});
    assert.deepEqual(end,{dateTime:new Date(+new Date(record.due)+3600000).toISOString()});
    assert.doesNotMatch(opts.body,/Confidential discussion|private.pdf|private-file/);
  }
  assert.equal(posts.length,2);assert.equal(patches.length,1);assert.equal(JSON.parse(posts[0].opts.body).id,JSON.parse(posts[1].opts.body).id);assert.equal(JSON.parse(patches[0].opts.body).summary,'Updated review');
  calendar.disconnect();assert.equal(calendar.token,null);assert.equal(calendar.events.length,0);
 }finally{globalThis.fetch=originalFetch;}
});
test('expiry clears access and an in-flight request cannot restore data after disconnect',async()=>{
 const calendar=new WorkCalendar();calendar.token='test-only';
 globalThis.fetch=async()=>({status:401,ok:false});
 try{await assert.rejects(()=>calendar.request('test'),/expired/);assert.equal(calendar.token,null);
  let release;globalThis.fetch=()=>new Promise(resolve=>{release=resolve;});calendar.token='test-only';const pending=calendar.request('test');calendar.disconnect();release({status:200,ok:true,json:async()=>({items:[]})});await assert.rejects(()=>pending,/disconnected/);
 }finally{globalThis.fetch=originalFetch;}
});

test('reload restores same-owner unexpired session, but rejects expiry and other users',async()=>{
 const values=new Map();const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 globalThis.fetch=async url=>({ok:true,status:200,json:async()=>({items:url.includes('calendarList')?[{id:'work',accessRole:'owner'}]:[]})});
 try{
  const first=new WorkCalendar(storage);await first.connect({token:'test-only',uid:'owner'});await first.select('work');
  const second=new WorkCalendar(storage);assert.equal(await second.restore('owner'),true);assert.equal(second.calendar,'work');
  const third=new WorkCalendar(storage);assert.equal(await third.restore('other'),false);assert.equal(third.token,null);assert.equal(values.size,0);
  await first.connect({token:'test-only',uid:'owner',expires:Date.now()-1});assert.equal(await second.restore('owner'),false);assert.equal(values.size,0);
 }finally{globalThis.fetch=originalFetch;}
});
test('visible range fetches every event page',async()=>{
 const c=new WorkCalendar();c.token='test-only';c.calendar='work';c.range={start:new Date('2026-12-01'),end:new Date('2027-01-12')};const urls=[];
 globalThis.fetch=async url=>{urls.push(url);return {ok:true,status:200,json:async()=>url.includes('pageToken')?{items:[{id:'b'}]}:{items:[{id:'a'}],nextPageToken:'next'}};};
 try{await c.refresh();assert.equal(c.events.length,2);assert.equal(urls.length,2);assert.match(urls[0],/timeMax=/);assert.match(urls[1],/pageToken=next/);}finally{globalThis.fetch=originalFetch;}
});

test('direct events target selected calendar and include duration and reminder',async()=>{
 const cal=new WorkCalendar();cal.calendar='work/test';
 let call;cal.request=async(path,opts)=>{call={path,...opts};};
 const event={calendarId:cal.calendar,title:'Visit',start:'2026-12-19T09:00',duration:'45',reminder:'30',notes:'Review',eventId:'abc123'};
 await assert.rejects(cal.createEvent({...event,duration:'0'}));
 await assert.rejects(cal.createEvent({...event,calendarId:'other'}));
 assert.equal(call,undefined);await cal.createEvent(event);
 assert.equal(call.path,'calendars/work%2Ftest/events');assert.equal(call.method,'POST');
 const data=JSON.parse(call.body);assert.equal(Date.parse(data.end.dateTime)-Date.parse(data.start.dateTime),45*60000);
 assert.deepEqual(data.reminders.overrides,[{method:'popup',minutes:30}]);
});
