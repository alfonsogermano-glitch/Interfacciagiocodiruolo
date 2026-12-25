// Personal standard-dice appearance, isolated per authenticated campaign member.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIDES=new Set([4,6,8,10,12,20,100]);
const SKINS=new Set(['none','fire','ice','lightning','poison','stone','metal','obsidian','arcane']);
export class DiceStandardStyleRejected extends Error{
 constructor(message,status=400){super(message);this.status=status;}
}
const id=(value,label)=>{
 if(typeof value!=='string'||!UUID.test(value))throw new DiceStandardStyleRejected(label+' non valido');
 return value;
};
const color=value=>{
 if(typeof value!=='string'||value.length<1||value.length>64||/[\x00-\x1f\x7f]/.test(value))
  throw new DiceStandardStyleRejected('Colore dado non valido');
 return value;
};
function map(row){
 return {
  sides:row.sides,
  bodyColor:row.body_color,
  symbolColor:row.symbol_color,
  skinId:row.skin_id,
  effectsEnabled:row.effects_enabled===true,
  textureScale:row.texture_scale,
 };
}
function validateStyles(styles){
 if(!Array.isArray(styles)||styles.length!==7)
  throw new DiceStandardStyleRejected('Stili dadi non validi');
 const seen=new Set();
 const normalized=styles.map(style=>{
  if(!style||typeof style!=='object'||Array.isArray(style)||
     Object.keys(style).some(key=>!['sides','bodyColor','symbolColor','skinId','effectsEnabled','textureScale'].includes(key)))
   throw new DiceStandardStyleRejected('Stile dado non valido');
  if(!SIDES.has(style.sides)||seen.has(style.sides))
   throw new DiceStandardStyleRejected('Dado standard non valido');
  if(!SKINS.has(style.skinId))throw new DiceStandardStyleRejected('Skin dado non valida');
  if(typeof style.effectsEnabled!=='boolean')
   throw new DiceStandardStyleRejected('Effetti dado non validi');
  if(!Number.isInteger(style.textureScale)||style.textureScale<100||style.textureScale>200)
   throw new DiceStandardStyleRejected('Scala texture dado non valida');
  seen.add(style.sides);
  return {sides:style.sides,bodyColor:color(style.bodyColor),symbolColor:color(style.symbolColor),
   skinId:style.skinId,effectsEnabled:style.effectsEnabled,textureScale:style.textureScale};
 });
 if(seen.size!==7)throw new DiceStandardStyleRejected('Stili dadi incompleti');
 return normalized;
}
export function createDiceStandardStyleService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 async function list(userId,campaignId){
  id(userId,'Utente');id(campaignId,'Campagna');
  const {rows}=await pool.query(
   'SELECT * FROM hollowgate_vtt.list_member_dice_standard_styles($1,$2)',
   [userId,campaignId]);
  if(!Array.isArray(rows))throw new Error('Dice standard styles read failed');
  return {styles:rows.map(map)};
 }
 async function save(userId,campaignId,styles){
  id(userId,'Utente');id(campaignId,'Campagna');
  const normalized=validateStyles(styles);
  const {rows}=await pool.query(
   'SELECT * FROM hollowgate_vtt.save_member_dice_standard_styles($1,$2,$3::jsonb)',
   [userId,campaignId,JSON.stringify(normalized)]);
  if(!Array.isArray(rows)||rows.length!==7)throw new Error('Dice standard styles write failed');
  return {styles:rows.map(map)};
 }
 return {list,save};
}
