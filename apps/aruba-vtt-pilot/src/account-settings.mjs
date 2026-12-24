// Dashboard presentation preferences only. Campaigns and account data remain
// on their existing authenticated Aruba services, never in this storage.
export const PALETTES=Object.freeze([
 ['noir','Hollow Gate'],['questportal','Indaco Spettrale'],
 ['blood','Rosso Sangue'],['amber','Ambra Antica'],
 ['emerald','Verde Occulto'],['arcane','Blu Arcano'],
 ['cthulhu','Bracieri Antichi'],['frost','Gelo Siderale'],
 ['violet','Violetto Cosmico'],
]);
export const DEFAULT_SETTINGS=Object.freeze({language:'it',palette:'noir'});
export function settingsKey(userId){return `hsc_aruba_dashboard_settings:${userId}`;}
export function normalizeSettings(value){
 return {
  language:value?.language==='en'?'en':'it',
  palette:PALETTES.some(([id])=>id===value?.palette)?value.palette:'noir',
 };
}
export function readSettings(userId,storage=globalThis.localStorage){
 try{return normalizeSettings(JSON.parse(storage.getItem(settingsKey(userId))));}
 catch{return {...DEFAULT_SETTINGS};}
}
export function writeSettings(userId,value,storage=globalThis.localStorage){
 const settings=normalizeSettings(value);
 storage.setItem(settingsKey(userId),JSON.stringify(settings));
 return settings;
}
