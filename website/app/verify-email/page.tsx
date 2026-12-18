import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck, Mail, ArrowRight } from "lucide-react";
import { validToken } from "@/lib/accounts";
export const metadata: Metadata = {title:"Verify your email",referrer:"strict-origin",robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{token?:string;status?:string;error?:string}>}) {
  const {token,status,error}=await searchParams;
  const confirm=typeof token==="string"&&validToken(token);
  return <div className="container auth-page">
    <section className="surface auth-form verification-card">
      <div className="verification-icon">{confirm?<MailCheck size={28}/>:<Mail size={28}/>}</div>
      <h1>{confirm?"Verify your email":status==="failed"?"Email could not be sent":"Check your inbox"}</h1>
      {error&&<div className="notice-banner" role="alert">{error}</div>}
      {confirm?<>
        <p className="muted">Confirm your email address by entering the password you chose when registering.</p>
        <form method="post" action="/api/auth/verify">
          <input type="hidden" name="token" value={token}/>
          <label>Password<input name="password" type="password" required maxLength={128} autoComplete="current-password"/></label>
          <button className="button primary full">Verify and continue <ArrowRight size={18}/></button>
        </form>
      </>:<>
        <p className="muted">{status==="failed"?"Your account is saved. Sign in to request a new verification email.":status==="cooldown"?"A verification email was requested recently. Check your inbox and spam folder.":"We’ve requested a verification link for your work email. Open the link in your inbox to continue."}</p>
        <div className="verification-tip">The link is valid for 24 hours. If you cannot find the email, check your spam or junk folder.</div>
      </>}
      <div className="verification-help">
        <p>Need a new link? Sign in with your email and password to request another one.</p>
        <Link href="/login" className="summary-change">Return to sign in</Link>
      </div>
    </section>
  </div>;
}
