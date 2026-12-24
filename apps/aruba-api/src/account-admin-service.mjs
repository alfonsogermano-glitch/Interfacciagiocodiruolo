const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class AccountAdminRejected extends Error {
 constructor(message='Operazione amministrativa non consentita',status=403){super(message);this.status=status;}
}
export function createAccountAdminService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 return {
  async list(actor){
   if(!UUID.test(actor?.id??'')||actor.role!=='admin')throw new AccountAdminRejected();
    const [{rows},{rows:overview},{rows:statuses}]=await Promise.all([
     pool.query('SELECT * FROM hollowgate_auth.list_admin_users($1)',[actor.id]),
     pool.query('SELECT * FROM hollowgate_auth.list_admin_user_overview($1)',[actor.id]),
     pool.query('SELECT * FROM hollowgate_auth.list_admin_user_statuses($1)',[actor.id]),
    ]);
    const stats=new Map(overview.map(item=>[item.user_id,item]));
    const blocked=new Set(statuses.filter(item=>item.status==='disabled').map(item=>item.user_id));
   return rows.map(row=>{
    const extra=stats.get(row.id)??{};
    return {id:row.id,email:row.email,displayName:row.display_name,
     role:row.role,registeredAt:row.registered_at,blocked:blocked.has(row.id),
     campaigns:Number(extra.campaigns??0),joinedCampaigns:Number(extra.joined_campaigns??0),
     characters:Number(extra.characters??0),npcs:Number(extra.npcs??0),
     monsters:Number(extra.monsters??0),storageBytes:Number(extra.storage_bytes??0)};
   });
   },
   async setBlocked(actor,target,blocked){
    if(!UUID.test(actor?.id??'')||actor.role!=='admin')throw new AccountAdminRejected();
    if(!UUID.test(target??'')||typeof blocked!=='boolean')
     throw new AccountAdminRejected('Utente o stato non valido',400);
    try{
     const {rows}=await pool.query(
      'SELECT hollowgate_auth.set_admin_user_block($1,$2,$3) AS blocked',
      [actor.id,target,blocked]);
     return {blocked:rows[0].blocked};
    }catch(error){
     if(error?.code==='42501')throw new AccountAdminRejected();
     if(error?.code==='22023')throw new AccountAdminRejected({
      'Cannot block own account':'Non puoi bloccare il tuo account.',
      'Cannot block final administrator':'Non puoi bloccare l’ultimo amministratore.',
      'Account unavailable':'Utente non disponibile.',
     }[error.message]??'Blocco non consentito',409);
     throw error;
    }
   },
  async impact(actor,target){
   if(!UUID.test(actor?.id??'')||actor.role!=='admin')throw new AccountAdminRejected();
   if(!UUID.test(target??''))throw new AccountAdminRejected('Utente non valido',400);
   try{
    const {rows}=await pool.query(
     'SELECT hollowgate_auth.user_delete_impact($1,$2) AS impact',[actor.id,target]);
    return rows[0].impact;
   }catch(error){
    if(error?.code==='42501')throw new AccountAdminRejected();
    if(error?.code==='22023')throw new AccountAdminRejected('Utente non disponibile',404);
    throw error;
   }
  },
  async remove(actor,target,confirmName){
   if(!UUID.test(actor?.id??'')||actor.role!=='admin')throw new AccountAdminRejected();
   if(!UUID.test(target??'')||typeof confirmName!=='string'||
    confirmName.length<1||confirmName.length>100)
    throw new AccountAdminRejected('Utente o conferma non validi',400);
   try{
    const {rows}=await pool.query(
     'SELECT * FROM hollowgate_auth.delete_user_account($1,$2,$3)',
     [actor.id,target,confirmName]);
    return {campaignsDeleted:Number(rows[0].campaigns_deleted),
     rowsDeleted:Number(rows[0].rows_deleted)};
   }catch(error){
    if(error?.code==='42501')throw new AccountAdminRejected();
    if(error?.code==='22023'){
     const messages={
      'Confirmation does not match':'Il nome digitato non corrisponde a quello dell’utente.',
      'Cannot delete own account':'Non puoi eliminare il tuo account.',
      'Cannot delete final administrator':'Non puoi eliminare l’ultimo amministratore.',
      'Account unavailable':'Utente non disponibile.',
      'Too much account data; manual review':'Troppi dati collegati: serve una verifica manuale.',
     };
     const status=error.message==='Cannot delete final administrator'||
      error.message==='Too much account data; manual review'?409:
      error.message==='Account unavailable'?404:400;
     throw new AccountAdminRejected(messages[error.message]??'Eliminazione non consentita',status);
    }
    throw error;
   }
  },
  async setRole(actor,target,role){
   if(!UUID.test(actor?.id??'')||actor.role!=='admin')throw new AccountAdminRejected();
   if(!UUID.test(target??'')||!['admin','standard'].includes(role))
    throw new AccountAdminRejected('Ruolo o utente non valido',400);
   try{
    const {rows}=await pool.query(
     'SELECT hollowgate_auth.set_admin_user_role($1,$2,$3) AS role',
     [actor.id,target,role]);
    return {role:rows[0].role};
   }catch(error){
    if(error?.code==='42501')throw new AccountAdminRejected();
    if(error?.code==='22023')throw new AccountAdminRejected(
     error.message==='Cannot remove final administrator'?'Non puoi rimuovere l’ultimo amministratore':'Utente o ruolo non valido',409);
    throw error;
   }
  },
 };
}
