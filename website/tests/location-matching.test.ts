import { test } from "node:test";
import assert from "node:assert/strict";
import { locationIndex,resolveWorkLocation,matchesLocations,parseLocationIds,type LocationRecord } from "../lib/location-matching";
const row=(id:string,name:string,type:string,ancestors:string[]=[]):LocationRecord=>({_id:id,name,type,ancestor_ids:ancestors,search_names:[name.toLowerCase()]});
const index=locationIndex([
 row("uk","United Kingdom","country_group"),row("eng","England","country",["uk"]),
 row("se","South East England","region",["uk","eng"]),row("iow","Isle of Wight","county_or_unitary",["uk","eng","se"]),
 row("surrey","Surrey","county_or_unitary",["uk","eng","se"]),row("wey","Weybridge","town",["uk","eng","se","surrey"]),
 row("london","Greater London","region",["uk","eng"]),row("london-city","London","city",["uk","eng","london"]),
 row("north","North West England","region",["uk","eng"]),row("duplicate1","Springfield","town",["uk","eng","north"]),row("duplicate2","Springfield","town",["uk","eng","se"]),
]);
test("city matches its administrative ancestors, but not neighbours",()=>{
 const r=resolveWorkLocation({cities:["Weybridge"]},index);
 assert.deepEqual(r.location_ids,["wey"]);
 for(const id of ["wey","surrey","se","eng","uk"])assert.ok(matchesLocations({locationMatchIds:r.match_ids},[id]));
 assert.ok(!matchesLocations({locationMatchIds:r.match_ids},["iow","london"]));
});
test("NUTS has explicit county matches and conservative regional fallback",()=>{
 const county=resolveWorkLocation({regions:["UKJ34"]},index);
 assert.deepEqual(county.location_ids,["iow"]);
 const broad=resolveWorkLocation({regions:["UKJ3"]},index);
 assert.equal(broad.status,"regional");
 assert.ok(!matchesLocations({locationMatchIds:broad.match_ids},["wey"]));
 assert.ok(matchesLocations({locationMatchIds:broad.match_ids},["se"]));
});
test("ambiguous and missing locations are not guessed",()=>{
 assert.equal(resolveWorkLocation({cities:["Springfield"]},index).status,"unresolved");
 assert.equal(resolveWorkLocation({},index).status,"unknown");
 assert.deepEqual(resolveWorkLocation({cities:["Springfield"],regions:["UKD"]},index).location_ids,["duplicate1"]);
 assert.deepEqual(resolveWorkLocation({cities:["London"]},index).location_ids,["london"]);
 assert.ok(!matchesLocations({},["uk"]));
 assert.ok(matchesLocations({},[]));
 assert.deepEqual(parseLocationIds("wey,surrey,wey"),["wey","surrey"]);
 assert.deepEqual(parseLocationIds("all"),[]);
});
