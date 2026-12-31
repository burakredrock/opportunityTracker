import { loadLocationSelection } from "@/lib/location-store";
import { LocationPicker } from "./location-picker";
import Link from "next/link";
import {
  Bookmark,
  Building2,
  CreditCard,
  LayoutDashboard,
  ListFilter,
  Settings,
  Users,
  LockKeyhole,
} from "lucide-react";
import { NoticeExplorer, FeedStatus } from "./notice-ui";
import { BillingPanel } from "./billing-panel";
import { DashboardOverview } from "./dashboard-overview";
import { SectorSelect, NewPassword } from "./auth-preview";
import { RegionSelect } from "./region-select";
import { plans, regionCooldown } from "@/lib/membership";
import { preferencesFor } from "@/lib/preferences";
import { digest, validToken, type Account } from "@/lib/accounts";
const action = "/api/auth/account";
function Hidden({ name }: { name: string }) {
  return <input type="hidden" name="action" value={name} />;
}
export async function Dashboard({
  tab,
  account,
  initial,
  invites = [],
  origin,
}: {
  tab: string;
  account: Account;
  initial: Record<string, string>;
  invites?: string[];
  origin: string;
}) {
  const { company: c, user: u, role, plan } = account,
    admin = role === "admin",
    pro = plan === "professional";
  const sections = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "opportunities", label: "Opportunities", icon: ListFilter },
    { id: "saved", label: "Saved opportunities", icon: Bookmark },
    { id: "profile", label: "Company profile", icon: Building2 },
    ...(admin && (pro || c.members.length > 1)
      ? [{ id: "team", label: "Team management", icon: Users }]
      : []),
    ...(admin ? [{ id: "subscription", label: "Membership", icon: CreditCard }] : []),
    { id: "settings", label: "Settings", icon: Settings },
  ];
  const current = sections.find((s) => s.id === tab) || sections[0];
  const locations = ["overview","opportunities","saved","profile"].includes(current.id) ? await loadLocationSelection(current.id==="saved"?undefined:c,current.id==="profile"||current.id==="overview"?undefined:initial.location) : {options:[],available:true};
  const available = invites
    .filter(validToken)
    .map((raw) => ({
      raw,
      member: c.members.find(
        (m) =>
          m.inviteHash === digest(raw) &&
          !m.userId &&
          m.expiresAt &&
          m.expiresAt > new Date(),
      ),
    }))
    .filter((i) => i.member);
  return (
    <div className="container dashboard-page">
      <div className="dashboard-top">
        <div>
          <div className="eyebrow">MEMBER DASHBOARD</div>
          <h1>Your workspace</h1>
        </div>
        <span className="subtle-badge">
          <LockKeyhole size={14} /> {plans[plan].name} · {account.billingMode === "preview" ? "Test active" : account.entitled ? "Active" : "Inactive"}
        </span>
      </div>
      <div className="dashboard-shell">
        <aside className="dashboard-nav">
          <div className="dashboard-profile">
            <div className="avatar">{c.name.slice(0, 2).toUpperCase()}</div>
            <div>
              <strong>{c.name}</strong>
              <small>
                {u.firstName} · {admin ? "Admin" : "Team member"}
              </small>
            </div>
          </div>
          <nav>
            {sections.map(({ id, label, icon: Icon }) => (
              <Link
                href={"/dashboard?tab=" + id}
                key={id}
                className={id === current.id ? "active" : ""}
              >
                <Icon size={19} />
                {label}
              </Link>
            ))}
          </nav>
          <div className="dashboard-sidebar-foot">
            Your membership and saved opportunities are linked to your account.
            {account.billingMode === "preview" ? "Billing is not enabled." : admin ? "Manage your subscription in Membership." : ""}
          </div>
        </aside>
        <div className="dashboard-content">
          <div className="dashboard-content-heading">
            <div>
              <h2>{current.label}</h2>
              <p>
                {current.id === "overview" ? "Your contract radar" : c.name}
              </p>
            </div>
            {["overview", "opportunities", "saved"].includes(current.id) && (
              <FeedStatus compact />
            )}
          </div>
          {initial.error && (
            <div className="notice-banner" role="alert">
              {initial.error}
            </div>
          )}
          {initial.emailSent && (
            <div className="notice-banner neutral" role="status">
              Invitation email accepted for delivery.
            </div>
          )}
          {initial.emailFailed && (
            <div className="notice-banner" role="alert">
              Some invitation emails could not be sent. Use the private links
              below or resend from team management.
            </div>
          )}
          {initial.success && (
            <div className="notice-banner neutral" role="status">
              Changes saved.
            </div>
          )}
          {initial.welcome && (
            <div className="notice-banner neutral">
              {account.billingMode === "preview" ? "Welcome! Your test membership is active." : "Welcome! Complete checkout to activate your membership."}
            </div>
          )}
          {initial.saveError && (
            <div className="notice-banner" role="alert">
              Could not update saved opportunities.
            </div>
          )}
          {!account.entitled && current.id!=="subscription" && <div className="notice-banner neutral">Opportunity details are locked. {admin && <Link href="/dashboard?tab=subscription">View membership</Link>}</div>}
          {current.id === "overview" && <DashboardOverview member={account.entitled} preview={account.billingMode==="preview"} locations={pro?locations.options:[]} />}
          {["opportunities", "saved"].includes(current.id) && (
            <>
              <div className="notice-banner neutral">
                {pro ? "All English regions · All sectors" : `Your region: ${account.subscriptionRegionName||"Not selected"} · All sectors`}
                {pro && account.entitled && (
                  <a
                    className="button secondary"
                    href="/api/opportunities/export"
                  >
                    Export CSV
                  </a>
                )}
              </div>
              <NoticeExplorer
                key={JSON.stringify(initial)}
                initial={initial}
                initialLocations={locations.options}
                fixedRegion={!pro?account.subscriptionRegionName||"Choose your region":undefined}
                formAction="/dashboard"
                tab={current.id}
                onlySaved={current.id === "saved"}
                entitledOnly
                advanced={pro && account.entitled}
                preferences={current.id==="opportunities"?preferencesFor(account):undefined}
              />
            </>
          )}
          {current.id === "profile" && (
            <>
            {admin&&!pro&&<section className="surface preview-form">
              <h3>Subscription region</h3>
              <form method="post" action={action} className="membership-stack">
                <Hidden name="region"/>
                <label>English region<RegionSelect selected={account.subscriptionRegionId}/></label>
                <p className="tiny muted">You can change your subscription region once every 30 days. All sectors are available in your region.</p>
                {account.subscriptionRegionId&&c.regionChangedAt&&<p className="tiny muted">Next region change: {new Date(new Date(c.regionChangedAt).getTime()+regionCooldown).toLocaleDateString("en-GB",{timeZone:"Europe/London"})}.</p>}
                <button className="button primary">Save subscription region</button>
              </form>
            </section>}
            <section className="surface preview-form">
              <h3>Business information</h3>
              <form className="membership-stack" method="post" action={action}>
                <Hidden name="profile" />
                <fieldset disabled={!admin}>
                  <label>
                    Company name
                    <input name="companyName" required defaultValue={c.name} />
                  </label>
                  <label>
                    Website
                    <input name="website" type="text" inputMode="url" placeholder="www.example.com" defaultValue={c.website} />
                  </label>
                  <label>
                    Company registration number
                    <input
                      name="registrationNumber"
                      defaultValue={c.registrationNumber}
                    />
                  </label>
                  <label>
                    Postcode
                    <input name="postcode" defaultValue={c.postcode} />
                  </label>
                  <label>
                    Phone
                    <input name="phone" defaultValue={c.phone} />
                  </label>
                  <label>
                    Products and services
                    <textarea
                      name="products"
                      defaultValue={c.products}
                      maxLength={2000}
                    />
                  </label>
                  <LocationPicker key={JSON.stringify(locations.options)} label="Service areas" name="serviceAreaIds" initial={locations.options} disabled={!admin||!locations.available}/>
                  {!locations.available&&<p className="tiny muted">Location list unavailable. Your existing preferences are preserved.</p>}
                  {c.serviceAreaIds===undefined&&c.serviceAreas&&<p className="tiny muted">Previous service areas: {c.serviceAreas}. Confirm the locations above before saving.</p>}
                  <p className="tiny muted">Default work location filter for Professional. Starter access is determined by the subscription region.</p>
                  <label>
                    Supplier sector
                    <SectorSelect selected={c.sector}/>
                  </label>
                  {admin&&<p className="tiny muted">Used for recommendations. All sectors remain available in your membership area.</p>}

                  <label>
                    Preferred order size
                    <select name="orderSize" defaultValue={c.orderSize}>
                      <option value="">No preference</option>
                      {["Under £10k", "£10k–£50k", "£50k–£250k", "£250k+"].map(
                        (v) => (
                          <option key={v}>{v}</option>
                        ),
                      )}
                    </select>
                  </label>
                </fieldset>
                {admin ? (
                  <button className="button primary">
                    Save company profile
                  </button>
                ) : (
                  <p className="muted">
                    Only the company admin can edit business information.
                  </p>
                )}
              </form>
            </section>
            </>
          )}
          {current.id === "team" && admin && pro && (
            <section className="surface preview-form">
              <h3>Team members · {c.members.length}/3 seats</h3>
              <p className="muted">
                The admin occupies one seat. Pending invitations reserve a seat.
              </p>
              {c.members.map((m) => (
                <div className="team-member" key={m.email}>
                  <div>
                    <strong>{m.email}</strong>
                    <p className="tiny muted">
                      {m.role === "admin"
                        ? "Admin"
                        : m.userId
                          ? "Active member"
                          : m.expiresAt && m.expiresAt > new Date()
                            ? "Pending invitation"
                            : "Expired invitation"}
                    </p>
                  </div>
                  {m.role !== "admin" && (
                    <div className="team-actions">
                      {!m.userId && (
                        <form action={action} method="post">
                          <Hidden name="invite" />
                          <input type="hidden" name="email" value={m.email} />
                          <button className="button secondary">
                            Resend invitation
                          </button>
                        </form>
                      )}
                      <form action={action} method="post">
                        <Hidden name="remove" />
                        <input type="hidden" name="email" value={m.email} />
                        <button className="button secondary">Remove</button>
                      </form>
                    </div>
                  )}
                </div>
              ))}
              {available.length > 0 && (
                <div className="membership-stack">
                  <h3>Invitation links</h3>
                  <p>
                    Copy and share privately. Each link is valid for seven days
                    and can only be used once.
                  </p>
                  {available.map(({ raw, member }) => (
                    <div key={raw}>
                      <label>
                        {member!.email}
                        <input readOnly value={origin + "/join?token=" + raw} />
                      </label>
                      <a
                        href={"/join?token=" + raw}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open invitation link
                      </a>
                      <p className="tiny muted">
                        Share this link with the intended colleague only.
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {c.members.length < 3 && (
                <form
                  method="post"
                  action={action}
                  className="membership-stack"
                >
                  <Hidden name="invite" />
                  <label>
                    New team member email
                    <input type="email" name="email" required maxLength={254} />
                  </label>
                  <button className="button primary">Send invitation</button>
                </form>
              )}
            </section>
          )}
          {current.id === "subscription" && account.billingMode !== "preview" && <BillingPanel account={account} initial={initial}/>}
          {current.id === "subscription" && account.billingMode === "preview" && (
            <section className="surface preview-form">
              <h3>{plans[plan].name} membership</h3>
              <p>
                £{plans[plan].price}/month proposed price · Active for testing ·
                No payment collected.
              </p>
              <p>
                {pro ? "All English regions · Up to 3 users" : `One user · ${account.subscriptionRegionName||"Choose your region"}`}
              </p>
              {admin && (
                <div className="membership-stack">
                  {!pro && (
                    <form method="post" action={action}>
                      <Hidden name="plan" />
                      <input type="hidden" name="plan" value="professional" />
                      <button className="button primary">
                        Switch to Professional (test)
                      </button>
                    </form>
                  )}
                  <Link className="button secondary" href="/pricing">Manage plan</Link>
                </div>
              )}
            </section>
          )}
          {current.id === "settings" && (
            <>
              <section className="surface preview-form">
                <h3>Change password</h3>
                <form
                  action={action}
                  method="post"
                  className="membership-stack"
                >
                  <Hidden name="password" />
                  <label>
                    Current password
                    <input
                      type="password"
                      name="currentPassword"
                      required
                      autoComplete="current-password"
                    />
                  </label>
                  <NewPassword />
                  <button className="button primary">Change password</button>
                </form>
                <p className="tiny muted">
                  Changing your password signs you out of all sessions. Use the
                  Forgot password link on the sign-in page if needed.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
