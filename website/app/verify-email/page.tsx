import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck, Mail, ArrowRight } from "lucide-react";
import { validToken } from "@/lib/accounts";
export const metadata:Metadata={title:"Verify your email",referrer:"strict-origin",robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{token?:string;status?:string;error?:string}>}) {
  const {token,status,error}=await searchParams;
  const confirm=typeof token==="string"&&validToken(token);
  return <div className="container auth-page"><section className="surface auth-form membership-join">
    <div className="eyebrow">{confirm?<MailCheck size={18}/>:<Mail size={18}/>} EMAIL VERIFICATION</div>
    <h2>{confirm?"Verify your email":"Check your inbox"}</h2>
    {error&&<div className="notice-banner" role="alert">{error}</div>}
    {confirm?<><p>Enter your account password to confirm this email address and activate your membership.</p><form method="post" action="/api/auth/verify"><input type="hidden" name="token" value={token}/><label>Password<input name="password" type="password" required maxLength={128} autoComplete="current-password"/></label><button className="button primary full">Verify and sign in <ArrowRight size={18}/></button></form></>:<><p>{status==="failed"?"Your account is saved, but we could not send the verification email.":status==="cooldown"?"A verification email was requested recently. Please check your inbox and spam folder.":"A verification link has been requested for your work email. Check your inbox and spam folder."}</p><p className="muted">Your membership stays locked until your email is verified. The verification link is valid for 24 hours.</p></>}
    <p>Need another link? Sign in with your email and password to request a new one. Wait at least one minute between requests.</p>
    <Link href="/login" className="button secondary full">Return to sign in</Link>
  </section></div>;
}
