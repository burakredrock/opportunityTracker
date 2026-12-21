import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeCompanyWebsite } from "../lib/company-website";
test("accepts bare company domains and explicit HTTP(S) URLs",()=>{
  assert.equal(normalizeCompanyWebsite("www.abcd.com"),"https://www.abcd.com/");
  assert.equal(normalizeCompanyWebsite("example.co.uk/path"),"https://example.co.uk/path");
  assert.equal(normalizeCompanyWebsite("http://example.com"),"http://example.com/");
  assert.equal(normalizeCompanyWebsite(""),"");
  for (const v of ["javascript:alert(1)","https://user:password@example.com","not a domain","https://","example"]) assert.throws(()=>normalizeCompanyWebsite(v));
});
