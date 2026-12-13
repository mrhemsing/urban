import test,{before,after} from 'node:test';
import fs from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,getDocs,collection,updateDoc,deleteDoc,serverTimestamp} from 'firebase/firestore';
import {blank} from '../private-app/domain.js';
let env;
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-urban-manager',firestore:{host:'127.0.0.1',port:8088,rules:fs.readFileSync('firestore.rules','utf8')}});
 await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'access/owner'),{uid:'owner'}));
});
after(async()=>{await env?.cleanup();});
const db=(uid,verified=true)=>uid?env.authenticatedContext(uid,{email_verified:verified,email:'sample@example.test'}).firestore():env.unauthenticatedContext().firestore();
const record=()=>({...blank('task'),title:'Private task',version:1,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
test('unauthenticated, unapproved and unverified users cannot read/write private records',async()=>{
 for(const client of [db(null),db('other'),db('owner',false)]){
  await assertFails(getDocs(collection(client,'users/owner/records')));await assertFails(setDoc(doc(client,'users/owner/records/forbidden'),record()));await assertFails(getDoc(doc(client,'access/owner')));
 }
});
test('approved owner can create and read own records, not another user namespace',async()=>{
 const client=db('owner');await assertSucceeds(getDoc(doc(client,'access/owner')));await assertSucceeds(setDoc(doc(client,'users/owner/records/task'),record()));await assertSucceeds(getDocs(collection(client,'users/owner/records')));await assertFails(setDoc(doc(client,'users/other/records/task'),record()));await assertFails(getDoc(doc(client,'users/other/records/task')));
});
test('no client, including owner, can grant themselves access or delete records',async()=>{
 for(const client of [db('owner'),db('other')])await assertFails(setDoc(doc(client,'access/owner'),{uid:'other'}));await assertFails(deleteDoc(doc(db('owner'),'users/owner/records/task')));
});
test('schema rejects unknown fields, wrong kinds, repeat misuse and oversized text',async()=>{
 const ref=doc(db('owner'),'users/owner/records/schema');
 for(const data of [{...record(),admin:true},{...record(),kind:'secret'},{...record(),title:''},{...record(),body:'x'.repeat(20001)},{...record(),kind:'staff',repeat:'daily'},{...record(),version:7},{...record(),amount:-1}])await assertFails(setDoc(ref,data));
});
test('updates preserve kind and created timestamp and require next version',async()=>{
 const ref=doc(db('owner'),'users/owner/records/edit');await assertSucceeds(setDoc(ref,record()));
 await assertFails(updateDoc(ref,{title:'Bad version',version:1,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref,{kind:'hr',version:2,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref,{createdAt:serverTimestamp(),version:2,updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(ref,{title:'Updated',status:'archived',version:2,updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(ref,{status:'active',version:3,updatedAt:serverTimestamp()}));
});

// Exercise the exact write function used by the app against the emulator.
test('two independent clients share saved records and stale edits cannot overwrite newer work',async()=>{
 const {writeRecord}=await import('../private-app/data.js');
 const first=db('owner');const second=db('owner');
 const id=await writeRecord(first,'owner',{...blank('staff'),title:'Staff across devices',team:'CSR'});
 const remote=await getDoc(doc(second,`users/owner/records/${id}`));
 if(!remote.exists()||remote.data().title!=='Staff across devices')throw new Error('Second client did not receive record');
 const copy={...remote.data(),id};
 await writeRecord(second,'owner',{...copy,body:'Updated on second client'});
 let rejected=false;try{await writeRecord(first,'owner',{...copy,body:'Stale edit'});}catch(e){rejected=/changed on another device/.test(e.message);}
 if(!rejected)throw new Error('Stale edit was not rejected');
 const latest=await getDoc(doc(first,`users/owner/records/${id}`));
 if(latest.data().body!=='Updated on second client'||latest.data().version!==2)throw new Error('Conflict protection failed');
});
test('library versions are private, preserved, and readable across clients',async()=>{
 const {writeRecord,readPDF}=await import('../private-app/data.js');
 const a=db('owner'),b=db('owner');
 const file=new File(['%PDF-1.4\n','x'.repeat(680000),'\n%%EOF'],'opening.pdf');
 const id=await writeRecord(a,'owner',{...blank('protocol'),title:'Opening'},file);
 const ref=doc(b,'users','owner','records',id);
 const record={...(await getDoc(ref)).data(),id};
 const first=record.files[0];
 if((await readPDF(b,'owner',id,first)).size!==file.size)throw Error('incomplete PDF');
 const part='users/owner/records/'+id+'/pdf/'+first.key+'_0';
 for(const client of [db(null),db('other'),db('owner',false)])await assertFails(getDoc(doc(client,part)));
 await assertFails(deleteDoc(doc(a,part)));
 await writeRecord(a,'owner',record,new File(['%PDF-1.4\nnew\n%%EOF'],'new.pdf'));
 const files=(await getDoc(ref)).data().files;
 if(files.length!==2||files[0].key!==first.key||files[1].name!=='new.pdf')throw Error('Missing history');
 await writeRecord(b,'owner',{...blank('training'),title:'Reception',libraryId:id,assessment:'Competent',trainedOn:'2026-12-11'});
});

test('private attachments append, survive edits and reject unapproved access for each supported kind',async()=>{
 const {writeRecord,readAttachment}=await import('../private-app/data.js');
 const a=db('owner'),b=db('owner');
 const files=[new File(['%PDF-1.4 %%EOF'],'notes.pdf'),new File(['a,b'],'items.csv')];
 for(const kind of ['hr','finance','meeting','note']){
   const id=await writeRecord(a,'owner',{...blank(kind),title:'Sample'},files);
   const ref=doc(b,'users','owner','records',id);
   const latest=async()=>({...((await getDoc(ref)).data()),id});
   await writeRecord(b,'owner',{...await latest(),body:'Updated'});
   await writeRecord(a,'owner',await latest(),files[1]);
   const r=await latest();
   if(r.files.length!==3||(await (await readAttachment(b,'owner',id,r.files[1])).text())!=='a,b')throw Error('Missing file');
   const part='users/owner/records/'+id+'/pdf/'+r.files[0].key+'_0';
   await assertFails(getDoc(doc(db('other'),part)));
   await assertFails(getDoc(doc(db(null),part)));
 }
});

test('project priorities sync only for owner and reject stale edits',async()=>{
 const {saveProjectOrder}=await import('../private-app/data.js');
 const path='users/owner/preferences/projectOrder';
 await saveProjectOrder(db('owner'),'owner',['B','A'],0);
 const b=db('owner');
 if((await getDoc(doc(b,path))).data().ids.join()!=='B,A')throw Error('Not synced');
 await saveProjectOrder(b,'owner',['A','B'],1);
 let rejected=false;
 try{await saveProjectOrder(db('owner'),'owner',['B','A'],1)}catch(e){rejected=e.message.includes('another device')}
 if(!rejected)throw Error('Overwrote newer order');
 for(const client of [db(null),db('other'),db('owner',false)]){
   await assertFails(getDoc(doc(client,path)));await assertFails(setDoc(doc(client,path),{ids:[],version:3}));
 }
});

test('vendor policies are private and bounded',async()=>{
 const path='users/owner/records/vendor';
 const data={...record(),...blank('vendor'),title:'Supply Co',rep:'Rae',version:1};
 await assertFails(setDoc(doc(db('owner'),path),{...data,returns:'Maybe'}));
 await assertSucceeds(setDoc(doc(db('owner'),path),data));
 await assertFails(getDoc(doc(db('other'),path)));
 await assertFails(setDoc(doc(db('other'),path),data));
});

test('private versioned team names and personal biweekly tasks',async()=>{
 const {saveTeams}=await import('../private-app/data.js');
 const client=db('owner'),path='users/owner/preferences/teams',id='team_'+'a'.repeat(32);
 const t={...record(),team:id,repeat:'biweekly',due:'2027-01-01'};
 await assertFails(setDoc(doc(client,'users/owner/records/unknownTeam'),t));
 await saveTeams(client,'owner',{[id]:'Office'},0);
 await assertSucceeds(setDoc(doc(client,'users/owner/records/customTeam'),t));
 await assertSucceeds(setDoc(doc(client,'users/owner/records/me'),{...t,team:'Me'}));
 await saveTeams(db('owner'),'owner',{[id]:'Admin'},1);
 if((await getDoc(doc(client,path))).data().labels[id]!=='Admin')throw Error('Not synced');
 await assertFails(setDoc(doc(client,path),{labels:{[id]:'Old'},version:2}));
 for(const other of [db('other'),db(null)]){
  await assertFails(getDoc(doc(other,path)));await assertFails(setDoc(doc(other,path),{labels:{[id]:'Other'},version:3}));
 }
});
