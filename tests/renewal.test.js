import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../functions/index.js';
import {WorkCalendar} from '../private-app/calendar.js';
function setup(){
  let saved;
  const db={doc:path=>path==='access/owner'?{get:async()=>({get:()=> 'owner'})}:{
    get:async()=>({data:()=>saved}),set:async v=>saved=v,update:async v=>Object.assign(saved,v),delete:async()=>saved=null}};
  class Client{
    async getToken(){return {tokens:{access_token:'short',refresh_token:'secret-value',scope:'https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events'}};}
    async verifyIdToken(){return {getPayload:()=>({email_verified:true,email:'work',sub:'123'})};}
    setCredentials(v){this.credentials=v;}
    async getAccessToken(){assert.equal(this.credentials.refresh_token,'secret-value');return {token:'new'};}
  }
  const auth={uid:'owner',token:{email_verified:true,email:'work',firebase:{sign_in_provider:'google.com',identities:{'google.com':['123']}}}};
  const call=(action,args={})=>handle({auth,data:{action,code:'fake',verifier:'a'.repeat(43),...args}},db,()=>JSON.stringify({web:{client_id:'fake',client_secret:'test'}}),Client);
  return {call,auth,saved:()=>saved};
}
test('reject other UID and wrong Google identity before storing',async()=>{
  const {auth,call,saved}=setup();
  auth.uid='other';await assert.rejects(call('restore'),{code:'permission-denied'});
  auth.uid='owner';auth.token.email='wrong';await assert.rejects(call('exchange'),{code:'permission-denied'});
  assert.equal(saved(),undefined);
});
test('encrypted server grant, renewal, selected calendar and unlink',async()=>{
  const {call,saved}=setup();
  assert.equal((await call('exchange')).token,'short');
  assert.ok(saved().sealed&&!JSON.stringify(saved()).includes('secret-value'));
  await call('select',{id:'primary'});
  const result=await call('restore');
  assert.equal(result.token,'new');assert.equal(result.calendar,'primary');
  assert.ok(!JSON.stringify(result).includes('secret-value'));
  await call('unlink');assert.deepEqual(await call('restore'),{clientId:'fake'});
});
test('restore and renew without storing access tokens in browser',async t=>{
  const cal=new WorkCalendar({setItem(){throw Error('storage');}});
  let count=0;
  cal.link=async()=>({token:'short'+(++count),calendar:'work',expires:Date.now()+500000});
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.equal(opts.headers.Authorization,'Bearer short'+count);
    return Response.json({items:url.includes('calendarList')?[{id:'work',accessRole:'owner'}]:[]});
  });
  assert.ok(await cal.restore('owner'));assert.equal(cal.calendar,'work');
  cal.expires=1;await cal.refresh();assert.equal(count,2);
});
