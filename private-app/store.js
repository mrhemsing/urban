import {initializeApp} from 'firebase/app';
import {getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, setPersistence, indexedDBLocalPersistence, browserSessionPersistence, reauthenticateWithPopup} from 'firebase/auth';
import {getFirestore, doc, collection, getDoc, onSnapshot} from 'firebase/firestore';
import {validate} from './domain.js';
import {saveTeams,saveProjectOrder,writeRecord,readAttachment} from './data.js';
export async function createStore(config) {
  const app=initializeApp(config.firebase);
  const auth=getAuth(app);
  let link;
  if(config.durableCalendar&&location.origin==='https://urban-a7623.web.app'){
    const {getFunctions,httpsCallable}=await import('firebase/functions');
    const call=httpsCallable(getFunctions(app),'urbanCalendar');
    link=async data=>(await call(data)).data;
  }
  // Let Firebase restore the existing session without changing its lifetime.
  const db=getFirestore(app);
  let current=null;
  let unsubscribe=()=>{};
  let generation=0;
  return {
    link,
    observe(onState,onData,onError,onOrder,onTeams) {
      return onAuthStateChanged(auth,async user=>{
        const run=++generation;
        unsubscribe(); unsubscribe=()=>{}; current=null;
        onData([]); onState({state:user?'checking':'signed-out'});
        if(!user) return;
        try {
          if(!user.emailVerified) throw new Error('Use a verified Google account.');
          const access=await getDoc(doc(db,'access','owner'));
          if(!access.exists()||access.data().uid!==user.uid) throw new Error('This account has not been approved for Urban.');
          if(run!==generation) return;
          current=user;
          onState({state:'signed-in',email:user.email,uid:user.uid});
          const stopTeams=onSnapshot(doc(db,'users',user.uid,'preferences','teams'),snap=>{
            if(run===generation&&current===user)onTeams(snap.data()||{labels:{},version:0});
          },()=>{if(run===generation&&current===user)onTeams(null);});
          const stopOrder=onSnapshot(doc(db,'users',user.uid,'preferences','projectOrder'),snap=>{
            if(run===generation&&current===user)onOrder(snap.data()||{ids:[],version:0});
          },()=>{if(run===generation&&current===user)onOrder(null);});
          const stopRecords=onSnapshot(collection(db,'users',user.uid,'records'), snapshot=>{
            if(run!==generation) return;
            try {
              const records=snapshot.docs.map(d=>{
                const value=d.data(); validate(value);
                return {...value,id:d.id};
              });
              onData(records);
            } catch(error) {onError(new Error('A saved record could not be read. Contact the app administrator.'));}
          }, error=>{
            if(run!==generation) return;
            current=null; onData([]); onState({state:'denied'});onError(error);
          });
          unsubscribe=()=>{stopTeams();stopOrder();stopRecords();};
        }catch(error){if(run===generation){onState({state:'denied'});onError(error);}}
      });
    },
    async login(remember=false){
      await setPersistence(auth,remember?indexedDBLocalPersistence:browserSessionPersistence);
      const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,provider);},
    async logout(){generation++;unsubscribe();current=null;await signOut(auth);},
    async attachment(id,file){
      if(!current)throw Error('Sign in first.');
      const run=generation;
      const blob=await readAttachment(db,current.uid,id,file);
      if(run!==generation||!current)throw Error('Sign-in changed.');
      return blob;
    },
    async saveTeams(labels,version){
      if(!current)throw Error('Sign in first.');
      await saveTeams(db,current.uid,labels,version);
    },
    async saveOrder(ids,version){
      if(!current)throw Error('Sign in first.');
      return saveProjectOrder(db,current.uid,ids,version);
    },
    async save(record,file) {
      if(!current) throw new Error('Sign in with the approved account first.');
      return writeRecord(db,current.uid,record,file);
    },
    async calendarToken(){
      if(!current) throw new Error('Sign in first.');
      const user=current;
      const run=generation;
      const provider=new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/calendar.calendarlist.readonly');
      provider.addScope('https://www.googleapis.com/auth/calendar.events');
      provider.setCustomParameters({login_hint:current.email});
      const result=await reauthenticateWithPopup(user,provider);
      if(run!==generation || current?.uid!==user.uid) throw new Error('Your sign-in changed. Connect the calendar again.');
      const credential=GoogleAuthProvider.credentialFromResult(result);
      if(!credential?.accessToken) throw new Error('Google Calendar permission was not granted.');
      return {token:credential.accessToken,uid:user.uid};
    }
  };
}
