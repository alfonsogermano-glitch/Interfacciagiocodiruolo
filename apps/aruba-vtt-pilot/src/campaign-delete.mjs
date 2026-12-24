export async function deleteOwnedCampaign(fetchImpl,campaignId,confirmationName){
 if(typeof campaignId!=='string'||!/^[0-9a-f-]{36}$/i.test(campaignId)||
  typeof confirmationName!=='string'||!confirmationName.length||confirmationName.length>100)
  throw Error('Conferma cancellazione non valida');
 const response=await fetchImpl('/vtt/campaigns/'+campaignId,{
  method:'DELETE',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'content-type':'application/json',accept:'application/json'},
  body:JSON.stringify({confirmationName}),
 });
 const data=await response.json();
 if(!response.ok)throw Error(data.error??'Cancellazione non confermata');
 if(data.deletedCampaignId!==campaignId)throw Error('Cancellazione non confermata dal server');
 return data.deletedCampaignId;
}
