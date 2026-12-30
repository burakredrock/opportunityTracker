import { test } from "node:test";
import assert from "node:assert/strict";
import { legalIdentity, legalOperator, LEGAL_VERSION } from "../lib/legal";

test("owner-confirmed public trading details are the defaults; explicitly blank values remain invalid", () => {
  assert.deepEqual(legalIdentity({}), {...legalOperator, complete:true});
  const empty = legalIdentity({LEGAL_OPERATOR_NAME:"",LEGAL_CONTACT_EMAIL:""});
  assert.equal(empty.complete, false);
  assert.equal(empty.name, "");
  assert.equal(empty.email, "");
  assert.match(LEGAL_VERSION, /^\d{4}-\d{2}-\d{2}(?:-[a-z0-9-]+)?$/);
});

test("configured operator identity requires valid contact and company jurisdiction if registered", () => {
  const env = { LEGAL_OPERATOR_NAME: "Example Ltd", LEGAL_OPERATOR_ADDRESS: "Example address", LEGAL_CONTACT_EMAIL: "privacy@example.invalid", LEGAL_COMPANY_NUMBER: "12345678", LEGAL_COMPANY_JURISDICTION:"" };
  assert.equal(legalIdentity(env).complete, false);
  assert.equal(legalIdentity({ ...env, LEGAL_COMPANY_JURISDICTION: "England and Wales" }).complete, true);
  assert.equal(legalIdentity({ ...env, LEGAL_CONTACT_EMAIL: "bad address" }).email, "");
});
