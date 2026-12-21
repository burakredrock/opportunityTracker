import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  toPublicOpportunity,
  SECTORS,
  formatRange,
  totals,
} from "../lib/opportunities";
const privateDoc = {
  _id: "e8e41f2438234bd99800674a0ac66e2a",
  published: true,
  created_at: new Date("2026-12-17T12:00:00Z"),
  dedupe_key: "secret",
  notice_id: "119484-2026",
  ocid: "ocds-secret",
  raw_notice: {
    title: "SECRET PROJECT",
    buyer: "SECRET AUTHORITY",
    contractor: "SECRET COMPANY",
    url: "https://secret.example",
  },
  card: {
    target: "SECRET COMPANY",
    offer: "SECRET PROJECT product",
    supplier_type: "SECRET COMPANY",
    rationale: "SECRET REASON",
    customer_summary: "SECRET CUSTOMER SUMMARY",
    evidence: "SECRET EVIDENCE",
    sectors: [SECTORS[2], "SECRET CATEGORY"],
    basis: "hypothesis",
    sale: {
      min_gbp: 2000,
      max_gbp: 8000,
      band: "SECRET BAND",
      confidence: "low",
      period: "one_off",
      reason: "SECRET PRICE",
    },
  },
};
test("public preview never serializes private names, source IDs, links or AI free text", () => {
  const result = toPublicOpportunity(privateDoc)!;
  assert.deepEqual(
    Object.keys(result).sort(),
    [
      "id",
      "sectors",
      "title",
      "createdAt",
      "minGbp",
      "maxGbp",
      "band",
      "period",
      "basis",
      "locations",
    ].sort(),
  );
  assert(!JSON.stringify(result).includes("SECRET"));
  assert(!JSON.stringify(result).includes("119484-2026"));
  assert(!JSON.stringify(result).includes("ocds-secret"));
  assert.equal(result.title, SECTORS[2] + " opportunity");
  assert.deepEqual(result.sectors, [SECTORS[2]]);
  assert.equal(result.band, "Small");
  assert.equal(formatRange(result), "£2,000 – £8,000");
});
test("unpublished documents, source IDs and unsupported sectors stay outside public feed", () => {
  assert.equal(toPublicOpportunity({ ...privateDoc, published: false }), null);
  assert.equal(
    toPublicOpportunity({ ...privateDoc, _id: "119484-2026" }),
    null,
  );
  assert.equal(
    toPublicOpportunity({
      ...privateDoc,
      card: { ...privateDoc.card, sectors: ["untrusted"] },
    }),
    null,
  );
});
test("invalid estimates and labels are constrained to safe values", () => {
  const result = toPublicOpportunity({
    ...privateDoc,
    card: {
      ...privateDoc.card,
      basis: "private",
      sale: {
        min_gbp: 9000,
        max_gbp: 8000,
        band: "private",
        confidence: "private",
        period: "private",
      },
    },
  })!;
  assert.equal(result.minGbp, null);
  assert.equal(result.maxGbp, null);
  assert.equal(result.band, "Unknown");
  assert(!("confidence" in result));
  assert.equal(result.period, null);
  assert.equal(result.basis, "hypothesis");
});
test("counts use publication date and deduplicate sector labels", () => {
  const n = toPublicOpportunity(privateDoc)!;
  const old = { ...n, createdAt: "2026-12-12T12:00:00Z" };
  assert.deepEqual(totals([n, old], Date.parse("2026-12-17T16:00:00Z")), {
    count: 2,
    newToday: 1,
    sectors: 1,
    priced: 2,
  });
});
test("website sector allowlist matches the admin analysis sectors", () => {
  const admin = JSON.parse(
    readFileSync(new URL("../../ai/sectors.json", import.meta.url), "utf8"),
  );
  assert.deepEqual([...SECTORS], Object.values(admin));
});

test("work locations are shown without private contractor details; only an explicit member projection unlocks them", () => {
  const doc = {
    ...privateDoc,
    work_location: {
      cities: ["Edgware"],
      regions: ["UKI"],
      countries: ["United Kingdom"],
    },
  };
  const guest = toPublicOpportunity(doc)!;
  assert.deepEqual(guest.locations, ["Edgware"]);
  assert.equal(guest.member, undefined);
  assert.equal(
    toPublicOpportunity(doc, true)!.member!.contractor,
    "SECRET COMPANY",
  );
  assert.deepEqual(
    toPublicOpportunity({ ...doc, work_location: { regions: ["UKH16"] } })!
      .locations,
    ["East of England (UKH16)"],
  );
});

test("contact fields are member-only and unsafe website links are removed", () => {
  const doc = {
    ...privateDoc,
    contractor_contact: {
      company_name: "SECRET COMPANY",
      contact_point: {
        email: "SECRET@example.invalid",
        telephone: "01234567890",
        name: "Private contact",
        url: "javascript:alert(1)",
      },
      website: "https://example.invalid",
    },
  };
  const guest = toPublicOpportunity(doc)!;
  assert(!JSON.stringify(guest).includes("SECRET"));
  const contact = toPublicOpportunity(doc, true)!.member!.contact;
  assert.equal(contact.email, "SECRET@example.invalid");
  assert.equal(contact.telephone, "01234567890");
  assert.equal(contact.website, "https://example.invalid/");
  assert.equal(contact.contactUrl, null);
});

test("customer summary and contract work dates are member-only, not internal rationale", () => {
  const doc = {
    ...privateDoc,
    raw_notice: {
      ...privateDoc.raw_notice,
      awards: [
        { id: "1", suppliers: [{ name: "SECRET COMPANY" }], contractPeriod: { startDate: "2027-02-01" } },
        { id: "2", suppliers: [{ name: "OTHER COMPANY" }], contractPeriod: { startDate: "2026-01-01" } },
        { id: "3", suppliers: [{ name: "Secret Company" }], contractPeriod: { startDate: "2027-04-01" } },
      ],
      contracts: [
        { awardID: "1", period: { startDate: "2027-03-01T00:00:00Z" } },
        { awardID: "2", period: { startDate: "2026-01-01" } },
        { awardID: "1", period: { startDate: "2027-02-30" } },
      ],
    },
  };
  const guest = toPublicOpportunity(doc)!;
  assert.equal(guest.member, undefined);
  assert(!JSON.stringify(guest).includes("2027-03-01"));
  assert(!JSON.stringify(guest).includes("SECRET CUSTOMER SUMMARY"));
  const member = toPublicOpportunity(doc, true)!.member!;
  assert.equal(member.customerSummary, "SECRET CUSTOMER SUMMARY");
  assert.deepEqual(member.workStartDates, ["2027-03-01", "2027-04-01"]);
  assert(!JSON.stringify(member).includes("SECRET REASON"));
  const missing = toPublicOpportunity({ ...privateDoc, card: { ...privateDoc.card, customer_summary: null } }, true)!.member!;
  assert.equal(missing.customerSummary, "");
  assert.deepEqual(missing.workStartDates, []);
});

test("even entitled members do not receive original notice URLs or IDs", () => {
  const member = toPublicOpportunity(privateDoc, true)!;
  assert(member.member);
  assert(!("noticeUrl" in member.member));
  assert(!JSON.stringify(member).includes("119484-2026"));
  assert(!JSON.stringify(member).includes("find-tender.service.gov.uk"));
  assert(!JSON.stringify(member).includes("ocds-secret"));
});

test("price confidence is retained internally but not returned to customers", () => {
  for (const member of [false, true]) {
    const value = toPublicOpportunity(privateDoc, member)!;
    assert(!("confidence" in value));
    assert.equal(value.minGbp, 2000);
    assert.equal(value.maxGbp, 8000);
  }
});
