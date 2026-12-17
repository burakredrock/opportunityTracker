import Link from "next/link";
import type { Metadata } from "next";
import { validToken } from "@/lib/accounts";
import { NewPassword } from "@/components/auth-preview";
export const metadata: Metadata = {
  title: "Reset password",
  referrer: "strict-origin",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  return (
    <div className="container auth-page">
      <section className="surface auth-form membership-join">
        <h2>Choose a new password</h2>
        {error && (
          <div className="notice-banner" role="alert">
            {error}
          </div>
        )}
        {typeof token === "string" && validToken(token) ? (
          <form method="post" action="/api/auth/reset-password">
            <input type="hidden" name="token" value={token} />
            <NewPassword />
            <label>
              Confirm password
              <input
                type="password"
                name="confirmPassword"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
              />
            </label>
            <button className="button primary full">Reset password</button>
          </form>
        ) : (
          <p>This reset link is invalid or incomplete.</p>
        )}
        <Link href="/forgot-password">Request another link</Link>
      </section>
    </div>
  );
}
