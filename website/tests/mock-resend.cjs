// Test-only preload: intercept the provider request before it reaches the network.
const fs = require("node:fs");
const original = global.fetch;
global.fetch = async (input, init) => {
  if (String(input) !== "https://api.resend.com/emails") return original(input, init);
  if (!process.env.MOCK_RESEND_LOG) throw new Error("Mock email log required");
  const message = JSON.parse(init.body);
  if (init.headers.Authorization !== "Bearer re_test_mock" || !init.headers["Idempotency-Key"]) return new Response("{}", {status:401});
  const previous = fs.existsSync(process.env.MOCK_RESEND_LOG) ? fs.readFileSync(process.env.MOCK_RESEND_LOG, "utf8") : "";
  fs.appendFileSync(process.env.MOCK_RESEND_LOG, JSON.stringify(message)+"\n");
  if (message.to[0].startsWith("retry-") && !previous.includes(JSON.stringify(message.to[0]))) {
    return Response.json({message:"You can only send testing emails to your own email address."}, {status:403});
  }
  if (message.to[0].startsWith("fail-")) return new Response("{}", {status:403});
  return Response.json({id:"mock-message-id"});
};
