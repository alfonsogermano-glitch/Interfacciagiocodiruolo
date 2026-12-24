import test from 'node:test';
import assert from 'node:assert/strict';
import {buildNoteWidgetRoll} from '../src/note-widget-roll.mjs';
const make=(overrides={})=>({
 input:{name:'Forza',expression:'1d6'},identity:{campaignId:'campaign',rollerId:'user',rollerName:'GM'},
 evaluateFormula:()=>null,parseValue:()=>({kind:'dice',dice:[{count:1,sides:6,sign:1}],modifier:0}),
 rollStandard:request=>({request,total:4}),randomFace:()=>3,uuid:()=>crypto.randomUUID(),now:()=>1000,
 ...overrides,
});
test('numeric modifiers do not create fake dice rolls',()=>{
 assert.equal(buildNoteWidgetRoll(make({parseValue:()=>({kind:'number',value:3})})),null);
});
test('single dice reuse standard engine, keep the Note name and origin, and preserve subtraction',()=>{
 const result=buildNoteWidgetRoll(make({parseValue:()=>({kind:'dice',dice:[{count:2,sides:6,sign:1}],modifier:-2})}));
 assert.equal(result.request.items[0].quantity,2);
 assert.deepEqual(result.request.items[1],{id:result.request.items[1].id,kind:'modifier',operation:'subtract',value:2});
 assert.equal(result.request.formulaName,'Forza');assert.equal(result.origin,'modifier');
});
test('formulas take precedence over value, preserve evaluated result and resolve names',()=>{
 const resolver=()=>({value:'2',formula:''});
 const input={name:'Attacco',expression:'999',formula:'1d6+"Forza"',resolveName:resolver};
 const result=buildNoteWidgetRoll(make({input,evaluateFormula:(formula,_rng,resolve)=>{
  assert.equal(formula,input.formula);assert.equal(resolve,resolver);
  return {diceCount:1,total:5,groups:[{sides:6,faces:[3]}]};
 },parseValue:()=>{throw Error('Must not use the value');}}));
 assert.equal(result.total,5);assert.equal(result.formulaText,input.formula);
 assert.equal(result.rollerId,'user');assert.equal(result.origin,'modifier');
 assert.equal(result.diceGroups[0].rolls[0].face,3);
});
test('missing or circular references fail rather than silently rolling the fallback value',()=>{
 for(const code of ['missing','cycle']){
  assert.throws(()=>buildNoteWidgetRoll(make({input:{name:'A',expression:'1d6',formula:'"Missing"'},
   evaluateFormula:()=>{throw Object.assign(Error(code),{code});}})),new RegExp(code));
 }
});
test('non-dice formulas do not create history entries; invalid formulas follow original value fallback',()=>{
 assert.equal(buildNoteWidgetRoll(make({input:{name:'A',formula:'3+2',expression:'1d6'},
  evaluateFormula:()=>({diceCount:0,total:5,groups:[]})})),null);
 assert.equal(buildNoteWidgetRoll(make({input:{name:'A',formula:'???',expression:'1d6'},
  evaluateFormula:()=>{throw Error('syntax');}})).total,4);
});
test('signed dice preserve each contribution and total, not just a flattened formula',()=>{
 const result=buildNoteWidgetRoll(make({parseValue:()=>({kind:'dice',
  dice:[{count:2,sides:6,sign:1},{count:1,sides:4,sign:-1}],modifier:2})}));
 assert.equal(result.total,5);assert.equal(result.diceGroups[0].contribution,6);
 assert.equal(result.diceGroups[1].contribution,-3);assert.equal(result.diceGroups[1].rolls[0].contribution,-3);
 assert.equal(result.visibility,'public');assert.equal(result.createdAt,1000);
});
