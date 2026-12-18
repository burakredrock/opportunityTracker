import Link from "next/link";
import { LEGAL_DATE, legalIdentity } from "@/lib/legal";

export const legalLinks = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms-and-conditions", label: "Terms & Conditions" },
  { href: "/cookie-policy", label: "Cookie Policy" },
];

export function LegalPage({ title, intro, sections, children }: {
  title: string;
  intro: string;
  sections: { id: string; title: string; content: React.ReactNode }[];
  children?: React.ReactNode;
}) {
  const identity = legalIdentity();
  return (
    <div className="container inner-page legal-page">
      <div className="legal-heading">
        <h1>{title}</h1>
        <p className="muted">Last updated: {LEGAL_DATE}</p>
        <p>{intro}</p>
      </div>
      {!identity.complete && (
        <div className="notice-banner neutral legal-preview">
          Product preview — operator identity or contact details have not yet been fully configured. This service is not ready for public commercial launch.
        </div>
      )}
      <div className="legal-grid">
        <aside className="surface legal-nav" aria-label="Page contents">
          <h2>On this page</h2>
          <nav>
            {sections.map(s => <a key={s.id} href={"#" + s.id}>{s.title}</a>)}
          </nav>
          <h2>Legal documents</h2>
          <nav>
            {legalLinks.map(l => <Link key={l.href} href={l.href} aria-current={l.label === title ? "page" : undefined}>{l.label}</Link>)}
          </nav>
        </aside>
        <article className="surface legal-content">
          {sections.map(s => (
            <section key={s.id} id={s.id}>
              <h2>{s.title}</h2>
              {s.content}
            </section>
          ))}
          {children}
        </article>
      </div>
    </div>
  );
}

export function OperatorDetails() {
  const identity = legalIdentity();
  return (
    <div className="legal-identity">
      <dl>
        <dt>Service</dt><dd>Opportunity Tracker</dd>
        <dt>Legal operator</dt><dd>{identity.name || "Not yet configured"}</dd>
        <dt>Business / registered office address</dt><dd>{identity.address || "Not yet configured"}</dd>
        {identity.companyNumber && <><dt>Company registration</dt><dd>{identity.companyNumber}{identity.jurisdiction ? " · " + identity.jurisdiction : ""}</dd></>}
        <dt>Legal and privacy contact</dt><dd>{identity.email ? <a href={"mailto:" + identity.email}>{identity.email}</a> : "Not yet configured"}</dd>
      </dl>
    </div>
  );
}
