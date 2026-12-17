import { claimInvitation } from "@/lib/accounts";
import { sameOrigin, redirectTo, signIn, errorText } from "@/lib/auth-http";
export async function POST(r: Request) {
  if (!sameOrigin(r)) return new Response("Forbidden", { status: 403 });
  const f = await r.formData();
  try {
    return await signIn(r, await claimInvitation(f));
  } catch (e) {
    return redirectTo(
      "/join?token=" +
        encodeURIComponent(String(f.get("token") || "")) +
        "&error=" +
        encodeURIComponent(errorText(e)),
    );
  }
}
