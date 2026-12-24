// Reuse the original editor's actual CSS, not a hand-maintained imitation.
// Exclude global palettes, typography resets and site-wide menu policies.
export function originalNoteStyles(theme){
 const between=(start,end)=>{
  const from=theme.indexOf(start),to=end?theme.indexOf(end,from):theme.length;
  if(from<0||to<=from)throw Error('Original Note CSS boundaries changed; review before building');
  return theme.slice(from,to);
 };
 const tokens=theme.slice(0,theme.indexOf('@theme inline'))
  .match(/^\s*--note-[\w-]+:[^;]+;/gm)??[];
 if(tokens.length!==11)throw Error('Original Note design tokens changed; review before building');
 return ':root {\n'+tokens.join('\n')+'\n}\n'+
  between("/* Contenuto dell'editor TipTap","/* Menu ⋮ a tre puntini: regola universale")+
  between('/* Note tables */');
}
