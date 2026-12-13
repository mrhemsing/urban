import {Bytes,getDoc,doc, collection, runTransaction, serverTimestamp} from 'firebase/firestore';
import {validate, blank, attachmentKinds} from './domain.js';

const block=640*1024;
const formats={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',docx:'application/octet-stream',xlsx:'application/octet-stream',csv:'application/octet-stream'};
function format(name){
  const ext=name.split('.').pop().toLowerCase();
  if(!Object.hasOwn(formats,ext)||!name.includes('.'))throw Error('Choose PDF, JPG, PNG, DOCX, XLSX or CSV.');
  return ext;
}
async function prepare(file,library){
  const ext=library?'pdf':format(file.name);
  const data=new Uint8Array(await file.arrayBuffer());
  const starts=(...signature)=>signature.every((n,i)=>data[i]===n);
  if(ext==='pdf'&&(!starts(37,80,68,70,45)||!new TextDecoder().decode(data.slice(-1024)).includes('%%EOF')))throw Error('Choose a valid PDF file.');
  if((ext==='png'&&!starts(137,80,78,71,13,10,26,10))||
     (['jpg','jpeg'].includes(ext)&&!starts(255,216,255))||
     (['docx','xlsx'].includes(ext)&&!starts(80,75,3,4)))throw Error('File contents do not match the selected format.');
  return {data,meta:{key:crypto.randomUUID(),name:file.name.slice(-200),ext,date:new Date().toISOString(),count:Math.ceil(data.length/block)}};
}
export async function readAttachment(db,uid,id,file){
  if(!Number.isInteger(file.count)||file.count<1||file.count>8)throw Error('Invalid document.');
  const parts=await Promise.all(Array.from({length:file.count},async(_,i)=>{
    const snap=await getDoc(doc(db,'users',uid,'records',id,'pdf',file.key+'_'+i));
    return snap.get('bytes').toUint8Array();
  }));
  return new Blob(parts,{type:Object.hasOwn(formats,file.ext)?formats[file.ext]:'application/pdf'});
}
export const readPDF=readAttachment;
export async function writeRecord(db, uid, record, file) {
  validate(record);
  const ref = record.id ? doc(db, 'users', uid, 'records', record.id) : doc(collection(db, 'users', uid, 'records'));
  const files=Array.isArray(file)?file:file?[file]:[];
  const library=record.kind==='protocol';
  if(files.length && !library && !attachmentKinds.includes(record.kind))throw Error('Attachments not supported here.');
  if(library&&files.length>1)throw Error('Upload one PDF version at a time.');
  if(files.length>8||files.some(f=>!f.size)||files.reduce((n,f)=>n+f.size,0)>5*1024*1024)throw Error('Select up to 8 nonempty files, 5 MB total per save.');
  const uploads=await Promise.all(files.map(f=>prepare(f,library)));
  await runTransaction(db, async transaction => {
    const snap = await transaction.get(ref);
    const existing = snap.exists() ? snap.data() : null;
    if (record.id && (!existing || existing.version !== record.version)) {
      throw new Error('This record changed on another device. Close the editor, reopen the latest version and try again.');
    }
    const clean = Object.fromEntries(Object.keys(blank(record.kind)).filter(k => k !== 'version').map(k => [k, record[k]??blank(record.kind)[k]]));
    if(library||attachmentKinds.includes(record.kind))clean.files=existing?.files||[];
    for(const upload of uploads){
      clean.files=[...clean.files,upload.meta];
      for(let i=0;i<upload.meta.count;i++){
        transaction.set(doc(ref,'pdf',upload.meta.key+'_'+i),{bytes:Bytes.fromUint8Array(upload.data.slice(i*block,(i+1)*block))});
      }
    }
    transaction.set(ref, {
      ...clean, title: record.title.trim(), version: (existing?.version || 0) + 1,
      createdAt: existing?.createdAt || serverTimestamp(), updatedAt: serverTimestamp()
    });
  });
  return ref.id;
}

export async function saveProjectOrder(db,uid,ids,version){
  const ref=doc(db,'users',uid,'preferences','projectOrder');
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    if((snap.data()?.version||0)!==version)throw Error('Priorities changed on another device. Cancel and reopen Reorder.');
    tx.set(ref,{ids,version:version+1});
  });
}

export async function saveTeams(db,uid,labels,version){
  const ref=doc(db,'users',uid,'preferences','teams');
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    if((snap.data()?.version||0)!==version)throw Error('Teams changed on another device. Close and reopen Manage teams.');
    tx.set(ref,{labels,version:version+1});
  });
}
