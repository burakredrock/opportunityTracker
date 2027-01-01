import { test } from "node:test";
import assert from "node:assert/strict";
import { priorityScore, readPricePreference, preferencesFor, orderSizeFilter, initialSectorFilter } from "../lib/preferences";
import { SECTORS, type PublicOpportunity } from "../lib/opportunities";
const prefs={primary:SECTORS[0],interests:[SECTORS[1]],min:2000,max:5000};
const item=(sectors:PublicOpportunity["sectors"],minGbp:number|null,maxGbp:number|null)=>({sectors,minGbp,maxGbp} as PublicOpportunity);
test("primary, additional sectors and overlapping prices prioritise without hiding",()=>{
  assert.equal(priorityScore(item([SECTORS[0]],1000,3000),prefs),5);
  assert.equal(priorityScore(item([SECTORS[0]],10000,20000),prefs),4);
  assert.equal(priorityScore(item([SECTORS[1]],2000,4000),prefs),3);
  assert.equal(priorityScore(item([SECTORS[2]],2000,4000),prefs),1);
  assert.equal(priorityScore(item([SECTORS[2]],null,null),prefs),0);
  assert.equal(priorityScore(item([SECTORS[0]],null,null)),0);
});
test("optional validated price range; no invalid access",()=>{
  const f=new FormData(); assert.deepEqual(readPricePreference(f),{min:null,max:null});
  f.set("preferredMinGbp","2500");f.set("preferredMaxGbp","5000");
  assert.deepEqual(readPricePreference(f),{min:2500,max:5000});
  f.set("preferredMaxGbp","1");assert.throws(()=>readPricePreference(f));
  assert.equal(preferencesFor({plan:"starter",sector:SECTORS[0],company:{},user:{interests:[]},entitled:false}),undefined);
});

test("saved order size maps to the initial sale value filter",()=>{
  assert.equal(orderSizeFilter("Under £10k"),"0:10000");
  assert.equal(orderSizeFilter("£10k–£50k"),"10000:50000");
  assert.equal(orderSizeFilter("£50k–£250k"),"50000:250000");
  assert.equal(orderSizeFilter("£250k+"),"250000:Infinity");
  assert.equal(orderSizeFilter(""),undefined);
  assert.equal(preferencesFor({plan:"starter",sector:SECTORS[0],company:{orderSize:"Under £10k"},user:{interests:[]},entitled:true})?.defaultValue,"0:10000");
});

test("initial sector follows company preference unless explicitly overridden",()=>{
  assert.equal(initialSectorFilter(undefined,prefs),SECTORS[0]);
  assert.equal(initialSectorFilter("all",prefs),"all");
  assert.equal(initialSectorFilter(SECTORS[1],prefs),SECTORS[1]);
  assert.equal(initialSectorFilter("invalid",prefs),"all");
  assert.equal(initialSectorFilter(undefined),"all");
  assert.equal(initialSectorFilter(undefined,{...prefs,primary:null}),"all");
});
