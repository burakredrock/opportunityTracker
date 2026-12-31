import { test } from "node:test";
import assert from "node:assert/strict";
import {canAccess,canChangeRegion,regionCooldown,plans,isSector} from "../lib/membership";
import {locationIndex,resolveWorkLocation} from "../lib/location-matching";
import {englandCoverage,englandRegions} from "../lib/region-access";
import {SECTORS,toPublicOpportunity} from "../lib/opportunities";
const row=(id:string,name:string,type:string,ancestor_ids:string[]=[])=>({_id:id,name,type,ancestor_ids,search_names:[name]});
const index=locationIndex([row("uk","United Kingdom","country_group"),row("eng","England","country",["uk"]),row("sco","Scotland","country",["uk"]),row("wal","Wales","country",["uk"]),row("ni","Northern Ireland","country",["uk"]),row("lon","Greater London","region",["uk","eng"]),row("york","Yorkshire and the Humber","region",["uk","eng"]),row("leeds","Leeds","city",["uk","eng","york"]),row("glasgow","Glasgow","city",["uk","sco"])]);
const coverage=(raw:unknown)=>englandCoverage(resolveWorkLocation(raw,index),index,raw);
const starter={plan:"starter" as const,subscriptionRegionId:"lon"};
const pro={plan:"professional" as const};
test("regional access independent of sector, nationwide and unknown included",()=>{
 assert.deepEqual(englandRegions(index).map(r=>r._id),["lon","york"]);
 assert.equal(canAccess(starter,coverage({cities:["London"]})),true);
 assert.equal(canAccess(starter,coverage({cities:["Leeds"]})),false);
 assert.equal(canAccess(pro,coverage({cities:["Leeds"]})),true);
 assert.equal(canAccess(null,coverage({})),false);
 assert.equal(canAccess({plan:"starter"},coverage({})),false);
 for(const raw of [{countries:["United Kingdom"]},{countries:["England"]},{}])assert.equal(canAccess(starter,coverage(raw)),true);
 for(const raw of [{cities:["Glasgow"]},{countries:["Wales"]},{countries:["Northern Ireland"]},{regions:["UKM"]}])assert.equal(canAccess(pro,coverage(raw)),false);
 assert.deepEqual(coverage({cities:["London","Leeds","Glasgow"]}).regionIds,["lon","york"]);
 assert.equal(isSector("invented sector"),false);
});
test("region cooldown and seats",()=>{
 const now=Date.now(),changed=new Date(now-regionCooldown+1);
 assert.equal(canChangeRegion("lon","york",changed,now),false);
 assert.equal(canChangeRegion("lon","lon",changed,now),true);
 assert.equal(canChangeRegion("lon","york",changed,now+1),true);
 assert.equal(canChangeRegion(null,"york",changed,now),true);
 assert.equal(plans.starter.seats,1);assert.equal(plans.professional.seats,3);
});
test("projection does not leak contractor outside region",()=>{
 const doc={_id:"a".repeat(32),created_at:new Date(),published:true,card:{sectors:[SECTORS[1]],target:"SECRET",offer:"PRIVATE",sale:{min_gbp:1,max_gbp:2}}};
 const result=toPublicOpportunity(doc,canAccess(starter,coverage({cities:["Leeds"]})));
 assert.ok(result);assert.equal(result.member,undefined);assert.doesNotMatch(JSON.stringify(result),/SECRET|PRIVATE/);
});
