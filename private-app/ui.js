import {returnOptions} from './domain.js';
import {attachmentKinds,categories,TEAMS, LABELS, blank, validate, dateString, completeTask, stepsFromText, filtered} from './domain.js';
export const SECTIONS = [
  ['Today & Tasks','task','One-off and repeating tasks. Completing a repeat advances its due date.'],
  ['Calendar',null,'Connect only the dedicated Urban account and choose its work calendar.'],
  ['Meetings & Notes','meeting','Meeting agendas, notes and follow-ups.'],
  ['Projects & Goals','project','Current projects, checklist progress and goals for later.'],
  ['Training','training','Track staff progress, competency and retraining dates.'],
  ['Staff Directory','staff','Individual profiles and the records linked to each person.'],
  ['Protocols & Library','protocol','Find printable checklists, forms and procedures.'],
  ['Vendors & Reps','vendor','Check return policies and important vendor notes.'],
  ['HR','hr','Private onboarding, review and leave notes.'],
  ['Financials','finance','Expenses and financial review notes.']
];
export class WorkspaceUI {
  constructor(document,store,calendar){
    this.d=document;this.store=store;this.calendar=calendar;this.records=[];this.active=0;this.personId='';this.editing=null;this.busy=false;this.session=0;
    this.content=this.$('#content');this.dialog=this.$('#editor');
    SECTIONS.forEach(([title],i)=>this.button(this.$('nav'),title,()=>this.go(i)));
    this.teamLabels=new Map(TEAMS.map(t=>[t,t]));this.fillTeams(this.$('#team'),'Me');
    this.$('#team').onchange=()=>{this.personId='';this.render();};
    this.$('#search').oninput=()=>this.render();this.$('#archived').onchange=()=>this.render();
    const picker=this.el('dialog','',this.d.body,'meeting-picker');
    this.picker=picker;
    picker.setAttribute('aria-label','Add meeting or note');
    for(const [kind,label] of [['meeting','Add Meeting'],['note','Add Note']]){
      this.button(picker,label,()=>{picker.close();this.openEditor(kind);},true);
    }
    this.button(picker,'Cancel',()=>picker.close());
    this.$('#add').onclick=()=>this.active===1?this.openEvent():this.active===2?picker.showModal():this.openEditor(SECTIONS[this.active][1]);
    this.$('#cancel').onclick=this.$('#close-editor').onclick=()=>this.closeEditor();
    this.dialog.addEventListener('cancel',e=>{if(this.busy)e.preventDefault();});
    this.$('#edit-form').onsubmit=e=>{e.preventDefault();this.saveEditor();};
  }
  $(selector){return this.d.querySelector(selector);}
  el(tag,text,parent,className){const e=this.d.createElement(tag);e.textContent=text;if(className)e.className=className;parent.append(e);return e;}
  button(parent,label,handler,primary=false){const b=this.el('button',label,parent,primary?'primary':'');b.type='button';b.onclick=handler;return b;}
  card(title,wide=false){const a=this.el('article','',this.content,wide?'wide':'');if(title)this.el('h2',title,a);return a;}
  message(text){this.$('#message').textContent=text;}
  restoreView(uid,storage){
    this.viewStore=storage;
    this.viewOwner=uid;
    try{
      const saved=JSON.parse(storage.getItem('urban-view'));
      if(saved?.uid===uid){
        const index=SECTIONS.findIndex(([,kind])=>(kind||'calendar')===saved.section);
        this.active=index<0?0:index;
        if(saved.section==='staff'&&typeof saved.profile==='string')this.pendingProfile=saved.profile;
        if(saved.section==='calendar'&&Number.isFinite(saved.date)&&Number.isFinite(new Date(saved.date).getTime())){
          this.calendarDate=new Date(saved.date);
          this.calendarView=saved.mode==='Week'?'Week':'Month';
        }
      }
    }catch{}
    if(this.active!==0)this.$('#team').value='All teams';
    if(this.calendar.pending){this.active=1;this.pendingProfile='';}
  }
  rememberView(){
    if(!this.viewOwner)return;
    const section=SECTIONS[this.active][1]||'calendar';
    const data={uid:this.viewOwner,section};
    if(section==='staff')data.profile=this.personId||this.pendingProfile||'';
    if(section==='calendar'){data.mode=this.calendarView;data.date=this.calendarDate?.getTime();}
    try{this.viewStore.setItem('urban-view',JSON.stringify(data));}catch{}
  }
  setRecords(records){
    this.records=records;
    if(this.pendingProfile){
      if(records.some(r=>r.kind==='staff'&&r.id===this.pendingProfile))this.personId=this.pendingProfile;
      this.pendingProfile='';
    }
    this.render();
  }
  clear(forgetCalendar=true){
    if(forgetCalendar){try{this.viewStore?.removeItem('urban-view');}catch{}}
    this.$('.teams-editor')?.remove();this.setTeams(null,false);this.$('#team').value='Me';
    this.projectOrder=null;this.d.querySelector('.priority-editor')?.remove();
    this.viewOwner=null;this.pendingProfile='';this.active=0;this.calendarDate=null;this.calendarView=null;
    this.session++;if(this.picker.open)this.picker.close();this.d.querySelectorAll('.pdf-viewer').forEach(v=>v.close());this.records=[];this.personId='';this.editing=null;if(forgetCalendar)this.calendar.disconnect();else this.calendar.reset?.();this.dialog.close();this.$('#fields').replaceChildren();this.$('#search').value='';this.$('#identity').textContent='';this.content.replaceChildren();this.message('');}
  go(index,personId=''){
    const team=this.$('#team');
    if(index===0&&this.active!==0)team.value='Me';
    else if(index!==0&&this.active===0&&team.value==='Me')team.value='All teams';
    this.pendingProfile='';this.active=index;this.personId=personId;this.$('#search').value='';this.render();this.$('#heading').focus();}
  render(){
    this.rememberView();
    const [title,kind,description]=SECTIONS[this.active];
    this.content.replaceChildren();this.$('#heading').textContent=title;this.$('#description').textContent=description;
    this.d.querySelectorAll('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===this.active)));
    this.$('#add').hidden=!kind&&!this.calendar.calendar;this.$('#add').title=this.$('#add').ariaLabel=this.active===1?'Add calendar event':this.active===2?'Add meeting or note':`Add ${LABELS[kind]?.toLowerCase()||'record'}`;
    this.$('#filters').hidden=this.active===1;
    this.$('#description').hidden=this.active===1;
    this.$('#calendar-settings')?.remove();
    this.$('#reorder')?.remove();
    if(this.active===1){this.renderCalendar();return;}
    if(this.personId && kind==='staff'){this.renderPerson();return;}
    this.$('#team').parentElement.hidden=kind==='vendor';
    let records=filtered(this.records,{kind,team:kind==='vendor'?'All teams':this.$('#team').value,query:this.$('#search').value,archived:this.$('#archived').checked});
    if(kind==='protocol'){
      const bar=this.card('Document type',true);
      const select=this.el('select','',bar);select.setAttribute('aria-label','Document type');
      for(const c of ['All documents',...categories])this.el('option',c,select);
      select.value=this.category||'All documents';
      select.onchange=()=>{this.category=select.value;this.render();};
      if(this.category&&this.category!=='All documents')records=records.filter(r=>(r.category||categories[1])===this.category);
    }
    if(this.active===0){
      const q=this.$('#search').value.trim().toLowerCase();
      const projects=filtered(this.records,{kind:'project',team:this.$('#team').value});
      records.push(...projects.filter(r=>r.status==='active' && r.steps.some(s=>!s.done && (r.title.toLowerCase().includes(q)||s.text.toLowerCase().includes(q)))));
    }
    if(this.active===2){records.push(...filtered(this.records,{kind:'note',team:this.$('#team').value,query:this.$('#search').value,archived:this.$('#archived').checked}));
    }
    records.sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||a.title.localeCompare(b.title));
    if(kind==='project'){
      const ranks=new Map((this.projectOrder?.ids||[]).map((id,i)=>[id,i]));
      records.sort((a,b)=>(ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity));
      const visible=records.filter(r=>r.status!=='archived');
      if(visible.length>1){
        const reorder=this.button(this.$('#filters'),'Reorder',()=>this.reorderProjects(visible,ranks));
        reorder.id='reorder';reorder.disabled=!this.projectOrder;
        if(!this.projectOrder)reorder.title='Waiting for saved priorities';
      }
    }
    if(kind==='vendor') records.sort((a,b)=>a.title.localeCompare(b.title)||a.rep.localeCompare(b.rep));
    if(!records.length){const a=this.card('Nothing here yet',true);this.el('p',kind==='vendor'?'Add a vendor or try a different search.':'Add your first record, or adjust the team and search filters.',a,'muted');}
    if(kind==='finance' && records.length){const a=this.card('Total shown expenses',true);this.el('p',new Intl.NumberFormat(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}).format(records.filter(r=>r.status!=='archived').reduce((total,r)=>total+r.amount,0)),a,'metric');this.el('p','Amounts use your clinic’s currency. This is an expense log, not a bank connection or accounting system.',a,'muted');}
    records.forEach(r=>this.renderRecord(r));
  }
  reorderProjects(visible,ranks){
    const epoch=this.session,version=this.projectOrder.version;
    const all=this.records.filter(r=>r.kind==='project').sort((a,b)=>
      (ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity)||
      (a.due||'9999').localeCompare(b.due||'9999')||a.title.localeCompare(b.title));
    const included=new Set(visible.map(r=>r.id));
    const rows=visible.slice();
    const panel=this.el('dialog','',this.d.body,'priority-editor');
    panel.setAttribute('aria-label','Reorder projects and goals');
    panel.onclose=()=>panel.remove();
    this.el('h2','Reorder priorities',panel);
    this.el('p','Highest priority first. Only the projects shown will move.',panel,'muted');
    const list=this.el('ol','',panel);
    const status=this.el('div','',panel);status.setAttribute('role','status');
    const draw=()=>{
      list.replaceChildren();
      rows.forEach((r,i)=>{
        const row=this.el('li','',list);
        this.el('span',(i+1)+'. '+r.title,row);
        for(const [text,label,target] of [['Top','Move to top',0],['↑','Move up',i-1],['↓','Move down',i+1]]){
          const button=this.button(row,text,()=>{
            rows.splice(i,1);rows.splice(target,0,r);draw();
            const moved=list.children[target];moved.focus();moved.scrollIntoView?.({block:'nearest'});
            status.textContent=r.title+' moved to '+(target+1)+' of '+rows.length;
          });
          row.tabIndex=-1;button.disabled=target<0||target>=rows.length||target===i;
          button.setAttribute('aria-label',label+': '+r.title);
        }
      });
    };
    draw();
    const controls=this.el('div','',panel,'actions');
    const cancel=this.button(controls,'Cancel',()=>panel.close());
    const save=this.button(controls,'Save order',async()=>{
      let n=0;
      const ids=all.map(r=>included.has(r.id)?rows[n++].id:r.id);
      save.disabled=cancel.disabled=list.inert=true;
      try{
        await this.store.saveOrder(ids,version);
        if(epoch!==this.session)return;
        panel.close();this.message('Priority order saved.');
      }catch(error){status.textContent=error.message;}
      finally{save.disabled=cancel.disabled=list.inert=false;}
    },true);
    panel.oncancel=e=>{if(save.disabled)e.preventDefault();};
    panel.showModal();
  }
  documentActions(parent,item,file){
    const pdf=!file.ext||file.ext==='pdf';
    const image=['jpg','jpeg','png'].includes(file.ext);
    const open=this.button(parent,pdf?'Open PDF / Print':image?'Open image':'Download',()=>this.run(open,async()=>{
      const epoch=this.session;
      const blob=await this.store.attachment(item.id,file);
      if(epoch!==this.session)return;
      const url=URL.createObjectURL(blob);
      if(!pdf&&!image){
        const link=this.el('a','',this.d.body);link.download=file.name;link.href=url;link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);return;
      }
      const viewer=this.el('dialog','',this.d.body,'pdf-viewer');
      this.button(viewer,'Close',()=>viewer.close());
      const download=this.el('a',pdf?'Download PDF':'Download image',viewer);download.href=url;download.download=file.name;
      const tab=this.el('a','Open in new tab',viewer);tab.href=url;tab.target='_blank';tab.rel='noopener';
      if(pdf)this.el('p','Use the PDF viewer’s Print option. On a phone, open in a new tab or download first.',viewer,'muted');
      const frame=this.el(pdf?'iframe':'img','',viewer);frame.title=item.title;frame.src=url;
      viewer.onclose=()=>{URL.revokeObjectURL(url);viewer.remove();};
      viewer.showModal();
    }));
  }
  renderRecord(record){
    const linked=this.active===0 && record.kind==='project';
    const a=this.card(linked?'Project: '+record.title:record.title);
    a.classList.add('record-card');
    const head=this.el('div','',a,'record-head');
    head.append(a.querySelector('h2'));
    const icon=(label,path,click)=>{
      const button=this.button(head,'',click);
      button.title=label;button.setAttribute('aria-label',label);
      const svg=this.$('#add svg').cloneNode(true);
      svg.querySelector('path').setAttribute('d',path);
      button.append(svg);
      return button;
    };
    icon('Edit '+LABELS[record.kind].toLowerCase(),'M15 5l4 4M4 20l4-1L21 6a2.83 2.83 0 0 0-4-4L4 15l-1 5z',()=>this.openEditor(record.kind,record));
    {
      const archived=record.status==='archived';
      const archive=icon(archived?'Restore':'Archive',archived?'M4 10a8 8 0 1 1 1 7 M4 4v6h6':'M3 4h18v4H3z M5 8v12h14V8 M10 12h4',
        ()=>{
          if(linked&&!this.d.defaultView.confirm('Archive the entire project “'+record.title+'”? This removes it from Today & Tasks. Restore it under Projects & Goals → Show archived.'))return;
          return this.update({...record,status:archived?'active':'archived'},archive);
        });
    }
    const tags=this.el('div','',a,'record-status');
    if(record.kind!=='vendor')this.el('span',this.teamLabels.get(record.team)||'Team',tags,'tag');
    this.el('span',record.status,tags,record.status==='active'?'tag is-active':'tag');
    if(record.repeat!=='none')this.el('span',`Repeats ${record.repeat}`,tags,'tag');
    if(record.due){
      const prefix=record.kind==='meeting'?'Meeting: ':'Due: ';
      const due=this.el('time',prefix+record.due.replace('T',' · '),tags,'record-date');
      due.dateTime=record.due;
      if(record.due.slice(0,10)<dateString(new Date())&&record.status==='active')this.el('span','Overdue',tags,'tag overdue');
    }
    if(record.personId){const person=this.records.find(r=>r.id===record.personId&&r.kind==='staff');if(person)this.button(a,`Staff: ${person.title}`,()=>this.go(SECTIONS.findIndex(([,kind])=>kind==='staff'),person.id));}
    if(record.kind==='vendor'){
      if(record.rep||record.services)this.el('p',[record.rep,record.services].filter(Boolean).join(' · '),a,'record-meta');
      this.el('span','Returns: '+record.returns,a.querySelector('.record-status'),'tag');
      if(record.returnTerms)this.el('p',record.returnTerms,a,'body-copy');
    }
    if(record.kind==='finance')this.el('p',record.amount.toFixed(2),a,'metric');
    if(!linked && record.body){const details=this.el('details','',a);this.el('summary',record.kind==='protocol'?'Read protocol':'Read details / notes',details);this.el('p',record.body,details,'body-copy');}
    if(attachmentKinds.includes(record.kind)&&record.files?.length){
      const list=this.el('details','',a,'attachments');
      this.el('summary','Attachments ('+record.files.length+')',list);
      for(const file of record.files){
        const row=this.el('div','',list,'file-row');
        this.el('span',file.name,row);this.documentActions(row,record,file);
      }
    }
    if(record.kind==='protocol'){
      this.el('span',record.category||categories[1],tags,'tag');
      const files=record.files||[];
      if(files.length){
        const latest=files.at(-1);
        this.el('p',latest.name+' · v'+files.length+' · Updated '+new Date(latest.date).toLocaleDateString(),a,'record-meta');
        this.documentActions(a,record,latest);
        if(files.length>1){
          const history=this.el('details','',a);this.el('summary','Previous versions',history);
          files.slice(0,-1).reverse().forEach((file,i)=>{
            this.el('p','v'+(files.length-i-1)+' · '+file.name+' · '+new Date(file.date).toLocaleDateString(),history);
            this.documentActions(history,record,file);
          });
        }
      }
    }
    if(record.kind==='training'){
      if(record.trainedOn)this.el('p','Trained: '+record.trainedOn,a);
      if(record.assessment)this.el('p','Competency: '+record.assessment,a);
      if(record.libraryId){
        const item=this.records.find(r=>r.kind==='protocol'&&r.id===record.libraryId);
        this.el('p',item?'Library: '+item.title+(item.status==='archived'?' (archived)':''):'Library item unavailable',a);
        if(item?.files?.length)this.documentActions(a,item,item.files.at(-1));
        else if(item?.body)this.el('p',item.body,a,'body-copy');
      }
    }
    if(record.steps.length){
      a.classList.add('checklist-card');
      if(record.steps.length>1){
        const total=record.steps.length;
        const done=record.steps.filter(s=>s.done).length;
        const label=done+' of '+total+' completed';
        this.el('div',label,a,'progress-count');
        const bar=this.el('progress','',a);
        bar.max=total;bar.value=done;bar.setAttribute('aria-label',label);
      }
      record.steps.forEach((step,index)=>{
        if(linked && step.done)return;
        const label=this.el('label','',a,'row');const input=this.el('input','',label);input.type='checkbox';input.checked=step.done;input.disabled=record.status==='archived';this.el('span',step.text,label);
        input.onchange=()=>this.update({...record,steps:record.steps.map((s,n)=>n===index?{...s,done:input.checked}:s)},input);
      });
    }
    if(linked)return;
    const actions=this.el('div','',a,'actions');
    if(record.kind==='staff'&&this.personId!==record.id)this.button(actions,'Open profile',()=>this.go(SECTIONS.findIndex(([,kind])=>kind==='staff'),record.id),true);
    if(record.kind==='task' && record.status==='active'){
      const b=this.button(actions,record.repeat==='none'?'Complete task':'Complete occurrence',()=>this.update(completeTask(record),b));
    }
    if(record.kind==='meeting' && this.calendar.calendar && record.status!=='archived'){
      const b=this.button(actions,'Send / update in work calendar',()=>this.run(b,async()=>{await this.calendar.exportMeeting(record);this.message('Meeting saved to the selected work calendar as a 1-hour event.');}));
      this.el('p','Only the title, date and time are sent. Notes and attachments stay in Urban. Archiving here does not cancel the Google event.',a,'record-meta');
    }
    if(!actions.childElementCount)actions.remove();
    return a;
  }
  renderPerson(){
    const person=this.records.find(r=>r.id===this.personId&&r.kind==='staff');
    if(!person){this.personId='';this.render();return;}
    const intro=this.card('Individual staff profile',true);this.button(intro,'Back to staff directory',()=>this.go(SECTIONS.findIndex(([,kind])=>kind==='staff')));
    this.el('p','Staff details and all linked HR, training, meeting and task records.',intro,'muted');
    this.renderRecord(person);
    this.$('#add').hidden=true;
    const actions=this.card('',true);
    const heading=this.el('div','',actions,'staff-record-heading');
    this.el('h2','Staff Records',heading);
    const toggle=this.button(heading,'',()=>expand(shortcuts.hidden),true);
    toggle.classList.add('icon');
    toggle.setAttribute('aria-label','Add staff record');
    toggle.setAttribute('aria-controls','staff-choices');
    toggle.append(this.$('#add svg').cloneNode(true));
    const shortcuts=this.el('div','',actions,'staff-shortcuts');
    shortcuts.id='staff-choices';
    const expand=open=>{
      shortcuts.hidden=!open;
      toggle.setAttribute('aria-expanded',String(open));
    };
    expand(false);
    shortcuts.onkeydown=e=>{if(e.key==='Escape'){expand(false);toggle.focus();}};
    for(const [kind,label] of [['hr','HR'],['training','Training'],['task','Task'],['meeting','Meeting'],['note','Note']]){
      const b=this.button(shortcuts,label,()=>{expand(false);toggle.focus();this.openEditor(kind,{...blank(kind),personId:person.id,team:person.team});});

      b.setAttribute('aria-label','Add '+LABELS[kind]);
    }
    const linked=this.records.filter(r=>r.personId===person.id&&(this.$('#archived').checked||r.status!=='archived'));
    if(!linked.length)this.el('p','No linked records yet. Tap + to add one.',actions,'muted');
    linked.forEach(r=>this.renderRecord(r));
  }
  field(name,label,type,value,choices){
    const l=this.el('label',label,this.$('#fields'));
    const e=this.el(type==='textarea'?'textarea':choices?'select':'input','',l);e.name=name;e.id=`field-${name}`;
    if(choices){choices.forEach(([value,text])=>{const o=this.el('option',text,e);o.value=value;});}else if(type!=='textarea')e.type=type;
    e.value=value??'';return e;
  }
  fillTeams(select,value=select.value){
    select.replaceChildren();
    for(const [id,label] of this.teamLabels)this.el('option',label,select).value=id;
    if(value&&!this.teamLabels.has(value))this.el('option','Team (loading…)',select).value=value;
    select.value=value||'All teams';
  }
  setTeams(settings,render=true){
    this.teamSettings=settings;
    this.teamLabels=new Map(TEAMS.map(t=>[t,t]));
    for(const [id,label] of Object.entries(settings?.labels||{})){
      if(id!=='All teams'&&id!=='Me'&&(TEAMS.includes(id)||/^team_[a-f0-9]{32}$/.test(id))&&typeof label==='string')this.teamLabels.set(id,label);
    }
    this.fillTeams(this.$('#team'));
    const team=this.$('#field-team');
    if(team){this.fillTeams(team);this.$('.manage-teams').disabled=!settings;}
    if(render)this.render();
  }
  manageTeams(team){
    const {version,labels}=this.teamSettings;
    const dialog=this.el('dialog','',this.d.body,'teams-editor');
    dialog.onclose=()=>dialog.remove();
    this.el('h2','Manage teams',dialog);
    const form=this.el('form','',dialog);
    const choice=this.el('select','',this.el('label','Add or rename',form));
    this.el('option','Add new team',choice).value='';
    for(const [id,label] of this.teamLabels)if(!['All teams','Me'].includes(id))this.el('option',label,choice).value=id;
    const input=this.el('input','',this.el('label','Team name',form));
    input.required=true;input.maxLength=48;
    choice.onchange=()=>{input.value=this.teamLabels.get(choice.value)||'';input.focus();};
    const error=this.el('p','',form);error.setAttribute('role','alert');
    const actions=this.el('div','',form,'actions');
    const save=this.el('button','Save team',actions,'primary');save.type='submit';
    const cancel=this.button(actions,'Cancel',()=>dialog.close());
    dialog.oncancel=e=>{if(save.disabled)e.preventDefault();};
    form.onsubmit=async e=>{
      e.preventDefault();if(save.disabled)return;
      const name=input.value.trim(),id=choice.value||'team_'+crypto.randomUUID().replaceAll('-','');
      if(!name||[...this.teamLabels].some(([key,label])=>key!==id&&label.toLowerCase()===name.toLowerCase())){
        error.textContent='Enter a unique team name.';return;
      }
      const updated={...labels,[id]:name};
      save.disabled=cancel.disabled=choice.disabled=input.disabled=true;
      try{
        await this.store.saveTeams(updated,version);
        if(!dialog.isConnected)return;
        if((this.teamSettings?.version??0)<=version)this.setTeams({labels:updated,version:version+1});
        if(!choice.value)team.value=id;
        dialog.close();team.focus();
      }catch(err){error.textContent=err.message;}
      finally{save.disabled=cancel.disabled=choice.disabled=input.disabled=false;}
    };
    dialog.showModal();input.focus();
  }
  openEvent(){
    const calendarId=this.calendar.calendar;
    if(!calendarId)return;
    this.editing={kind:'event',calendarId,eventId:crypto.randomUUID().replaceAll('-','')};
    const fields=this.$('#fields');fields.replaceChildren();this.$('#form-error').textContent='';
    this.$('#editor-heading').textContent='Add calendar event';
    const name=this.calendar.calendars.find(c=>c.id===calendarId)?.summary||calendarId;
    this.el('p','Saves directly to Google Calendar: '+name,fields,'muted');
    const title=this.field('title','Event title','text','');title.required=true;title.maxLength=160;
    const day=this.$('.calendar-day[aria-pressed="true"]')?.dataset.date||dateString(this.calendarDate);
    this.field('start','Start (device time)','datetime-local',day+'T09:00').required=true;
    const duration=this.field('duration','Duration (minutes)','number','60');
    duration.required=true;duration.min=1;duration.max=1440;
    this.field('reminder','Reminder','select','default',[['default','Calendar default'],['none','None'],['0','At start'],['10','10 minutes before'],['30','30 minutes before'],['60','1 hour before'],['1440','1 day before']]);
    this.field('notes','Notes (visible on calendar)','textarea','').maxLength=5000;
    this.dialog.showModal();title.focus();
  }
  openEditor(kind,record=null){
    this.editing=structuredClone(record||blank(kind));
    if(!record&&kind==='task')this.editing.team='Me';
    this.$('#fields').replaceChildren();this.$('#form-error').textContent='';
    this.$('#editor-heading').textContent=`${record?.id?'Edit':'Add'} ${LABELS[kind].toLowerCase()}`;
    const title=this.field('title',kind==='staff'?'Full name':kind==='vendor'?'Vendor name':'Title','text',this.editing.title);title.required=true;title.maxLength=160;
    if(kind==='vendor')this.field('rep','Rep name (optional)','text',this.editing.rep).maxLength=160;
    if(kind!=='vendor'){
      const team=this.field('team','Team','select',this.editing.team,[]);
      this.fillTeams(team,this.editing.team);
      const manage=this.button(this.$('#fields'),'Manage teams',()=>this.manageTeams(team));
      manage.className='manage-teams';manage.disabled=!this.teamSettings;
    }
    this.field('status','Status','select',this.editing.status,['active','later','done','archived'].map(s=>[s,s]));
    if(kind==='vendor'){
      this.field('services','Products / services','text',this.editing.services).maxLength=300;
      this.field('returns','Accepts returns?','select',this.editing.returns,returnOptions.map(v=>[v,v]));
      this.field('returnTerms','Return deadlines, conditions & exceptions','textarea',this.editing.returnTerms).maxLength=2000;
    }else if(kind!=='staff'){
      const people=this.records.filter(r=>r.kind==='staff'&&(r.status!=='archived'||r.id===this.editing.personId));
      const choices=[['','Not linked to a person'],...people.map(p=>[p.id,p.title])];
      if(this.editing.personId&&!people.some(p=>p.id===this.editing.personId))choices.push([this.editing.personId,'Unavailable staff record']);
      this.field('personId','Staff member (optional)','select',this.editing.personId,choices);
    }
    if(!['staff','note','vendor'].includes(kind))this.field('due',kind==='meeting'?'Date & time (your device timezone; calendar export lasts 1 hour)':kind==='training'?'Next review / retraining date':'Due / review date',''+(kind==='meeting'?'datetime-local':'date'),this.editing.due);
    if(kind==='task')this.field('repeat','Repeat','select',this.editing.repeat,['none','daily','weekly','biweekly','monthly'].map(s=>[s,s==='biweekly'?'Biweekly (every 2 weeks)':s]));
    if(kind==='finance'){const amount=this.field('amount','Expense amount (clinic currency)','number',this.editing.amount);amount.min=0;amount.max=1e9;amount.step='0.01';amount.required=true;}
    const body=this.field('body',kind==='vendor'?'Other important notes':kind==='staff'?'Role, contact details & manager notes':kind==='protocol'?'Protocol text, owner & document references':'Notes / details','textarea',this.editing.body);body.maxLength=20000;
    if(attachmentKinds.includes(kind)){
      const label=this.el('label','Attach files',this.$('#fields'));
      const input=this.el('input','',label);input.id='record-files';input.type='file';input.multiple=true;
      input.accept='.pdf,.jpg,.jpeg,.png,.docx,.xlsx,.csv';
      this.el('small','PDF, JPG, PNG, DOCX, XLSX or CSV · up to 8 files, 5 MB total per save.',label);
      if(this.editing.files?.length)this.el('p','Already attached: '+this.editing.files.map(f=>f.name).join(', '),this.$('#fields'),'record-meta');
    }
    if(kind==='protocol'){
      this.field('category','Document type','select',this.editing.category||categories[1],categories.map(c=>[c,c]));
      const label=this.el('label',this.editing.files?.length?'Upload a new version (PDF, up to 5 MB)':'Attach PDF (up to 5 MB)',this.$('#fields'));
      const input=this.el('input','',label);input.type='file';input.accept='application/pdf,.pdf';input.id='library-file';
      input.onchange=()=>{if(!title.value&&input.files[0])title.value=input.files[0].name.replace(/\.pdf$/i,'').slice(0,160);};
    }
    if(kind==='training'){
      const items=this.records.filter(r=>r.kind==='protocol'&&(r.status!=='archived'||r.id===this.editing.libraryId));
      const options=[['','No document'],...items.map(r=>[r.id,r.title+' · '+(this.teamLabels.get(r.team)||'Team')])];
      if(this.editing.libraryId&&!items.some(r=>r.id===this.editing.libraryId))options.push([this.editing.libraryId,'Unavailable document']);
      this.field('libraryId','Library document','select',this.editing.libraryId,options);
      this.field('trainedOn','Training date','date',this.editing.trainedOn);
      this.field('assessment','Competency','select',this.editing.assessment,[['','Not assessed'],...['Needs training','In progress','Needs practice','Competent','Retraining needed'].map(v=>[v,v])]);
    }
    if(['task','project','hr'].includes(kind)){const steps=this.field('steps','Checklist — one step per line','textarea',this.editing.steps.map(s=>s.text).join('\n'));steps.maxLength=30000;}
    if(!this.dialog.open)this.dialog.showModal();title.focus();
  }
  closeEditor(){if(!this.busy){this.dialog.close();this.editing=null;this.$('#fields').replaceChildren();}}
  async saveEditor(){
    if(this.busy||!this.editing)return;
    const epoch=this.session;
    const form=this.$('#edit-form');if(!form.reportValidity())return;
    const record={...this.editing};
    this.$('#fields').querySelectorAll('[name]').forEach(e=>{
      record[e.name]=e.name==='amount'?Number(e.value):e.name==='steps'?stepsFromText(e.value,record.steps):e.value;
    });
    this.busy=true;this.$('#save').disabled=true;this.$('#cancel').disabled=true;this.$('#close-editor').disabled=true;
    try {
      if(record.kind==='event'){
        await this.calendar.createEvent(record);
        if(epoch!==this.session)return;
        this.busy=false;this.closeEditor();
        this.calendarDate=new Date(record.start);this.calendarRange();
        this.message('Event saved to Google Calendar.');
        try{await this.calendar.refresh();}
        catch{if(epoch===this.session)this.message('Event saved. Refresh Calendar to see it.');}
        if(epoch===this.session)this.render();
        return;
      }
      validate(record);await this.store.save(record,this.$('#record-files')?Array.from(this.$('#record-files').files):this.$('#library-file')?.files?.[0]);if(epoch!==this.session)return;this.busy=false;this.closeEditor();this.message('Saved to your private workspace.');}
    catch(error){if(epoch===this.session)this.$('#form-error').textContent=error.message;}
    finally{this.busy=false;this.$('#save').disabled=false;this.$('#cancel').disabled=false;this.$('#close-editor').disabled=false;}
  }
  async update(record,control){await this.run(control,async()=>{await this.store.save(record);this.message(record.kind==='task'&&record.repeat!=='none'?`Saved. Next occurrence: ${record.due}`:'Saved to your private workspace.');});}
  async run(control,action){if(control.disabled)return;const epoch=this.session;control.disabled=true;try{await action();}catch(error){if(epoch===this.session){this.message(error.message);this.render();}}finally{control.disabled=false;}}
  async restoreCalendar(uid){
    const epoch=this.session;
    try{this.calendarRange();await this.calendar.restore(uid);if(epoch===this.session)this.render();}
    catch{if(epoch===this.session){this.calendar.disconnect();this.message('Calendar connection could not be restored. Please connect again.');this.render();}}
  }
  calendarRange(){
    this.calendarDate ||= new Date();this.calendarView ||= 'Month';
    const d=this.calendarDate;
    const start=this.calendarView==='Week'?new Date(d.getFullYear(),d.getMonth(),d.getDate()-d.getDay()):new Date(d.getFullYear(),d.getMonth(),1);
    if(this.calendarView==='Month')start.setDate(start.getDate()-start.getDay());
    const end=new Date(start);end.setDate(end.getDate()+(this.calendarView==='Week'?7:42));
    this.calendar.range={start,end};return {start,end};
  }
  renderCalendarGrid(){
    const {start}=this.calendarRange(),a=this.card('',true);
    a.classList.add('calendar-panel');
    const toolbar=this.el('div','',a,'calendar-toolbar');
    const travel=this.el('div','',toolbar,'calendar-travel');
    const move=async(delta)=>{const d=this.calendarDate;this.calendarDate=this.calendarView==='Week'?new Date(d.getFullYear(),d.getMonth(),d.getDate()+delta*7):new Date(d.getFullYear(),d.getMonth()+delta,1);this.calendarRange();await this.calendar.refresh();this.render();};
    for(const [text,delta] of [['Previous',-1],['Next',1]]){const b=this.button(travel,text,()=>this.run(b,()=>move(delta)));b.title=text;b.setAttribute('aria-label',text);b.className='cal-'+text;}
    this.el('h2',this.calendarDate.toLocaleDateString(undefined,{month:'long',year:'numeric'}),toolbar);
    const today=this.button(travel,'Today',()=>this.run(today,async()=>{this.calendarDate=new Date();this.calendarRange();await this.calendar.refresh();this.render();}));
    const modes=this.el('div','',toolbar,'calendar-modes');
    for(const mode of ['Month','Week']){const b=this.button(modes,mode,()=>this.run(b,async()=>{this.calendarView=mode;this.calendarRange();await this.calendar.refresh();this.render();}));b.setAttribute('aria-pressed',String(this.calendarView===mode));}

    const grid=this.el('div','',a,'calendar-grid');
    for(const day of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])this.el('div',day,grid,'calendar-day-label');
    const agenda=this.el('div','',a,'calendar-agenda');
    const days=[];
    const week=this.calendarView==='Week';
    const show=selected=>{
      agenda.replaceChildren();
      const heading=this.el('div','',agenda,'agenda-heading');
      this.el('h3',selected?selected.label:week?'This week’s events':'Events this month',heading);
      if(selected)this.button(heading,'Show all',()=>show(null));
      for(const entry of days)entry.cell.setAttribute('aria-pressed',String(entry===selected));
      const entries=selected?[selected]:days.filter(d=>!d.outside);
      let count=0;
      for(const entry of entries){
        if(!entry.events.length)continue;
        if(!selected)this.el('div',entry.label,agenda,'agenda-date');
        for(const {event,begin,finish} of entry.events){
          count++;
          const detail=this.el('details','',agenda,'calendar-event');
          const line=this.el('summary','',detail);
          const clock=date=>date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
          this.el('span',event.start.date?'All day':begin<entry.day?'Continues':clock(begin),line,'agenda-time');
          this.el('span',event.summary||'Untitled event',line);
          if(!event.start.date)this.el('p',begin.toLocaleString()+' – '+finish.toLocaleString(),detail);
          if(event.location)this.el('p',event.location,detail);
          if(event.description)this.el('p',event.description,detail);
        }
      }
      if(!count)this.el('p',selected?'No events on this day.':'No events in this range.',agenda,'muted');
    };
    for(let i=0;i<(week?7:42);i++){
      const day=new Date(start);day.setDate(day.getDate()+i);
      const next=new Date(day);next.setDate(next.getDate()+1);
      const outside=!week&&day.getMonth()!==this.calendarDate.getMonth();
      const label=day.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
      const cell=this.button(grid,'',()=>show(entry));cell.className='calendar-day';
      const entry={day,cell,label,outside,events:[]};days.push(entry);
      if(outside)cell.classList.add('outside');
      if(dateString(day)===dateString(new Date()))cell.setAttribute('aria-current','date');
      this.el('span',String(day.getDate()),cell,'day-number');
      for(const event of this.calendar.events){
        const begin=event.start?.date?new Date(event.start.date+'T00:00:00'):new Date(event.start?.dateTime);
        const finish=event.end?.date?new Date(event.end.date+'T00:00:00'):new Date(event.end?.dateTime||begin.getTime()+1);
        if(begin<next&&finish>day)entry.events.push({event,begin,finish});
      }
      cell.dataset.date=dateString(day);
      cell.setAttribute('aria-label',label+', '+entry.events.length+' events');
      const dots=this.el('span','',cell,'event-dots');
      for(let n=0;n<Math.min(3,entry.events.length);n++)this.el('i','',dots);
    }
    show(null);
  }
  renderCalendar(){
    this.calendarRange();
    const a=this.card('Calendar settings',true);
    if(this.calendar.calendar){
      a.id='calendar-options';a.hidden=true;
      const toggle=this.button(this.$('#add').parentElement,'Settings',()=>{
        a.hidden=!a.hidden;toggle.setAttribute('aria-expanded',String(!a.hidden));
      });
      toggle.id='calendar-settings';toggle.setAttribute('aria-controls',a.id);toggle.setAttribute('aria-expanded','false');
    }
    this.el('p','Connect with the same dedicated account used for Urban. Choose its work calendar below; your other accounts are not connected.',a);
    this.el('p',this.calendar.link?'Urban renews Calendar access automatically. Disconnect calendar removes the saved connection from Urban, not your Google permissions.':'Your connection survives refreshes in this tab while Google access is valid (about an hour). Closing the tab, signing out or expiry can require reconnecting. Disconnect clears this tab access, not Google permissions.',a,'muted');
    if(!this.calendar.token){const b=this.button(a,'Connect Google Calendar',()=>this.run(b,async()=>{if(this.calendar.link){
        if(!this.calendar.clientId)await this.calendar.restore(this.calendar.owner);
        if(!this.calendar.token&&this.calendar.clientId)await this.calendar.authorize(this.calendar.clientId,this.calendar.owner);
      }else await this.calendar.connect(await this.store.calendarToken());this.render();}),true);return;}
    const controls=this.el('div','',a,'calendar-controls');
    const label=this.el('label','Work calendar ',controls);const select=this.el('select','',label);const first=this.el('option','Choose a calendar…',select);first.value='';
    this.calendar.calendars.forEach(c=>{const o=this.el('option',c.summary||c.id,select);o.value=c.id;});select.value=this.calendar.calendar||'';
    select.onchange=async()=>{if(!select.value)return;await this.run(select,async()=>{await this.calendar.select(select.value);this.render();});};
    if(!this.calendar.calendars.length)this.el('p','No owned calendars found. Create a work calendar in this Google account and reconnect.',a);
    if(this.calendar.link){
      const unlink=this.button(controls,'Disconnect calendar',()=>this.run(unlink,async()=>{
        await this.calendar.link({action:'unlink'});
        this.calendar.disconnect();this.render();
      }));
    }else this.button(controls,'Disconnect this session',()=>{this.calendar.disconnect();this.render();});
    if(this.calendar.calendar){
      const refresh=this.button(controls,'Refresh events',()=>this.run(refresh,async()=>{await this.calendar.refresh();this.render();}));
      this.el('p','Events for the displayed date range. Use “Send / update in work calendar” on a meeting to send only its title, date and time; changes in Google are shown here but do not rewrite your meeting notes.',a,'muted');
      this.renderCalendarGrid();
    }
  }
}
