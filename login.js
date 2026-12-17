'use strict';
let hubClient,activeUser=null;
const gateForm=document.getElementById('gate'),feedback=document.getElementById('feedback');
const setBusy=value=>gateForm.querySelectorAll('button').forEach(el=>el.disabled=value)
const signOutHub=async()=>{try{await hubClient.auth.signOut({scope:'local'})}finally{location.replace(location.pathname)}}
const bytes=str=>Uint8Array.from(atob(str),c=>c.charCodeAt(0))
async function enterHub(session){
 const {data,error}=await hubClient.rpc('k2_open')
 if(error||!data?.material){await hubClient.auth.signOut({scope:'local'});throw Error('This account cannot open the workspace. Check the approved account and database setup.')}
 const key=await crypto.subtle.importKey('raw',bytes(data.material),'AES-GCM',false,['decrypt'])
 const req=await fetch('workspace.bin',{cache:'no-store'})
 if(!req.ok)throw Error('Workspace package unavailable.')
 const body=new Uint8Array(await req.arrayBuffer())
 const decrypted=await crypto.subtle.decrypt({name:'AES-GCM',iv:body.slice(0,12)},key,body.slice(12))
 const {css,html,js}=JSON.parse(new TextDecoder().decode(decrypted))
 activeUser=session.user.id
 hubClient.auth.onAuthStateChange((event,current)=>{if(event==='SIGNED_OUT'||current&&current.user.id!==activeUser)location.replace(location.pathname)})
 document.querySelector('style').textContent=css
 document.body.innerHTML=html
 const script=document.createElement('script');script.textContent=js;document.body.append(script)
}
async function runGate(fn){
 setBusy(true);feedback.textContent='Please wait…'
 try{await fn()}catch(e){feedback.textContent=e.message||'Could not connect.'}finally{setBusy(false)}
}
if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(window.hubConfig?.url)||!window.hubConfig?.key?.startsWith('sb_publishable_')){
 feedback.textContent='Setup pending. Add the Supabase project URL and publishable key to config.js.'
}else{
 hubClient=supabase.createClient(hubConfig.url,hubConfig.key,{auth:{autoRefreshToken:true,persistSession:true,storage:window.sessionStorage,detectSessionInUrl:false}})
 gateForm.onsubmit=e=>{e.preventDefault();runGate(async()=>{
 if(activating){
  const email=gateForm.email.value.trim(),password=gateForm.password.value,code=gateForm.invite.value.trim()
  if(password.length<12||new TextEncoder().encode(password).length>72)throw Error('Choose at least 12 characters and at most 72 bytes.')
  if(code.length!==32)throw Error('Enter all 32 characters of your activation code.')
  const result=await hubClient.functions.invoke('activate-hub',{body:{email,password,code}})
  if(result.error||!result.data?.ok)throw Error('Activation failed. Check your invitation, or sign in if you already have a password.')
  gateForm.invite.value='';swap()
 }
 const {data,error}=await hubClient.auth.signInWithPassword({email:gateForm.email.value.trim(),password:gateForm.password.value});gateForm.password.value=''
 if(error)throw Error('Sign-in failed. Check your email and password.')
 await enterHub(data.session)})}
 let activating=false
 function swap(){
  activating=!activating
  document.getElementById('codeLine').hidden=!activating;gateForm.invite.required=activating
  gateForm.password.autocomplete=activating?'new-password':'current-password'
  gateForm.password.placeholder=activating?'At least 12 characters':''
  document.getElementById('enter').textContent=activating?'Activate account':'Sign in'
  document.getElementById('magic').textContent=activating?'Back to sign in':'First visit? Set a password'
  feedback.textContent=''
 }
 document.getElementById('magic').onclick=swap
 runGate(async()=>{const {data}=await hubClient.auth.getSession();if(data.session)await enterHub(data.session);else feedback.textContent=''})
}
