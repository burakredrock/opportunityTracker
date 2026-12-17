import Link from "next/link";
import { getInvitation } from "@/lib/accounts";
import { PersonalFields, NewPassword, Terms } from "@/components/auth-preview";
import { getAccount } from "@/lib/session";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  const invite =
    typeof token === "string"
      ? await getInvitation(token).catch(() => null)
      : null;
  const signedIn = await getAccount();
  return (
    <div className="container auth-page">
      <section className="surface auth-form membership-join">
        <h2>Join your team</h2>
        {error && <p role="alert">{error}</p>}
        {signedIn ? (
          <>
            <p>
              Sign out of your current account before accepting this invitation.
            </p>
            <form action="/api/auth/logout" method="post">
              <button className="button secondary">Sign out</button>
            </form>
          </>
        ) : invite ? (
          <>
            <p>Join {invite.company.name} as a team member.</p>
            <form action="/api/auth/join" method="post">
              <input type="hidden" name="token" value={token} />
              <label>
                Work email
                <input value={invite.member.email} readOnly />
              </label>
              <PersonalFields />
              <NewPassword />
              <Terms />
              <button className="button primary">Join team</button>
            </form>
          </>
        ) : (
          <>
            <p>
              This invitation has expired, is invalid or has already been used.
              Ask your company admin for a new link.
            </p>
            <Link href="/login">Sign in</Link>
          </>
        )}
      </section>
    </div>
  );
}
