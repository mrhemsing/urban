import {doc, collection, runTransaction, serverTimestamp} from 'firebase/firestore';
import {validate, blank} from './domain.js';

export async function writeRecord(db, uid, record) {
  validate(record);
  const ref = record.id ? doc(db, 'users', uid, 'records', record.id) : doc(collection(db, 'users', uid, 'records'));
  await runTransaction(db, async transaction => {
    const snap = await transaction.get(ref);
    const existing = snap.exists() ? snap.data() : null;
    if (record.id && (!existing || existing.version !== record.version)) {
      throw new Error('This record changed on another device. Close the editor, reopen the latest version and try again.');
    }
    const clean = Object.fromEntries(Object.keys(blank(record.kind)).filter(k => k !== 'version').map(k => [k, record[k]]));
    transaction.set(ref, {
      ...clean, title: record.title.trim(), version: (existing?.version || 0) + 1,
      createdAt: existing?.createdAt || serverTimestamp(), updatedAt: serverTimestamp()
    });
  });
  return ref.id;
}
