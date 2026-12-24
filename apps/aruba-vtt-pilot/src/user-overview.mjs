const UNITS=['B','KB','MB','GB','TB'];
const count=(value,singular,plural)=>{
 const n=Number(value??0);
 return `${n} ${n===1?singular:plural}`;
};

export function formatBytes(value){
 const n=Number(value);
 if(!Number.isFinite(n)||n<=0)return '0 B';
 const index=Math.min(UNITS.length-1,Math.floor(Math.log(n)/Math.log(1024)));
 const amount=n/1024**index;
 return `${amount.toLocaleString('it-IT',{maximumFractionDigits:index===0?0:1})} ${UNITS[index]}`;
}

export function userOverview(user){
 const joined=Number(user.joinedCampaigns??0);
 return [
  count(user.campaigns,'campagna','campagne'),
  ...(joined>0?[`${joined} da giocatore`]:[]),
  count(user.characters,'PG','PG'),
  count(user.npcs,'PNG','PNG'),
  count(user.monsters,'mostro','mostri'),
  `Spazio ${formatBytes(user.storageBytes)}`,
 ];
}
