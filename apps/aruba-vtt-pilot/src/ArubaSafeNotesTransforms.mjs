/**
 * Keep ORIGINAL SessionNotesPanel / TrashRow DOM and CSS, but strip only
 * unsupported destructive controls in the isolated Aruba Vite build.
 * Fail loudly whenever upstream source changes so a destructive button
 * can never reappear silently.
 */
function removeOnce(source,start,end,reason){
 const a=source.indexOf(start);
 if(a<0||source.indexOf(start,a+1)!==-1)throw Error(reason+': anchor changed');
 const b=source.indexOf(end,a+start.length);
 if(b<0)throw Error(reason+': end anchor changed');
 return source.slice(0,a)+source.slice(b+end.length);
}
export function maskArubaTrashRow(source){
 if(typeof source!=='string')throw TypeError('TrashRow source required');
 // Individual permanent delete is now an owner-only Aruba SQL operation backed
 // by explicit confirmation; keep the original purge UI intact.
 for(const anchor of ['onClick={() => setConfirmPurge(true)}',
  'aria-label="Elimina definitivamente"','onConfirm={() => { setConfirmPurge(false); onPurge(); }}'])
  if(!source.includes(anchor))throw Error('TrashRow purge controls changed: '+anchor);
 return source;
}
export function maskArubaSessionNotesTrashHeader(source){
 if(typeof source!=='string')throw TypeError('Notes panel source required');
 let result=removeOnce(source,
  '                extraAction={\n                  openSections.trash && trash.count > 0 ? (',
  '\n                }',
  'Original trash header restore-all/empty actions');
  result=result.replace('                onToggle={() => toggleSection(\'trash\')}',
   '                onToggle={() => toggleSection(\'trash\')}\n                extraAction={<ArubaCampaignTrashMenu trash={trash}/>}');
  if(!result.includes('extraAction={<ArubaCampaignTrashMenu trash={trash}/>}'))
  throw Error('Original trash header not safely remapped');
 result=removeOnce(result,
  '      {confirmEmptyTrash && (',
  '      )}',
  'Original trash permanent-empty confirmation');
 if(result.includes('onClick={trash.restoreAll}')||
  result.includes('onConfirm={() => {\n            setConfirmEmptyTrash(false);')||
  result.includes('onClick={() => setConfirmEmptyTrash(true)}'))
  throw Error('Destructive/global trash controls remain');
  return "import {ArubaCampaignTrashMenu} from 'aruba-campaign-trash-menu';\n"+result;
}

/** In Aruba the trash list omits TipTap contents for privacy/size reasons.
 * Never mislabel a rich document as empty just because preview is absent.
 * Keep original preview structure and only replace its misleading fallback. */
export function maskArubaTrashItemPreview(source){
 const old='<span className="text-sm text-[var(--dash-muted)]">(vuoto)</span>';
 if(typeof source!=='string'||source.split(old).length!==2)
  throw Error('Original TrashItemPreview empty-content fallback changed');
 return source.replace(old,
  '<span className="text-sm text-[var(--dash-muted)]">Anteprima non caricata nel Cestino Aruba; il documento è conservato.</span>');
}
