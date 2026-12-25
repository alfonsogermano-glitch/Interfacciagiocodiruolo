import {useEffect,useRef,useState,type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import Cropper,{type Area} from 'react-easy-crop';
import {CameraIcon as Camera,DiscordLogoIcon,EyeIcon as Eye,EyeSlashIcon as EyeOff,GoogleLogoIcon,KeyIcon as KeyRound,LinkSimpleIcon,CircleNotchIcon as Loader2,XIcon as X} from '@phosphor-icons/react';

type User={id:string;email:string;displayName:string;avatarUrl?:string;role:'standard'|'admin'};
async function jpegCrop(source:string,area:Area):Promise<Blob>{
 const image=new Image();
 image.src=source;
 await image.decode();
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=Math.min(512,Math.round(Math.max(area.width,area.height)));
 const context=canvas.getContext('2d');
 if(!context)throw Error('Ritaglio non disponibile');
 context.drawImage(image,area.x,area.y,area.width,area.height,0,0,canvas.width,canvas.height);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Ritaglio non disponibile')),'image/jpeg',.88));
}
async function avatarBase64(blob:Blob){
 const buffer=await blob.arrayBuffer();
 const bytes=new Uint8Array(buffer);
 let binary='';
 for(let offset=0;offset<bytes.length;offset+=8192)
  binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
 return btoa(binary);
}
async function json(url:string,method:string,body:object){
 const response=await fetch(url,{method,credentials:'same-origin',
  headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 const result=await response.json();
 if(!response.ok)throw Error(result.error??'Operazione non riuscita');
 return result;
}
export function ArubaAccountProfile({user,onUpdated,onClose,palette}:{
 user:User;onUpdated:(user:User)=>void;onClose:()=>void;palette:string;
}){
 const [name,setName]=useState(user.displayName);
 const [avatar,setAvatar]=useState(user.avatarUrl);
 const [avatarBlob,setAvatarBlob]=useState<Blob|null>(null);
 const [raw,setRaw]=useState<string|null>(null);
 const [crop,setCrop]=useState({x:0,y:0});
 const [zoom,setZoom]=useState(1);
 const [area,setArea]=useState<Area|null>(null);
 const [error,setError]=useState('');
 const [saving,setSaving]=useState(false);
 const [currentPassword,setCurrentPassword]=useState('');
 const [newPassword,setNewPassword]=useState('');
 const [confirmPassword,setConfirmPassword]=useState('');
 const [passwordNotice,setPasswordNotice]=useState('');
 const [passwordError,setPasswordError]=useState('');
 const [changing,setChanging]=useState(false);
 const [visible,setVisible]=useState<Record<string,boolean>>({});
 const [oauthProviders,setOauthProviders]=useState<string[]>([]);
 const [oauthBusy,setOauthBusy]=useState<'google'|'discord'|null>(null);
 const [oauthError,setOauthError]=useState('');
 const input=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  let alive=true;
  void fetch('/auth/oauth/providers',{credentials:'same-origin',cache:'no-store'})
   .then(response=>response.ok?response.json():null)
   .then(data=>{if(alive&&Array.isArray(data?.providers))
    setOauthProviders(data.providers.filter((provider:unknown)=>provider==='google'||provider==='discord'));})
   .catch(()=>{});
  return()=>{alive=false;};
 },[]);
 async function linkOAuth(provider:'google'|'discord'){
  if(oauthBusy)return;
  setOauthError('');setOauthBusy(provider);
  try{
   const response=await fetch(`/auth/oauth/${provider}/start?link=1`,{
    method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{Accept:'application/json'},
   });
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(typeof data?.error==='string'?data.error:'Collegamento non disponibile');
   const target=new URL(String(data?.url??''));
   const allowed=provider==='google'?'accounts.google.com':'discord.com';
   if(target.protocol!=='https:'||target.hostname!==allowed)
    throw Error('Indirizzo del provider non valido');
   window.location.assign(target.toString());
  }catch(reason){
   setOauthBusy(null);
   setOauthError(reason instanceof Error?reason.message:'Collegamento non riuscito');
  }
 }
 useEffect(()=>()=>{if(raw)URL.revokeObjectURL(raw);},[raw]);
 useEffect(()=>()=>{if(avatar?.startsWith('blob:'))URL.revokeObjectURL(avatar);},[avatar]);
 function selectFile(file?:File){
  if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){
   setError('Seleziona un’immagine JPG, PNG o WEBP di massimo 5 MB.');return;
  }
  setError('');setCrop({x:0,y:0});setZoom(1);setArea(null);
  setRaw(URL.createObjectURL(file));
 }
 async function confirmCrop(){
  if(!raw||!area)return;
  try{
   const blob=await jpegCrop(raw,area);
   if(blob.size>524288)throw Error('L’immagine ritagliata supera 512 KB.');
   setAvatarBlob(blob);
   setAvatar(URL.createObjectURL(blob));
   setRaw(null);
  }catch(reason){setError(reason instanceof Error?reason.message:'Ritaglio non riuscito');}
 }
 async function save(){
  const displayName=name.trim();
  if(!displayName||displayName.length>100){setError('Inserisci un nome di massimo 100 caratteri.');return;}
  setSaving(true);setError('');
  try{
   const body={displayName,...(avatarBlob?{avatarBase64:await avatarBase64(avatarBlob)}:{})};
   const result=await json('/vtt/account/profile','PATCH',body);
   onUpdated(result.user as User);
   onClose();
  }catch(reason){setError(reason instanceof Error?reason.message:'Salvataggio non riuscito');}
  finally{setSaving(false);}
 }
 async function changePassword(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setPasswordNotice('');setPasswordError('');
  if(newPassword.length<12){setPasswordError('La nuova password deve avere almeno 12 caratteri.');return;}
  if(newPassword!==confirmPassword){setPasswordError('Le due nuove password non coincidono.');return;}
  if(newPassword===currentPassword){setPasswordError('La nuova password deve essere diversa da quella attuale.');return;}
  setChanging(true);
  try{
   await json('/vtt/account/password','POST',{currentPassword,newPassword});
   setCurrentPassword('');setNewPassword('');setConfirmPassword('');
   setPasswordNotice('La password è stata aggiornata correttamente.');
  }catch(reason){setPasswordError(reason instanceof Error?reason.message:'Impossibile aggiornare la password.');}
  finally{setChanging(false);}
 }
 const field=(id:string,label:string,value:string,set:(next:string)=>void,complete:string)=>
  <label className="block text-sm">{label}<span className="relative mt-2 block">
   <input required type={visible[id]?'text':'password'} autoComplete={complete} value={value}
    onChange={event=>set(event.target.value)} className="w-full rounded border border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 pr-11"/>
   <button type="button" aria-label={visible[id]?'Nascondi password':'Mostra password'}
    onClick={()=>setVisible(old=>({...old,[id]:!old[id]}))}
    className="absolute right-2 top-1/2 -translate-y-1/2 p-1">{visible[id]?<EyeOff size={16}/>:<Eye size={16}/>}</button>
  </span></label>;
 if(raw)return createPortal(<div role="dialog" aria-modal="true" aria-label="Ritaglia immagine"
  data-dashboard-palette={palette}
  className="fixed inset-0 z-[20001] flex items-center justify-center bg-black/90 p-4 text-[var(--dash-text)]">
  <section className="w-full max-w-[420px] space-y-4 rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-bg)] p-7">
  <h2 className="text-center font-serif text-lg">Ritaglia immagine</h2>
  <div className="relative h-[280px] overflow-hidden rounded-xl bg-black">
   <Cropper image={raw} crop={crop} zoom={zoom} aspect={1} cropShape="round" showGrid={false}
    onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_visible,pixels)=>setArea(pixels)}/>
  </div>
  <input aria-label="Zoom immagine" type="range" min={1} max={3} step={.05} value={zoom}
   onChange={event=>setZoom(Number(event.target.value))} className="w-full"/>
  {error&&<p role="alert">{error}</p>}
  <div className="flex justify-end gap-3">
   <button type="button" onClick={()=>setRaw(null)} className="rounded border border-[var(--dash-border)] px-4 py-2"><X size={14} className="inline"/> Annulla</button>
   <button type="button" onClick={()=>void confirmCrop()} className="rounded border border-[var(--dash-accent)] px-4 py-2">Conferma ritaglio</button>
  </div>
  </section>
 </div>,document.body);
 return <section className="space-y-5">
  <div className="flex justify-center">
   <button type="button" onClick={()=>input.current?.click()}
    aria-label="Modifica immagine profilo" className="relative h-[88px] w-[88px] rounded-full border border-[var(--dash-border)]">
    {avatar?<img src={avatar} alt="" className="h-full w-full rounded-full object-cover"/>:
     <span className="grid h-full place-items-center text-3xl">{name.trim().charAt(0).toUpperCase()||'?'}</span>}
    <Camera size={19} className="absolute -bottom-1 -right-1 rounded-full bg-[var(--dash-accent)] p-1"/>
   </button>
   <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden
    onChange={event=>selectFile(event.target.files?.[0])}/>
  </div>
  <p className="text-sm text-[var(--dash-muted)]">Tipologia utente: <strong className="text-[var(--dash-text-strong)]">{user.role==='admin'?'Amministratore':'Utente Standard'}</strong></p>
  <label className="block text-sm">Nome visualizzato
   <input value={name} onChange={event=>setName(event.target.value)}
    className="mt-2 w-full rounded border border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2"/>
  </label>
  {oauthProviders.length>0&&<section className="space-y-3 border-t border-[var(--dash-border)] pt-5">
   <h2 className="flex items-center gap-2 text-sm"><LinkSimpleIcon size={16}/>Accessi collegati</h2>
   <p className="text-xs text-[var(--dash-muted)]">Per usare Google o Discord su un account Hollowgate esistente, collega prima il provider da qui. Dopo il collegamento potrai accedere con quel pulsante nella schermata di accesso.</p>
   <div className="flex flex-wrap gap-3">
    {oauthProviders.includes('google')&&<button type="button" disabled={oauthBusy!==null}
     onClick={()=>void linkOAuth('google')}
     className="inline-flex items-center gap-2 rounded border border-[var(--dash-border)] px-4 py-2 text-sm disabled:opacity-60">
     {oauthBusy==='google'?<Loader2 size={16} className="animate-spin"/>:<GoogleLogoIcon size={16}/>}Collega Google
    </button>}
    {oauthProviders.includes('discord')&&<button type="button" disabled={oauthBusy!==null}
     onClick={()=>void linkOAuth('discord')}
     className="inline-flex items-center gap-2 rounded border border-[var(--dash-border)] px-4 py-2 text-sm disabled:opacity-60">
     {oauthBusy==='discord'?<Loader2 size={16} className="animate-spin"/>:<DiscordLogoIcon size={16}/>}Collega Discord
    </button>}
   </div>
   {oauthError&&<p role="alert" className="text-red-300">{oauthError}</p>}
  </section>}
  <form onSubmit={event=>void changePassword(event)} className="space-y-4 border-t border-[var(--dash-border)] pt-5">
   <h2 className="flex items-center gap-2 text-sm"><KeyRound size={16}/>Modifica password</h2>
   <p className="text-xs text-[var(--dash-muted)]">Inserisci la password attuale per confermare la modifica.</p>
   {field('current','Password attuale',currentPassword,setCurrentPassword,'current-password')}
   <div className="grid gap-4 sm:grid-cols-2">
    {field('new','Nuova password',newPassword,setNewPassword,'new-password')}
    {field('confirm','Conferma nuova password',confirmPassword,setConfirmPassword,'new-password')}
   </div>
   {passwordError&&<p role="alert" className="text-red-300">{passwordError}</p>}
   {passwordNotice&&<p role="status">{passwordNotice}</p>}
   <div className="flex justify-end"><button type="submit" disabled={changing}
    className="rounded border border-[var(--dash-accent)] px-4 py-2 text-sm">
    {changing&&<Loader2 size={14} className="mr-2 inline animate-spin"/>}Aggiorna password
   </button></div>
  </form>
  {error&&<p role="alert" className="text-red-300">{error}</p>}
  <div className="flex justify-end gap-3 border-t border-[var(--dash-border)] pt-4">
   <button type="button" onClick={onClose} className="rounded border border-[var(--dash-border)] px-4 py-2 text-sm">Annulla</button>
   <button type="button" onClick={()=>void save()} disabled={saving}
    className="rounded border border-[var(--dash-accent)] bg-[var(--dash-accent)] px-4 py-2 text-sm">
    {saving?'Salvataggio…':'Salva profilo'}</button>
  </div>
 </section>;
}
