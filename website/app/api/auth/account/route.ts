import { updateAccount } from "@/lib/accounts";
import { getAccount } from "@/lib/session";
import {
  sameOrigin,
  redirectTo,
  errorText,
  teamLocation,
} from "@/lib/auth-http";
export async function POST(r: Request) {
  if (!sameOrigin(r)) return new Response("Forbidden", { status: 403 });
  const a = await getAccount();
  if (!a) return redirectTo("/login");
  const f = await r.formData();
  const action = String(f.get("action") || "");
  const tab =
    action === "profile"
      ? "profile"
      : action === "plan"
        ? "subscription"
        : ["invite", "remove"].includes(action)
          ? "team"
          : "settings";
  try {
    const links = await updateAccount(a, f);
    if (action === "password") return redirectTo("/login?notice=password");
    return redirectTo(
      links.length
        ? teamLocation(links)
        : "/dashboard?tab=" + tab + "&success=1",
    );
  } catch (e) {
    return redirectTo(
      "/dashboard?tab=" + tab + "&error=" + encodeURIComponent(errorText(e)),
    );
  }
}
