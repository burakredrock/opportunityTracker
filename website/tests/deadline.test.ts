import { test } from "node:test";
import assert from "node:assert/strict";
import { DeadlineError, withinDeadline } from "../lib/deadline";

test("feed request returns the result without waiting for its deadline", async () => {
  assert.equal(await withinDeadline(Promise.resolve("ready"), 1000), "ready");
});

test("a never-settling request fails within the configured deadline", async () => {
  await assert.rejects(
    withinDeadline(new Promise<never>(() => {}), 20),
    DeadlineError,
  );
});

test("normal failures propagate without waiting for the deadline", async () => {
  await assert.rejects(
    withinDeadline(Promise.reject(new Error("failed")), 1000),
    /failed/,
  );
});
