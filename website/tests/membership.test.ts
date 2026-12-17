import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canAccess,
  canChangeSector,
  plans,
  sectorCooldown,
  isSector,
} from "../lib/membership";
import { SECTORS, toPublicOpportunity } from "../lib/opportunities";
test("membership grants only the subscribed sector, overlapping sectors count", () => {
  const a = { plan: "starter" as const, sector: SECTORS[0] };
  assert.equal(canAccess(null, [SECTORS[0]]), false);
  assert.equal(canAccess(a, [SECTORS[1]]), false);
  assert.equal(canAccess(a, [SECTORS[1], SECTORS[0]]), true);
  assert.equal(
    canAccess({ plan: "professional", sector: null }, [SECTORS[1]]),
    true,
  );
  assert.equal(canAccess(a, "invalid"), false);
  assert.equal(isSector("invented sector"), false);
});
test("sector cooldown and seat limits", () => {
  const now = Date.now(),
    changed = new Date(now - sectorCooldown + 1);
  assert.equal(canChangeSector(SECTORS[0], SECTORS[1], changed, now), false);
  assert.equal(canChangeSector(SECTORS[0], SECTORS[0], changed, now), true);
  assert.equal(canChangeSector(SECTORS[0], SECTORS[1], changed, now + 1), true);
  assert.equal(plans.starter.seats, 1);
  assert.equal(plans.professional.seats, 3);
});
test("projection does not leak contractor to Starter outside sector", () => {
  const doc = {
    _id: "a".repeat(32),
    created_at: new Date(),
    published: true,
    card: {
      sectors: [SECTORS[1]],
      target: "SECRET",
      offer: "PRIVATE",
      sale: { min_gbp: 1, max_gbp: 2 },
    },
  };
  const a = { plan: "starter" as const, sector: SECTORS[0] };
  const result = toPublicOpportunity(doc, canAccess(a, doc.card.sectors));
  assert.ok(result);
  assert.equal(result.member, undefined);
  assert.doesNotMatch(JSON.stringify(result), /SECRET|PRIVATE/);
});
