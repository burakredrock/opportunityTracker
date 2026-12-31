"use client";
import Link from "next/link";
import { AnalyticsSettingsButton } from "./traffic-analytics";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X, Radar } from "lucide-react";
import { useState } from "react";
import type { legalIdentity } from "@/lib/legal";

export function Wordmark() {
  return (
    <Link href="/" className="wordmark" aria-label="Contract-Pulse home">
      <span className="wordmark-icon">
        <Radar size={23} strokeWidth={1.9} />
      </span>
      <span>
        Contract-<span className="wordmark-light">Pulse</span>
      </span>
    </Link>
  );
}
export function Header({ member = false, canManageBilling = true }: { member?: boolean; canManageBilling?: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const navigation = [
    ["/opportunities", "Opportunities"],
    ["/#how-it-works", "How it works"],
    ...(canManageBilling ? [["/pricing", "Pricing"]] : []),
  ];
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Wordmark />
        <button
          className="icon-button mobile-toggle"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav
          className={"main-nav" + (open ? " mobile-open" : "")}
          aria-label="Main navigation"
        >
          {navigation.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className={
                path === href ||
                (href === "/opportunities" && path.startsWith(href + "/"))
                  ? "active"
                  : ""
              }
              onClick={() => setOpen(false)}
            >
              {label}
            </Link>
          ))}
          <div className="mobile-actions">
            {member ? (
              <>
                <Link href="/dashboard">Dashboard</Link>
                <form method="post" action="/api/auth/logout">
                  <button className="button secondary" type="submit">
                    Sign out
                  </button>
                </form>
              </>
            ) : (
              <>
                <Link href="/login" onClick={() => setOpen(false)}>
                  Sign in
                </Link>
                <Link
                  className="button primary"
                  href="/register"
                  onClick={() => setOpen(false)}
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </nav>
        <div className="nav-actions">
          {member ? (
            <>
              <Link className="text-link" href="/dashboard">
                Dashboard
              </Link>
              <form method="post" action="/api/auth/logout">
                <button className="button secondary" type="submit">
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <>
              <Link className="text-link" href="/login">
                Sign in
              </Link>
              <Link className="button primary" href="/register">
                Get started <ArrowUpRight size={16} />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
export function Footer({canManageBilling=true,operator}:{canManageBilling?:boolean;operator:ReturnType<typeof legalIdentity>}) {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-main">
          <div>
            <Wordmark />
            <p>
              Public contract intelligence covering England for suppliers and business
              development teams.
            </p>
            <span className="muted tiny">A service operated by {operator.name}</span>
          </div>
          <div>
            <h4>Explore</h4>
            <Link href="/opportunities">Opportunities</Link>
            <Link href="/#how-it-works">How it works</Link>
            {canManageBilling && <Link href="/pricing">Membership</Link>}
          </div>
          <div>
            <h4>Account</h4>
            <Link href="/login">Sign in</Link>
            <Link href="/register">Create an account</Link>
            <Link href="/dashboard">Member dashboard</Link>
          </div>
          <div>
            <h4>Licensing</h4>
            <a
              href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
              target="_blank"
              rel="noreferrer"
            >
              Open Government Licence <ArrowUpRight size={13} />
            </a>
          </div>
          <div>
            <h4>Legal</h4>
            <Link href="/privacy-policy">Privacy Policy</Link>
            <Link href="/terms-and-conditions">Terms &amp; Conditions</Link>
            <Link href="/cookie-policy">Cookie Policy</Link>
            {operator.email && <a href={"mailto:"+operator.email}>Contact support</a>}
            <AnalyticsSettingsButton />
          </div>
        </div>
        <div className="footer-bottom">
          <div><strong>{operator.name}</strong> · Company no. {operator.companyNumber} · Registered in {operator.jurisdiction}<br/>{operator.address}</div>
          <span>
            Contains public sector information licensed under the Open
            Government Licence v3.0.
          </span>
        </div>
      </div>
    </footer>
  );
}
