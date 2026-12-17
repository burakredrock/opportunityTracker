import { createHmac, timingSafeEqual, createHash } from "node:crypto";
import { config } from "dotenv";
import { resolve } from "node:path";
import { cookies } from "next/headers";

config({
  path: resolve(process.cwd(), "..", ".env"),
  quiet: true,
  override: false,
});
export const SESSION_COOKIE = "ot_demo_session";
const ttl = 8 * 60 * 60;

function equal(a: string, b: string) {
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(a), hash(b));
}
function settings() {
  const email = process.env.DEMO_LOGIN_EMAIL;
  const password = process.env.DEMO_LOGIN_PASSWORD;
  const secret = process.env.DEMO_SESSION_SECRET;
  return email && password && secret && secret.length >= 32
    ? { email, password, secret }
    : null;
}
export function createSession(
  email: string,
  password: string,
  now = Date.now(),
) {
  const s = settings();
  if (
    !s ||
    !equal(email.trim().toLowerCase(), s.email.toLowerCase()) ||
    !equal(password, s.password)
  )
    return null;
  const expires = Math.floor(now / 1000) + ttl;
  return { value: expires + "." + signature(expires, s), ttl };
}
function signature(
  expires: number,
  s: NonNullable<ReturnType<typeof settings>>,
) {
  return createHmac("sha256", s.secret)
    .update(JSON.stringify([expires, s.email, s.password]))
    .digest("hex");
}
export function validSession(value: string | undefined, now = Date.now()) {
  const s = settings();
  if (!s || !value) return false;
  const match = /^(\d{1,12})\.([a-f0-9]{64})$/.exec(value);
  if (!match) return false;
  const expires = Number(match[1]);
  return (
    expires > Math.floor(now / 1000) &&
    expires <= Math.floor(now / 1000) + ttl &&
    equal(match[2], signature(expires, s))
  );
}
export async function isMember() {
  return validSession((await cookies()).get(SESSION_COOKIE)?.value);
}
