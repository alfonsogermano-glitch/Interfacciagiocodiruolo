import {useEffect,useMemo,useState} from 'react';
import {CameraIcon as Camera,KeyIcon as KeyRound,CircleNotchIcon as Loader2,SignOutIcon as LogOut,PlusIcon as Plus,MagnifyingGlassIcon as Search,UserIcon as User,UsersIcon as Users} from '@phosphor-icons/react';
import {listAssignedPlayerCharacters,listCharacterAssignments,listCharacterDrafts,listOwnedCampaignRoster,
 listOwnedCharacterClaims} from './client.mjs';
import type {CampaignChatParticipant} from './ArubaPrivateChatService';
import {CampaignOnlineIndicator} from './ArubaCampaignOnline';
import {subscribeCampaignPresence} from './campaign-presence-stream.mjs';
import {ArubaCampaignMenu} from './ArubaCampaignMenu';
import {RulesetTag} from '../../../src/app/components/shared/RulesetTag';
import {EmbossedLabel} from '../../../src/app/components/shared/EmbossedLabel';
import {TapeHeading} from '../../../src/app/components/shared/TapeHeading';
import {Tooltip,TooltipContent,TooltipTrigger} from '../../../src/app/components/ui/tooltip';
import {RULESETS,VISIBLE_RULESETS,type RulesetId} from '../../../src/app/campaigns/campaignTypes';

// Presentation aligned with the ORIGINAL CampaignsPage: same heading,
// filters, RulesetTag, member tooltip, character links and footer. Cards are
// one per row, with a square portrait and flush
// with its top, bottom and left edges. Data and branding come exclusively
// from Aruba; only the campaign owner sees the logo edit control.

export type ArubaCampaignSummary={id:string;ownerId:string;name:string;description:string;ruleset:string;createdAt:string;updatedAt?:string;logoUrl?:string|null;coverImageUrl?:string|null};
type CardCampaign=ArubaCampaignSummary & {
  memberNames:string[];memberCount:number;
  characters:{id:string;name:string;playerId?:string}[];
};
type SortOption='name-asc'|'name-desc'|'date-asc'|'date-desc';

function formatMemberNames(memberNames:string[],memberCount:number):string{
 if(memberNames.length===0)return `${memberCount} ${memberCount===1?'giocatore':'giocatori'}`;
 const shown=memberNames.slice(0,2);
 const remaining=memberNames.length-shown.length;
 return remaining>0?`${shown.join(', ')}, +${remaining} ${remaining===1?'altro':'altri'}`:shown.join(', ');
}

const inputStyle:React.CSSProperties={
 backgroundColor:'var(--dash-surface)',border:'1px solid var(--dash-border)',borderRadius:10,
 padding:'0.55rem 0.85rem',color:'var(--dash-text)',fontSize:'0.85rem',outline:'none',
};

// Every campaign portrait uses the same square, so all rows keep the
// same size. The image fills the square with object-cover: square logos (the
// common case) are shown whole, while non-square logos are cropped at the
// edges instead of leaving letterbox bands. The card is 156px including borders.
function CampaignPortrait({campaign,isOwner,brandingEnabled,onBrandingOpen}:{
 campaign:CardCampaign;isOwner:boolean;brandingEnabled:boolean;
 onBrandingOpen:(campaignId:string,kind:'logo'|'cover')=>void;
}){
   return <div className="relative h-full w-[154px] shrink-0 overflow-hidden bg-black/30">
  {campaign.logoUrl?
   <img src={campaign.logoUrl} alt={'Logo di '+campaign.name}
    className="relative z-10 h-full w-full object-cover"/>:
     <div className="flex h-full w-full items-center justify-center p-7">
     <img src="/vtt/assets/icon-source-1024.png" alt="Hollow Gate" className="h-full w-full object-contain opacity-80" style={{filter:'invert(1)'}}/>
    </div>}
  {isOwner&&<Tooltip>
   <TooltipTrigger asChild>
    <button type="button" aria-label={'Modifica il logo di '+campaign.name} disabled={!brandingEnabled}
     onClick={event=>{event.stopPropagation();onBrandingOpen(campaign.id,'logo');}}
     style={{position:'absolute',bottom:6,right:6,zIndex:20,width:26,height:26,borderRadius:'50%',
      backgroundColor:'var(--dash-accent)',display:'flex',alignItems:'center',justifyContent:'center',
      border:'2px solid var(--dash-bg)',cursor:brandingEnabled?'pointer':'not-allowed',opacity:brandingEnabled?1:.55}}>
     <Camera size={13} color="var(--dash-bg)"/>
    </button>
   </TooltipTrigger>
   <TooltipContent side="right">{brandingEnabled?'Modifica il logo della Campagna':'Logo campagna non ancora migrato su Aruba'}</TooltipContent>
  </Tooltip>}
 </div>;
}

export function ArubaCampaignsPage({campaigns,loading,enabled,createEnabled,ownerId,activeId,membersEnabled,charactersEnabled,playerCharactersEnabled,characterAssignmentsEnabled,characterClaimsEnabled,presenceEnabled,onCreate,onOpen,onOpenCharacter,onBrandingOpen,brandingEnabled,onBrandingUpdated,onEditCampaign,onInviteCampaign,onLeaveCampaign,leaveEnabled,editEnabled,inviteEnabled}:{
 campaigns:ArubaCampaignSummary[];loading:boolean;enabled:boolean;createEnabled:boolean;ownerId:string;activeId:string|null;
 membersEnabled:boolean;charactersEnabled:boolean;
  playerCharactersEnabled:boolean;characterAssignmentsEnabled:boolean;characterClaimsEnabled:boolean;presenceEnabled:boolean;
 onCreate:()=>void;onOpen:(id:string)=>void;onOpenCharacter:(id:string,campaignId:string)=>void;
 onBrandingOpen:(campaignId:string,kind:'logo'|'cover')=>void;
  brandingEnabled:boolean;
  editEnabled:boolean;inviteEnabled:boolean;
  onEditCampaign:(campaignId:string)=>void;
   onInviteCampaign:(campaignId:string)=>void;
   onLeaveCampaign:(campaignId:string)=>void;leaveEnabled:boolean;
 onBrandingUpdated:(campaign:{id:string;ownerId:string;name:string;description:string;ruleset:string;createdAt:string;updatedAt?:string;logoUrl?:string|null;coverImageUrl?:string|null})=>void;
}){
 const [sortOption,setSortOption]=useState<SortOption>('date-desc');
 const [characterFilter,setCharacterFilter]=useState('');
 const [rulesetFilter,setRulesetFilter]=useState('');
 const [textSearch,setTextSearch]=useState('');
  const [enriched,setEnriched]=useState<CardCampaign[]>([]);
  const [onlineByCampaign,setOnlineByCampaign]=useState<Record<string,Set<string>>>({});

 useEffect(()=>{
  let alive=true;
   const base=campaigns.map(c=>({...c,memberNames:[] as string[],memberCount:0,characters:[] as CardCampaign['characters']}));
  setEnriched(base);
  if(!enabled||campaigns.length===0)return;
  // Member names and active characters are read from the authoritative
  // Aruba endpoints. A failed/unavailable capability falls back to the
  // neutral count instead of inventing participants.
  void Promise.all(campaigns.map(async campaign=>{
   let memberNames:string[]=[];
    let characters:CardCampaign['characters']=[];
   const owned=campaign.ownerId===ownerId;
   if(owned&&membersEnabled){
    try{
     const members=await listOwnedCampaignRoster(fetch.bind(window),campaign.id);
     memberNames=members.filter(member=>member.role!=='gm').map(member=>member.displayName);
    }catch{}
   }
   if(owned&&charactersEnabled){
    try{
     const drafts=await listCharacterDrafts(fetch.bind(window),campaign.id,ownerId);
      const activeDrafts=drafts.filter(draft=>draft.status==='active');
      let assignments=new Map<string,string>();
      let claims=new Map<string,string>();
      // These maps are owner-only. Never infer an account from a name.
       if(characterAssignmentsEnabled){
       const [assignmentResult,claimResult]=await Promise.allSettled([
        listCharacterAssignments(fetch.bind(window),campaign.id),
        characterClaimsEnabled?listOwnedCharacterClaims(fetch.bind(window),campaign.id):Promise.resolve(new Map<string,string>()),
       ]);
       if(assignmentResult.status==='fulfilled')assignments=assignmentResult.value;
       if(claimResult.status==='fulfilled')claims=claimResult.value;
      }
      characters=activeDrafts.map(draft=>({
       id:draft.id,name:draft.name,
       playerId:draft.personalOwnerId??claims.get(draft.id)??assignments.get(draft.id),
       })).filter(character=>!!character.playerId);
    }catch{}
   }else if(!owned&&playerCharactersEnabled){
    try{
     const assigned=await listAssignedPlayerCharacters(fetch.bind(window),campaign.id);
     characters=assigned.map(draft=>({id:draft.id,name:draft.name}));
    }catch{}
   }
   return {...campaign,memberNames,memberCount:memberNames.length,characters};
  })).then(result=>{if(alive)setEnriched(result);});
  return()=>{alive=false;};
  },[campaigns,enabled,ownerId,membersEnabled,charactersEnabled,playerCharactersEnabled,
   characterAssignmentsEnabled,characterClaimsEnabled,presenceEnabled]);

 const allCharacterNames=useMemo(()=>{
  const names=new Set<string>();
  enriched.forEach(campaign=>campaign.characters.forEach(character=>names.add(character.name)));
  return Array.from(names).sort((a,b)=>a.localeCompare(b));
 },[enriched]);

  const filteredSorted=useMemo(()=>{
  let list=[...enriched];
  if(characterFilter)list=list.filter(campaign=>campaign.characters.some(character=>character.name===characterFilter));
  if(rulesetFilter)list=list.filter(campaign=>campaign.ruleset===rulesetFilter);
  if(textSearch.trim()){
   const query=textSearch.trim().toLowerCase();
   list=list.filter(campaign=>campaign.name.toLowerCase().includes(query)||(campaign.description??'').toLowerCase().includes(query));
  }
  list.sort((a,b)=>{
   switch(sortOption){
    case 'name-asc':return a.name.localeCompare(b.name);
    case 'name-desc':return b.name.localeCompare(a.name);
    case 'date-asc':return new Date(a.createdAt).getTime()-new Date(b.createdAt).getTime();
    case 'date-desc':return new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime();
    default:return 0;
   }
  });
  return list;
  },[enriched,characterFilter,rulesetFilter,textSearch,sortOption]);

  const visibleCampaignIds=filteredSorted.filter(campaign=>campaign.characters.some(character=>character.playerId))
   .map(campaign=>campaign.id).join(',');
  // Only cards with a verified player-character link need a directory read.
  // Missing/failed directories never turn roster membership into an online claim.
  useEffect(()=>{
   setOnlineByCampaign({});
   if(!enabled||!presenceEnabled||loading||!visibleCampaignIds)return;
    const subscriptions=visibleCampaignIds.split(',').map(id=>
     subscribeCampaignPresence(id,(participants:CampaignChatParticipant[])=>{
      setOnlineByCampaign(previous=>({...previous,
       [id]:new Set(participants.filter(person=>person.isOnline===true).map(person=>person.id))}));
     },{},true));
    return()=>{for(const unsubscribe of subscriptions)unsubscribe();};
  },[enabled,presenceEnabled,loading,visibleCampaignIds]);

 return <div className="aruba-campaigns-page space-y-6 select-none">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <TapeHeading as="h2" className="tape-heading--title text-xl font-semibold tracking-wide">Campagne</TapeHeading>
   <button type="button" onClick={onCreate} disabled={!createEnabled}
    className="group inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--dash-text-strong)] shadow-lg shadow-black/20 transition-colors hover:bg-[var(--dash-panel)] disabled:cursor-not-allowed disabled:opacity-60">
    <Plus className="h-4 w-4 group-hover:animate-[plusPulse_0.75s_ease-in-out_infinite]"/>
    Nuova Campagna
   </button>
  </div>

  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
   <select value={sortOption} onChange={event=>setSortOption(event.target.value as SortOption)} style={inputStyle} aria-label="Ordina campagne">
    <option value="date-desc">Più recenti prima</option>
    <option value="date-asc">Più vecchie prima</option>
    <option value="name-asc">Nome A → Z</option>
    <option value="name-desc">Nome Z → A</option>
   </select>
   <select value={characterFilter} onChange={event=>setCharacterFilter(event.target.value)} style={inputStyle} aria-label="Filtra per personaggio">
    <option value="">Tutti i personaggi</option>
    {allCharacterNames.map(name=><option key={name} value={name}>{name}</option>)}
   </select>
   <select value={rulesetFilter} onChange={event=>setRulesetFilter(event.target.value)} style={inputStyle} aria-label="Filtra per regolamento">
    <option value="">Tutti i regolamenti</option>
    {VISIBLE_RULESETS.map(ruleset=><option key={ruleset.id} value={ruleset.id}>{ruleset.name}</option>)}
   </select>
   <div style={{position:'relative'}}>
    <Search size={14} style={{position:'absolute',left:'0.7rem',top:'50%',transform:'translateY(-50%)',color:'var(--dash-muted)'}}/>
    <input type="text" value={textSearch} onChange={event=>setTextSearch(event.target.value)}
     placeholder="Cerca per nome o descrizione..." aria-label="Cerca campagne"
     style={{...inputStyle,width:'100%',paddingLeft:'2rem',boxSizing:'border-box'}}/>
   </div>
  </div>

  {!enabled?<div className="rounded-2xl border border-dashed border-[var(--dash-border-soft)] bg-[var(--dash-surface)]/60 px-6 py-12 text-center">
    <p className="text-sm text-[var(--dash-muted)]">La gestione delle campagne sarà disponibile dopo la migrazione PostgreSQL 008.</p>
   </div>:
   loading?<div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-[var(--dash-muted)]"/></div>:
   enriched.length===0?<div className="rounded-2xl border border-dashed border-[var(--dash-border-soft)] bg-[var(--dash-surface)]/60 px-6 py-12 text-center">
    <p className="text-sm text-[var(--dash-muted)]">Non hai ancora nessuna campagna. Creane una, oppure entra in una campagna esistente con un codice invito.</p>
   </div>:
   filteredSorted.length===0?<div className="rounded-2xl border border-dashed border-[var(--dash-border-soft)] bg-[var(--dash-surface)]/60 px-6 py-12 text-center">
    <p className="text-sm text-[var(--dash-muted)]">Nessuna campagna corrisponde ai filtri.</p>
   </div>:
   <div className="aruba-campaign-cards">
     {filteredSorted.map(campaign=><div key={campaign.id} role="button" tabIndex={0}
      data-campaign-id={campaign.id}
      aria-label="Apri campagna"
     aria-pressed={activeId===campaign.id}
     onClick={()=>onOpen(campaign.id)}
      onKeyDown={event=>{if(event.target===event.currentTarget&&(event.key==='Enter'||event.key===' ')){event.preventDefault();onOpen(campaign.id);}}}
       className="aruba-campaign-card flex h-[156px] w-full cursor-pointer overflow-hidden rounded-2xl border-2 border-[var(--dash-border-soft)] bg-[var(--dash-surface)] shadow-xl transition-colors hover:border-[var(--dash-accent)]">
     <CampaignPortrait campaign={campaign} isOwner={campaign.ownerId===ownerId}
      brandingEnabled={brandingEnabled} onBrandingOpen={onBrandingOpen}/>
      <div className="flex min-w-0 flex-1 flex-col px-5 py-4">
      <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-lg font-semibold text-[var(--dash-text-strong)]" title={campaign.name}>{campaign.name}</h3>
         {campaign.ownerId!==ownerId&&<EmbossedLabel tone="black" size="sm">Partecipi</EmbossedLabel>}
         <div className="ml-auto flex shrink-0 items-center gap-2">
          <RulesetTag rulesetId={campaign.ruleset as RulesetId}/>
          {campaign.ownerId===ownerId&&<ArubaCampaignMenu campaignId={campaign.id} name={campaign.name} createdAt={campaign.createdAt}
           editEnabled={editEnabled} onEdit={()=>onEditCampaign(campaign.id)} onManage={()=>onOpen(campaign.id)}/>}
         </div>
      </div>
       {campaign.description&&<p className="mt-1 truncate text-sm text-[var(--dash-muted)]">{campaign.description}</p>}
       <div className="mt-2 flex min-w-0 items-center gap-3 overflow-hidden whitespace-nowrap text-xs text-[var(--dash-text)]">
       <Tooltip>
        <TooltipTrigger asChild>
         <span className="flex min-w-0 items-center gap-1">
          <Users className="h-3.5 w-3.5 shrink-0"/> <span className="truncate">{formatMemberNames(campaign.memberNames,campaign.memberCount)}</span>
         </span>
        </TooltipTrigger>
        <TooltipContent side="top">{campaign.memberNames.join(', ')}</TooltipContent>
       </Tooltip>
       {campaign.characters.length>0&&<span className="flex min-w-0 items-center gap-1 text-[var(--dash-muted)]">
        <User className="h-3.5 w-3.5 shrink-0"/>
        {campaign.characters.map((character,index)=><span key={character.id} className="flex min-w-0 items-center">
         <button type="button" onClick={event=>{event.stopPropagation();onOpenCharacter(character.id,campaign.id);}}
          className="inline-flex min-w-0 items-center gap-1 truncate underline-offset-2 hover:text-[var(--dash-accent-2)] hover:underline">
          <span className="truncate">{character.name}</span>
          {presenceEnabled&&character.playerId&&<CampaignOnlineIndicator online={onlineByCampaign[campaign.id]?.has(character.playerId)===true}/>}
         </button>
         {index<campaign.characters.length-1&&<span className="ml-1">,</span>}
        </span>)}
       </span>}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {campaign.ownerId===ownerId&&<button type="button" disabled={!inviteEnabled}
          aria-label={'Invita giocatori a '+campaign.name}
          onClick={event=>{event.stopPropagation();onInviteCampaign(campaign.id);}}
          className="inline-flex items-center rounded-lg text-xs disabled:opacity-50">
          <EmbossedLabel tone="yellow" size="sm" interactive>Codice invito</EmbossedLabel>
          </button>}
          {campaign.ownerId!==ownerId&&leaveEnabled&&<button type="button"
           aria-label={'Lascia la campagna '+campaign.name}
           onClick={event=>{event.stopPropagation();onLeaveCampaign(campaign.id);}}
           className="inline-flex items-center gap-2 rounded-lg border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] px-2 py-1 text-xs text-[var(--dash-muted)] hover:text-[var(--dash-text)]">
           <LogOut className="h-3.5 w-3.5"/> Lascia la campagna
          </button>}
        </div>
        <div className="flex shrink-0 flex-col items-end text-xs text-[var(--dash-muted)]">
        <span>Creata il {new Date(campaign.createdAt).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'})}</span>
        {campaign.updatedAt&&new Date(campaign.updatedAt).getTime()!==new Date(campaign.createdAt).getTime()&&
         <span>Ultima modifica il {new Date(campaign.updatedAt).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'})}</span>}
       </div>
      </div>
     </div>
    </div>)}
   </div>}
 </div>;
}
