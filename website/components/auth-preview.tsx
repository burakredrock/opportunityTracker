import Link from "next/link";
import { ArrowRight, FileCheck2, LockKeyhole } from "lucide-react";
import { SECTORS, type Sector } from "@/lib/opportunities";
import { plans, isPlan } from "@/lib/membership";
import { prices, money, isInterval } from "@/lib/billing-model";
import { LEGAL_VERSION } from "@/lib/legal";

export function SectorSelect({
  selected,
  required = true,
}: {
  selected?: Sector | null;
  required?: boolean;
}) {
  return (
    <select name="sector" defaultValue={selected || ""} required={required}>
      <option value="">Choose your sector</option>
      {SECTORS.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}
export function PersonalFields() {
  return (
    <>
      <label>
        First name
        <input
          name="firstName"
          required
          maxLength={200}
          autoComplete="given-name"
        />
      </label>
      <label>
        Last name
        <input
          name="lastName"
          required
          maxLength={200}
          autoComplete="family-name"
        />
      </label>
      <label>
        Job title (optional)
        <input
          name="jobTitle"
          maxLength={200}
          autoComplete="organization-title"
        />
      </label>
    </>
  );
}
export function NewPassword() {
  return (
    <label>
      Password
      <input
        name="password"
        type="password"
        required
        minLength={12}
        maxLength={128}
        autoComplete="new-password"
        placeholder="At least 12 characters"
      />
    </label>
  );
}
export function Terms() {
  return (
    <div className="legal-acceptance">
      <input type="hidden" name="termsVersion" value={LEGAL_VERSION} />
      <label className="membership-check">
        <input type="checkbox" name="terms" value="yes" required />
        <span>I agree to the <Link href="/terms-and-conditions" target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</Link> and understand email verification is required before any payment.</span>
      </label>
      <p className="tiny muted">Read our <Link href="/privacy-policy" target="_blank" rel="noopener noreferrer">Privacy Policy</Link> and <Link href="/cookie-policy" target="_blank" rel="noopener noreferrer">Cookie Policy</Link> to understand how we handle information.</p>
    </div>
  );
}
export function AuthPreview({
  mode,
  plan,
  interval,
  error,
  notice,
}: {
  mode: "login" | "register";
  plan?: string;
  interval?: string;
  error?: string;
  notice?: string;
}) {
  const register = mode === "register";
  const period = isInterval(interval) ? interval : "month";
  return (
    <div className="container auth-page">
      <div className="auth-layout">
        <div className="auth-intro">
          <span className="eyebrow on-dark">
            <FileCheck2 size={16} /> OPPORTUNITY TRACKER
          </span>
          <h1>Stay ahead of the next contract.</h1>
          <p>
            Discover newly awarded public contracts and the businesses behind
            them.
          </p>
          <ul>
            <li>
              <FileCheck2 size={19} /> Published sales opportunities
            </li>
            <li>
              <FileCheck2 size={19} /> Sector and estimated sale filters
            </li>
            <li>
              <FileCheck2 size={19} /> Your own saved opportunity shortlist
            </li>
          </ul>
          <Link href="/opportunities" className="light-link">
            Explore the live feed <ArrowRight size={17} />
          </Link>
        </div>
        <section className="auth-form">
          <div className="eyebrow">
            <LockKeyhole size={15} />{" "}
            {register ? "CREATE ACCOUNT" : "MEMBER ACCESS"}
          </div>
          <h2>{register ? "Create your account" : "Welcome back"}</h2>
          {error && (
            <div className="notice-banner" role="alert">
              {error}
            </div>
          )}
          {notice === "password" && (
            <div className="notice-banner neutral">
              Password updated. Sign in with your new password.
            </div>
          )}
          {register && !isPlan(plan) ? (
            <div className="membership-stack">
              <p>
                Choose your membership to get started. Verify your email before checkout.
              </p>
              {Object.entries(plans).map(([id, p]) => (
                <Link
                  key={id}
                  className="button secondary full"
                  href={"/register?plan=" + id}
                >
                  {p.name} · £{p.price}/month or £{p.yearly}/year <ArrowRight size={17} />
                </Link>
              ))}
            </div>
          ) : (
            <form
              method="post"
              action={register ? "/api/auth/register" : "/api/auth/login"}
            >
              {register && isPlan(plan) && (
                <>
                  <input type="hidden" name="plan" value={plan} />
                  <label>Billing interval<select name="interval" defaultValue={period}><option value="month">{money(prices[plan].month)} / month</option><option value="year">{money(prices[plan].year)} / year</option></select></label>
                  <div className="selected-plan">
                    Selected plan{" "}
                    <strong>
                      {plans[plan].name}
                    </strong>{" "}
                    <Link href="/register">Change</Link>
                  </div>
                  <h3>Company information</h3>
                  <label>
                    Company name
                    <input
                      name="companyName"
                      required
                      maxLength={200}
                      autoComplete="organization"
                    />
                  </label>
                  <details>
                    <summary>Additional company details (optional)</summary>
                    <div className="membership-stack">
                      <label>
                        Website
                        <input
                          name="website"
                          type="url"
                          maxLength={500}
                          placeholder="https://"
                        />
                      </label>
                      <label>
                        Company registration number
                        <input name="registrationNumber" />
                      </label>
                      <label>
                        Postcode
                        <input name="postcode" autoComplete="postal-code" />
                      </label>
                      <label>
                        Telephone
                        <input name="phone" type="tel" autoComplete="tel" />
                      </label>
                    </div>
                  </details>
                  <h3>Company administrator</h3>
                  <PersonalFields />
                </>
              )}
              <label>
                Work email
                <input
                  type="email"
                  name="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  placeholder="name@company.co.uk"
                />
              </label>
              {register ? (
                <NewPassword />
              ) : (
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    required
                    maxLength={128}
                    autoComplete="current-password"
                  />
                </label>
              )}
              {register && (
                <>
                  {plan === "starter" ? (
                    <>
                      <h3>Your supplier sector</h3>
                      <label>
                        Sector
                        <SectorSelect />
                      </label>
                      <p className="tiny muted">
                        Full details in one sector. You may change it once every
                        30 days.
                      </p>
                    </>
                  ) : (
                    <>
                      <h3>Invite your team (optional)</h3>
                      <p className="tiny muted">
                        Your account uses one of three seats. Add colleagues now
                        or later.
                      </p>
                      <label>
                        Team member 2
                        <input type="email" name="invite1" maxLength={254} />
                      </label>
                      <label>
                        Team member 3
                        <input type="email" name="invite2" maxLength={254} />
                      </label>
                      <p className="tiny muted">
                        Invitations will be sent after you verify your own email
                        address.
                      </p>
                    </>
                  )}
                  <Terms />
                </>
              )}
              <button className="button primary full" type="submit">
                {register ? "Create account" : "Sign in"}{" "}
                <ArrowRight size={18} />
              </button>
            </form>
          )}
          {!register && (
            <p>
              <Link href="/forgot-password">Forgot your password?</Link>
            </p>
          )}
          <p className="auth-note">
            Test membership only. No payment is collected. Verify your email to
            activate access.
          </p>
          <div className="auth-switch">
            {register ? "Already registered?" : "New to Opportunity Tracker?"}{" "}
            <Link href={register ? "/login" : "/register"}>
              {register ? "Sign in" : "Create an account"}
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
