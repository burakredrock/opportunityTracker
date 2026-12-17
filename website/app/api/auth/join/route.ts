import { requestVerification } from "@/lib/verification-http";
import { claimInvitation } from "@/lib/accounts";
import { sameOrigin, redirectTo, errorText } from "@/lib/auth-http";
export async function POST(r: Request) {
  if (!sameOrigin(r)) return new Response("Forbidden", { status: 403 });
  const f = await r.formData();
  try {
    return await requestVerification(await claimInvitation(f));
  } catch (e) {
    return redirectTo(
      "/join?token=" +
        encodeURIComponent(String(f.get("token") || "")) +
        "&error=" +
        encodeURIComponent(errorText(e)),
    );
  }
}
