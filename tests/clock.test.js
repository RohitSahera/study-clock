import assert from "node:assert/strict";
import test from "node:test";
import { DIGIT_SEGMENTS } from "../public/js/sevenseg.js";
import { formatClockParts, getEndOfLocalDayMs, getLocalDateStr } from "../public/js/utils.js";

test("formatClockParts formats MM:SS.cs under 1h and H:MM:SS.cs at >= 1h when compactHours is true", () => {
  assert.deepEqual(formatClockParts(0, { compactHours: true }), { main: "00:00", cs: ".00" });
  assert.deepEqual(formatClockParts(41120, { compactHours: true }), { main: "00:41", cs: ".12" });
  assert.deepEqual(formatClockParts((24 * 60 + 57) * 1000 + 110, { compactHours: true }), {
    main: "24:57",
    cs: ".11",
  });
  assert.deepEqual(formatClockParts((1 * 3600 + 5 * 60 + 9) * 1000 + 40, { compactHours: true }), {
    main: "1:05:09",
    cs: ".04",
  });
  assert.deepEqual(formatClockParts(41120), { main: "00:00:41", cs: ".12" });
});

test("DIGIT_SEGMENTS defines all 10 numerals with valid 7-segment ids", () => {
  for (let d = 0; d <= 9; d++) {
    const segs = DIGIT_SEGMENTS[String(d)];
    assert.ok(segs instanceof Set && segs.size >= 2);
  }
  assert.deepEqual([...DIGIT_SEGMENTS["7"]].sort(), ["a", "b", "c"]);
  assert.deepEqual([...DIGIT_SEGMENTS["4"]].sort(), ["b", "c", "f", "g"]);
});

test("getEndOfLocalDayMs returns 23:59:59.999 on the same local date", () => {
  const endMs = getEndOfLocalDayMs("2026-12-10");
  const dt = new Date(endMs);
  assert.equal(getLocalDateStr(dt), "2026-12-10");
  assert.equal(dt.getHours(), 23);
  assert.equal(dt.getMinutes(), 59);
  assert.equal(dt.getSeconds(), 59);
});
