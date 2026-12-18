import { confirmEmail, prepareSignupInvitations, validToken, database } from "@/lib/accounts";
import { sameOrigin, redirectTo, signIn, errorText, teamLocation } from "@/lib/auth-http";
import { billingMode } from "@/lib/billing-model";
import { sendTeamInvite } from "@/lib/email";
const attempts: number[] = [];
export async function POST(r:Request) {
  if(!sameOrigin(r)) return new Response("Forbidden",{status:403});
  const now=Date.now();
  while(attempts.length && attempts[0] < now-60000) attempts.shift();
  if(attempts.length>=30) return redirectTo("/verify-email?error="+encodeURIComponent("Too many verification attempts. Please try again in a minute."));
  attempts.push(now);
  const f=await r.formData();
  const raw=String(f.get("token")||"");
  try {
    const user=await confirmEmail(raw,String(f.get("password")||""));
    let path="/dashboard?welcome=1";
    try {
      const invites=await prepareSignupInvitations(user);
      if(invites.length){
        const failed:string[]=[];
        const company=await (await database()).collection<{_id:string;name:string}>("companies").findOne({_id:user.companyId});
        for(const i of invites) {
          try { await sendTeamInvite(i.email,i.raw,String(company?.name||"Your company")); }
          catch { failed.push(i.raw); }
        }
        path=teamLocation(failed)+(failed.length?"&emailFailed=1":"&emailSent=1");
      }
    } catch { path="/dashboard?tab=team&emailFailed=1"; }
    if(billingMode() !== "preview") {
      const company=await (await database()).collection("companies").findOne({_id:user.companyId} as any);
      const admin=company?.members?.some((m: {userId?:string;role?:string})=>m.userId===user.userId && m.role==="admin");
      if(admin) path="/dashboard?tab=subscription&welcome=1"+(path.includes("emailFailed=1")?"&emailFailed=1":"");
    }
    return await signIn(r,user,path);
  } catch(e) {
    return redirectTo("/verify-email?"+(validToken(raw)?"token="+raw+"&":"")+"error="+encodeURIComponent(errorText(e)));
  }
}
