import assert from "node:assert/strict";
import test from "node:test";
import {
  createSessionToken,
  hashPin,
  verifyPin,
  verifySessionToken,
} from "../src/auth.js";
import { computeInsights } from "../src/insights.js";
import worker from "../src/worker.js";

class MockR2Object {
  constructor(key, bodyText, etag, httpMetadata) {
    this.key = key;
    this._bodyText = bodyText;
    this.etag = etag;
    this.httpMetadata = httpMetadata;
    this.size = Buffer.byteLength(bodyText, "utf8");
  }
  async text() {
    return this._bodyText;
  }
  async json() {
    return JSON.parse(this._bodyText);
  }
}

class MockR2Bucket {
  constructor() {
    this.objects = new Map();
    this.seq = 1;
  }

  async head(key) {
    const entry = this.objects.get(key);
    if (!entry) return null;
    return { key, etag: entry.etag, size: entry.body.length };
  }

  async get(key) {
    const entry = this.objects.get(key);
    if (!entry) return null;
    return new MockR2Object(key, entry.body, entry.etag, entry.httpMetadata);
  }

  async put(key, value, options = {}) {
    const existing = this.objects.get(key);
    if (options?.onlyIf?.etagMatches) {
      if (!existing || existing.etag !== options.onlyIf.etagMatches) {
        return null;
      }
    }
    const body = typeof value === "string" ? value : await new Response(value).text();
    const etag = `etag-${this.seq++}`;
    this.objects.set(key, {
      body,
      etag,
      httpMetadata: options.httpMetadata || {},
    });
    return new MockR2Object(key, body, etag, options.httpMetadata || {});
  }

  async delete(key) {
    this.objects.delete(key);
  }
}

function createEnv() {
  return {
    DATA: new MockR2Bucket(),
    ASSETS: {
      async fetch() {
        return new Response("<html>Static App</html>", {
          headers: { "Content-Type": "text/html" },
        });
      },
    },
  };
}

test("auth: PIN hashing and HMAC session tokens work securely", async () => {
  const hash = await hashPin("2468");
  assert.equal(await verifyPin("2468", hash), true);
  assert.equal(await verifyPin("9999", hash), false);

  const secret = "0123456789abcdef0123456789abcdef";
  const token = await createSessionToken(secret, "2");
  assert.equal(await verifySessionToken(token, secret, "2"), true);
  assert.equal(await verifySessionToken(token, secret, "3"), false);
  assert.equal(await verifySessionToken(`${token}x`, secret, "2"), false);
});

test("insights: computes streaks, pacing recommendations, and task speed trends", () => {
  const settings = {
    dailyGoalMinutes: 120,
    weeklyGoalMinutes: 840,
    targetSessionMinutes: 45,
  };
  const sessions = [
    // Earlier attempts on DSA Graphs: 60m, 55m
    {
      id: "1",
      taskName: "DSA Graphs",
      category: "Coding",
      durationMs: 60 * 60000,
      localDate: "2026-12-01",
      localHour: 10,
      endedAt: "2026-12-01T11:00:00Z",
      focusRating: "steady",
    },
    {
      id: "2",
      taskName: "DSA Graphs",
      category: "Coding",
      durationMs: 55 * 60000,
      localDate: "2026-12-06",
      localHour: 10,
      endedAt: "2026-12-06T11:00:00Z",
      focusRating: "deep",
    },
    // Recent attempts on DSA Graphs: 35m, 30m (faster!)
    {
      id: "3",
      taskName: "DSA Graphs",
      category: "Coding",
      durationMs: 35 * 60000,
      localDate: "2026-12-07",
      localHour: 10,
      endedAt: "2026-12-07T10:35:00Z",
      focusRating: "deep",
    },
    {
      id: "4",
      taskName: "DSA Graphs",
      category: "Coding",
      durationMs: 30 * 60000,
      localDate: "2026-12-08",
      localHour: 9,
      endedAt: "2026-12-08T09:30:00Z",
      focusRating: "deep",
    },
  ];

  const ins = computeInsights(sessions, settings, "2026-12-08");
  assert.equal(ins.summary.todayMinutes, 30);
  assert.equal(ins.summary.currentStreak, 3); // Dec 6, 7, 8
  assert.equal(ins.summary.bestStreak, 3);
  assert.equal(ins.recommendation.bestWindowStart, 9); // 9 AM - 11 AM has most minutes
  assert.equal(ins.taskStats[0].taskName, "DSA Graphs");
  assert.equal(ins.taskStats[0].trendDirection, "faster");
  assert.ok(ins.taskStats[0].trendPercent < -30);
  assert.ok(ins.recommendation.recommendedRemainingTodayMinutes > 0);
});

test("worker API: full stopwatch -> R2 save -> history edit/delete -> export/import -> PIN lock", async () => {
  const env = createEnv();

  // 1. Health check
  const healthRes = await worker.fetch(new Request("https://example.workers.dev/api/health"), env);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.storage, "r2");

  // 2. Bootstrap initial empty workspace
  const bootRes = await worker.fetch(
    new Request("https://example.workers.dev/api/bootstrap?localDate=2026-12-08"),
    env
  );
  assert.equal(bootRes.status, 200);
  const bootJson = await bootRes.json();
  assert.equal(bootJson.locked, false);
  assert.equal(bootJson.sessions.length, 0);

  // 3. Persist active stopwatch state in R2
  const activeRes = await worker.fetch(
    new Request("https://example.workers.dev/api/active", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskName: "Thermodynamics Ch 3",
        category: "Study",
        status: "running",
        startedAtMs: 1700000000000,
        accumulatedMs: 0,
        laps: [{ id: "lap1", label: "Part 1", splitMs: 600000, totalMs: 600000 }],
      }),
    }),
    env
  );
  assert.equal(activeRes.status, 200);
  assert.ok(env.DATA.objects.has("workspace/active.json"));

  // 4. Save completed session to R2
  const saveRes = await worker.fetch(
    new Request("https://example.workers.dev/api/sessions?localDate=2026-12-08", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskName: "Thermodynamics Ch 3",
        category: "Study",
        durationMs: 45 * 60000,
        pauseCount: 1,
        pausedMs: 120000,
        focusRating: "deep",
        note: "Completed all numerical problems",
        localDate: "2026-12-08",
        localHour: 10,
        laps: [{ id: "lap1", label: "Reading", splitMs: 900000, totalMs: 900000 }],
      }),
    }),
    env
  );
  assert.equal(saveRes.status, 201);
  const saveJson = await saveRes.json();
  assert.equal(saveJson.sessions.length, 1);
  assert.equal(saveJson.insights.summary.todayMinutes, 45);
  assert.ok(env.DATA.objects.has("months/2026-12.json"));
  assert.ok(env.DATA.objects.has("workspace/manifest.json"));

  const createdId = saveJson.session.id;

  // 5. Edit session
  const patchRes = await worker.fetch(
    new Request(`https://example.workers.dev/api/sessions/${createdId}?month=2026-12&localDate=2026-12-08`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: "Updated note", durationMs: 50 * 60000 }),
    }),
    env
  );
  assert.equal(patchRes.status, 200);
  const patchJson = await patchRes.json();
  assert.equal(patchJson.session.note, "Updated note");
  assert.equal(patchJson.insights.summary.todayMinutes, 50);

  // 6. Export CSV and JSON
  const csvRes = await worker.fetch(
    new Request("https://example.workers.dev/api/export?format=csv"),
    env
  );
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.match(csvText, /Thermodynamics Ch 3/);

  // 7. Set PIN lock, lock session, verify 401, unlock with PIN
  const setPinRes = await worker.fetch(
    new Request("https://example.workers.dev/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newPin: "4321", dailyGoalMinutes: 180 }),
    }),
    env
  );
  assert.equal(setPinRes.status, 200);

  const lockedBootRes = await worker.fetch(
    new Request("https://example.workers.dev/api/bootstrap"),
    env
  );
  const lockedBootJson = await lockedBootRes.json();
  assert.equal(lockedBootJson.locked, true);
  assert.equal(lockedBootJson.sessions, undefined);

  const unauthSave = await worker.fetch(
    new Request("https://example.workers.dev/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskName: "Unauthorized", durationMs: 60000 }),
    }),
    env
  );
  assert.equal(unauthSave.status, 401);

  const badUnlock = await worker.fetch(
    new Request("https://example.workers.dev/api/auth/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: "0000" }),
    }),
    env
  );
  assert.equal(badUnlock.status, 401);

  const goodUnlock = await worker.fetch(
    new Request("https://example.workers.dev/api/auth/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: "4321" }),
    }),
    env
  );
  assert.equal(goodUnlock.status, 200);
  const setCookie = goodUnlock.headers.get("set-cookie");
  assert.ok(setCookie && setCookie.includes("sc_session="));
  const cookiePair = setCookie.split(";")[0];

  // 8. Delete session while authenticated
  const delRes = await worker.fetch(
    new Request(`https://example.workers.dev/api/sessions/${createdId}?month=2026-12`, {
      method: "DELETE",
      headers: { Cookie: cookiePair },
    }),
    env
  );
  assert.equal(delRes.status, 200);
  const delJson = await delRes.json();
  assert.equal(delJson.deleted, true);
  assert.equal(delJson.sessions.length, 0);
});

test("insights Focus Lab: computes integrity, energy matrix, distractions, experiments, and weekly/monthly reports", () => {
  const settings = {
    dailyGoalMinutes: 120,
    weeklyGoalMinutes: 600,
    targetSessionMinutes: 45,
  };
  const sessions = [
    {
      id: "lab-1",
      taskName: "Algorithms DP",
      category: "Coding",
      durationMs: 50 * 60000,
      localDate: "2026-11-24",
      localHour: 9,
      endedAt: "2026-11-24T09:50:00Z",
      focusRating: "deep",
      distractionCount: 0,
      distractionEvents: [],
      energyStart: 5,
      energyEnd: 4,
      cognitiveLoad: "heavy",
      mood: "sharp",
    },
    {
      id: "lab-2",
      taskName: "Algorithms DP",
      category: "Coding",
      durationMs: 55 * 60000,
      localDate: "2026-12-08",
      localHour: 10,
      endedAt: "2026-12-08T10:55:00Z",
      focusRating: "deep",
      distractionCount: 0,
      distractionEvents: [],
      energyStart: 4,
      energyEnd: 4,
      cognitiveLoad: "heavy",
      mood: "calm",
    },
    {
      id: "lab-3",
      taskName: "Reading Notes",
      category: "Reading",
      durationMs: 80 * 60000,
      localDate: "2026-12-09",
      localHour: 22,
      endedAt: "2026-12-09T23:20:00Z",
      focusRating: "distracted",
      distractionCount: 4,
      distractionEvents: [
        { id: "d1", atMs: 600000, tag: "phone" },
        { id: "d2", atMs: 1200000, tag: "tab" },
        { id: "d3", atMs: 2400000, tag: "mind" },
        { id: "d4", atMs: 3600000, tag: "noise" },
      ],
      energyStart: 2,
      energyEnd: 1,
      cognitiveLoad: "medium",
      mood: "tired",
    },
    {
      id: "lab-4",
      taskName: "Reading Notes",
      category: "Reading",
      durationMs: 30 * 60000,
      localDate: "2026-12-10",
      localHour: 21,
      endedAt: "2026-12-10T21:30:00Z",
      focusRating: "steady",
      distractionCount: 2,
      distractionEvents: [
        { id: "d5", atMs: 500000, tag: "phone" },
        { id: "d6", atMs: 900000, tag: "fatigue" },
      ],
      energyStart: 2,
      energyEnd: 2,
      cognitiveLoad: "light",
      mood: "tired",
    },
  ];

  const ins = computeInsights(sessions, settings, "2026-12-10");
  assert.equal(ins.summary.totalDistractions, 6);
  assert.ok(ins.summary.focusIntegrityScore > 0 && ins.summary.focusIntegrityScore <= 100);
  assert.ok(ins.summary.meanTimeBetweenDistractionsMin > 0);
  assert.equal(ins.summary.avgEnergyStart, 3.3);
  assert.equal(ins.summary.avgEnergyEnd, 2.8);
  assert.equal(ins.summary.avgEnergyDelta, -0.5);

  assert.equal(ins.lab.distractionBreakdown.internalCount, 5);
  assert.equal(ins.lab.distractionBreakdown.externalCount, 1);
  assert.equal(ins.lab.distractionBreakdown.tags[0].tag, "phone");
  assert.equal(ins.lab.distractionBreakdown.tags[0].count, 2);

  const highEnergyRow = ins.lab.energyMatrix.find((r) => r.bucket === "high");
  const lowEnergyRow = ins.lab.energyMatrix.find((r) => r.bucket === "low");
  assert.equal(highEnergyRow.sessions, 2);
  assert.equal(highEnergyRow.deepRate, 100);
  assert.equal(lowEnergyRow.sessions, 2);
  assert.equal(lowEnergyRow.deepRate, 0);

  const energyExp = ins.lab.experiments.find((e) => e.id === "energy-gate");
  assert.equal(energyExp.status, "validated");

  assert.ok(ins.lab.researchStudies.length >= 5);
  assert.ok(ins.reports.weekly.length >= 2);
  assert.ok(ins.reports.monthly.length >= 2);
  assert.equal(ins.reports.monthly[0].id, "2026-12");
  assert.equal(ins.reports.monthly[1].id, "2026-11");
  assert.ok(ins.reports.monthly[0].diagnosis.length > 20);
});

test("worker API: persists distraction events, energy bar, mood, and cognitive load to R2 and CSV", async () => {
  const env = createEnv();

  const saveRes = await worker.fetch(
    new Request("https://example.workers.dev/api/sessions?localDate=2026-12-10", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskName: "Linear Algebra Eigenvalues",
        category: "Study",
        durationMs: 45 * 60000,
        distractionCount: 2,
        distractionEvents: [
          { id: "e1", atMs: 600000, tag: "phone" },
          { id: "e2", atMs: 1500000, tag: "mind" },
        ],
        energyStart: 4,
        energyEnd: 3,
        mood: "sharp",
        cognitiveLoad: "heavy",
        focusRating: "steady",
        localDate: "2026-12-10",
        localHour: 11,
      }),
    }),
    env
  );
  assert.equal(saveRes.status, 201);
  const saveJson = await saveRes.json();
  assert.equal(saveJson.session.distractionCount, 2);
  assert.equal(saveJson.session.energyStart, 4);
  assert.equal(saveJson.session.energyEnd, 3);
  assert.equal(saveJson.session.mood, "sharp");
  assert.equal(saveJson.session.cognitiveLoad, "heavy");
  assert.equal(saveJson.insights.summary.totalDistractions, 2);

  const csvRes = await worker.fetch(new Request("https://example.workers.dev/api/export?format=csv"), env);
  const csv = await csvRes.text();
  assert.match(csv, /distractionCount,distractionTags,energyStart,energyEnd,mood,cognitiveLoad/);
  assert.match(csv, /2,phone;mind,4,3,sharp,heavy/);

  // Verify research studies and Focus Lab experiments include real study URLs
  for (const st of saveJson.insights.lab.researchStudies) {
    assert.ok(typeof st.url === "string" && st.url.startsWith("https://"), `Missing URL for ${st.id}`);
  }
  for (const exp of saveJson.insights.lab.experiments) {
    assert.ok(typeof exp.studyUrl === "string" && exp.studyUrl.startsWith("https://"), `Missing studyUrl for ${exp.id}`);
  }

  // Re-posting the exact same session ID must deduplicate instead of double-counting Today
  const dupRes = await worker.fetch(
    new Request("https://example.workers.dev/api/sessions?localDate=2026-12-10", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: saveJson.session.id,
        taskName: "Linear Algebra Eigenvalues",
        category: "Study",
        durationMs: 45 * 60000,
        localDate: "2026-12-10",
        localHour: 11,
      }),
    }),
    env
  );
  assert.equal(dupRes.status, 201);
  const dupJson = await dupRes.json();
  assert.equal(dupJson.sessions.length, 1);
  assert.equal(dupJson.insights.summary.todayMinutes, 45);
});

test("RPG companion, quests, skills, shop, dawn cron, study rewards, and asset MIME headers", async () => {
  const env = createEnv();
  env.ASSETS = {
    async fetch(req) {
      const p = new URL(req.url).pathname;
      if (p === "/assets/violet-mage.webp") {
        return new Response(new Uint8Array([82, 73, 70, 70]), {
          status: 200,
          headers: { "Content-Type": "application/octet-stream" },
        });
      }
      if (p === "/assets/violet-mage-LICENSE.md") {
        return new Response("# License", {
          status: 200,
          headers: { "Content-Type": "application/octet-stream" },
        });
      }
      return new Response("Not found", { status: 404 });
    },
  };

  // 1. Asset MIME fixups (.webp & .md)
  const webpRes = await worker.fetch(new Request("https://example.workers.dev/assets/violet-mage.webp"), env);
  assert.equal(webpRes.headers.get("Content-Type"), "image/webp");
  const mdRes = await worker.fetch(new Request("https://example.workers.dev/assets/violet-mage-LICENSE.md"), env);
  assert.equal(mdRes.headers.get("Content-Type"), "text/markdown; charset=utf-8");

  // 2. Bootstrap initializes default Scholar RPG hero & quests when explicitly requested
  const bootRes = await worker.fetch(new Request("https://example.workers.dev/api/bootstrap?includeRpg=1&localDate=2026-12-12"), env);
  assert.equal(bootRes.status, 200);
  const bootJson = await bootRes.json();
  assert.equal(bootJson.rpg.hero.name, "Violet Mage");
  assert.equal(bootJson.rpg.hero.title, "Apprentice Scholar");
  assert.ok(bootJson.rpg.tasks.habits.length >= 3);
  assert.ok(bootJson.rpg.tasks.dailies.length >= 3);
  assert.ok(bootJson.rpg.tasks.todos.length >= 2);
  assert.ok(bootJson.rpg.tasks.rewards.length >= 3);

  // 3. Create habit, score +, score -
  const createRes = await worker.fetch(
    new Request("https://example.workers.dev/api/rpg/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "habit",
        title: "Solve 5 Proofs",
        tags: "math, recall",
        difficulty: "hard",
        localDate: "2026-12-12",
      }),
    }),
    env
  );
  assert.equal(createRes.status, 201);
  const habitId = (await createRes.json()).task.id;

  const scoreUp = await worker.fetch(
    new Request(`https://example.workers.dev/api/rpg/tasks/habit/${habitId}/score`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ direction: "up", localDate: "2026-12-12" }),
    }),
    env
  );
  assert.equal(scoreUp.status, 200);
  const upJson = await scoreUp.json();
  assert.ok(upJson.outcome.xpGained > 0);
  assert.ok(upJson.outcome.goldGained > 0);

  const scoreDown = await worker.fetch(
    new Request(`https://example.workers.dev/api/rpg/tasks/habit/${habitId}/score`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ direction: "down", localDate: "2026-12-12" }),
    }),
    env
  );
  assert.equal(scoreDown.status, 200);
  assert.ok((await scoreDown.json()).outcome.damage > 0);

  // 4. Toggle Daily & To-Do + checklist patch
  const dailyId = bootJson.rpg.tasks.dailies[0].id;
  const dailyRes = await worker.fetch(
    new Request(`https://example.workers.dev/api/rpg/tasks/daily/${dailyId}/score`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ localDate: "2026-12-12" }),
    }),
    env
  );
  assert.equal(dailyRes.status, 200);
  const dailyJson = await dailyRes.json();
  assert.equal(dailyJson.outcome.completed, true);
  assert.equal(dailyJson.outcome.task.streak, 1);

  const todoId = bootJson.rpg.tasks.todos[0].id;
  const todoRes = await worker.fetch(
    new Request(`https://example.workers.dev/api/rpg/tasks/todo/${todoId}/score`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ localDate: "2026-12-12" }),
    }),
    env
  );
  assert.equal(todoRes.status, 200);
  assert.equal((await todoRes.json()).outcome.completed, true);

  // 5. Study session grants RPG rewards idempotently (even if retried with same id)
  const studyRes = await worker.fetch(
    new Request("https://example.workers.dev/api/sessions?localDate=2026-12-12", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: "rpg-study-1",
        taskName: "Algorithms & Graph Theory",
        category: "Deep Work",
        durationMs: 50 * 60000,
        focusRating: "deep",
        cognitiveLoad: "heavy",
        distractionCount: 0,
        localDate: "2026-12-12",
        localHour: 10,
      }),
    }),
    env
  );
  assert.equal(studyRes.status, 201);
  const studyJson = await studyRes.json();
  assert.ok(studyJson.rpgEvent.xpGained >= 50);
  assert.ok(studyJson.rpgEvent.goldGained >= 20);
  assert.ok(studyJson.rpgEvent.mpGained >= 15);
  const levelAfterStudy = studyJson.rpg.hero.level;
  assert.ok(levelAfterStudy >= 2);
  assert.ok(studyJson.rpg.hero.unallocatedStatPoints >= 1);

  // Retry exact same session id -> no double RPG reward
  const retryStudy = await worker.fetch(
    new Request("https://example.workers.dev/api/sessions?localDate=2026-12-12", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: "rpg-study-1",
        taskName: "Algorithms & Graph Theory",
        category: "Deep Work",
        durationMs: 50 * 60000,
        localDate: "2026-12-12",
        localHour: 10,
      }),
    }),
    env
  );
  const retryJson = await retryStudy.json();
  assert.equal(retryJson.rpgEvent.alreadyRewarded, true);
  assert.equal(retryJson.rpgEvent.xpGained, 0);

  // 6. Allocate stat point, cast skill, buy gear, and dawn settlement
  const allocRes = await worker.fetch(
    new Request("https://example.workers.dev/api/rpg/hero/allocate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stat: "int", localDate: "2026-12-12" }),
    }),
    env
  );
  assert.equal(allocRes.status, 200);
  assert.ok((await allocRes.json()).rpg.hero.stats.int >= 5);

  const skillRes = await worker.fetch(
    new Request("https://example.workers.dev/api/rpg/hero/skill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ skillId: "spark_surge", localDate: "2026-12-12" }),
    }),
    env
  );
  assert.equal(skillRes.status, 200);
  assert.ok((await skillRes.json()).outcome.xpGained > 0);

  const shopRes = await worker.fetch(
    new Request("https://example.workers.dev/api/rpg/shop/buy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: "wand_amethyst", localDate: "2026-12-12" }),
    }),
    env
  );
  assert.equal(shopRes.status, 200);
  const shopJson = await shopRes.json();
  assert.equal(shopJson.rpg.hero.equipped.weapon, "wand_amethyst");

  // Insufficient gold returns HTTP 400
  const priceyRes = await worker.fetch(
    new Request("https://example.workers.dev/api/rpg/shop/buy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: "blade_thesis", localDate: "2026-12-12" }),
    }),
    env
  );
  assert.equal(priceyRes.status, 400);

  // Dawn Cron resets dailies and uses Shield on missed dailies
  const cronRes = await worker.fetch(
    new Request("https://example.workers.dev/api/rpg/cron", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force: true, localDate: "2026-12-13" }),
    }),
    env
  );
  assert.equal(cronRes.status, 200);
  const cronJson = await cronRes.json();
  assert.equal(cronJson.cronReport.ran, true);
  assert.ok(cronJson.rpg.tasks.dailies.every((d) => d.completed === false));
});

test("level-up: anti-procrastination fields, phantom pause fix, data quality, normalization, and playbook", async () => {
  const env = createEnv();

  // Default bootstrap does NOT pollute R2 with rpg.json
  const cleanBoot = await worker.fetch(
    new Request("https://example.workers.dev/api/bootstrap?localDate=2026-12-19"),
    env
  );
  assert.equal(cleanBoot.status, 200);
  const cleanJson = await cleanBoot.json();
  assert.equal(cleanJson.rpg, undefined);
  assert.equal(env.DATA.objects.has("workspace/rpg.json"), false);
  assert.equal(cleanJson.settings.floorMinutes, 25);
  assert.equal(cleanJson.settings.clockStyle, "ring");

  // Update new settings (floor, anchor, clockStyle, ambientSound)
  const setRes = await worker.fetch(
    new Request("https://example.workers.dev/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dailyGoalMinutes: 240,
        floorMinutes: 25,
        dailyAnchorTime: "10:30",
        dailyAnchorTask: "MLP OPPE 2 Practice",
        clockStyle: "lcd",
        ambientSound: "brown",
      }),
    }),
    env
  );
  assert.equal(setRes.status, 200);
  const setJson = await setRes.json();
  assert.equal(setJson.settings.dailyAnchorTime, "10:30");
  assert.equal(setJson.settings.dailyAnchorTask, "MLP OPPE 2 Practice");
  assert.equal(setJson.settings.clockStyle, "lcd");
  assert.equal(setJson.settings.ambientSound, "brown");

  // Log sessions exhibiting real user patterns:
  // - phantom pauseCount=1 pausedMs=0
  // - fragmented casing ("JAVA OPPE 2" vs "Java OPPE 2.")
  // - stuck tag, soloMode, targetStatus, nextStep
  // - late-night passive distraction cluster
  const payloads = [
    { id: "p1", taskName: "JAVA OPPE 2", category: "Problem Solving", durationMs: 35 * 60000, pauseCount: 1, pausedMs: 0, targetMinutes: 25, focusRating: "deep", soloMode: "solo", targetStatus: "completed", cognitiveLoad: "medium", mood: "sharp", localDate: "2026-12-15", localHour: 11 },
    { id: "p2", taskName: "Java OPPE 2.", category: "Problem Solving", durationMs: 40 * 60000, pauseCount: 1, pausedMs: 0, targetMinutes: 25, focusRating: "deep", soloMode: "solo", targetStatus: "completed", cognitiveLoad: "medium", mood: "calm", nextStep: "Solve graph edge cases solo", localDate: "2026-12-16", localHour: 11 },
    { id: "p3", taskName: "TDS Q2", category: "Deep Work", durationMs: 90 * 60000, pauseCount: 2, pausedMs: 180 * 60000, targetMinutes: 25, focusRating: "steady", soloMode: "assisted", targetStatus: "partial", cognitiveLoad: "heavy", mood: "restless", note: "It was too hard", distractionCount: 1, distractionEvents: [{ id: "st1", atMs: 1200000, tag: "stuck" }], localDate: "2026-12-17", localHour: 14 },
    { id: "p4", taskName: "MLP Lecture", category: "Study", durationMs: 60 * 60000, pauseCount: 1, pausedMs: 0, targetMinutes: 0, focusRating: "distracted", soloMode: "passive", cognitiveLoad: "light", mood: "tired", distractionCount: 4, distractionEvents: [{ id: "m1", atMs: 300000, tag: "mind" }, { id: "m2", atMs: 900000, tag: "mind" }, { id: "m3", atMs: 1800000, tag: "mind" }, { id: "m4", atMs: 2500000, tag: "mind" }], localDate: "2026-12-18", localHour: 21 },
    { id: "p5", taskName: "MLP OPPE 2 Practice", category: "Problem Solving", durationMs: 30 * 60000, pauseCount: 0, pausedMs: 0, targetMinutes: 25, focusRating: "deep", soloMode: "solo", targetStatus: "completed", cognitiveLoad: "medium", mood: "low_drive", nextStep: "Try 3 P1 problems without AI", localDate: "2026-12-19", localHour: 12 },
  ];

  let lastJson = null;
  for (const p of payloads) {
    const r = await worker.fetch(
      new Request("https://example.workers.dev/api/sessions?localDate=2026-12-19", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p),
      }),
      env
    );
    assert.equal(r.status, 201);
    lastJson = await r.json();
  }

  const ins = lastJson.insights;
  assert.equal(lastJson.session.nextStep, "Try 3 P1 problems without AI");
  assert.equal(ins.recommendation.lastNextStep.nextStep, "Try 3 P1 problems without AI");
  assert.equal(ins.summary.showUpDays, 5);
  assert.equal(ins.summary.showUpRate, 100);
  assert.equal(ins.summary.floorMetToday, true);
  assert.equal(ins.summary.floorStreak, 5);
  assert.equal(ins.summary.realBreaksTotal, 2); // Only the real 180m pause counted, phantom 1-breaks filtered!
  assert.equal(ins.dataQuality.phantomPauseCount, 3);
  assert.equal(ins.dataQuality.zombiePausedSessions.length, 1);
  assert.equal(ins.summary.goalTooHigh, true);
  assert.equal(ins.recommendation.dangerWindowLabel, "8 PM – 12 AM");
  assert.equal(ins.summary.soloSharePercent, 60); // 3 of 5 solo

  // Normalized task grouping merged "JAVA OPPE 2" and "Java OPPE 2."
  const javaTask = ins.taskStats.find((t) => t.key === "java oppe 2");
  assert.ok(javaTask);
  assert.equal(javaTask.count, 2);
  assert.equal(javaTask.variantCount, 2);

  // Protocols & Mentors have valid HTTPS URLs
  assert.ok(ins.lab.protocols.length >= 6);
  assert.ok(ins.lab.mentors.length >= 6);
  for (const m of ins.lab.mentors) {
    assert.ok(m.url.startsWith("https://"), `Bad mentor URL: ${m.url}`);
  }
  for (const pr of ins.lab.protocols) {
    assert.ok(pr.url.startsWith("https://"), `Bad protocol URL: ${pr.url}`);
  }

  // CSV includes new appended columns
  const csvRes = await worker.fetch(new Request("https://example.workers.dev/api/export?format=csv"), env);
  const csvText = await csvRes.text();
  assert.match(csvText, /soloMode,targetStatus,nextStep/);
  assert.match(csvText, /Try 3 P1 problems without AI/);

  // Ensure workspace/rpg.json was NEVER created during normal Study Clock usage
  assert.equal(env.DATA.objects.has("workspace/rpg.json"), false);
});
