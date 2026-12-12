import {Bytes,getDoc,doc, collection, runTransaction, serverTimestamp} from 'firebase/firestore';
import {validate, blank} from './domain.js';

const block=640*1024;
export async function readPDF(db,uid,id,file){
  if(!Number.isInteger(file.count)||file.count<1||file.count>8)throw Error('Invalid document.');
  const parts=await Promise.all(Array.from({length:file.count},async(_,i)=>{
    const snap=await getDoc(doc(db,'users',uid,'records',id,'pdf',file.key+'_'+i));
    return snap.get('bytes').toUint8Array();
  }));
  return new Blob(parts,{type:'application/pdf'});
}
export async function writeRecord(db, uid, record, file) {
  validate(record);
  const ref = record.id ? doc(db, 'users', uid, 'records', record.id) : doc(collection(db, 'users', uid, 'records'));
  let upload;
  if(file){
    if(record.kind!=='protocol'||file.size>5*1024*1024)throw Error('Choose a PDF up to 5 MB.');
    const data=new Uint8Array(await file.arrayBuffer());
    if(new TextDecoder().decode(data.slice(0,5))!=='%PDF-'||!new TextDecoder().decode(data.slice(-1024)).includes('%%EOF'))throw Error('Choose a valid PDF file.');
    upload={data,meta:{key:crypto.randomUUID(),name:file.name.slice(0,200),date:new Date().toISOString(),count:Math.ceil(data.length/block)}};
  }
  await runTransaction(db, async transaction => {
    const snap = await transaction.get(ref);
    const existing = snap.exists() ? snap.data() : null;
    if (record.id && (!existing || existing.version !== record.version)) {
      throw new Error('This record changed on another device. Close the editor, reopen the latest version and try again.');
    }
    const clean = Object.fromEntries(Object.keys(blank(record.kind)).filter(k => k !== 'version').map(k => [k, record[k]??blank(record.kind)[k]]));
    if(record.kind==='protocol')clean.files=existing?.files||[];
    if(upload){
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
