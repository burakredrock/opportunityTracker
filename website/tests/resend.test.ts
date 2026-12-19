import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyResendError } from "../lib/email";

test("Resend failures are classified without returning private provider messages", () => {
  assert.equal(classifyResendError(403, {message: "You can only send testing emails to your own email address (private@example.com)."}), "test_sender_restricted");
  assert.equal(classifyResendError(403, {message: "The example.com domain is not verified."}), "sender_domain_unverified");
  assert.equal(classifyResendError(401, {}), "invalid_api_key");
  assert.equal(classifyResendError(403, {}), "sender_or_api_permission_denied");
  assert.equal(classifyResendError(429, null), "provider_rate_limit");
  assert.equal(classifyResendError(500, null), "provider_unavailable");
});
