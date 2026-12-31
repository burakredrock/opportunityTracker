import { sendTeamInvite } from "@/lib/email";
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
    ["profile","sector","preferences","region"].includes(action)
      ? "profile"
      : ["plan","billing_selection"].includes(action)
        ? "subscription"
        : ["invite", "remove"].includes(action)
          ? "team"
          : "settings";
  const pricingReturn = action === "plan" && f.get("returnTo") === "pricing" && a.role === "admin" ? "/pricing?interval="+(f.get("interval")==="year"?"year":"month") : null;
  try {
    const links = await updateAccount(a, f);
    if (action === "password") return redirectTo("/login?notice=password");
    if (action === "invite" && links.length) {
      try { await sendTeamInvite(String(f.get("email")||"").trim().toLowerCase(),links[0],a.company.name); return redirectTo("/dashboard?tab=team&emailSent=1"); } catch { return redirectTo(teamLocation(links)+"&emailFailed=1"); }
    }
    if (pricingReturn) return redirectTo(pricingReturn+"&success=1");
    return redirectTo(
      links.length
        ? teamLocation(links)
        : "/dashboard?tab=" + tab + "&success=1",
    );
  } catch (e) {
    if (pricingReturn) return redirectTo(pricingReturn+"&error="+encodeURIComponent(errorText(e)));
    return redirectTo(
      "/dashboard?tab=" + tab + (action==="billing_selection"?"&change=1&interval="+(f.get("interval")==="year"?"year":"month"):"") + "&error=" + encodeURIComponent(errorText(e)),
    );
  }
}
