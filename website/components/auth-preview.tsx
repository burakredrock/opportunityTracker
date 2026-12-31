import Link from "next/link";
import { ArrowRight, FileCheck2, LockKeyhole } from "lucide-react";
import { SECTORS, type Sector } from "@/lib/opportunities";
import { isPlan, type Plan } from "@/lib/membership";
import { billingMode, isInterval, type Interval } from "@/lib/billing-model";
import { PlanRecap, SignupSteps } from "./plan-summary";
import { RegionSelect } from "./region-select";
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
export function PreferencePrices({min,max}: {min?:number|null;max?:number|null}) {
  return <><div className="form-row">
    <label>Minimum preferred sale (£, optional)<input name="preferredMinGbp" type="number" min="0" max="1000000000" step="0.01" defaultValue={min??""}/></label>
    <label>Maximum preferred sale (£, optional)<input name="preferredMaxGbp" type="number" min="0" max="1000000000" step="0.01" defaultValue={max??""}/></label>
  </div><p className="tiny muted">We prioritise overlapping estimated sale values as listed. Other opportunities remain visible.</p></>;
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
        <span>I agree to the <Link href="/terms-and-conditions" target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</Link> and understand that email verification is required.</span>
      </label>
      <p className="tiny muted">Read our <Link href="/privacy-policy" target="_blank" rel="noopener noreferrer">Privacy Policy</Link> and <Link href="/cookie-policy" target="_blank" rel="noopener noreferrer">Cookie Policy</Link> to understand how we handle information.</p>
    </div>
  );
}
function Registration({plan, interval, error}: {plan:Plan; interval:Interval; error?:string}) {
  const mode=billingMode();
  return <div className="container registration-page">
    <SignupSteps current="account" payment={mode!=="preview"}/>
    <div className="registration-heading">
      <h1>Create your account</h1>
      <p className="muted">Set up your company workspace. You’ll verify your email {mode==="preview"?"before accessing your account.":"before continuing to payment."}</p>
    </div>
    <div className="registration-grid">
      <section className="surface auth-form registration-form">
        {error&&<div className="notice-banner" role="alert">{error}</div>}
        <form method="post" action="/api/auth/register">
          <input type="hidden" name="plan" value={plan}/>
          <input type="hidden" name="interval" value={interval}/>
          <div className="form-group">
            <h2>Company information</h2>
            <label>Company name<input name="companyName" required maxLength={200} autoComplete="organization"/></label>
            <details className="optional-fields">
              <summary>Additional company details <span>(optional)</span></summary>
              <div className="form-group optional-content">
                <label>Website<input name="website" type="text" inputMode="url" maxLength={500} placeholder="www.example.com"/></label>
                <label>Company registration number<input name="registrationNumber"/></label>
                <div className="form-row">
                  <label>Postcode<input name="postcode" autoComplete="postal-code"/></label>
                  <label>Telephone<input name="phone" type="tel" autoComplete="tel"/></label>
                </div>
              </div>
            </details>
          </div>
          <div className="form-group registration-divider">
            <h2>Company administrator</h2>
            <div className="form-row">
              <label>First name<input name="firstName" required maxLength={200} autoComplete="given-name"/></label>
              <label>Last name<input name="lastName" required maxLength={200} autoComplete="family-name"/></label>
            </div>
            <label>Job title (optional)<input name="jobTitle" maxLength={200} autoComplete="organization-title"/></label>
            <label>Work email<input type="email" name="email" required maxLength={254} autoComplete="email" placeholder="name@company.co.uk"/></label>
            <NewPassword/>
          </div>
          <div className="form-group registration-divider">
            <h2>Opportunity preferences</h2>
            {plan==="starter"&&<><label>Subscription region<RegionSelect/></label><p className="tiny muted">Full details across all sectors in one English region. You may change it once every 30 days.</p></>}
            <label>Primary supplier sector<SectorSelect/></label>
            <p className="tiny muted">Your primary sector appears first. All sectors remain available within your membership area.</p>
            <PreferencePrices/>
            {<details className="optional-fields"><summary>Other sector interests (optional)</summary>
            {SECTORS.map(s=><label key={s} className="membership-check"><input type="checkbox" name="interests" value={s}/>{s}</label>)}</details>}
          </div>
          {plan==="professional"&&<details className="optional-fields registration-divider">
            <summary>Invite your team <span>(optional)</span></summary>
            <div className="form-group optional-content">
              <p className="tiny muted">Add up to two colleagues now or later. Invitations are sent after you verify your email.</p>
              <label>Team member 2<input type="email" name="invite1" maxLength={254}/></label>
              <label>Team member 3<input type="email" name="invite2" maxLength={254}/></label>
            </div>
          </details>}
          <Terms/>
          <button className="button primary full" type="submit">Create account <ArrowRight size={18}/></button>
          <p className="registration-footnote">{mode==="preview"?"No payment is required during the product preview.":"No payment is taken until you confirm checkout."}</p>
        </form>
        <div className="auth-switch">Already registered? <Link href="/login">Sign in</Link></div>
      </section>
      <PlanRecap plan={plan} interval={interval} changeHref={"/pricing?interval="+interval}/>
    </div>
  </div>;
}

export function AuthPreview({mode, plan, interval, error, notice}: {
  mode:"login"|"register"; plan?:string; interval?:string; error?:string; notice?:string;
}) {
  if(mode==="register") {
    if(isPlan(plan)) return <Registration plan={plan} interval={isInterval(interval)?interval:"month"} error={error}/>;
    return <div className="container auth-page"><Link href="/pricing" className="button primary">Choose membership <ArrowRight size={17}/></Link></div>;
  }
  return (
    <div className="container auth-page">
      <div className="auth-layout">
        <div className="auth-intro">
          <h1>Stay ahead of the next contract.</h1>
          <p>Discover newly awarded public contracts and the businesses behind them.</p>
          <ul>
            <li><FileCheck2 size={19}/> Published sales opportunities</li>
            <li><FileCheck2 size={19}/> Sector and estimated sale filters</li>
            <li><FileCheck2 size={19}/> Your own saved opportunity shortlist</li>
          </ul>
          <Link href="/opportunities" className="light-link">Explore the live feed <ArrowRight size={17}/></Link>
        </div>
        <section className="auth-form">
          <div className="eyebrow"><LockKeyhole size={15}/> MEMBER ACCESS</div>
          <h2>Welcome back</h2>
          {error&&<div className="notice-banner" role="alert">{error}</div>}
          {notice==="password"&&<div className="notice-banner neutral">Password updated. Sign in with your new password.</div>}
          <form method="post" action="/api/auth/login">
            <label>Work email<input type="email" name="email" required maxLength={254} autoComplete="email" placeholder="name@company.co.uk"/></label>
            <label>Password<input name="password" type="password" required maxLength={128} autoComplete="current-password"/></label>
            <Link href="/forgot-password" className="login-forgot">Forgot your password?</Link>
            <Link href="/verify-email?status=retry" className="login-forgot">Resend verification email</Link>
            <button className="button primary full" type="submit">Sign in <ArrowRight size={18}/></button>
          </form>
          <div className="auth-switch">New to Contract-Pulse? <Link href="/pricing">Create an account</Link></div>
        </section>
      </div>
    </div>
  );
}
