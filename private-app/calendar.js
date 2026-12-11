import {meetingEvent} from './domain.js';
export class WorkCalendar {
  constructor(){this.disconnect();}
  disconnect(){this.generation=(this.generation||0)+1;this.token=null;this.uid=null;this.calendar=null;this.calendars=[];this.events=[];}
  async request(path,options={}) {
    if(!this.token) throw new Error('Connect your Urban Google Calendar first.');
    const generation=this.generation;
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
    this.disconnect();this.token=credentials.token;this.uid=credentials.uid;
    try {
      let page='';
      do {const data=await this.request(`users/me/calendarList?minAccessRole=owner&maxResults=250${page?`&pageToken=${encodeURIComponent(page)}`:''}`);this.calendars.push(...(data.items||[]).filter(c=>c.accessRole==='owner'));page=data.nextPageToken;}while(page);
      return this.calendars;
    } catch(error){this.disconnect();throw error;}
  }
  async select(id){
    if(!this.calendars.some(c=>c.id===id)) throw new Error('Choose one of your own calendars.');
    this.calendar=id;this.events=[];return this.refresh();
  }
  async refresh(){
    if(!this.calendar) throw new Error('Choose a work calendar first.');
    const data=await this.request(`calendars/${encodeURIComponent(this.calendar)}/events?singleEvents=true&orderBy=startTime&maxResults=50&timeMin=${encodeURIComponent(new Date().toISOString())}`);
    this.events=(data.items||[]).filter(e=>e.status!=='cancelled');return this.events;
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
