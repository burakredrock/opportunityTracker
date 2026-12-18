import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, OperatorDetails } from "@/components/legal-page";

export const metadata: Metadata = { title: "Cookie Policy" };

export default function Page() {
  return <LegalPage title="Cookie Policy" intro="Information about the cookies used by the current Opportunity Tracker website and how to manage them." sections={[
    {id:"overview",title:"1. What cookies are",content:<p>Cookies are small pieces of information stored by a browser. They allow a website to maintain a session or remember a requested feature. Our current application uses first-party cookies to support sign-in and the guest opportunity shortlist.</p>},
    {id:"inventory",title:"2. Cookies we use",content:<><div className="legal-table-wrap"><table className="legal-table"><thead><tr><th scope="col">Cookie</th><th scope="col">Purpose</th><th scope="col">Duration</th></tr></thead><tbody><tr><th scope="row"><code>ot_session</code></th><td>Authenticates signed-in users and protects access to member features. Set when you sign in.</td><td>8 hours; cleared on sign-out.</td></tr><tr><th scope="row"><code>ot_guest_saved</code></th><td>Remembers the opportunity identifiers you explicitly save or remove while browsing without an account. Set when you use the shortlist.</td><td>365 days from the last change.</td></tr></tbody></table></div><p>These are first-party, HTTP-only, same-site cookies. They support features you request and are marked Secure when served over HTTPS.</p></>},
    {id:"consent",title:"3. Necessary cookies and consent",content:<><p>We use the session cookie to provide secure account access and the shortlist cookie only when you request that feature. The current production application does not include advertising, analytics or cross-site tracking cookies. We rely on the necessary-service exception for the cookies that support these requested functions, rather than asking for consent to use essential functionality.</p><p>If optional tracking or other non-exempt storage technologies are introduced, this policy and the relevant consent controls must be updated before those technologies are enabled.</p></>},
    {id:"controls",title:"4. Managing cookies",content:<p>You can delete or block cookies using your browser's settings. Deleting the session cookie signs you out. Deleting the guest shortlist cookie removes the guest shortlist from that browser. Signed-in saved opportunities are stored in your account rather than in the guest cookie. Blocking necessary cookies may prevent sign-in or the guest shortlist from working.</p>},
    {id:"external",title:"5. External services and changes",content:<p>Following a link to Find a Tender or a contractor website takes you to a separate website with its own policies. Development tools and future hosting infrastructure may introduce additional storage; the operator must review the production configuration before launch and update this inventory if needed. See the <Link href="/privacy-policy">Privacy Policy</Link> for information about personal data.</p>},
    {id:"contact",title:"6. Contact",content:<OperatorDetails/>}
  ]}/>;
}
