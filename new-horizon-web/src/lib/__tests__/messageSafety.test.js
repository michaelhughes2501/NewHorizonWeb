import { test } from "node:test";
import assert from "node:assert/strict";
import { detectScam } from "../messageSafety.js";

test("flags common money and off-app scam asks", () => {
  for (const t of ["Can you send me money for rent?", "add me on telegram", "zelle me tonight", "what's your routing number"])
    assert.equal(detectScam(t).flagged, true, t);
  assert.match(detectScam("send me a gift card").reason, /Never send money/);
});

test("leaves ordinary messages alone", () => {
  for (const t of ["", "Got the interview!", "Want to meet at the library?", null, undefined])
    assert.equal(detectScam(t).flagged, false, String(t));
});
