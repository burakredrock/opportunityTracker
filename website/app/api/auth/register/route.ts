import { register } from "@/lib/accounts";
import {
  sameOrigin,
  redirectTo,
  signIn,
  errorText,
  teamLocation,
} from "@/lib/auth-http";
export async function POST(r: Request) {
  if (!sameOrigin(r)) return new Response("Forbidden", { status: 403 });
  const f = await r.formData();
  try {
    const { user, links } = await register(f);
    return await signIn(
      r,
      user,
      links.length ? teamLocation(links) : "/dashboard?welcome=1",
    );
  } catch (e) {
    return redirectTo(
      "/register?plan=" +
        (f.get("plan") === "professional" ? "professional" : "starter") +
        "&error=" +
        encodeURIComponent(errorText(e)),
    );
  }
}
