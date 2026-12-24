export class BugReportRejected extends Error{constructor(message,status=400){super(message);this.status=status;}}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createBugReportService({pool,mailer=null}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 if(mailer!==null&&typeof mailer?.send!=='function')throw new TypeError('Mail transport required');
 return {
  async create(user,body){
   if(!user||!UUID.test(user.id??''))throw new BugReportRejected('Sessione non valida',401);
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).join(',')!=='message'||
    typeof body.message!=='string')throw new BugReportRejected('Descrizione non valida');
   const message=body.message.trim();
   if(!message||message.length>5000)throw new BugReportRejected('La descrizione deve avere tra 1 e 5000 caratteri');
   const {rows}=await pool.query(
    'SELECT hollowgate_vtt.insert_bug_report($1,$2,$3,$4) AS id',
    [user.id,user.displayName??'Utente',user.email??null,message]);
    if(!rows[0]?.id)throw new BugReportRejected('Invio non riuscito',409);
    // Persistence is authoritative: a provider failure must not make the user
    // retry a report that was already saved. No credentials/provider errors
    // are returned to the browser or written to logs.
    let emailStatus='disabled';
    if(mailer){
     try{
      await mailer.send({
       to:'bugs@hollowgate.quest',
       subject:'Hollowgate - Nuova segnalazione bug',
       text:`Segnalazione: ${rows[0].id}\nUtente: ${user.displayName??'Utente'}\nEmail: ${user.email??'Non disponibile'}\n\n${message}`,
       idempotencyKey:`bug-report-${rows[0].id}`,
      });
      emailStatus='accepted';
     }catch{emailStatus='failed';}
    }
    return {id:rows[0].id,sent:true,emailStatus};
  },
  async list(user){
   if(!user||!UUID.test(user.id??''))throw new BugReportRejected('Sessione non valida',401);
   const {rows}=await pool.query('SELECT * FROM hollowgate_vtt.list_bug_reports($1)',[user.id]);
   return {reports:rows.map(row=>({id:row.id,displayName:row.display_name,
    contactEmail:row.contact_email,message:row.message,
    createdAt:new Date(row.created_at).toISOString()}))};
  },
 };
}
