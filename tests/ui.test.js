import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {WorkspaceUI} from '../private-app/ui.js';
import {blank} from '../private-app/domain.js';
function setup(){
 const dom=new JSDOM(fs.readFileSync(new URL('../private-app/index.html',import.meta.url),'utf8'),{url:'https://example.test/app/'});
 const d=dom.window.document;d.querySelector('dialog').showModal=function(){this.open=true;};d.querySelector('dialog').close=function(){this.open=false;};
 let ui;const saved=[];let fail=false;
 const store={async save(r){if(fail)throw new Error('Conflict: record changed on another device');const next={...structuredClone(r),id:r.id||`id${saved.length}`,version:r.version+1};saved.push(next);ui.setRecords([...ui.records.filter(x=>x.id!==next.id),next]);return next.id;}};
 const calendar={disconnect(){this.token=null;},token:null};ui=new WorkspaceUI(d,store,calendar);
 const set=(name,value)=>{d.querySelector(`[name="${name}"]`).value=value;};
 return {d,ui,saved,set,fail(){fail=true;}};
}
test('create staff and task, edit persistently through store contract, and linked profile',async()=>{
 const {d,ui,saved,set}=setup();ui.go(5);ui.openEditor('staff');set('title','Alex Test');set('team','CSR');set('body','Role and contact');await ui.saveEditor();assert.equal(saved[0].kind,'staff');assert.equal(d.querySelector('dialog').open,false);
 ui.go(0);ui.openEditor('task');set('title','Follow up');set('personId','id0');set('due','2027-01-01');set('repeat','weekly');await ui.saveEditor();assert.equal(saved[1].personId,'id0');ui.go(5,'id0');assert.match(d.querySelector('#content').textContent,/Follow up/);
 ui.openEditor('staff',saved[0]);set('body','Updated role');await ui.saveEditor();assert.equal(saved[2].body,'Updated role');assert.equal(saved[2].version,2);
});
test('save failures keep editor open and preserve unsaved work',async()=>{
 const {d,ui,set,fail}=setup();ui.openEditor('hr');set('title','Review draft');set('body','Do not lose this');fail();await ui.saveEditor();assert.equal(d.querySelector('dialog').open,true);assert.equal(d.querySelector('[name=body]').value,'Do not lose this');assert.match(d.querySelector('#form-error').textContent,/Conflict/);assert.equal(d.querySelector('#save').disabled,false);
});
test('renders hostile record text without HTML interpretation and clears sensitive editor on signout',()=>{
 const {d,ui}=setup();const r={...blank('staff'),id:'a',title:'<img src=x onerror=alert(1)>',body:'<script>test</script>',version:1};ui.setRecords([r]);ui.go(5);assert.equal(d.querySelectorAll('#content img,#content script').length,0);ui.openEditor('staff',r);ui.clear();assert.equal(d.querySelector('#fields').children.length,0);assert.equal(d.querySelector('#content').children.length,0);assert.equal(ui.records.length,0);assert.equal(d.querySelector('dialog').open,false);
});
test('all ten sections render empty states and each record type can be edited',()=>{
 const {ui,d}=setup();for(let i=0;i<10;i++){ui.go(i);assert.ok(d.querySelector('#content').children.length);}
 for(const kind of ['staff','task','meeting','project','hr','training','protocol','finance','note','vendor']){ui.openEditor(kind);assert.ok(d.querySelector('[name=title]'));ui.closeEditor();}
});
test('linked checklist changes save to original record and archive is reversible',async()=>{
 const {ui,d,saved}=setup();const r={...blank('training'),id:'t',title:'Training',personId:'s',steps:[{text:'Handoff',done:false}],version:1};ui.setRecords([{...blank('staff'),id:'s',title:'Person'},r]);ui.go(5,'s');const input=d.querySelector('#content input[type=checkbox]');input.click();await new Promise(resolve=>setTimeout(resolve,0));assert.equal(saved[0].steps[0].done,true);assert.equal(saved[0].id,'t');
 const archived={...saved[0],status:'archived'};await ui.update(archived,d.createElement('button'));assert.equal(saved[1].status,'archived');await ui.update({...saved[1],status:'active'},d.createElement('button'));assert.equal(saved[2].status,'active');
});

test('month/week grids include all-day spans with exclusive end and safe event titles',async()=>{
 const {ui,d}=setup();ui.calendarDate=new Date(2026,11,15);
 Object.assign(ui.calendar,{token:'test-only',calendar:'work',calendars:[{id:'work'}],events:[{summary:'<img src=x>',start:{date:'2026-12-15'},end:{date:'2026-12-17'}}],async refresh(){}});
 ui.go(1);assert.equal(d.querySelectorAll('.calendar-day').length,42);assert.equal(d.querySelectorAll('.calendar-event').length,2);assert.equal(d.querySelectorAll('.calendar-event img').length,0);
 [...d.querySelectorAll('button')].find(b=>b.textContent==='Week').click();await new Promise(r=>setTimeout(r,0));assert.equal(d.querySelectorAll('.calendar-day').length,7);
 [...d.querySelectorAll('button')].find(b=>b.textContent==='Next').click();await new Promise(r=>setTimeout(r,0));assert.equal(d.querySelectorAll('.calendar-event').length,0);
});
test('Tasks shows only open active project steps and saves to the original project',async()=>{
 const {ui,d,saved}=setup();
 ui.setRecords(['active','later','archived','done'].map(status=>({...blank('project'),team:'Me',id:status,title:'Training '+status,status,steps:[{text:'Finished',done:true},{text:'Review',done:false}]})));
 ui.go(0);const content=d.querySelector('#content');
 assert.equal(content.querySelectorAll('input').length,1);assert.ok(!content.textContent.includes('Finished'));
 d.querySelector('#search').value='review';ui.render();
 content.querySelector('input').click();await new Promise(r=>setTimeout(r,0));
 assert.equal(saved.length,1);assert.equal(saved[0].id,'active');assert.ok(saved[0].steps[1].done);
 assert.equal(content.querySelectorAll('input').length,0);
 ui.go(3);assert.ok(content.querySelector('input').checked);
});
test('durable Calendar does not show session expiry warning',()=>{
 const {ui,d}=setup();ui.calendar.link=async()=>{};ui.go(1);
 assert.match(d.body.textContent,/renews Calendar/);assert.doesNotMatch(d.body.textContent,/about an hour/);
});
test('Library PDFs link to staff training without new checklist fields',async()=>{
 const {ui,d,set,saved}=setup();
 ui.openEditor('protocol');assert.ok(d.querySelector('#library-file'));set('title','Opening');set('category','Printable checklists');await ui.saveEditor();
 ui.openEditor('training');assert.equal(d.querySelector('#field-steps'),null);
 set('title','Reception');set('libraryId',saved[0].id);set('assessment','Needs practice');await ui.saveEditor();
 ui.go(4);assert.match(d.querySelector('#content').textContent,/Library: Opening/);
 ui.go(6);assert.match(d.querySelector('#content').textContent,/Opening/);
});

test('single steps have no bar; longer projects count all steps in both views',()=>{
 const {ui,d}=setup();
 const item={...blank('project'),team:'Me',id:'one',title:'Briefing',steps:[{text:'List',done:false}]};
 for(const page of [0,3]){
  ui.go(page);ui.setRecords([item]);
  const card=d.querySelector('#content');
  assert.equal(card.querySelector('progress'),null);assert.ok(card.querySelector('input[type=checkbox]'));
  for(const done of [false,true]){
   ui.setRecords([{...item,steps:[...item.steps,{text:'Review',done}]}]);
   assert.equal(card.querySelector('.progress-count').textContent,Number(done)+' of 2 completed');
   assert.equal(card.querySelector('progress').value,Number(done));
  }
 }
});

test('calendar settings collapse and day selection filters full-width agenda',()=>{
 const {ui,d}=setup();ui.calendarDate=new Date(2026,11,15);
 Object.assign(ui.calendar,{token:'test',calendar:'work',calendars:[{id:'work'}],events:[15,16].map(day=>({summary:'Team '+day,start:{date:'2026-12-'+day},end:{date:'2026-12-'+(day+1)}}))});
 ui.go(1);
 const settings=d.querySelector('#calendar-options'),toggle=d.querySelector('#calendar-settings');
 assert.ok(settings.hidden);toggle.click();assert.ok(!settings.hidden);toggle.click();assert.ok(settings.hidden);
 assert.equal(d.querySelectorAll('.calendar-grid .calendar-event').length,0);
 d.querySelector('.calendar-day:has(i)').click();
 assert.equal(d.querySelectorAll('.calendar-event').length,1);
 assert.match(d.querySelector('.calendar-agenda').textContent,/Team 15/);
 d.querySelector('.agenda-heading button').click();assert.equal(d.querySelectorAll('.calendar-event').length,2);
 ui.go(0);assert.equal(d.querySelector('#calendar-settings'),null);
});

test('Meetings plus offers both record types without a separate card',()=>{
 const {ui,d}=setup();ui.go(2);
 const picker=d.querySelector('.meeting-picker'),add=d.querySelector('#add');
 picker.showModal=()=>picker.open=true;picker.close=()=>picker.open=false;
 assert.doesNotMatch(d.querySelector('#content').textContent,/Add general note/);
 for(const [label,kind] of [['Add Meeting','meeting'],['Add Note','note'],['Cancel',null]]){
   add.click();assert.ok(picker.open);
   [...picker.querySelectorAll('button')].find(b=>b.textContent===label).click();
   assert.ok(!picker.open);assert.equal(ui.editing?.kind??null,kind);
   if(kind)assert.equal(!!d.querySelector('#field-due'),kind==='meeting');
   ui.closeEditor();
 }
 ui.go(0);add.click();assert.equal(ui.editing.kind,'task');
});

test('navigation order matches section headings',()=>{
 const {d}=setup();
 const tabs=[...d.querySelectorAll('nav button')].slice(4);
 assert.deepEqual(tabs.map(b=>b.textContent),['Training','Staff Directory','Protocols & Library','Vendors & Reps','HR','Financials']);
 for(const b of tabs){b.click();assert.equal(d.querySelector('#heading').textContent,b.textContent);}
});

test('profile plus shortcuts open each form linked to the selected staff member',()=>{
 const {ui,d}=setup();
 ui.setRecords([{...blank('staff'),id:'sample',title:'Sample',team:'VA'}]);ui.go(5,'sample');
 const toggle=d.querySelector('.staff-record-heading button'),choices=d.querySelector('#staff-choices');
 assert.ok(toggle.querySelector('svg'));assert.ok(choices.hidden);assert.ok(d.querySelector('#add').hidden);
 toggle.click();assert.ok(!choices.hidden);toggle.click();assert.ok(choices.hidden);
 const buttons=[...d.querySelectorAll('.staff-shortcuts button')];
 assert.deepEqual(buttons.map(b=>b.textContent),['HR','Training','Task','Meeting','Note']);
 for(const [i,b] of buttons.entries()){
  assert.ok(choices.hidden);toggle.click();assert.ok(!choices.hidden);assert.match(b.getAttribute('aria-label'),/^Add /);
  b.click();assert.equal(ui.editing.kind,['hr','training','task','meeting','note'][i]);
  assert.equal(d.querySelector('#field-personId').value,'sample');assert.equal(d.querySelector('#field-team').value,'VA');ui.closeEditor();
 }
});

test('refresh restores each tab and waits for profile data; sign-out clears the view',()=>{
 const {ui,d}=setup(),storage=d.defaultView.sessionStorage;
 ui.restoreView('owner',storage);
 for(let index=0;index<10;index++){
   ui.go(index);
   const fresh=setup().ui;fresh.clear(false);fresh.restoreView('owner',storage);
   assert.equal(fresh.active,index);
 }
 const staff={...blank('staff'),id:'s1',title:'Private Name'};
 ui.setRecords([staff]);ui.go(5,'s1');
 assert.ok(!storage.getItem('urban-view').includes(staff.title));
 const fresh=setup().ui;fresh.restoreView('owner',storage);fresh.render();fresh.setRecords([staff]);
 assert.equal(fresh.personId,'s1');
 const other=setup().ui;other.restoreView('someoneElse',storage);assert.equal(other.active,0);
 fresh.clear();assert.equal(storage.getItem('urban-view'),null);
});
test('calendar refresh keeps week and date; callback wins over a different tab',()=>{
 const {ui,d}=setup(),storage=d.defaultView.sessionStorage;
 ui.restoreView('owner',storage);ui.calendarView='Week';ui.calendarDate=new Date(2027,2,10);ui.go(1);
 const fresh=setup().ui;fresh.restoreView('owner',storage);
 assert.equal(fresh.calendarView,'Week');assert.equal(fresh.calendarDate.getTime(),ui.calendarDate.getTime());
 ui.go(3);fresh.calendar.pending={};fresh.restoreView('owner',storage);assert.equal(fresh.active,1);
});

test('compact project date shares the tag row and pencil edits the original project',()=>{
 const {ui,d}=setup();
 ui.setRecords([{...blank('project'),team:'Me',id:'p',title:'Briefing',due:'2024-01-02',steps:[{text:'List',done:false}]}]);
 const card=d.querySelector('.record-card');
 assert.equal(card.querySelector('.record-status time').dateTime,'2024-01-02');
 assert.ok(card.querySelector('.overdue'));assert.equal(card.querySelector('.actions'),null);
 card.querySelector('[aria-label="Edit project"]').click();
 assert.equal(ui.editing.id,'p');
});

test('all record types share compact controls and inline dates',()=>{
 const {ui,d}=setup();
 for(const [page,kind] of [[0,'task'],[2,'meeting'],[2,'note'],[3,'project'],[4,'training'],[5,'staff'],[6,'protocol'],[8,'hr'],[9,'finance']]){
   const due=['staff','note'].includes(kind)?'':kind==='meeting'?'2027-01-01T09:30':'2027-01-01';
   ui.setRecords([{...blank(kind),team:'Me',id:'sample',title:'Sample',due}]);ui.go(page);
   const card=d.querySelector('.record-card');
   assert.equal(card.querySelectorAll('.record-head button svg').length,2);
   assert.ok(card.querySelector('[aria-label="Archive"]'));
   if(due)assert.equal(card.querySelector('.record-status time').dateTime,due);
   card.querySelector('.record-head button').click();
   assert.equal(ui.editing.kind,kind);ui.closeEditor();
 }
});

test('HR, expenses, meetings and notes have multi-file editors and compact file actions',async()=>{
 for(const [kind,page] of [['hr',8],['finance',9],['meeting',2],['note',2]]){
   const {ui,d}=setup();
   ui.go(page);ui.openEditor(kind);
   const input=d.querySelector('#record-files');assert.ok(input.multiple);
   const file=new File(['a,b'],'sample.csv');
   Object.defineProperty(input,'files',{value:[file]});
   d.querySelector('#field-title').value='Record';
   let sent;ui.store.save=async(r,files)=>{sent=files;};
   await ui.saveEditor();assert.equal(sent[0],file);
   ui.setRecords([{...blank(kind),id:'sample',title:'Record',files:[{name:'sample.csv',ext:'csv'},{name:'scan.jpg',ext:'jpg'}]}]);
   assert.equal(d.querySelectorAll('.file-row').length,2);
   assert.match(d.querySelector('.attachments').textContent,/Download.*Open image/);
 }
});

test('priority controls preserve filtered slots and override date order only on projects',async()=>{
 const {ui,d}=setup();
 const proto=d.defaultView.HTMLDialogElement.prototype;
 proto.showModal=function(){this.open=true};proto.close=function(){this.remove()};
 ui.projectOrder={ids:[],version:0};
 ui.setRecords(['A','B','C','D'].map((title,i)=>({...blank('project'),title,id:title,team:i===1?'VA':'CSR',due:'2027-01-0'+(i+1)})));
 ui.go(3);d.querySelector('#team').value='CSR';ui.render();
 ui.store.saveOrder=async(ids,version)=>{assert.equal(version,0);ui.projectOrder={ids,version:1};ui.render()};
 d.querySelector('#reorder').click();
 for(const label of ['Move up: D','Move down: D','Move to top: D'])d.querySelector('[aria-label="'+label+'"]').click();
 d.querySelector('.priority-editor .primary').click();await new Promise(r=>setTimeout(r,0));
 assert.deepEqual(ui.projectOrder.ids,['D','B','A','C']);
 assert.equal(d.querySelector('.record-head h2').textContent,'D');
 ui.go(0);assert.equal(d.querySelector('#reorder'),null);
});

test('remembering sign-in requires an explicit checkbox choice on a personal device',()=>{
 const {d}=setup();
 const input=d.querySelector('#remember-choice input');
 assert.equal(input.type,'checkbox');
 assert.equal(input.checked,false);
 assert.equal(input.autocomplete,'off');
 input.labels[0].click();
 assert.equal(input.checked,true);
 assert.match(d.querySelector('#remember-choice').textContent,/personal device/);
});

test('vendor return policies are visible, editable and searchable without contact fields',async()=>{
 const {ui,d,set,saved}=setup();ui.go(7);d.querySelector('#add').click();
 assert.deepEqual([...d.querySelectorAll('#fields label')].slice(0,2).map(l=>l.textContent),['Vendor name','Rep name (optional)']);
 assert.equal(d.querySelectorAll('[name=rep]').length,1);
 assert.equal(d.querySelector('[name=rep]').required,false);
 assert.equal(d.querySelector('[name=phone],[name=email]'),null);
 assert.equal(d.querySelector('[name=returns]').value,'Not confirmed');
 set('title','Supply Co');set('rep','Rae');set('services','Equipment');set('returns','Conditional');set('returnTerms','Unopened within 30 days');set('body','Minimum order');
 await ui.saveEditor();assert.equal(saved[0].kind,'vendor');
 assert.doesNotMatch(d.querySelector('#content').textContent,/Total shown expenses/);
 assert.match(d.querySelector('.record-status').textContent,/Returns: Conditional/);
 assert.match(d.querySelector('.record-card').textContent,/Unopened within 30 days/);
 const search=d.querySelector('#search');
 for(const q of ['rae','equipment','Supply','conditional','30 days','minimum','missing']){
   search.value=q;search.oninput();assert.equal(d.querySelectorAll('.record-card').length,q==='missing'?0:1);
 }
 ui.openEditor('vendor',saved[0]);assert.equal(d.querySelector('[name=rep]').value,'Rae');assert.equal(d.querySelector('[name=returns]').value,'Conditional');
});

test('vendors ignore team filters without resetting the selection elsewhere',()=>{
 const {ui,d}=setup(),team=d.querySelector('#team');
 team.value='CSR';
 const vendor={...blank('vendor'),title:'Supply',team:'Vets',id:'v',version:1};
 ui.setRecords([vendor]);ui.go(7);
 assert.ok(team.parentElement.hidden);
 assert.match(d.querySelector('#content').textContent,/Supply/);
 assert.doesNotMatch(d.querySelector('.record-status').textContent,/Vets/);
 for(const record of [null,vendor]){
   ui.openEditor('vendor',record);
   assert.equal(d.querySelector('#fields [name=team]'),null);ui.closeEditor();
 }
 ui.go(9);assert.equal(team.parentElement.hidden,false);assert.equal(team.value,'CSR');
 ui.openEditor('finance');assert.ok(d.querySelector('#fields [name=team]'));
});

test('Calendar + uses tapped date and saves directly without a meeting',async()=>{
 const {ui,d,set,saved}=setup();ui.go(1);assert.ok(d.querySelector('#add').hidden);
 let sent;ui.calendarDate=new Date(2026,11,15);
 Object.assign(ui.calendar,{token:'test',calendar:'work',calendars:[{id:'work'}],events:[],async createEvent(e){sent=e;},async refresh(){}});
 ui.go(1);d.querySelector('[data-date="2026-12-19"]').click();
 assert.equal(d.querySelector('#add').hidden,false);d.querySelector('#add').click();
 assert.equal(d.querySelector('[name=start]').value,'2026-12-19T09:00');
 set('title','Appointment');set('reminder','10');await ui.saveEditor();
 assert.equal(sent.title,'Appointment');assert.equal(sent.calendarId,'work');assert.equal(sent.reminder,'10');assert.equal(saved.length,0);assert.equal(ui.dialog.open,false);
});

test('Today confirms before archiving the entire linked project',async()=>{
 const {ui,d,saved}=setup();
 ui.setRecords([{...blank('project'),team:'Me',id:'p',title:'Briefing',steps:[{text:'List',done:false}]}]);
 const icon=d.querySelector('.record-card [aria-label="Archive"]');
 d.defaultView.confirm=msg=>{assert.match(msg,/entire project/);return false;};
 await icon.onclick();assert.equal(saved.length,0);
 d.defaultView.confirm=()=>true;await icon.onclick();
 assert.equal(saved[0].id,'p');assert.equal(saved[0].status,'archived');
 assert.equal(d.querySelector('.record-card'),null);
});

test('add and rename a team without losing a biweekly task draft or existing assignment',async()=>{
 const {ui,d,set,saved}=setup();
 const proto=d.defaultView.HTMLDialogElement.prototype;
 proto.showModal=function(){this.open=true};proto.close=function(){this.remove()};
 d.querySelector('#team').value='All teams';
 ui.store.saveTeams=async()=>{};
 ui.setTeams({labels:{},version:0});ui.openEditor('task');set('title','Payroll');set('repeat','biweekly');set('due','2027-01-01');
 assert.ok(d.querySelector('#field-team option[value=Me]'));
 async function manage(id,name){
   d.querySelector('.manage-teams').click();
   const dlg=d.querySelector('.teams-editor[open]');
   dlg.querySelector('select').value=id;dlg.querySelector('input').value=name;
   await dlg.querySelector('form').onsubmit({preventDefault(){}});
 }
 await manage('','Office');const id=d.querySelector('#field-team').value;
 assert.match(id,/^team_/);await ui.saveEditor();assert.equal(saved[0].team,id);assert.equal(saved[0].repeat,'biweekly');
 ui.openEditor('task',saved[0]);await manage(id,'Admin');
 assert.equal(d.querySelector('#field-team').value,id);assert.match(d.querySelector('.record-card').textContent,/Admin/);
 assert.equal(d.querySelector('#field-title').value,'Payroll');
});

test('Today and new tasks default to Me without changing existing assignments or staff visibility',()=>{
 const {ui,d}=setup(),team=d.querySelector('#team');
 const shared={...blank('task'),id:'t',title:'Shared'};
 ui.setRecords([shared,{...shared,id:'m',title:'Mine',team:'Me'}]);
 assert.equal(team.value,'Me');assert.doesNotMatch(d.querySelector('#content').textContent,/Shared/);
 team.value='All teams';team.onchange();assert.match(d.querySelector('#content').textContent,/Shared/);
 ui.openEditor('task',shared);assert.equal(d.querySelector('#field-team').value,'All teams');ui.closeEditor();
 ui.openEditor('task');assert.equal(d.querySelector('#field-team').value,'Me');ui.closeEditor();
 ui.go(5);ui.go(0);assert.equal(team.value,'Me');ui.go(5);assert.equal(team.value,'All teams');
});
