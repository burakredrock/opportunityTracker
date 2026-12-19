import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck, Mail, ArrowRight } from "lucide-react";
import { validToken } from "@/lib/accounts";
export const metadata: Metadata = {title:"Verify your email",referrer:"strict-origin",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{token?:string;status?:string;error?:string}>}) {
  const {token,status,error}=await searchParams;
  const confirm=typeof token==="string"&&validToken(token);
  const sent=status==="sent"||status==="cooldown";
  const failed=status==="failed"||status==="failed_cooldown";
  const heading=confirm?"Verify your email":failed?"Email could not be sent":sent?"Check your inbox":status==="pending"?"Verification email in progress":status==="unavailable"?"Verification temporarily unavailable":"Request a verification email";
  return <div className="container auth-page">
    <section className="surface auth-form verification-card">
      <div className="verification-icon">{confirm?<MailCheck size={28}/>:<Mail size={28}/>}</div>
      <h1>{heading}</h1>
      {error&&<div className="notice-banner" role="alert">{error}</div>}
      {confirm?<>
        <p className="muted">Confirm your email address by entering the password you chose when registering.</p>
        <form method="post" action="/api/auth/verify">
          <input type="hidden" name="token" value={token}/>
          <label>Password<input name="password" type="password" required maxLength={128} autoComplete="current-password"/></label>
          <button className="button primary full">Verify and continue <ArrowRight size={18}/></button>
        </form>
        <Link href="/verify-email?status=retry" className="summary-change">Request a new verification email</Link>
      </>:<>
        <p className="muted">{failed?"Your account is saved, but we could not send your verification email. You do not need to register again.":sent?"Your verification email has been accepted for delivery. Open the link in your inbox to continue.":status==="pending"?"A delivery attempt was started recently. Its result has not been confirmed yet.":status==="unavailable"?"We could not process your request. Please try again shortly.":"Enter your registered email and password to request a new verification email."}</p>
        {sent&&<div className="verification-tip">The link is valid for 24 hours. If you cannot find the email, check your spam or junk folder.</div>}
        {(failed||status==="cooldown"||status==="pending")&&<p className="tiny muted">For security, allow one minute between delivery attempts.</p>}
        <form method="post" action="/api/auth/login">
          <input type="hidden" name="intent" value="verification"/>
          <label>Email<input name="email" type="email" required maxLength={254} autoComplete="email"/></label>
          <label>Password<input name="password" type="password" required maxLength={128} autoComplete="current-password"/></label>
          <button className="button primary full">Resend verification email <ArrowRight size={18}/></button>
        </form>
      </>}
      <div className="verification-help">
        <Link href="/login" className="summary-change">Return to sign in</Link>
      </div>
    </section>
  </div>;
}
