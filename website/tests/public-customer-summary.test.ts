import { test } from "node:test";
import assert from "node:assert/strict";
import { publicCustomerSummary } from "../lib/public-customer-summary";

const pitch="The contractor will refurbish heating plant and requires compatible controls and valves.\n\nSpecialist suppliers could support the installation and recurring component replacements.";
const doc=(summary:unknown)=>({
  notice_id:"119484-2026",ocid:"ocds-secret",
  card:{target:"Example Mechanical Limited",customer_summary:summary},
  contractor_contact:{company_name:"Example Mechanical Limited"},
  raw_notice:{buyer:{name:"Example Local Authority"},tender:{title:"West Campus Heating Replacement Works"},parties:[{name:"Example Local Authority",roles:["buyer"]}]},
});
test("anonymous pitch is returned intact, including paragraph breaks",()=>{
  assert.equal(publicCustomerSummary(doc(pitch)),pitch);
  assert.equal(publicCustomerSummary(doc(null)),"");
});
test("known company, authority, tender title and source identifiers are blocked",()=>{
  for(const identifying of ["Example Mechanical Limited","Example Mechanical","Example Local Authority","West Campus Heating Replacement Works","119484-2026","ocds-secret","https://example.invalid/notice","name@example.invalid"]){
    assert.equal(publicCustomerSummary(doc(pitch+" "+identifying)),"",identifying);
  }
});
