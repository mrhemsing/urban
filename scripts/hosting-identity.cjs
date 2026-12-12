const auth=require('firebase-tools/lib/auth');
const {requireAuth}=require('firebase-tools/lib/requireAuth');
const {Client}=require('firebase-tools/lib/apiv2');
const project='urban-a7623',number='604540520174',options={project,nonInteractive:true};
const crm=new Client({urlPrefix:'https://cloudresourcemanager.googleapis.com',apiVersion:'v1'});
const iam=new Client({urlPrefix:'https://iam.googleapis.com',apiVersion:'v1'});
const usage=new Client({urlPrefix:'https://serviceusage.googleapis.com',apiVersion:'v1'});
async function main(){
 auth.setActiveAccount(options,auth.getGlobalDefaultAccount());
 await requireAuth(options);
 const path='/projects/'+project;
 const permissions=['iam.workloadIdentityPools.create','iam.workloadIdentityPoolProviders.create','resourcemanager.projects.setIamPolicy','serviceusage.services.enable'];
 const result=await crm.post(path+':testIamPermissions',{permissions});
 if(permissions.some(p=>!result.body.permissions?.includes(p)))throw Error('Missing project setup permission');
 console.log('Project permissions checked');
 const apply=process.argv.includes('--apply');
 const sleep=()=>new Promise(r=>setTimeout(r,3000));
 const root='/projects/'+number+'/locations/global/workloadIdentityPools';
 const pool=root+'/urban-hosting',provider=pool+'/providers/github';
 const email='urban-hosting-ci@urban-a7623.iam.gserviceaccount.com';
 const account=path+'/serviceAccounts/'+email;
 const condition="assertion.repository_id == '1492942903' && assertion.repository_owner_id == '46225546' && assertion.ref == 'refs/heads/main' && assertion.workflow_ref == 'mrhemsing/urban/.github/workflows/hosting.yml@refs/heads/main' && (assertion.event_name == 'push' || assertion.event_name == 'workflow_dispatch')";
 const services=['iam','sts','iamcredentials'].map(s=>s+'.googleapis.com');
 const enabled=async s=>(await usage.get('/projects/'+number+'/services/'+s)).body.state==='ENABLED';
 const missing=[];
 for(const s of services)if(!await enabled(s))missing.push(s);
 console.log('APIs to enable:',missing);
 if(!apply){console.log('Dry run. No changes made.');return;}
 if(missing.length){
   await usage.post('/projects/'+number+'/services:batchEnable',{serviceIds:missing});
   for(const s of missing){
     for(let i=0;!await enabled(s);i++){if(i>=40)throw Error('API activation pending; retry');await sleep();}
   }
 }
 async function ensure(url,create,body,check){console.log("Checking",url);
   for(let i=0;i<35;i++){
     try{
       const resource=(await iam.get(url)).body;
       if(!check(resource))throw Error('Unexpected existing resource: '+url);
       return resource;
     }catch(e){
       if(e.status!==404)throw e;
       if(!i)await iam.post(create.split("?")[0],body,{queryParams:Object.fromEntries(new URLSearchParams(create.split("?")[1]))});
       await sleep();
     }
   }
   throw Error('Resource not ready: '+url);
 }
 await ensure(pool,root+'?workloadIdentityPoolId=urban-hosting',{displayName:'Urban Hosting'},r=>!r.disabled&&r.state==='ACTIVE');
 const issuerUri='https://token.actions.githubusercontent.com';
 const mapping={'google.subject':'assertion.sub','attribute.repository_id':'assertion.repository_id'};
 await ensure(provider,pool+'/providers?workloadIdentityPoolProviderId=github',{oidc:{issuerUri},attributeMapping:mapping,attributeCondition:condition},
   r=>!r.disabled&&r.oidc?.issuerUri===issuerUri&&r.attributeCondition===condition&&r.attributeMapping?.['attribute.repository_id']===mapping['attribute.repository_id']);
 const providers=(await iam.get(pool+'/providers')).body;
 if(providers.nextPageToken||providers.workloadIdentityPoolProviders?.length!==1)throw Error('Unexpected providers in pool');
 const sa=await ensure(account,path+'/serviceAccounts',{accountId:'urban-hosting-ci',serviceAccount:{displayName:'Urban Hosting CI'}},r=>!r.disabled&&r.displayName==='Urban Hosting CI');
 async function grant(client,url,role,member){console.log("Granting",role);
   const policy=(await client.post(url+":getIamPolicy",{options:{requestedPolicyVersion:3}})).body;
   if(!policy.etag)throw Error('Missing policy version');
   policy.bindings??=[];
   let b=policy.bindings.find(x=>x.role===role&&!x.condition);
   if(!b){b={role,members:[]};policy.bindings.push(b);}
   if(b.members.includes(member))return;
   b.members.push(member);
   await client.post(url+':setIamPolicy',{policy,updateMask:'bindings,etag'});
 }
 await grant(iam,account,'roles/iam.workloadIdentityUser','principalSet://iam.googleapis.com'+pool+'/attribute.repository_id/1492942903');
 await grant(crm,path,'roles/firebasehosting.admin','serviceAccount:'+sa.email);
 console.log('Hosting identity configured.');
}
main().catch(e=>{console.error(e.status||'',e.message.slice(0,240));process.exitCode=1;});
