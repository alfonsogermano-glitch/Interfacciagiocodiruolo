// Original CampaignHome groups cards by the SERVER-VERIFIED assigned player.
// The GM retains ownership of every sheet, including when its card is shown
// beneath a player. The assignment map is never inferred from names or roles.
export function composeOwnedCampaignPlayerRows(members,characters,ownerId,assignments=new Map(),claims=new Map()){
 if(!Array.isArray(members)||!Array.isArray(characters)||
    typeof ownerId!=='string'||members.length>101||characters.length>100||
     !(assignments instanceof Map)||assignments.size>100||!(claims instanceof Map)||claims.size>100)
  throw new Error('Elenco campagna non valido');
 const seen=new Set();
 const rows=members.map(m=>{
  if(!m||typeof m.userId!=='string'||seen.has(m.userId)||
     !['gm','player'].includes(m.role)||typeof m.displayName!=='string'||
     !m.displayName.trim())throw new Error('Partecipante non valido');
  if(m.avatarUrl!==undefined&&(typeof m.avatarUrl!=='string'||
   !/^(\/vtt\/user-avatar\/[0-9a-f-]{36}\/content|data:image\/|https:\/\/)/.test(m.avatarUrl)))throw new Error('Ritratto partecipante non valido');
  seen.add(m.userId);
  return {userId:m.userId,displayName:m.displayName,role:m.role,
   ...(m.avatarUrl?{avatarUrl:m.avatarUrl}:{}),characters:[]};
 });
 const ownerRows=rows.filter(m=>m.userId===ownerId&&m.role==='gm');
 if(ownerRows.length!==1)throw new Error('GM della campagna non verificato');
 const playerRows=new Map(rows.filter(r=>r.role==='player').map(r=>[r.userId,r]));
 const charIds=new Set();
 for(const character of characters){
  if(!character||character.ownerId!==ownerId||typeof character.id!=='string'||
     charIds.has(character.id)||typeof character.name!=='string'||!character.sheetData||
     typeof character.sheetData!=='object'||Array.isArray(character.sheetData))
   throw new Error('Proprietà del personaggio non verificata');
  charIds.add(character.id);
  if(character.status==='active'){
   const playerId=assignments.get(character.id);
   if(playerId!==undefined&&!playerRows.has(playerId))
    throw new Error('Assegnazione a un membro non autorizzato');
   (playerId===undefined?ownerRows[0]:playerRows.get(playerId)).characters.push(character);
  }else if(character.status!=='draft'||assignments.has(character.id))
   throw new Error('Stato personaggio o assegnazione non valido');
 }
  for(const [characterId,playerId] of assignments){
  if(!charIds.has(characterId)||!playerRows.has(playerId))
   throw new Error('Assegnazione non verificata');
  }
  for(const [characterId,playerId] of claims){
   if(assignments.get(characterId)!==playerId)throw new Error('Claim non allineato con assegnazione');
  }
 return rows;
}

/** Validate roster, ownership, availability and assignments as one atomic snapshot. */
export function validateOwnedCampaignPlayerSnapshot(members,characters,ownerId,availability,assignments,availabilityEnabled,assignmentsEnabled,claims=new Map(),claimsEnabled=false){
 if(!(availability instanceof Map)||!(assignments instanceof Map))throw new Error('Stato campagna non valido');
 if(assignmentsEnabled&&!availabilityEnabled)throw new Error('Assegnazioni senza disponibilità verificata');
  if(!(claims instanceof Map)||(!claimsEnabled&&claims.size))throw new Error('Claim campagna non verificati');
  const rows=composeOwnedCampaignPlayerRows(members,characters,ownerId,assignments,claims);
 const ids=new Set(characters.map(c=>c.id));
 for(const [id,value] of availability){
  if(!ids.has(id)||typeof value!=='boolean')throw new Error('Disponibilità non verificata');
 }
  for(const [id] of assignments){
   const character=characters.find(c=>c.id===id);
   if(character?.personalOwnerId!==undefined){
    if(character.personalOwnerId===ownerId||assignments.get(id)!==character.personalOwnerId||
     availability.get(id)===true||claims.has(id))throw Error('Appartenenza personale non verificata');
   }else if(!availabilityEnabled||availability.get(id)!==true)throw new Error('Assegnazione a personaggio non disponibile');
  }
  for(const character of characters){
   if(character.personalOwnerId!==undefined&&assignments.get(character.id)!==character.personalOwnerId)
    throw Error('Personaggio personale senza appartenenza verificata');
  }
  if(claimsEnabled&&!assignmentsEnabled)throw new Error('Claim senza assegnazioni verificate');
 return rows;
}

// Claims are authoritative for a claimed sheet's presence even when the
// legacy assignment projection omits it. Never infer a player from GM ownership.
export function validateCampaignPresenceClaims(members,characters,claims){
 if(!(claims instanceof Map)||claims.size>100)throw Error('Claim campagna non verificati');
 const players=new Set(members.filter(member=>member.role==='player').map(member=>member.userId));
 const sheets=new Map(characters.map(character=>[character.id,character]));
 for(const [characterId,playerId] of claims){
  const sheet=sheets.get(characterId);
  if(!players.has(playerId)||!sheet||sheet.status!=='active'||sheet.personalOwnerId!==undefined)
   throw Error('Presenza del personaggio richiesto non verificata');
 }
 return claims;
}
