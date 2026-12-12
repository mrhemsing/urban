const key='urban-pkce';
function encode(bytes){return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');}
export async function authorize(clientId,uid){
  const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
  const state=random(),verifier=random();
  const challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  sessionStorage.setItem(key,JSON.stringify({state,uid,verifier,time:Date.now()}));
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({
    client_id:clientId,redirect_uri:location.origin+'/',response_type:'code',state,
    code_challenge:challenge,code_challenge_method:'S256',access_type:'offline',prompt:'consent',
    scope:'openid email https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events'
  }));
}
export function callback(){
  const params=new URLSearchParams(location.search);
  if(!params.has('state'))return;
  history.replaceState(null,'','/');
  const saved=JSON.parse(sessionStorage.getItem(key)||'null');
  sessionStorage.removeItem(key);
  if(!saved||saved.state!==params.get('state')||Date.now()-saved.time>600000||!params.get('code'))return {cancelled:true};
  return {uid:saved.uid,verifier:saved.verifier,code:params.get('code')};
}
