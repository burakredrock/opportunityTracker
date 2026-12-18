import { getAccount } from "@/lib/session";
import { redirectTo } from "@/lib/auth-http";
import { refreshBilling } from "@/lib/billing";
// Stripe returns the browser here. No charge is performed; only our own
// authenticated company's payment state is retrieved from the Stripe API.
export async function GET() {
  const a=await getAccount();
  if(!a || a.role!=="admin") return redirectTo("/login");
  try { await refreshBilling(a.company._id); return redirectTo("/dashboard?tab=subscription&success=1"); }
  catch { return redirectTo("/dashboard?tab=subscription&checkout=returned"); }
}
