import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,validate,nextDue,completeTask,stepsFromText,filtered,meetingEvent} from '../private-app/domain.js';
const task=()=>({...blank('task'),title:'Review clinic',due:'2026-12-31'});
test('recurrence crosses year, week, leap month and short month boundaries',()=>{
 assert.equal(nextDue('2026-12-31','daily'),'2027-01-01');assert.equal(nextDue('2026-12-29','weekly'),'2027-01-05');
 assert.equal(nextDue('2028-01-31','monthly'),'2028-02-29');assert.equal(nextDue('2027-01-31','monthly'),'2027-02-28');assert.equal(nextDue('2026-12-31','monthly'),'2027-01-31');
});
test('one-off completes, repeat advances existing due date without losing details',()=>{
 const t=task();assert.equal(completeTask(t).status,'done');const r=completeTask({...t,repeat:'weekly',body:'Keep this'});assert.equal(r.status,'active');assert.equal(r.due,'2027-01-07');assert.equal(r.body,'Keep this');
});
test('invalid records and invalid recurrence dates are rejected',()=>{
 assert.throws(()=>validate(blank('staff')));assert.throws(()=>validate({...task(),due:'2026-02-30'}));assert.throws(()=>validate({...task(),repeat:'monthly',due:''}));assert.throws(()=>validate({...task(),kind:'hr',repeat:'daily'}));assert.throws(()=>validate({...task(),amount:NaN}));assert.throws(()=>validate({...task(),steps:[{text:'',done:true}]}));assert.throws(()=>validate({...task(),kind:'meeting',due:'2026-12-11T25:00'}));
});
test('checklist editing preserves completion, handles duplicate labels and new steps',()=>{
 assert.deepEqual(stepsFromText('Review\nNew\nReview',[{text:'Review',done:true},{text:'Review',done:false}]),[{text:'Review',done:true},{text:'New',done:false},{text:'Review',done:false}]);
});
test('filter excludes archived and isolates staff/team while including clinic-wide records',()=>{
 const records=[{...task(),team:'CSR',personId:'a'},{...task(),team:'VA',personId:'b'},{...task(),team:'CSR',status:'archived'},{...task(),title:'Whole clinic',team:'All teams'}];
 assert.equal(filtered(records,{kind:'task',team:'CSR'}).length,2);assert.equal(filtered(records,{personId:'a'}).length,1);assert.equal(filtered(records,{query:'whole'}).length,1);assert.equal(filtered(records,{archived:true}).length,4);
});
test('calendar export requires dated meeting and creates explicit one-hour event',()=>{
 assert.throws(()=>meetingEvent(task()));const event=meetingEvent({...blank('meeting'),title:'Meeting',due:'2026-12-15T10:30',body:'Agenda'});assert.equal(new Date(event.end.dateTime)-new Date(event.start.dateTime),3600000);assert.deepEqual(Object.keys(event).sort(),['end','start','summary']);
});

test('personal filter and biweekly recurrence across year boundary',()=>{
 const t={...task(),team:'Me',repeat:'biweekly',due:'2026-12-24'};
 validate(t);assert.equal(completeTask(t).due,'2027-01-07');
 assert.deepEqual(filtered([t,task()],{team:'Me'}),[t]);
});
