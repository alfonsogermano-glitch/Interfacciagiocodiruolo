const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class UserAvatarRejected extends Error{constructor(message,status=400){super(message);this.status=status;}}
export function createUserAvatarService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 return {
  async read(actorId,userId){
   if(!UUID.test(actorId??'')||!UUID.test(userId??''))throw new UserAvatarRejected('Utente non valido');
   const {rows}=await pool.query('SELECT avatar_url FROM hollowgate_vtt.read_authorized_user_avatar($1,$2)',[actorId,userId]);
   const value=rows[0]?.avatar_url;
   if(typeof value!=='string'||!value)throw new UserAvatarRejected('Ritratto non disponibile',404);
   const data=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
   if(data){
    const bytes=Buffer.from(data[2],'base64');
    if(!bytes.length||bytes.length>524288)throw new Error('Invalid stored avatar size');
    return {mimeType:data[1],bytes};
   }
   let url;
   try{url=new URL(value);}catch{throw new Error('Invalid stored avatar');}
   if(url.protocol!=='https:')throw new Error('Invalid stored avatar origin');
   return {redirect:url.toString()};
  },
 };
}
