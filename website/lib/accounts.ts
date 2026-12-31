import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { connect } from "./mongodb";
import { LEGAL_VERSION } from "./legal";
import {
  canChangeRegion,
  isPlan,
  isSector,
  plans,
  type Plan,
} from "./membership";
import { billingMode, isInterval, hasCurrentSubscription, type Interval, type BillingState } from "./billing-model";
import { companyEntitlement } from "./billing";
import type { Sector } from "./opportunities";
import { normalizeCompanyWebsite } from "./company-website";
import { validateServiceAreas, validateSubscriptionRegion, subscriptionRegions } from "./location-store";
import { readPricePreference } from "./preferences";

const derive = promisify(scrypt);
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export const validToken = (s: string) => /^[a-f0-9]{64}$/.test(s);
export class AccountError extends Error {}
const fail = (message: string): never => {
  throw new AccountError(message);
};
type Member = {
  email: string;
  role: "admin" | "member";
  userId?: string;
  inviteHash?: string;
  expiresAt?: Date;
};
type Company = {
  _id: string;
  name: string;
  website: string;
  registrationNumber: string;
  postcode: string;
  phone: string;
  products: string;
  serviceAreas: string;
  serviceAreaIds?: string[];
  serviceAreaExcludedIds?: string[];
  orderSize: string;
  plan: Plan;
  billingInterval?: Interval;
  sector: Sector | null;
  sectorChangedAt?: Date | null;
  subscriptionRegionId?: string | null;
  regionChangedAt?: Date | null;
  status: "test_active" | "suspended";
  preferredMinGbp?: number | null;
  preferredMaxGbp?: number | null;
  revision: number;
  members: Member[];
  createdAt: Date;
};
type User = {
  _id: string;
  userId: string;
  companyId: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  passwordHash: string;
  createdAt: Date;
  termsAcceptedAt: Date;
  termsVersion?: string;
  interests: Sector[];
  lastLoginAt?: Date;
  emailVerifiedAt?: Date;
  verificationHash?: string;
  verificationExpiresAt?: Date;
  verificationSentAt?: Date;
  verificationAttemptAt?: Date;
  verificationDelivery?: "pending" | "sent" | "failed";
  signupInvitesPending?: boolean;
  resetHash?: string;
  resetExpiresAt?: Date;
  resetSentAt?: Date;
  passwordVersion?: string;
};
type Session = {
  _id: string;
  email: string;
  userId: string;
  expiresAt: Date;
  passwordVersion?: string;
};
export type Account = {
  user: Omit<
    User,
    | "passwordHash"
    | "verificationHash"
    | "verificationExpiresAt"
    | "verificationSentAt"
    | "verificationAttemptAt"
    | "verificationDelivery"
    | "signupInvitesPending"
    | "resetHash"
    | "resetExpiresAt"
    | "resetSentAt"
    | "passwordVersion"
  >;
  company: Company;
  role: Member["role"];
  entitled: boolean;
  billing: BillingState | null;
  billingMode: ReturnType<typeof billingMode>;
  plan: Plan;
  sector: Sector | null;
  subscriptionRegionId: string | null;
  subscriptionRegionName: string | null;
};
export async function database() {
  return (await connect()).db(
    process.env.MONGODB_DATABASE || "opportunity_tracker",
  );
}
async function collections() {
  const db = await database();
  return {
    users: db.collection<User>("users"),
    companies: db.collection<Company>("companies"),
    sessions: db.collection<Session>("sessions"),
  };
}
export function field(f: FormData, name: string, max = 200) {
  const v = f.get(name);
  if (v == null) return "";
  if (typeof v !== "string" || v.length > max)
    return fail("Invalid " + name + ".");
  return v.trim();
}
function mandatory(f: FormData, name: string) {
  return field(f, name) || fail("Please complete all required fields.");
}
function email(s: string) {
  const value = s.trim().toLowerCase();
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    return fail("Enter a valid email address.");
  return value;
}
function password(f: FormData, name = "password") {
  const p = f.get(name);
  if (typeof p !== "string" || p.length < 12 || p.length > 128)
    return fail("Use a password of 12–128 characters.");
  return p;
}
async function hashPassword(p: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = (await derive(p, salt, 64)) as Buffer;
  return salt + ":" + hash.toString("hex");
}
async function matches(p: string, stored: string) {
  if (p.length > 128) return false;
  const [salt, hash] = stored.split(":");
  const expected = Buffer.from(hash, "hex");
  const actual = (await derive(p, salt, 64)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
function profile(f: FormData) {
  let website: string;
  try { website = normalizeCompanyWebsite(field(f, "website", 500)); } catch { return fail("Enter a valid website URL."); }
  return {
    name: mandatory(f, "companyName"),
    website,
    registrationNumber: field(f, "registrationNumber"),
    postcode: field(f, "postcode"),
    phone: field(f, "phone"),
    products: field(f, "products", 2000),
    serviceAreas: "",
    orderSize: field(f, "orderSize"),
  };
}
async function makeUser(
  f: FormData,
  address: string,
  companyId: string,
): Promise<User> {
  if (f.get("terms") !== "yes" || f.get("termsVersion") !== LEGAL_VERSION)
    return fail("Please accept the current Terms & Conditions.");
  return {
    _id: address,
    userId: randomUUID(),
    companyId,
    firstName: mandatory(f, "firstName"),
    lastName: mandatory(f, "lastName"),
    jobTitle: field(f, "jobTitle"),
    passwordHash: await hashPassword(password(f)),
    createdAt: new Date(),
    termsAcceptedAt: new Date(),
    termsVersion: LEGAL_VERSION,
    interests: [],
  };
}
function invitation(address: string) {
  const raw = token();
  const member: Member = {
    email: address,
    role: "member",
    inviteHash: digest(raw),
    expiresAt: new Date(Date.now() + 7 * 86400000),
  };
  return { raw, member };
}
async function insertUser(
  users: Awaited<ReturnType<typeof collections>>["users"],
  user: User,
) {
  try {
    await users.insertOne(user);
  } catch (e) {
    if ((e as { code?: number }).code === 11000)
      fail("An account already exists for this email.");
    throw e;
  }
}
export async function register(f: FormData) {
  const plan = field(f, "plan");
  if (!isPlan(plan)) return fail("Select a membership plan.");
  const sector = field(f, "sector");
  if (!isSector(sector)) return fail("Select your primary supplier sector.");
  const region = plan === "starter" ? await selectedRegion(field(f,"subscriptionRegionId")) : null;
  let price: ReturnType<typeof readPricePreference>;
  try { price = readPricePreference(f); } catch (e) { return fail((e as Error).message); }
  const address = email(field(f, "email", 254));
  const id = randomUUID();
  const user = await makeUser(f, address, id);
  user.interests = [...new Set(f.getAll("interests").filter(isSector))];
  const business = profile(f);
  const invited =
    plan === "professional"
      ? [field(f, "invite1", 254), field(f, "invite2", 254)]
          .filter(Boolean)
          .map(email)
      : [];
  if (new Set([address, ...invited]).size !== invited.length + 1)
    return fail("Team email addresses must be different.");
  const { users, companies } = await collections();
  for (const target of invited)
    if (await users.findOne({ _id: target }))
      return fail("A team email already has an account.");
  const invites = invited.map(invitation);
  if (invites.length) user.signupInvitesPending = true;
  const now = new Date();
  const company: Company = {
    _id: id,
    ...business,
    plan,
    billingInterval: isInterval(f.get("interval")) ? f.get("interval") as Interval : "month",
    sector,
    preferredMinGbp: price.min, preferredMaxGbp: price.max,
    subscriptionRegionId:region,
    regionChangedAt:region?now:null,
    status: "test_active",
    revision: 0,
    members: [
      { email: address, role: "admin", userId: user.userId },
      ...invites.map((i) => i.member),
    ],
    createdAt: now,
  };
  await insertUser(users, user);
  try {
    await companies.insertOne(company);
  } catch (e) {
    await users.deleteOne({ _id: address, userId: user.userId });
    throw e;
  }
  return { user, links: invites.map((i) => i.raw) };
}
export async function authenticate(address: string, p: string) {
  const { users, companies } = await collections();
  const user = await users.findOne({ _id: address.trim().toLowerCase() });
  // Keep the password derivation cost comparable even for unknown accounts.
  const ok = await matches(
    p,
    user?.passwordHash || "00000000000000000000000000000000:" + "00".repeat(64),
  );
  if (!user || !ok) return null;
  const company = await companies.findOne({
    _id: user.companyId,
    status: "test_active",
  });
  return company?.members.some(
    (m) => m.userId === user.userId && m.email === user._id,
  )
    ? user
    : null;
}
export const sessionTTL = 8 * 3600;
export async function issueSession(
  user: Pick<User, "_id" | "userId" | "passwordHash">,
) {
  const { sessions, users, companies } = await collections();
  const record = await users.findOne({
    _id: user._id,
    userId: user.userId,
    passwordHash: user.passwordHash,
    emailVerifiedAt: { $type: "date" },
  });
  if (!record || !await companies.findOne({_id:record.companyId,status:"test_active","members.userId":record.userId})) return fail("Sign in again.");
  const raw = token();
  await sessions.insertOne({
    _id: digest(raw),
    email: user._id,
    userId: user.userId,
    expiresAt: new Date(Date.now() + sessionTTL * 1000),
    ...(record.passwordVersion
      ? { passwordVersion: record.passwordVersion }
      : {}),
  });
  await users.updateOne({_id: user._id, userId: user.userId}, {$set:{lastLoginAt:new Date()}});
  return raw;
}
export async function revokeSession(raw: string) {
  if (validToken(raw))
    await (await collections()).sessions.deleteOne({ _id: digest(raw) });
}
export async function loadAccount(raw: string): Promise<Account | null> {
  if (!validToken(raw)) return null;
  const { sessions, users, companies } = await collections();
  const s = await sessions.findOne({
    _id: digest(raw),
    expiresAt: { $gt: new Date() },
  });
  if (!s) return null;
  const record = await users.findOne({ _id: s.email, userId: s.userId });
  if (!record?.emailVerifiedAt || record.passwordVersion !== s.passwordVersion)
    return null;
  const company = await companies.findOne({
    _id: record.companyId,
    status: "test_active",
  });
  const slot = company?.members.find(
    (m) => m.email === record._id && m.userId === record.userId,
  );
  if (!company || !slot) return null;
  const {
    passwordHash: _secret,
    verificationHash: _verification,
    verificationExpiresAt: _expires,
    verificationSentAt: _sent,
    verificationAttemptAt: _attempt,
    verificationDelivery: _delivery,
    signupInvitesPending: _pending,
    resetHash: _reset,
    resetExpiresAt: _resetExpiry,
    resetSentAt: _resetSent,
    passwordVersion: _pv,
    ...user
  } = record;
  const billing = await companyEntitlement(company._id);
  const plan = (hasCurrentSubscription(billing.data) && billing.data?.plan) || company.plan;
  const region = company.subscriptionRegionId ? (await subscriptionRegions().catch(()=>[])).find(r=>r.id===company.subscriptionRegionId) : undefined;
  return {
    user, company, role: slot.role, plan, sector: company.sector,
    subscriptionRegionId:region?.id??null, subscriptionRegionName:region?.name??null,
    entitled: billing.active && (plan === "professional" || (slot.role === "admin" && !!region)),
    billing: billing.data, billingMode: billing.mode,
  };
}
export async function getInvitation(raw: string) {
  if (!validToken(raw)) return null;
  const { companies } = await collections();
  const company = await companies.findOne({
    status: "test_active",
    "members.inviteHash": digest(raw),
  });
  const member = company?.members.find(
    (m) =>
      m.inviteHash === digest(raw) &&
      !m.userId &&
      m.expiresAt &&
      m.expiresAt > new Date(),
  );
  if (!company || !member) return null;
  const billing = await companyEntitlement(company._id);
  if (((hasCurrentSubscription(billing.data) && billing.data?.plan) || company.plan) !== "professional") return null;
  return { company, member };
}
async function changeCompany(company: Company, changes: Partial<Company>) {
  const { companies } = await collections();
  const result = await companies.updateOne(
    { _id: company._id, revision: company.revision, status: "test_active" },
    { $set: changes, $inc: { revision: 1 } },
  );
  if (!result.modifiedCount) fail("The account changed. Reload and try again.");
}
export async function claimInvitation(f: FormData) {
  const invite = await getInvitation(field(f, "token", 64));
  if (!invite)
    return fail("This invitation has expired or is no longer valid.");
  const { company, member } = invite;
  const { users } = await collections();
  const user = await makeUser(f, member.email, company._id);
  await insertUser(users, user);
  try {
    await changeCompany(company, {
      members: company.members.map((m) =>
        m.inviteHash === member.inviteHash
          ? { email: m.email, role: "member", userId: user.userId }
          : m,
      ),
    });
  } catch (e) {
    await users.deleteOne({ _id: user._id, userId: user.userId });
    throw e;
  }
  return user;
}
async function selectedRegion(id:string) {
  try { return await validateSubscriptionRegion(id); } catch { return fail("Select a valid English region."); }
}
async function regionSelection(company:Company, id:string, enforce=true):Promise<Partial<Company>> {
  const next=await selectedRegion(id);
  const existing=company.subscriptionRegionId;
  if(enforce && !canChangeRegion(existing,next,company.regionChangedAt)) return fail("The region can be changed once every 30 days.");
  return {subscriptionRegionId:next,regionChangedAt:existing===next?(company.regionChangedAt??new Date()):new Date()};
}
export async function updateAccount(a: Account, f: FormData) {
  const action = field(f, "action");
  const { company, user } = a;
  const { users, sessions } = await collections();
  if (action === "personal") {
    const interests = [...new Set(f.getAll("interests").filter(isSector))];
    await users.updateOne(
      { _id: user._id, userId: user.userId },
      {
        $set: {
          firstName: mandatory(f, "firstName"),
          lastName: mandatory(f, "lastName"),
          jobTitle: field(f, "jobTitle"),
          interests,
        },
      },
    );
    return [];
  }
  if (action === "password") {
    const record = await users.findOne({ _id: user._id, userId: user.userId });
    if (
      !record ||
      !(await matches(
        String(f.get("currentPassword") || ""),
        record.passwordHash,
      ))
    )
      return fail("Current password is incorrect.");
    const changed = await users.updateOne(
      { _id: user._id, userId: user.userId, passwordHash: record.passwordHash },
      {
        $set: {
          passwordHash: await hashPassword(password(f)),
          passwordVersion: token(),
        },
        $unset: { resetHash: "", resetExpiresAt: "", resetSentAt: "" },
      },
    );
    if (!changed.modifiedCount) return fail("Password changed. Sign in again.");
    await sessions.deleteMany({ email: user._id, userId: user.userId });
    return [];
  }
  if (a.role !== "admin")
    return fail("Only the company admin can make this change.");
  if (action === "preferences") {
    const next = field(f, "sector");
    if (!isSector(next)) return fail("Select your primary supplier sector.");
    let price: ReturnType<typeof readPricePreference>;
    try { price = readPricePreference(f); } catch (e) { return fail((e as Error).message); }
    await changeCompany(company,{sector:next,
      preferredMinGbp:price.min, preferredMaxGbp:price.max});
  } else if (action === "profile") {
    const business=profile(f);
    let areas: Partial<Company>={serviceAreas:company.serviceAreas, ...(company.serviceAreaIds!==undefined?{serviceAreaIds:company.serviceAreaIds}:{})};
    if(f.has("serviceAreaIds")){
      try { areas=await validateServiceAreas(String(f.get("serviceAreaIds")||"")); }
      catch { return fail("Select valid service areas from the location list."); }
    }
    let sectorChange: Partial<Company>={};
    if(f.has("sector")){
      const next=field(f,"sector");
      if(!isSector(next)) return fail("Select a supplier sector.");
      if(company.sector!==next) sectorChange={sector:next};
    }
    await changeCompany(company,{...business,...areas,...sectorChange});
  }
  else if (action === "billing_selection") {
    if (!["test","live"].includes(a.billingMode) || hasCurrentSubscription(a.billing))
      return fail("Manage your existing subscription through Stripe.");
    const plan=field(f,"plan"), interval=field(f,"interval");
    if(!isPlan(plan) || !isInterval(interval)) return fail("Select a valid membership and billing period.");
    if(plan==="starter") {
      const region=await regionSelection(company,field(f,"subscriptionRegionId")||company.subscriptionRegionId||"",!!a.billing?.subscriptionId);
      await changeCompany(company,{plan,billingInterval:interval,...region});
    } else {
      await changeCompany(company,{plan,billingInterval:interval});
    }
  } else if (action === "region") {
    if(a.plan!=="starter") return fail("Only Starter memberships select one region.");
    await changeCompany(company,await regionSelection(company,field(f,"subscriptionRegionId")));
  } else if (action === "sector") {
    const next = field(f, "sector");
    if (!isSector(next)) return fail("Select a supplier sector.");
    await changeCompany(company, {sector:next});
  } else if (action === "plan") {
    if (billingMode() !== "preview") return fail("Manage your paid membership through Stripe.");
    const next = field(f, "plan"), interval = field(f,"interval");
    if (!isPlan(next)) return fail("Invalid plan.");
    if (next === "starter") {
      if (company.members.length > 1)
        return fail(
          "Remove additional team members and invitations before switching to Starter.",
        );
      const region=await regionSelection(company,field(f,"subscriptionRegionId")||company.subscriptionRegionId||"");
      await changeCompany(company, {
        plan: next,
        ...(isInterval(interval)?{billingInterval:interval}:{}),
        ...region,
      });
    } else await changeCompany(company, { plan: next, ...(isInterval(interval)?{billingInterval:interval}:{}) });
  } else if (action === "invite") {
    if (a.plan !== "professional" || !a.entitled)
      return fail("Team management requires Professional.");
    const target = email(field(f, "email", 254));
    const prior = company.members.find((m) => m.email === target);
    if (prior?.userId) return fail("This user is already on your team.");
    if (!prior && company.members.length >= plans.professional.seats)
      return fail("All three seats are occupied.");
    if (await users.findOne({ _id: target }))
      return fail("This email already has an account.");
    const i = invitation(target);
    await changeCompany(company, {
      members: [...company.members.filter((m) => m.email !== target), i.member],
    });
    return [i.raw];
  } else if (action === "remove") {
    const target = email(field(f, "email", 254));
    const member = company.members.find((m) => m.email === target);
    if (!member || member.role === "admin")
      return fail("The company admin cannot be removed.");
    await changeCompany(company, {
      members: company.members.filter((m) => m.email !== target),
    });
    if (member.userId) {
      await users.deleteOne({
        _id: target,
        userId: member.userId,
        companyId: company._id,
      });
      await sessions.deleteMany({ email: target, userId: member.userId });
    }
  } else return fail("Unknown account action.");
  return [];
}

// Single-use, 24-hour verification links. Only their SHA-256 digests are stored.
export const verificationTTL = 24 * 3600000;
export const verificationCooldown = 60000;
export async function reserveVerification(user: Pick<User, "_id" | "userId">) {
  const { users } = await collections();
  const raw = token(), now = new Date();
  const cutoff = new Date(now.getTime() - verificationCooldown);
  const filter = { _id: user._id, userId: user.userId, emailVerifiedAt: { $exists: false } };
  const updated = await users.updateOne({
    ...filter,
    $or: [
      { verificationAttemptAt: { $lte: cutoff } },
      { verificationAttemptAt: { $exists: false }, $or: [
        { verificationSentAt: { $exists: false } },
        { verificationSentAt: { $lte: cutoff } },
      ] },
    ],
  }, {
    $set: {
      verificationHash: digest(raw),
      verificationExpiresAt: new Date(now.getTime() + verificationTTL),
      verificationAttemptAt: now,
      verificationDelivery: "pending",
    },
    $unset: { verificationSentAt: "" },
  });
  if (updated.modifiedCount) return { raw, status: "pending" as const };
  const current = await users.findOne(filter);
  const status = current?.verificationDelivery;
  return { raw: null, status: status === "sent" && current?.verificationExpiresAt && current.verificationExpiresAt > now
    ? "cooldown" : status === "failed" ? "failed_cooldown" : status === "pending" ? "pending" : "retry" };
}
export async function finishVerification(user: Pick<User, "_id" | "userId">, raw: string, sent: boolean) {
  const { users } = await collections();
  // A late provider response must never overwrite a newer attempt or a verified user.
  await users.updateOne({
    _id: user._id, userId: user.userId, verificationHash: digest(raw),
    emailVerifiedAt: { $exists: false },
  }, sent ? {
    $set: { verificationDelivery: "sent", verificationSentAt: new Date() },
  } : {
    $set: { verificationDelivery: "failed" },
    $unset: { verificationHash: "", verificationExpiresAt: "", verificationSentAt: "" },
  });
}
export async function confirmEmail(raw: string, p: string) {
  if (!validToken(raw))
    return fail("This verification link is invalid or expired.");
  const { users } = await collections();
  const filter = {
    verificationHash: digest(raw),
    verificationExpiresAt: { $gt: new Date() },
    emailVerifiedAt: { $exists: false },
  };
  const user = await users.findOne(filter);
  if (!user)
    return fail(
      "This verification link is invalid, expired or already used. Sign in to request a new one.",
    );
  if (!(await matches(p, user.passwordHash)))
    return fail("Incorrect password.");
  const result = await users.updateOne(
    {
      ...filter,
      _id: user._id,
      userId: user.userId,
      passwordHash: user.passwordHash,
    },
    {
      $set: { emailVerifiedAt: new Date() },
      $unset: {
        verificationHash: "",
        verificationExpiresAt: "",
        verificationSentAt: "",
        verificationAttemptAt: "",
        verificationDelivery: "",
      },
    },
  );
  if (!result.modifiedCount)
    return fail("This link is no longer valid. Request a new one.");
  return user;
}
export async function prepareSignupInvitations(
  user: Pick<User, "_id" | "userId" | "companyId" | "signupInvitesPending">,
) {
  if (!user.signupInvitesPending) return [];
  const { users, companies } = await collections();
  const company = await companies.findOne({
    _id: user.companyId,
    status: "test_active",
    plan: "professional",
  });
  if (
    !company?.members.some(
      (m) => m.userId === user.userId && m.role === "admin",
    )
  )
    return [];
  const pending = company.members
    .filter((m) => !m.userId)
    .map((m) => invitation(m.email));
  if (pending.length)
    await changeCompany(company, {
      members: [
        ...company.members.filter((m) => m.userId),
        ...pending.map((i) => i.member),
      ],
    });
  await users.updateOne(
    { _id: user._id, userId: user.userId },
    { $unset: { signupInvitesPending: "" } },
  );
  return pending.map((i) => ({ email: i.member.email, raw: i.raw }));
}

// Password recovery uses a one-time hashed token, independent of registration verification.
export async function reservePasswordReset(address: string) {
  const normalized = email(address);
  const { users } = await collections();
  const raw = token(),
    now = new Date();
  const updated = await users.updateOne(
    {
      _id: normalized,
      $or: [
        { resetSentAt: { $exists: false } },
        { resetSentAt: { $lte: new Date(now.getTime() - 60000) } },
      ],
    },
    {
      $set: {
        resetHash: digest(raw),
        resetExpiresAt: new Date(now.getTime() + 30 * 60000),
        resetSentAt: now,
      },
    },
  );
  return updated.modifiedCount ? { address: normalized, raw } : null;
}
export async function resetPassword(f: FormData) {
  const raw = field(f, "token", 64);
  if (!validToken(raw))
    return fail("This password reset link is invalid or expired.");
  const p = password(f);
  if (f.get("confirmPassword") !== p) return fail("Passwords do not match.");
  const { users, sessions } = await collections();
  const filter = {
    resetHash: digest(raw),
    resetExpiresAt: { $gt: new Date() },
  };
  const user = await users.findOne(filter);
  if (!user)
    return fail(
      "This password reset link is invalid, expired or already used.",
    );
  const hash = await hashPassword(p);
  const result = await users.updateOne(
    {
      ...filter,
      _id: user._id,
      userId: user.userId,
      passwordHash: user.passwordHash,
    },
    {
      $set: { passwordHash: hash, passwordVersion: token() },
      $unset: {
        resetHash: "",
        resetExpiresAt: "",
        resetSentAt: "",
        verificationHash: "",
        verificationExpiresAt: "",
        verificationSentAt: "",
        verificationAttemptAt: "",
        verificationDelivery: "",
        signupInvitesPending: "",
      },
    },
  );
  if (!result.modifiedCount) return fail("This link is no longer valid.");
  await sessions.deleteMany({ email: user._id, userId: user.userId });
}
