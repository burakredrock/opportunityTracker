import { cookies } from "next/headers";
import { cache } from "react";
import { loadAccount } from "./accounts";
export const SESSION_COOKIE = "ot_session";
export const getAccount = cache(async () => {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!value) return null;
  try {
    return await loadAccount(value);
  } catch {
    return null;
  }
});
export async function isMember() {
  return !!(await getAccount());
}
