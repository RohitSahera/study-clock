import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { LocalFileBucket } from "../desktop/local-bucket.js";
import { createDesktopServer } from "../desktop/server.js";
import { createStudyClockMcp } from "../mcp/server.js";

function makeTempDir(prefix = "study-clock-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("LocalFileBucket: atomic put/get/head/list/delete and ETag onlyIf", async () => {
  const dir = makeTempDir();
  try {
    const bucket = new LocalFileBucket(dir);

    assert.equal(await bucket.head("workspace/settings.json"), null);
    assert.equal(await bucket.get("workspace/settings.json"), null);

    // Put with etagDoesNotMatch "*" succeeds once
    const first = await bucket.put("workspace/settings.json", JSON.stringify({ theme: "dark" }), {
      httpMetadata: { contentType: "application/json" },
      onlyIf: { etagDoesNotMatch: "*" },
    });
    assert.ok(first && first.etag);

    // Second create-only put must return null
    const dup = await bucket.put("workspace/settings.json", JSON.stringify({ theme: "light" }), {
      onlyIf: { etagDoesNotMatch: "*" },
    });
    assert.equal(dup, null);

    // Conditional update with wrong ETag fails; matching ETag succeeds
    const wrong = await bucket.put("workspace/settings.json", JSON.stringify({ theme: "light" }), {
      onlyIf: { etagMatches: "wrong-etag" },
    });
    assert.equal(wrong, null);

    const updated = await bucket.put("workspace/settings.json", JSON.stringify({ theme: "light" }), {
      onlyIf: { etagMatches: first.etag },
    });
    assert.ok(updated && updated.etag !== first.etag);

    const readBack = await bucket.get("workspace/settings.json");
    assert.deepEqual(await readBack.json(), { theme: "light" });

    // List filters by prefix and excludes .meta.json / .tmp
    await bucket.put("sessions/2026-12.json", JSON.stringify({ sessions: [] }));
    const listed = await bucket.list({ prefix: "sessions/" });
    assert.equal(listed.objects.length, 1);
    assert.equal(listed.objects[0].key, "sessions/2026-12.json");

    // Unsafe path traversal rejected
    await assert.rejects(() => bucket.get("../outside.json"), /Unsafe storage key/);

    await bucket.delete("workspace/settings.json");
    assert.equal(await bucket.head("workspace/settings.json"), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("desktop server: serves /_desktop/health, /api/bootstrap, and static assets locally", async () => {
  const dir = makeTempDir();
  const { server } = createDesktopServer({ dataDir: dir });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/_desktop/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.mode, "desktop-local");

    const bootRes = await fetch(`${baseUrl}/api/bootstrap?localDate=2026-12-28`);
    assert.equal(bootRes.status, 200);
    const boot = await bootRes.json();
    assert.equal(boot.locked, false);
    assert.ok(boot.settings);
    assert.ok(boot.active);
    assert.ok(boot.insights);

    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get("content-type") || "", /text\/html/);
    const html = await htmlRes.text();
    assert.match(html, /Study Clock/i);
    assert.match(html, /#sync-badge\s*\{\s*display:\s*none\s*!important;\s*\}/);
    assert.match(html, /stored locally on this computer/);
    assert.doesNotMatch(html, /Cloudflare R2 bucket/);

    const jsRes = await fetch(`${baseUrl}/js/app.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get("content-type") || "", /javascript/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("MCP server: initialize, tools/list, and full study session lifecycle", async () => {
  const dir = makeTempDir();
  try {
    const mcp = createStudyClockMcp({ dataDir: dir });

    // Initialize handshake
    const init = await mcp.handleRpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
    assert.equal(init.result.serverInfo.name, "study-clock-mcp");

    // tools/list returns all expected tools
    const list = await mcp.handleRpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const names = list.result.tools.map((t) => t.name);
    assert.ok(names.includes("get_study_status"));
    assert.ok(names.includes("get_today_focus"));
    assert.ok(names.includes("get_study_insights"));
    assert.ok(names.includes("start_study_session"));
    assert.ok(names.includes("finish_study_session"));

    // Start a session
    const startRes = await mcp.handleRpc({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "start_study_session", arguments: { taskName: "Linear Algebra Proofs", category: "Study", targetMinutes: 30, energyStart: 4 } },
    });
    const started = JSON.parse(startRes.result.content[0].text);
    assert.equal(started.started, true);
    assert.equal(started.active.taskName, "Linear Algebra Proofs");

    // Log a distraction
    const dist = await mcp.callTool("log_distraction", { tag: "phone", note: "Notification check" });
    assert.equal(dist.logged, true);
    assert.equal(dist.distractionCount, 1);

    // Pause and resume
    const paused = await mcp.callTool("pause_study_session");
    assert.equal(paused.paused, true);
    const resumed = await mcp.callTool("resume_study_session");
    assert.equal(resumed.resumed, true);

    // Backdate startedAtMs by 25 minutes so finish persists a realistic completed session
    const bucket = new LocalFileBucket(dir);
    const active = await (await bucket.get("workspace/active.json")).json();
    active.startedAtMs = Date.now() - 25 * 60 * 1000;
    await bucket.put("workspace/active.json", JSON.stringify(active));

    const finished = await mcp.callTool("finish_study_session", { focusRating: 5, energyEnd: 4, notes: "Clean proofs." });
    assert.equal(finished.saved, true);
    assert.equal(finished.session.distractionCount, 1);

    const today = await mcp.callTool("get_today_focus");
    assert.equal(today.completedSessions, 1);
    assert.ok(today.completedMinutes >= 24.9);

    const insights = await mcp.callTool("get_study_insights");
    assert.equal(insights.sessionCount, 1);
    assert.ok(insights.insights);

    const rpg = await mcp.callTool("get_rpg_status");
    assert.ok(rpg.rpg && rpg.rpg.hero);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
