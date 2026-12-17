// Test-only preload: intercept the provider request before it reaches the network.
const fs = require("node:fs");
const original = global.fetch;
global.fetch = async (input, init) => {
  if (String(input) !== "https://api.resend.com/emails") return original(input, init);
  if (!process.env.MOCK_RESEND_LOG) throw new Error("Mock email log required");
  const message = JSON.parse(init.body);
  if (init.headers.Authorization !== "Bearer re_test_mock" || !init.headers["Idempotency-Key"]) return new Response("{}", {status:401});
  fs.appendFileSync(process.env.MOCK_RESEND_LOG, JSON.stringify(message)+"\n");
  if (message.to[0].startsWith("fail-")) return new Response("{}", {status:403});
  return Response.json({id:"mock-message-id"});
};
