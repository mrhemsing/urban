import fs from 'node:fs';
const path=process.argv[2];
if(!path){console.error('Usage: node scripts/configure.mjs PATH_TO_FIREBASE_WEB_CONFIG.json');process.exit(1);}
const input=JSON.parse(fs.readFileSync(path,'utf8'));
if(input.private_key||input.client_email||input.type==='service_account')throw new Error('Use Firebase WEB configuration, never service-account credentials.');
const source=input.firebase||input;
const keys=['apiKey','authDomain','projectId','appId'];
if(!keys.every(k=>typeof source[k]==='string'&&source[k].trim()))throw new Error('Missing apiKey, authDomain, projectId or appId.');
if(!/^[a-z0-9-]+\.firebaseapp\.com$/.test(source.authDomain))throw new Error('Use the Firebase-generated authDomain for initial setup.');
const firebase=Object.fromEntries(keys.map(k=>[k,source[k]]));
fs.writeFileSync(new URL('../private-app/public/config.json',import.meta.url),JSON.stringify({firebase,setupComplete:true},null,2)+'\n');
console.log('Web configuration saved. Deploy Firestore rules, build, publish, then provision the verified owner UID as documented. No credential values printed.');
