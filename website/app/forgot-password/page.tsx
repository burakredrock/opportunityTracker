import Link from "next/link";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Forgot password",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  const { sent } = await searchParams;
  return (
    <div className="container auth-page">
      <section className="surface auth-form membership-join">
        <h2>Forgot your password?</h2>
        {sent ? (
          <div role="status" className="notice-banner neutral">
            If an account exists for that email, a reset link will be sent.
            Check your inbox and spam. Wait one minute before requesting
            another.
          </div>
        ) : (
          <p>Enter your work email to request a secure password reset link.</p>
        )}
        <form method="post" action="/api/auth/forgot-password">
          <label>
            Work email
            <input
              name="email"
              type="email"
              maxLength={254}
              required
              autoComplete="email"
            />
          </label>
          <button className="button primary full">Send reset link</button>
        </form>
        <Link href="/login">Back to sign in</Link>
      </section>
    </div>
  );
}
