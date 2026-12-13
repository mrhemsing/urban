export const TEAMS = ['All teams', 'Me', 'CSR', 'Technicians', 'Vets', 'VA'];
export const returnOptions=['Not confirmed','Yes','No','Conditional'];
export const KINDS = ['staff','task','meeting','project','hr','training','protocol','finance','note','vendor'];
export const STATUSES = ['active','later','done','archived'];
export const LABELS = {staff:'Staff member',task:'Task',meeting:'Meeting',project:'Project',hr:'HR record',training:'Training record',protocol:'Library item',finance:'Expense',note:'Note',vendor:'Vendor / rep'};
export const attachmentKinds=['hr','finance','meeting','note'];
export const categories=['Printable checklists','Protocols & procedures','Training materials','Forms & templates','Clinic policies'];
export function blank(kind) {
  return {...(kind==='vendor'?{rep:'',returns:returnOptions[0],returnTerms:'',services:''}:kind==='protocol'?{category:categories[1],files:[]}:kind==='training'?{libraryId:'',trainedOn:'',assessment:''}:{}),kind,title:'',team:'All teams',personId:'',body:'',status:'active',due:'',repeat:'none',amount:0,steps:[],version:0};
}
export function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y,m,d] = value.split('-').map(Number);
  const date = new Date(y,m-1,d);
  return date.getFullYear()===y && date.getMonth()===m-1 && date.getDate()===d;
}
export function validate(record) {
  if(record.kind==='vendor'){
    for(const [key,max] of Object.entries({rep:160,returnTerms:2000,services:300})){
      if(typeof record[key]!=='string'||record[key].length>max)throw Error('Check vendor details.');
    }
    if(!returnOptions.includes(record.returns))throw Error('Choose a return policy.');
  }
  if (!KINDS.includes(record.kind)) throw new Error('Choose a valid record type.');
  if (!record.title?.trim() || record.title.length > 160) throw new Error('Enter a title of 1–160 characters.');
  if ((!TEAMS.includes(record.team) && !(typeof record.team==='string' && /^team_[a-f0-9]{32}$/.test(record.team))) || !STATUSES.includes(record.status)) throw new Error('Choose a valid team and status.');
  if (typeof record.personId !== 'string' || record.personId.length>128) throw new Error('Choose a valid staff member.');
  if (typeof record.body !== 'string' || record.body.length > 20000) throw new Error('Notes must be under 20,000 characters.');
  if (!['none','daily','weekly','biweekly','monthly'].includes(record.repeat)) throw new Error('Choose a valid repeat interval.');
  if (record.kind !== 'task' && record.repeat !== 'none') throw new Error('Only tasks can repeat.');
  if (record.due) {
    if (record.kind==='meeting') {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(record.due) || !validDate(record.due.slice(0,10)) || Number(record.due.slice(11,13))>23 || Number(record.due.slice(14))>59) throw new Error('Enter a valid meeting date and time.');
    } else if (!validDate(record.due)) throw new Error('Enter a valid due date.');
  }
  if (record.repeat!=='none' && !record.due) throw new Error('Repeating tasks need a due date.');
  if (!Number.isFinite(record.amount) || record.amount<0 || record.amount>1e9) throw new Error('Enter a valid non-negative amount.');
  if (!Array.isArray(record.steps) || record.steps.length>100 || record.steps.some(s=>!s || typeof s.text!=='string' || !s.text.trim() || s.text.length>300 || typeof s.done!=='boolean')) throw new Error('Use up to 100 checklist steps, each under 300 characters.');
  if(record.trainedOn&&!validDate(record.trainedOn))throw new Error('Choose a valid training date.');
  return record;
}
export function dateString(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function nextDue(value, cadence) {
  if (!validDate(value)) throw new Error('A valid due date is required.');
  const [y,m,d] = value.split('-').map(Number);
  const date = new Date(y,m-1,d,12);
  if (cadence==='monthly') {date.setDate(1);date.setMonth(date.getMonth()+1);date.setDate(Math.min(d,new Date(date.getFullYear(),date.getMonth()+1,0).getDate()));}
  else if (cadence==='biweekly') date.setDate(date.getDate()+14);
  else if (cadence==='daily'||cadence==='weekly') date.setDate(date.getDate()+(cadence==='daily'?1:7));
  else throw new Error('Choose a repeat interval.');
  return dateString(date);
}
export function completeTask(record) {
  if (record.repeat==='none') return {...record,status:'done'};
  return {...record,status:'active',due:nextDue(record.due,record.repeat)};
}
export function stepsFromText(text, previous=[]) {
  const unused = [...previous];
  return text.split('\n').map(s=>s.trim()).filter(Boolean).map(text=>{
    const index=unused.findIndex(s=>s.text===text);
    return index<0 ? {text,done:false} : unused.splice(index,1)[0];
  });
}
export function filtered(records,{kind,team='All teams',query='',personId='',archived=false}) {
  const q=query.trim().toLowerCase();
  return records.filter(r=>(!kind || r.kind===kind) && (archived || r.status!=='archived') && (team==='All teams'||r.team===team||(team!=='Me'&&r.team==='All teams')) && (!personId||r.personId===personId) && `${r.title} ${r.body} ${r.kind==="vendor"?[r.rep,r.returns,r.returnTerms,r.services].join(" "):""} ${r.category||""} ${r.files?.map(f=>f.name).join(' ')||''}`.toLowerCase().includes(q));
}
export function meetingEvent(record) {
  validate(record);
  if(record.kind!=='meeting'||!record.due) throw new Error('Set the meeting date and time first.');
  const start=new Date(record.due);
  const end=new Date(start.getTime()+60*60*1000);
  return {summary:record.title,description:record.body,start:{dateTime:start.toISOString()},end:{dateTime:end.toISOString()}};
}
