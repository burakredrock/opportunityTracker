"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Eye, EyeOff, FileCheck2, LockKeyhole } from "lucide-react";

export function AuthPreview({
  mode,
  plan,
  error,
}: {
  mode: "login" | "register";
  plan?: string;
  error?: string;
}) {
  const register = mode === "register";
  const [show, setShow] = useState(false),
    [submitted, setSubmitted] = useState(false);
  return (
    <div className="container auth-page">
      <div className="auth-layout">
        <div className="auth-intro">
          <span className="eyebrow on-dark">
            <FileCheck2 size={16} /> OPPORTUNITY TRACKER
          </span>
          <h1>Stay ahead of the next contract.</h1>
          <p>
            Discover newly awarded public contracts and follow the businesses
            behind them.
          </p>
          <ul>
            <li>
              <FileCheck2 size={19} /> Published sales opportunities
            </li>
            <li>
              <FileCheck2 size={19} /> Supplier sector and estimated sale
              filters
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
            {register ? "ACCOUNT PREVIEW" : "TEST MEMBER ACCESS"}
          </div>
          <h2>{register ? "Create your account" : "Welcome back"}</h2>
          <p className="muted">
            {register
              ? "Get a first look at the member experience."
              : "Sign in with your configured test account."}
          </p>
          {register && plan && (
            <div className="selected-plan">
              Selected plan{" "}
              <strong>
                {plan === "professional"
                  ? "Professional · £59/month"
                  : "Starter · £29/month"}
              </strong>
            </div>
          )}
          <form
            method="post"
            action={register ? undefined : "/api/auth/login"}
            onSubmit={
              register
                ? (e) => {
                    e.preventDefault();
                    e.currentTarget.reset();
                    setSubmitted(true);
                    setShow(false);
                  }
                : undefined
            }
          >
            {register && (
              <label>
                Company name
                <input
                  required
                  autoComplete="organization"
                  placeholder="Your company"
                />
              </label>
            )}
            <label>
              Work email
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                placeholder="name@company.co.uk"
              />
            </label>
            <label>
              Password
              <div className="password-field">
                <input
                  type={show ? "text" : "password"}
                  name="password"
                  required
                  minLength={register ? 8 : 1}
                  autoComplete={register ? "new-password" : "current-password"}
                  placeholder={
                    register ? "At least 8 characters" : "Enter your password"
                  }
                />
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setShow(!show)}
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            <button className="button primary full" type="submit">
              {register ? "Create account" : "Sign in"} <ArrowRight size={18} />
            </button>
          </form>
          <div className="auth-note" role="status">
            {!register
              ? error === "rate"
                ? "Too many attempts. Try again in a minute."
                : error
                  ? "Incorrect email or password, or test account not configured."
                  : "Local test account only. Paid membership is not connected."
              : submitted
                ? "Account services are not connected. No information has been sent or saved."
                : "Preview only. Use sample details to explore the interface; no details or passwords are sent or saved."}
          </div>
          <Link className="button secondary full" href="/dashboard">
            Open dashboard preview <ArrowRight size={16} />
          </Link>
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
