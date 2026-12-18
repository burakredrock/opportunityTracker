import { getAccount } from "@/lib/session";
import { sameOrigin, redirectTo } from "@/lib/auth-http";
import { refreshBilling } from "@/lib/billing";
export async function POST(r:Request) {
  if(!sameOrigin(r)) return new Response("Forbidden",{status:403});
  const a=await getAccount();
  if(!a || a.role!=="admin") return new Response("Forbidden",{status:403});
  try { await refreshBilling(a.company._id); return redirectTo("/dashboard?tab=subscription&success=1"); }
  catch(e) { console.error("[billing refresh]",e instanceof Error?e.name:"error"); return redirectTo("/dashboard?tab=subscription&error="+encodeURIComponent("Could not refresh billing. Please retry.")); }
}
