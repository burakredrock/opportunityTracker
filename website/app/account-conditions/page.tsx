import Link from "next/link";
export default function Page() {
  return (
    <div className="container inner-page">
      <h1>Test account conditions</h1>
      <section className="surface preview-form">
        <p>
          Opportunity Tracker is currently being tested. No payments are
          collected. Email ownership is not verified; use only authorised test
          account details and keep passwords and manual invitation links
          private.
        </p>
        <p>
          Company information, account details, saved opportunities and
          preferences are stored in the configured MongoDB database to provide
          the account experience. Sales estimates are indicative, not guaranteed
          orders.
        </p>
        <p>
          These are test conditions only, not final commercial terms or a
          privacy notice for public launch.
        </p>
        <Link href="/register">Return to registration</Link>
      </section>
    </div>
  );
}
