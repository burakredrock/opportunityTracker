import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dateLabel, getStage, normalizeRelease, totals } from "../lib/notices";
import { fetchNotices } from "../lib/tender-api";

const raw = JSON.parse(
  readFileSync(new URL("../../data/FTS-3.json", import.meta.url), "utf8"),
);
test("UK6 and UK7 values, start dates and VAT bases from real stored records", () => {
  const notices = raw.map(normalizeRelease);
  assert.deepEqual(
    notices.map((n: any) => n.stage),
    ["UK6", "UK7", "UK7"],
  );
  assert.deepEqual(
    notices.map((n: any) => n.value),
    [
      { amount: 1000000, currency: "GBP", basis: "gross" },
      { amount: 21464.8, currency: "GBP", basis: "net" },
      { amount: 44702, currency: "GBP", basis: "net" },
    ],
  );
  assert.equal(dateLabel(notices[0].startDate), "11 Jan 2027");
  assert.equal(dateLabel(notices[1].startDate), "29 Jan 2027");
  assert.equal(dateLabel("2026-10-22T00:00:00+01:00"), "22 Oct 2026");
  assert.deepEqual(totals(notices), {
    count: 3,
    awards: 1,
    contracts: 2,
    procurements: 3,
  });
});
test("stages are determined by the current notice document, not an older document", () => {
  const a = structuredClone(raw[0]);
  a.id = "199999-2026";
  assert.equal(getStage(a), null);
});
test("multiple contracts are counted without duplicating the award amount; incomplete/mixed totals stay unknown", () => {
  const a = structuredClone(raw[1]);
  a.awards[0].value = { amount: 200000, currency: "GBP" };
  a.contracts.push({
    ...a.contracts[0],
    id: "2",
    value: { amount: 1000, currency: "GBP" },
  });
  assert.equal(normalizeRelease(a)?.value?.amount, 22464.8);
  a.contracts[1].value = { amountGross: 1000, currency: "GBP" };
  assert.equal(normalizeRelease(a)?.value, null);
  a.contracts[1].value = { amount: 1000, currency: "EUR" };
  assert.equal(normalizeRelease(a)?.value, null);
  delete a.contracts[1].value;
  assert.equal(normalizeRelease(a)?.value, null);
});
test("last 24 hours filter, pagination, duplicates, sort order and notice types", async () => {
  const second =
    "https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?cursor=2";
  const end = new Date("2026-12-11T17:00:00Z");
  const excluded = structuredClone(raw[0]);
  excluded.date = "2026-12-10T17:00:00Z";
  const unknown = structuredClone(raw[2]);
  unknown.id = "199999-2026";
  let calls = 0;
  const mock: typeof fetch = async (input) => {
    calls++;
    const url = new URL(String(input));
    if (calls === 1) {
      assert.equal(url.searchParams.get("updatedFrom"), "2026-12-10T17:00:00");
      assert.equal(url.searchParams.get("updatedTo"), "2026-12-11T17:00:00");
      return Response.json({
        releases: [raw[1], excluded, unknown],
        links: { next: second },
      });
    }
    assert.equal(String(input), second);
    return Response.json({ releases: [raw[0], raw[1], raw[2]] });
  };
  const feed = await fetchNotices(end, mock);
  assert.equal(calls, 2);
  assert.deepEqual(
    feed.notices.map((n) => n.id),
    raw.map((n: any) => n.id),
  );
  assert.equal(feed.stale, false);
});
test("pagination cannot redirect to another host and upstream errors fail visibly", async () => {
  await assert.rejects(
    fetchNotices(new Date(), async () =>
      Response.json({ releases: [], links: { next: "https://example.org/" } }),
    ),
    /pagination/,
  );
  await assert.rejects(
    fetchNotices(
      new Date(),
      async () => new Response("Unavailable", { status: 503 }),
    ),
    /503/,
  );
});
