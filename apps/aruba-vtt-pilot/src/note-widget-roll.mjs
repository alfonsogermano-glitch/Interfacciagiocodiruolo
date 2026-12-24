// Native session bridge for the original Note widgets. Parsing, name
// resolution, formula evaluation and RNG are the original shared functions.
export function buildNoteWidgetRoll({input,identity,evaluateFormula,parseValue,rollStandard,randomFace,uuid,now=Date.now}){
 const formula=input.formula?.trim()??'';
 let evaluated;
 if(formula){
  try{evaluated=evaluateFormula(formula,undefined,input.resolveName);}
  catch(error){
   if(error?.code==='missing'||error?.code==='cycle')throw error;
  }
 }
 const manual=(groups,total,display)=>{
  const id=uuid();
  const diceGroups=groups.map((group,index)=>{
   const itemId='note-g'+(index+1),sign=group.sign??1;
   const rolls=group.faces.map((face,n)=>({
    id:id+':g'+index+'r'+n,groupItemId:itemId,sides:group.sides,face,
    contribution:sign*face,active:true,source:'base',explosionDepth:0,chainId:id+':chain'+index,
   }));
   return {itemId,sides:group.sides,requestedQuantity:rolls.length,rolls,activeRollIds:rolls.map(r=>r.id),
    contribution:rolls.reduce((sum,r)=>sum+r.contribution,0)};
  });
  return {id,...identity,formulaName:input.name,formulaText:display,visibility:'public',
   sourceItems:[],diceGroups,arithmeticSteps:[],comparisons:[],total,createdAt:now(),origin:'modifier'};
 };
 if(evaluated){
  if(!evaluated.diceCount)return null;
  return manual(evaluated.groups,evaluated.total,formula);
 }
 const parsed=parseValue(input.expression);
 if(!parsed||parsed.kind==='number')return null;
 if(parsed.dice.length>1||parsed.dice[0].sign<0){
  let total=parsed.modifier;
  const groups=parsed.dice.map(token=>{
   const faces=Array.from({length:token.count},()=>randomFace(token.sides));
   total+=token.sign*faces.reduce((sum,n)=>sum+n,0);
   return {...token,faces};
  });
  return Number.isFinite(total)?manual(groups,total,formula||input.expression.trim()):null;
 }
 const dice=parsed.dice[0];
 const items=[{id:uuid(),kind:'dice',sides:dice.sides,quantity:dice.count}];
 if(parsed.modifier)items.push({id:uuid(),kind:'modifier',
  operation:parsed.modifier>0?'add':'subtract',value:Math.abs(parsed.modifier)});
 return {...rollStandard({items,formulaName:input.name,visibility:'public'}),
  formulaText:formula||input.expression.trim(),origin:'modifier'};
}
