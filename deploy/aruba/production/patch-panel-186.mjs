import {readFileSync,writeFileSync} from 'node:fs';
const p='apps/aruba-vtt-pilot/src/ArubaSessionCharactersPanel.tsx';
let s=readFileSync(p,'utf8');
const start=s.indexOf('     {narrativeEnabled&&<>');
const endMarker='     </>}\n';
const end=s.indexOf(endMarker,start);
if(start<0||end<0)throw Error('markers not found');
const replacement=`     {narrativeEnabled&&<>
      <div ref={foldersContainerRef}>
      {narrativeBusy&&<p role="status">Caricamento PNG e Mostri...</p>}
      {narrativeError&&<p role="alert" className="error">{narrativeError}</p>}
      {actionError&&<p role="alert" className="error">{actionError}</p>}
      {(['npcs','monsters'] as const).map(kind=>{
       const entries=kind==='npcs'?npcs:monsters;
       const label=kind==='npcs'?'PNG':'Mostri';
       const section=kind==='npcs'?npcSection:monsterSection;
       const viewEmpty=kind==='npcs'?npcCurrentViewEmpty:monsterCurrentViewEmpty;
       const entityType=kind==='npcs'?'npc':'monster';
       return <div key={kind}>
        <SectionHeader title={label} count={entries.length} isOpen={groups[kind]}
         extraAction={groups[kind]&&entityFoldersReady?<button type="button"
          onClick={section.handleCreateFolder}
          disabled={section.createDisabledReason!==null}
          aria-label={'Nuova cartella '+label}
          className={\`flex shrink-0 items-center rounded-lg border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] p-1.5 text-[var(--dash-muted)] transition-colors \${
           section.createDisabledReason!==null?'cursor-not-allowed opacity-40':'hover:text-[var(--dash-text-strong)]'}\`}>
          <FolderPlus className="h-3.5 w-3.5"/></button>:undefined}
         onToggle={()=>setGroups(g=>({...g,[kind]:!g[kind]}))}/>
        {groups[kind]&&<div className="space-y-1 px-2 pb-2">
         {entityFoldersReady?<>
          {section.folderPath.length>0&&<FolderBreadcrumb
           sectionLabel={label} path={section.folderPath} entityType={entityType}
           dropTarget={section.dnd.dropTarget} onNavigate={section.setCurrentFolderId} compact/>}
          {section.renderRows()}
          {viewEmpty&&<p className="muted">Nessun {label} nella campagna.</p>}
         </>:entries.map(entry=>renderNarrativeRow(kind,entry))}
        </div>}
        {groups[kind]&&!entityFoldersReady&&!narrativeBusy&&!narrativeError&&entries.length===0&&<p className="muted">Nessun {label} nella campagna.</p>}
       </div>;
      })}
      </div>
     </>}
`;
s=s.slice(0,start)+replacement+s.slice(end+endMarker.length);
writeFileSync(p,s);
console.log('patched narrative section');
