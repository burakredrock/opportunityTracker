import { test } from "node:test";
import assert from "node:assert/strict";
import { checkedLocation,locationCheckState,toggleLocation,locationTokens,matchesLocationOptions } from "../lib/location-selection";
import type { LocationOption } from "../lib/location-matching";
const row=(id:string,ancestorIds:string[]=[]):LocationOption=>({id,name:id,context:"",ancestorIds});
const uk=row("uk"),region=row("se",["uk"]),county=row("county",["uk","se"]),city=row("brighton",["uk","se","county"]),town=row("portsmouth",["uk","se"]),other=row("nw",["uk"]);
test("full region is one chip, all descendants checked; clearing removes all",()=>{
 let rules=toggleLocation(city,[],true);
 rules=toggleLocation(town,rules,true);
 assert.deepEqual(locationTokens(rules),["brighton","portsmouth"]);
 rules=toggleLocation(region,rules,true);
 assert.deepEqual(locationTokens(rules),["se"]);
 for(const r of [county,city,town])assert.equal(checkedLocation(r,rules),true);
 assert.equal(checkedLocation(other,rules),false);
 assert.deepEqual(toggleLocation(region,rules,false),[]);
});
test("unchecking a child while region is selected preserves other cities",()=>{
 let rules=toggleLocation(region,[],true);
 rules=toggleLocation(city,rules,false);
 assert.deepEqual(locationTokens(rules),["se","!brighton"]);
 assert.equal(locationCheckState(region,rules),"mixed");
 assert.equal(checkedLocation(city,rules),false);
 assert.equal(checkedLocation(town,rules),true);
 assert.equal(matchesLocationOptions({locationMatchIds:["uk","se","county","brighton"],locationPaths:[["uk","se","county","brighton"]]},rules),false);
 assert.equal(matchesLocationOptions({locationMatchIds:["uk","se","portsmouth"],locationPaths:[["uk","se","portsmouth"]]},rules),true);
 assert.equal(matchesLocationOptions({locationMatchIds:["uk","se","brighton","portsmouth"],locationPaths:[["uk","se","county","brighton"],["uk","se","portsmouth"]]},rules),true);
 assert.equal(matchesLocationOptions({locationMatchIds:["uk","se"],locationPaths:[["uk","se"]]},rules),true);
 assert.deepEqual(locationTokens(toggleLocation(city,rules,true)),["se"]);
});
test("nationwide parent and exclusions compose; deselecting region removes its exceptions",()=>{
 let rules=toggleLocation(uk,[],true);
 rules=toggleLocation(region,rules,false);
 rules=toggleLocation(city,rules,true);
 assert.equal(checkedLocation(city,rules),true);
 assert.equal(checkedLocation(town,rules),false);
 assert.equal(checkedLocation(other,rules),true);
 assert.deepEqual(locationTokens(toggleLocation(region,rules,false)),["uk","!se"]);
 assert.deepEqual(locationTokens(toggleLocation(region,rules,true)),["uk"]);
});
