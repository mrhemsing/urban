import {meetingEvent} from './domain.js';
export class WorkCalendar {
  constructor(storage=null){this.storage=storage;this.generation=0;this.reset();}
  reset(){this.generation++;this.token=null;this.uid=null;this.calendar=null;this.calendars=[];this.events=[];}
  remember(){if(this.link)return;try{this.storage?.setItem("urban-calendar",JSON.stringify({token:this.token,uid:this.uid,calendar:this.calendar,expires:this.expires}));}catch{}}
  async restore(uid){
    if(this.link){
      this.disconnect();
      const generation=this.generation;
      this.owner=uid;
      const pending=this.pending;
      this.pending=null;
      const exchange=pending?.uid===uid;
      const result=await this.link(exchange?{action:'exchange',code:pending.code,verifier:pending.verifier}:{action:'restore'});
      if(generation!==this.generation)return false;
      if(!result.token){this.clientId=result.clientId;return false;}
      await this.connect({...result,uid});
      if(this.calendars.some(c=>c.id===result.calendar))await this.select(result.calendar,false);
      return true;
    }
    let saved;try{saved=JSON.parse(this.storage?.getItem("urban-calendar")||"null");}catch{} if(!saved)return false;if(saved.uid!==uid||saved.expires<=Date.now()){this.disconnect();return false;} await this.connect(saved);if(saved.calendar)await this.select(saved.calendar);return true;}
  disconnect(){this.reset();try{this.storage?.removeItem("urban-calendar");}catch{}}
  async request(path,options={}) {
    if(!this.token) throw new Error('Connect your Urban Google Calendar first.');
    const generation=this.generation;
    if(this.link&&this.expires<Date.now()+60000){
      const renewed=await this.link({action:'restore'});
      if(generation!==this.generation)throw new Error('Calendar disconnected.');
      if(!renewed.token){this.disconnect();this.clientId=renewed.clientId;throw new Error('Reconnect your calendar.');}
      this.token=renewed.token;this.expires=renewed.expires;
    }
    const response=await fetch(`https://www.googleapis.com/calendar/v3/${path}`,{...options,headers:{Authorization:`Bearer ${this.token}`,'Content-Type':'application/json'}});
    if(generation!==this.generation) throw new Error('Calendar was disconnected.');
    if(response.status===401){this.disconnect();throw new Error('Calendar access expired. Connect again.');}
    if(!response.ok) {
      const error=new Error(response.status===403?'Google Calendar access was denied. Check permissions and that the Calendar API is enabled.':`Calendar request failed (${response.status}). Your app records are unchanged.`);
      error.status=response.status;throw error;
    }
    const data=response.status===204?null:await response.json();
    if(generation!==this.generation) throw new Error('Calendar was disconnected.');
    return data;
  }
  async connect(credentials){
    this.disconnect();this.token=credentials.token;this.uid=credentials.uid;this.expires=credentials.expires||Date.now()+50*60*1000;
    try {
      let page='';
      do {const data=await this.request(`users/me/calendarList?minAccessRole=owner&maxResults=250${page?`&pageToken=${encodeURIComponent(page)}`:''}`);this.calendars.push(...(data.items||[]).filter(c=>c.accessRole==='owner'));page=data.nextPageToken;}while(page);
      this.remember();return this.calendars;
    } catch(error){this.disconnect();throw error;}
  }
  async select(id,persist=true){
    if(!this.calendars.some(c=>c.id===id)) throw new Error('Choose one of your own calendars.');
    if(this.link&&persist){
      const generation=this.generation;
      await this.link({action:'select',id});
      if(this.generation!==generation)throw new Error('Calendar disconnected.');
    }
    this.calendar=id;this.events=[];this.remember();return this.refresh();
  }
  async refresh(){
    if(!this.calendar) throw new Error('Choose a work calendar first.');
    const generation=this.generation, selected=this.calendar;
    const start=this.range?.start||new Date();
    const end=this.range?.end||new Date(start.getFullYear(),start.getMonth()+2,1);
    let page='',events=[];
    do {
      const data=await this.request(`calendars/${encodeURIComponent(selected)}/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(start.toISOString())}&timeMax=${encodeURIComponent(end.toISOString())}${page?`&pageToken=${encodeURIComponent(page)}`:''}`);
      events.push(...(data.items||[]));page=data.nextPageToken;
    }while(page);
    if(generation!==this.generation||selected!==this.calendar)throw new Error('Calendar selection changed.');
    this.events=events.filter(e=>e.status!=='cancelled');return this.events;
  }

  async createEvent({calendarId,eventId,title,start,duration,reminder,notes}){
    if(!this.calendar||calendarId!==this.calendar)throw Error('Check the selected work calendar first.');
    const begin=new Date(start),minutes=Number(duration);
    if(!title.trim()||!Number.isFinite(begin.getTime())||!Number.isInteger(minutes)||minutes<1||minutes>1440)
      throw Error('Enter a title, start time and duration between 1 and 1440 minutes.');
    const event={id:eventId,summary:title.trim(),description:notes,
      start:{dateTime:begin.toISOString()},end:{dateTime:new Date(+begin+minutes*60000).toISOString()}};
    if(reminder!=='default')event.reminders={useDefault:false,overrides:reminder==='none'?[]:[{method:'popup',minutes:Number(reminder)}]};
    try{
      await this.request('calendars/'+encodeURIComponent(calendarId)+'/events',{method:'POST',body:JSON.stringify(event)});
    }catch(error){
      if(error.status===409)throw Error('Event already exists. Close this form and refresh Calendar.');
      throw error;
    }
  }

  async exportMeeting(record){
    if(!this.calendar) throw new Error('Choose the Urban work calendar first.');
    const payload=meetingEvent(record);
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${this.uid}:${record.id}`));
    const id='u'+Array.from(new Uint8Array(hash)).map(x=>x.toString(16).padStart(2,'0')).join('');
    const base=`calendars/${encodeURIComponent(this.calendar)}/events`;
    try {await this.request(base,{method:'POST',body:JSON.stringify({...payload,id})});}
    catch(error){if(error.status!==409) throw error;await this.request(`${base}/${id}`,{method:'PATCH',body:JSON.stringify(payload)});}
    await this.refresh();
  }
}
