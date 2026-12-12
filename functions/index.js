import {initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {defineSecret} from 'firebase-functions/params';
import {OAuth2Client} from 'google-auth-library';
import {randomBytes,createCipheriv,createDecipheriv,hkdfSync} from 'node:crypto';
initializeApp();
const secret=defineSecret('URBAN_CALENDAR_OAUTH');
const origin='https://urban-a7623.web.app';
const deny=()=>{throw new HttpsError('permission-denied','Use the approved Urban Google account.');};
function crypt(key,uid,text,decrypt=false){
  const bytes=Buffer.from(text,decrypt?'base64':'utf8');
  const iv=decrypt?bytes.subarray(0,12):randomBytes(12);
  const cipher=(decrypt?createDecipheriv:createCipheriv)('aes-256-gcm',hkdfSync('sha256',key,uid,'urban-calendar-v1',32),iv);
  cipher.setAAD(Buffer.from(uid));
  if(decrypt){
    cipher.setAuthTag(bytes.subarray(12,28));
    return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString();
  }
  const data=Buffer.concat([cipher.update(bytes),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');
}
export async function handle({auth,data},db,readSecret,Client=OAuth2Client){
  if(!auth?.token.email_verified||auth.token.firebase?.sign_in_provider!=='google.com')deny();
  const {uid,token}=auth;
  if((await db.doc('access/owner').get()).get('uid')!==uid)deny();
  const ref=db.doc('privateCalendars/'+uid);
  const {client_id,client_secret}=JSON.parse(readSecret()).web;
  const client=new Client(client_id,client_secret,origin+'/');
  const saved=(await ref.get()).data();
  const action=data?.action;
  if(action==='unlink'){await ref.delete();return {};}
  if(action==='select'){
    if(!saved||typeof data.id!=='string'||!data.id||data.id.length>512)deny();
    await ref.update({calendar:data.id});return {};
  }
  if(action==='exchange'){
    if(typeof data.code!=='string'||!/^[-_a-zA-Z0-9]{43}$/.test(data.verifier))deny();
    const {tokens}=await client.getToken({code:data.code,codeVerifier:data.verifier});
    const identity=(await client.verifyIdToken({idToken:tokens.id_token,audience:client_id})).getPayload();
    if(!identity.email_verified||identity.email!==token.email||!token.firebase.identities?.['google.com']?.includes(identity.sub))deny();
    if(!tokens.refresh_token||!tokens.access_token||!['calendar.calendarlist.readonly','calendar.events'].every(s=>tokens.scope?.split(' ').includes('https://www.googleapis.com/auth/'+s)))
      throw new HttpsError('failed-precondition','Grant both Calendar permissions and reconnect.');
    await ref.set({sealed:crypt(client_secret,uid,tokens.refresh_token),calendar:null});
    return {token:tokens.access_token,expires:tokens.expiry_date};
  }
  if(action!=='restore')deny();
  if(!saved)return {clientId:client_id};
  client.setCredentials({refresh_token:crypt(client_secret,uid,saved.sealed,true)});
  try{
    const {token}=await client.getAccessToken();
    return {token,expires:client.credentials.expiry_date,calendar:saved.calendar};
  }catch(e){
    if(e.response?.data?.error==='invalid_grant')return {clientId:client_id};
    throw e;
  }
}
export const urbanCalendar=onCall({cors:origin,secrets:[secret],maxInstances:2,timeoutSeconds:30},async req=>{
  try{return await handle(req,getFirestore(),()=>secret.value());}
  catch(e){if(e instanceof HttpsError)throw e;throw new HttpsError('unavailable','Could not reach Calendar. Try again.');}
});
