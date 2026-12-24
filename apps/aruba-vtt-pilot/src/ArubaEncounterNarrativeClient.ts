import {listArubaNarrativeContent} from './client.mjs';

type Kind='npcs'|'monsters'|'clues'|'events';
const kinds:Record<string,Kind>={npcs:'npcs',monsters:'monsters',clues:'clues',situations:'events'};

export const isSupabaseConfigured=true;
export const supabase={
 from(table:string){
  return {select(){return {async eq(_field:string,campaignId:string){
   const kind=kinds[table];
   if(!kind)return {data:null,error:new Error('Collezione narrativa non autorizzata')};
    try{
     const items=await listArubaNarrativeContent(fetch,campaignId,kind);
     // The original Supabase-facing encounter builder reads snake_case
     // relations. The authorized Aruba endpoint returns camelCase DTOs.
     return {data:items.map(item=>({
      ...item,chapter_id:item.chapterId??null,scene_id:item.sceneId??null,
      environment_id:item.environmentId??null,
     })),error:null};
    }
   catch(error){return {data:null,error};}
  }}}};
 },
};
