import './style.css';
import {createStore} from './store.js';
import {WorkCalendar} from './calendar.js';
import {WorkspaceUI} from './ui.js';
const $=s=>document.querySelector(s);
async function main(){
  try{
    const response=await fetch('./config.json',{cache:'no-store'});
    if(!response.ok)throw new Error('The app configuration could not be loaded.');
    const config=await response.json();
    if(!config.setupComplete||!config.firebase){$('#gate-text').textContent='Private app setup is not finished yet. Google sign-in and saved records will be available after the owner configures the secure backend. The sample demo remains available below.';return;}
    if(!['apiKey','authDomain','projectId','appId'].every(k=>typeof config.firebase[k]==='string'&&config.firebase[k].trim()))throw new Error('The Firebase web configuration is incomplete.');
    const store=await createStore(config);
    const calendar=new WorkCalendar(window.sessionStorage);
    const ui=new WorkspaceUI(document,store,calendar);
    if(store.link){
      calendar.link=store.link;
      const {callback,authorize}=await import('./link.js');
      calendar.pending=callback();
      calendar.authorize=authorize;

    }
    $('#login').onclick=async()=>{try{$('#login').disabled=true;await store.login($('#remember').checked);}catch(error){ui.message(error.code==='auth/popup-closed-by-user'?'Sign-in cancelled.':error.code==='auth/popup-blocked'?'Allow the Google sign-in popup, then try again.':'Google sign-in could not finish. Check the account and app setup, then try again.');}finally{$('#login').disabled=false;}};
    $('#logout').onclick=async()=>{ui.clear();$('#app').hidden=true;try{await store.logout();}catch{ui.message('Sign-out did not finish. Try again or clear site data before leaving the device.');}};
    store.observe(state=>{
      const allowed=state.state==='signed-in';
      $('#remember-choice').hidden=state.state==='checking'||allowed;
      if(allowed||state.state==='signed-out') $('#remember').checked=false;
      if(!allowed)ui.clear(state.state!=='checking');
      if(allowed){
        ui.restoreView(state.uid,window.sessionStorage);
        ui.restoreCalendar(state.uid);
      }else if(state.state!=='checking'){
        window.sessionStorage.removeItem('urban-view');
      }
      $('#app').hidden=!allowed;$('#gate').hidden=allowed;$('#logout').hidden=state.state==='signed-out';$('#login').hidden=state.state==='checking'||allowed;
      $('#identity').textContent=allowed?'Linda':'';
      $('#gate-text').textContent=state.state==='checking'?'Checking access…':state.state==='denied'?'This account is not approved, or the private database setup is incomplete. Ask the app owner to verify access.':'Sign in using your dedicated Urban Google account. Your personal and shared accounts are not connected.';
    },records=>ui.setRecords(records),()=>ui.message('Private data access failed. No records have been exposed. Check the approved account and backend setup.'),order=>{ui.projectOrder=order;if(ui.active===3)ui.render();},teams=>ui.setTeams(teams));
  }catch(error){$('#gate-text').textContent=error.message;$('#login').hidden=true;}
}
main();
