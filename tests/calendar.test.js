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
  const record={...blank('meeting'),id:'m1',title:'Review',due:'2027-01-01T10:00'};
  await calendar.exportMeeting(record);await calendar.exportMeeting({...record,title:'Updated review'});
  const posts=calls.filter(c=>c.opts.method==='POST');const patches=calls.filter(c=>c.opts.method==='PATCH');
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
