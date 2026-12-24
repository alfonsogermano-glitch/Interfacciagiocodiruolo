import {readNoteRaster} from './note-image-raster.mjs';
import {verifyPassword,hashPassword} from './password.mjs';
import {hashSessionToken} from './session-token.mjs';

export class AccountProfileRejected extends Error{
 constructor(message='Profilo non disponibile',status=400){super(message);this.status=status;}
}
export function createAccountProfileService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 return {
  async update(user,{displayName,avatarBase64=null}){
   if(typeof displayName!=='string'||displayName.trim().length<1||
    displayName.trim().length>100||/\p{C}/u.test(displayName))
    throw new AccountProfileRejected('Nome visualizzato non valido');
   let avatar=null;
   if(avatarBase64!==null){
    if(typeof avatarBase64!=='string'||avatarBase64.length>700000||
     !/^[A-Za-z0-9+/]+={0,2}$/.test(avatarBase64))
     throw new AccountProfileRejected('Immagine profilo non valida');
    const bytes=Buffer.from(avatarBase64,'base64');
    if(!bytes.length||bytes.length>524288||bytes.toString('base64')!==avatarBase64)
     throw new AccountProfileRejected('Immagine profilo troppo grande o non valida');
    try{
     const {width,height}=readNoteRaster(bytes,'image/jpeg');
     if(width>1024||height>1024)throw Error('Dimensioni eccessive');
    }catch{throw new AccountProfileRejected('Immagine profilo non valida');}
    avatar=`data:image/jpeg;base64,${avatarBase64}`;
   }
   let result;
   try{result=await pool.query(
    'SELECT hollowgate_auth.update_own_profile($1,$2,$3) AS changed',
    [user.id,displayName.trim(),avatar]);}
   catch(error){
    if(error?.code==='23505')throw new AccountProfileRejected('Questo nome è già in uso, scegline un altro.',409);
    if(error?.code==='22023')throw new AccountProfileRejected('Profilo non valido');
    throw error;
   }
   if(!result.rows[0]?.changed)throw new AccountProfileRejected('Profilo non disponibile',403);
   return {updated:true};
  },
  async changePassword(user,sessionToken,{currentPassword,newPassword}){
   if(typeof currentPassword!=='string'||currentPassword.length>256||
    typeof newPassword!=='string'||newPassword.length<12||newPassword.length>256||
    newPassword===currentPassword)
    throw new AccountProfileRejected('Nuova password non valida');
   const {rows}=await pool.query(
    'SELECT password_hash FROM hollowgate_auth.password_credentials WHERE user_id=$1',[user.id]);
   const previous=rows[0]?.password_hash;
   if(!await verifyPassword(previous,currentPassword))
    throw new AccountProfileRejected('Password attuale non corretta',403);
   const next=await hashPassword(newPassword);
   const result=await pool.query(
    'SELECT hollowgate_auth.change_own_password($1,$2,$3,$4) AS changed',
    [user.id,previous,next,hashSessionToken(sessionToken)]);
   if(!result.rows[0]?.changed)
    throw new AccountProfileRejected('Password modificata altrove: riprova',409);
   return {updated:true};
  },
 };
}
