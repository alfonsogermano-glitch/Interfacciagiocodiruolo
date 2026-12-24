import {CatalogRejected,catalogId,catalogRevision,validateUnassignedCatalogBody} from './unassigned-catalog-contract.mjs';
const roles=new Set(['portrait','source','cover']);
function role(value){if(!roles.has(value))throw new CatalogRejected('Ruolo immagine non valido',400);return value;}
function image(mimeType,dataBase64,limit){
 if(!['image/jpeg','image/png','image/webp'].includes(mimeType)||typeof dataBase64!=='string'||
  dataBase64.length>4*Math.ceil(limit/3)||dataBase64.length<16||
  dataBase64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(dataBase64))
  throw new CatalogRejected('Immagine non valida o troppo grande',400);
 const bytes=Buffer.from(dataBase64,'base64');
 if(bytes.length<12||bytes.length>limit||bytes.toString('base64')!==dataBase64)
  throw new CatalogRejected('Immagine non valida o troppo grande',400);
 const signature=mimeType==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:
  mimeType==='image/png'?bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):
  bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
 if(!signature)throw new CatalogRejected('Formato immagine non coerente',400);
 return bytes;
}
export function createPersonalCharacterMediaService({pool}){
 if(typeof pool?.query!=='function')throw TypeError('PostgreSQL pool required');
 return {
  async saveWizard(actor,characterId,body){
   catalogId(actor);if(characterId!==null)catalogId(characterId);
   const keys=characterId===null?'media,name,requestId,ruleset,sheetData':'media,name,requestId,revision,ruleset,sheetData';
   if(!body||Array.isArray(body)||Object.keys(body).sort().join(',')!==keys)
    throw new CatalogRejected('Dati wizard non validi',400);
   catalogId(body.requestId);if(characterId!==null)catalogRevision(body.revision);
   if(characterId===null&&body.ruleset===null)throw new CatalogRejected('Seleziona un regolamento',400);
   validateUnassignedCatalogBody('characters',{name:body.name,ruleset:body.ruleset===null?'custom':body.ruleset,data:body.sheetData});
   if(!body.media||Array.isArray(body.media)||typeof body.media!=='object'||
    !Object.keys(body.media).length||Object.keys(body.media).length>3||
    body.media.source&&!body.media.portrait)throw new CatalogRejected('Immagini wizard non valide',400);
   const media={};
   for(const [key,value] of Object.entries(body.media)){
    role(key);
    if(!value||Array.isArray(value)||Object.keys(value).sort().join(',')!=='dataBase64,mimeType,revision'||
     !Number.isInteger(value.revision)||value.revision<0||value.revision>=2147483647)
     throw new CatalogRejected('Immagini wizard non valide',400);
    image(value.mimeType,value.dataBase64,key==='portrait'?524288:2097152);
    media[key]={mimeType:value.mimeType,dataBase64:value.dataBase64,revision:value.revision};
   }
   let result;
   try{result=await pool.query('SELECT hollowgate_vtt.save_character_wizard($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb) AS character',
    [actor,characterId,characterId===null?null:body.revision,body.requestId,body.name,body.ruleset,
     JSON.stringify(body.sheetData),JSON.stringify(media)]);}
   catch(error){
    if(['40001','40P01'].includes(error.code))throw new CatalogRejected('Bozza o immagine cambiata: ricarica prima di riprovare.',409);
    if(['22023','23514','23502','22001'].includes(error.code))throw new CatalogRejected('Scheda o immagine non valida',400);
    if(error.code==='42501')throw new CatalogRejected('Operazione non autorizzata',403);
    throw error;
   }
   const character=result.rows[0]?.character;
   if(!character)throw new CatalogRejected('Personaggio non trovato o non autorizzato',404);
   if(character.logicalOwnerId!==actor||characterId!==null&&character.id!==characterId)
    throw Error('Invalid wizard acknowledgement');
   return {character:{...character,personalMedia:await this.metadata(actor,character.id)}};
  },
  async savePortrait(actor,characterId,body){
   catalogId(actor);catalogId(characterId);
   if(!body||Array.isArray(body)||Object.keys(body).sort().join(',')!=='portrait,source')
    throw new CatalogRejected('Dati ritratto non validi',400);
   const validate=(value,limit)=>{
    if(!value||Array.isArray(value)||Object.keys(value).sort().join(',')!=='dataBase64,mimeType,revision'||
     !Number.isInteger(value.revision)||value.revision<0||value.revision>=2147483647)
     throw new CatalogRejected('Dati ritratto non validi',400);
    return image(value.mimeType,value.dataBase64,limit);
   };
   const portrait=validate(body.portrait,524288);
   const source=body.source===null?null:validate(body.source,2097152);
   let result;
   try{result=await pool.query('SELECT hollowgate_vtt.save_personal_character_portrait($1,$2,$3,$4,$5,$6,$7,$8) AS media',
    [actor,characterId,body.portrait.revision,body.portrait.mimeType,portrait,
     body.source?.revision??null,body.source?.mimeType??null,source]);}
   catch(error){
    if(['40001','40P01'].includes(error.code))throw new CatalogRejected('Immagine modificata: ricarica prima di riprovare.',409);
    throw error;
   }
   if(result.rows[0]?.media==null)throw new CatalogRejected('Personaggio non trovato o non autorizzato',404);
   return {characterId,stored:true,media:result.rows[0].media};
  },
  async metadata(actor,characterId){
   catalogId(actor);catalogId(characterId);
   const {rows}=await pool.query('SELECT * FROM hollowgate_vtt.list_personal_character_media($1,$2)',[actor,characterId]);
   const result={};
   for(const row of rows){
    role(row.role);
    if(!Number.isInteger(row.revision)||row.revision<1)throw Error('Invalid personal media metadata');
    result[row.role]=row.revision;
   }
   return result;
  },
  async read(actor,characterId,mediaRole){
   catalogId(actor);catalogId(characterId);role(mediaRole);
   const {rows}=await pool.query('SELECT * FROM hollowgate_vtt.read_personal_character_media($1,$2,$3)',[actor,characterId,mediaRole]);
   const row=rows[0];
   if(!row)throw new CatalogRejected('Immagine non disponibile',404);
   const bytes=Buffer.from(row.bytes);
   image(row.mime_type,bytes.toString('base64'),mediaRole==='portrait'?524288:2097152);
   if(!Number.isInteger(row.revision)||row.revision<1)throw Error('Invalid personal media revision');
   return {characterId,role:mediaRole,mimeType:row.mime_type,dataBase64:bytes.toString('base64'),revision:row.revision};
  },
  async save(actor,characterId,mediaRole,body){
   catalogId(actor);catalogId(characterId);role(mediaRole);
   if(!body||Array.isArray(body)||Object.keys(body).sort().join(',')!=='dataBase64,mimeType,revision'||
    !Number.isInteger(body.revision)||body.revision<0||body.revision>=2147483647)
    throw new CatalogRejected('Dati immagine non validi',400);
   const bytes=image(body.mimeType,body.dataBase64,mediaRole==='portrait'?524288:2097152);
   let result;
   try{result=await pool.query('SELECT hollowgate_vtt.save_personal_character_media($1,$2,$3,$4,$5,$6) AS revision',
    [actor,characterId,mediaRole,body.revision,body.mimeType,bytes]);}
   catch(error){
    if(['40001','40P01'].includes(error.code))throw new CatalogRejected('Immagine modificata: ricarica prima di riprovare.',409);
    throw error;
   }
   if(result.rows[0]?.revision==null)throw new CatalogRejected('Personaggio non trovato o non autorizzato',404);
   return {characterId,role:mediaRole,stored:true,revision:result.rows[0].revision};
  },
 };
}
export function withPersonalCharacterMedia(catalog,media){
 const result={...catalog,media};
 for(const method of ['list','read','create','save','archive','duplicate']){
  result[method]=async(actor,...args)=>{
   const value=await catalog[method](actor,...args);
   async function enrich(character){
    return {...character,personalMedia:await media.metadata(actor,character.id)};
   }
   if(value.characters)return {...value,characters:await Promise.all(value.characters.map(enrich))};
   if(value.character)return {...value,character:await enrich(value.character)};
   return value;
  };
 }
 return result;
}
