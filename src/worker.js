import {
  SESSION_COOKIE_NAME,
  buildSessionCookie,
  clearSessionCookie,
  createSessionToken,
  hashPin,
  parseCookie,
  verifyPin,
  verifySessionToken,
} from "./auth.js";
import { computeInsights } from "./insights.js";
import {
  allocateStatPoint,
  buildPublicRpgSnapshot,
  buyCustomReward,
  buyShopItem,
  castMageSkill,
  createRpgTask,
  deleteRpgTask,
  equipGearItem,
  grantStudySessionRewards,
  runDawnSettlement,
  scoreHabit,
  toggleDaily,
  toggleTodo,
  updateRpgTask,
} from "./rpg.js";
import {
  addSession,
  createDefaultActiveState,
  deleteSession,
  getActiveState,
  getOrCreateSessionSecret,
  getRpgState,
  getSettings,
  hasRpgState,
  importSessionsBulk,
  listAllSessions,
  saveActiveState,
  saveSettings,
  toPublicSettings,
  updateRpgState,
  updateSession,
} from "./storage.js";

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

async function readJsonBody(request, maxBytes = 1024 * 1024) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > maxBytes) {
    throw new Error("Request body too large");
  }
  const text = await request.text();
  if (text.length > maxBytes) {
    throw new Error("Request body too large");
  }
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON payload");
  }
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function sessionsToCsv(sessions) {
  const headers = [
    "id",
    "localDate",
    "taskName",
    "category",
    "durationMinutes",
    "durationMs",
    "pausedMs",
    "pauseCount",
    "distractionCount",
    "distractionTags",
    "energyStart",
    "energyEnd",
    "mood",
    "cognitiveLoad",
    "targetMinutes",
    "focusRating",
    "lapsCount",
    "startedAt",
    "endedAt",
    "note",
    "soloMode",
    "targetStatus",
    "nextStep",
  ];
  const rows = [headers.join(",")];
  for (const s of sessions) {
    const tags = Array.isArray(s.distractionEvents)
      ? s.distractionEvents.map((e) => e.tag).filter(Boolean).join(";")
      : "";
    rows.push(
      [
        s.id,
        s.localDate,
        s.taskName,
        s.category,
        (Number(s.durationMs || 0) / 60000).toFixed(2),
        s.durationMs,
        s.pausedMs || 0,
        s.pauseCount || 0,
        s.distractionCount || 0,
        tags,
        s.energyStart ?? "",
        s.energyEnd ?? "",
        s.mood || "",
        s.cognitiveLoad || "",
        s.targetMinutes || 0,
        s.focusRating || "",
        Array.isArray(s.laps) ? s.laps.length : 0,
        s.startedAt,
        s.endedAt,
        s.note || "",
        s.soloMode || "",
        s.targetStatus || "",
        s.nextStep || "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return rows.join("\r\n");
}

async function isAuthorized(request, env, settings) {
  if (!settings.pinHash) return true;
  const token = parseCookie(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  if (!token) return false;
  const secret = await getOrCreateSessionSecret(env.DATA, env.SESSION_SECRET);
  return verifySessionToken(token, secret, String(settings.pinVersion || 1));
}

function getLocalDateParam(url, fallbackBodyDate = null) {
  const q = url.searchParams.get("localDate");
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
  if (fallbackBodyDate && /^\d{4}-\d{2}-\d{2}$/.test(fallbackBodyDate)) {
    return fallbackBodyDate;
  }
  return new Date().toISOString().slice(0, 10);
}

async function handleApi(request, env, url) {
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const isHttps = url.protocol === "https:";

  if (method === "GET" && path === "/api/health") {
    await env.DATA.head("workspace/settings.json");
    return jsonResponse({ ok: true, storage: "r2", timestamp: new Date().toISOString() });
  }

  const settings = await getSettings(env.DATA);

  if (method === "POST" && path === "/api/auth/unlock") {
    const body = await readJsonBody(request, 16 * 1024);
    const pin = String(body.pin || "");
    if (!settings.pinHash) return jsonResponse({ unlocked: true });
    const valid = await verifyPin(pin, settings.pinHash);
    if (!valid) return jsonResponse({ error: "Incorrect workspace PIN" }, 401);
    const secret = await getOrCreateSessionSecret(env.DATA, env.SESSION_SECRET);
    const token = await createSessionToken(secret, String(settings.pinVersion || 1));
    return jsonResponse(
      { unlocked: true },
      200,
      { "Set-Cookie": buildSessionCookie(token, isHttps) }
    );
  }

  if (method === "POST" && path === "/api/auth/lock") {
    return jsonResponse(
      { locked: Boolean(settings.pinHash) },
      200,
      { "Set-Cookie": clearSessionCookie(isHttps) }
    );
  }

  const authorized = await isAuthorized(request, env, settings);

  if (method === "GET" && path === "/api/bootstrap") {
    if (!authorized) {
      return jsonResponse({
        locked: true,
        workspaceName: settings.workspaceName,
        theme: settings.theme,
      });
    }
    const localDate = getLocalDateParam(url);
    const [active, sessions, rpgExists] = await Promise.all([
      getActiveState(env.DATA),
      listAllSessions(env.DATA, 24),
      hasRpgState(env.DATA),
    ]);
    const insights = computeInsights(sessions, settings, localDate);
    let rpgSnapshot = null;
    if (rpgExists || url.searchParams.get("includeRpg") === "1") {
      const { rpg } = await updateRpgState(env.DATA, localDate, (doc) => runDawnSettlement(doc, localDate));
      rpgSnapshot = buildPublicRpgSnapshot(rpg, localDate);
    }
    return jsonResponse({
      locked: false,
      settings: toPublicSettings(settings),
      active,
      sessions,
      insights,
      ...(rpgSnapshot ? { rpg: rpgSnapshot } : {}),
    });
  }

  if (!authorized) {
    return jsonResponse({ error: "Workspace is locked" }, 401);
  }

  if (method === "PUT" && path === "/api/settings") {
    const body = await readJsonBody(request, 32 * 1024);
    const localDate = getLocalDateParam(url, body.localDate);
    let extraHeaders = {};

    const updated = await saveSettings(env.DATA, async (cur) => {
      if (typeof body.workspaceName === "string" && body.workspaceName.trim()) {
        cur.workspaceName = body.workspaceName.trim().slice(0, 80);
      }
      if (body.dailyGoalMinutes !== undefined) {
        cur.dailyGoalMinutes = Math.max(15, Math.min(960, Math.round(Number(body.dailyGoalMinutes) || 240)));
      }
      if (body.weeklyGoalMinutes !== undefined) {
        cur.weeklyGoalMinutes = Math.max(30, Math.min(6720, Math.round(Number(body.weeklyGoalMinutes) || 1440)));
      }
      if (body.floorMinutes !== undefined) {
        cur.floorMinutes = Math.max(5, Math.min(240, Math.round(Number(body.floorMinutes) || 25)));
      }
      if (body.targetSessionMinutes !== undefined) {
        cur.targetSessionMinutes = Math.max(5, Math.min(240, Math.round(Number(body.targetSessionMinutes) || 25)));
      }
      if (typeof body.dailyAnchorTime === "string") {
        const t = body.dailyAnchorTime.trim();
        cur.dailyAnchorTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(t) || t === "" ? t : cur.dailyAnchorTime;
      }
      if (typeof body.dailyAnchorTask === "string") {
        cur.dailyAnchorTask = body.dailyAnchorTask.trim().slice(0, 120);
      }
      if (body.clockStyle === "ring" || body.clockStyle === "lcd") {
        cur.clockStyle = body.clockStyle;
      }
      if (["off", "brown", "rain"].includes(body.ambientSound)) {
        cur.ambientSound = body.ambientSound;
      }
      if (Array.isArray(body.categories)) {
        const cleaned = Array.from(
          new Set(body.categories.map((c) => String(c || "").trim().slice(0, 48)).filter(Boolean))
        ).slice(0, 20);
        if (cleaned.length > 0) cur.categories = cleaned;
      }
      if (typeof body.showCentiseconds === "boolean") cur.showCentiseconds = body.showCentiseconds;
      if (typeof body.soundEnabled === "boolean") cur.soundEnabled = body.soundEnabled;
      if (body.theme === "light" || body.theme === "dark") cur.theme = body.theme;
      if (typeof body.newPin === "string") {
        const trimmed = body.newPin.trim();
        if (trimmed === "") {
          cur.pinHash = null;
          cur.pinVersion = (cur.pinVersion || 1) + 1;
        } else if (trimmed.length >= 4 && trimmed.length <= 32) {
          cur.pinHash = await hashPin(trimmed);
          cur.pinVersion = (cur.pinVersion || 1) + 1;
        } else {
          throw new Error("PIN must be between 4 and 32 characters");
        }
      }
      return cur;
    });

    if (typeof body.newPin === "string" && updated.pinHash) {
      const secret = await getOrCreateSessionSecret(env.DATA, env.SESSION_SECRET);
      const token = await createSessionToken(secret, String(updated.pinVersion));
      extraHeaders = { "Set-Cookie": buildSessionCookie(token, isHttps) };
    }

    const sessions = await listAllSessions(env.DATA, 24);
    const insights = computeInsights(sessions, updated, localDate);
    return jsonResponse({ settings: toPublicSettings(updated), insights }, 200, extraHeaders);
  }

  if (method === "PUT" && path === "/api/active") {
    const body = await readJsonBody(request, 64 * 1024);
    const saved = await saveActiveState(env.DATA, body);
    return jsonResponse({ active: saved });
  }

  if (method === "POST" && path === "/api/sessions") {
    const body = await readJsonBody(request, 128 * 1024);
    if (!body || Number(body.durationMs) < 1000) {
      return jsonResponse({ error: "Session duration must be at least 1 second" }, 400);
    }
    const session = await addSession(env.DATA, body);
    const shouldResetActive = body.resetActive !== false;
    const active = shouldResetActive
      ? await saveActiveState(env.DATA, { ...createDefaultActiveState(), category: session.category, targetMinutes: settings.targetSessionMinutes || 25 })
      : await getActiveState(env.DATA);

    const localDate = getLocalDateParam(url, session.localDate);
    const sessions = await listAllSessions(env.DATA, 24);
    const insights = computeInsights(sessions, settings, localDate);

    // Only update optional RPG state if the user has already initialized workspace/rpg.json
    let rpgExtra = {};
    if (await hasRpgState(env.DATA)) {
      const { rpg, result: rpgEvent } = await updateRpgState(env.DATA, localDate, (doc) =>
        grantStudySessionRewards(doc, session)
      );
      rpgExtra = { rpg: buildPublicRpgSnapshot(rpg, localDate), rpgEvent };
    }

    return jsonResponse({ session, active, sessions, insights, ...rpgExtra }, 201);
  }

  if (method === "PATCH" && path.startsWith("/api/sessions/")) {
    const id = decodeURIComponent(path.slice("/api/sessions/".length));
    if (!id) return jsonResponse({ error: "Missing session ID" }, 400);
    const body = await readJsonBody(request, 64 * 1024);
    const monthHint = url.searchParams.get("month") || body.month || null;
    const updated = await updateSession(env.DATA, id, monthHint, body);
    if (!updated) return jsonResponse({ error: "Session not found" }, 404);
    const localDate = getLocalDateParam(url, body.localDate);
    const sessions = await listAllSessions(env.DATA, 24);
    const insights = computeInsights(sessions, settings, localDate);
    return jsonResponse({ session: updated, sessions, insights });
  }

  if (method === "DELETE" && path.startsWith("/api/sessions/")) {
    const id = decodeURIComponent(path.slice("/api/sessions/".length));
    if (!id) return jsonResponse({ error: "Missing session ID" }, 400);
    const monthHint = url.searchParams.get("month") || null;
    const deleted = await deleteSession(env.DATA, id, monthHint);
    if (!deleted) return jsonResponse({ error: "Session not found" }, 404);
    const localDate = getLocalDateParam(url);
    const sessions = await listAllSessions(env.DATA, 24);
    const insights = computeInsights(sessions, settings, localDate);
    return jsonResponse({ deleted: true, sessions, insights });
  }

  if (method === "GET" && path === "/api/export") {
    const format = (url.searchParams.get("format") || "json").toLowerCase();
    const sessions = await listAllSessions(env.DATA, 120);
    const stamp = new Date().toISOString().slice(0, 10);

    if (format === "csv") {
      return new Response(sessionsToCsv(sessions), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="study-clock-${stamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return new Response(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          settings: toPublicSettings(settings),
          sessions,
        },
        null,
        2
      ),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="study-clock-backup-${stamp}.json"`,
          "Cache-Control": "no-store",
        },
      }
    );
  }

  if (method === "POST" && path === "/api/import") {
    const body = await readJsonBody(request, 4 * 1024 * 1024);
    const items = Array.isArray(body) ? body : body.sessions;
    if (!Array.isArray(items)) return jsonResponse({ error: "Expected sessions array" }, 400);
    const importedCount = await importSessionsBulk(env.DATA, items);
    const localDate = getLocalDateParam(url, body.localDate);
    const sessions = await listAllSessions(env.DATA, 24);
    const insights = computeInsights(sessions, settings, localDate);
    return jsonResponse({ importedCount, sessions, insights });
  }

  // Legacy optional RPG endpoints (lazy: never creates rpg.json unless explicitly called)
  if (method === "GET" && path === "/api/rpg") {
    const localDate = getLocalDateParam(url);
    let cronReport = null;
    const { rpg } = await updateRpgState(env.DATA, localDate, (doc) => {
      const report = runDawnSettlement(doc, localDate);
      if (report.ran) cronReport = report;
      return report;
    });
    return jsonResponse({ rpg: buildPublicRpgSnapshot(rpg, localDate), cronReport });
  }

  if (method === "POST" && path === "/api/rpg/tasks") {
    const body = await readJsonBody(request, 64 * 1024);
    const localDate = getLocalDateParam(url, body?.localDate);
    const { rpg, result: task } = await updateRpgState(env.DATA, localDate, (doc) =>
      createRpgTask(doc, body?.type, body)
    );
    return jsonResponse({ task, rpg: buildPublicRpgSnapshot(rpg, localDate) }, 201);
  }

  if (path.startsWith("/api/rpg/tasks/")) {
    const parts = path.slice("/api/rpg/tasks/".length).split("/");
    const type = decodeURIComponent(parts[0] || "");
    const id = decodeURIComponent(parts[1] || "");
    const action = parts[2] || "";
    if (!type || !id) return jsonResponse({ error: "Missing quest type or id" }, 400);

    if (method === "POST" && action === "score") {
      const body = await readJsonBody(request, 32 * 1024);
      const localDate = getLocalDateParam(url, body?.localDate);
      const { rpg, result: outcome } = await updateRpgState(env.DATA, localDate, (doc) => {
        if (type === "habit" || type === "habits") return scoreHabit(doc, id, body?.direction || "up");
        if (type === "daily" || type === "dailies") return toggleDaily(doc, id, localDate);
        if (type === "todo" || type === "todos") return toggleTodo(doc, id);
        if (type === "reward" || type === "rewards") return buyCustomReward(doc, id);
        throw new Error(`Invalid quest type: ${type}`);
      });
      return jsonResponse({ outcome, rpg: buildPublicRpgSnapshot(rpg, localDate) });
    }

    if (method === "PATCH" && !action) {
      const body = await readJsonBody(request, 64 * 1024);
      const localDate = getLocalDateParam(url, body?.localDate);
      const { rpg, result: task } = await updateRpgState(env.DATA, localDate, (doc) =>
        updateRpgTask(doc, type, id, body)
      );
      return jsonResponse({ task, rpg: buildPublicRpgSnapshot(rpg, localDate) });
    }

    if (method === "DELETE" && !action) {
      const localDate = getLocalDateParam(url);
      const { rpg, result: removed } = await updateRpgState(env.DATA, localDate, (doc) =>
        deleteRpgTask(doc, type, id)
      );
      return jsonResponse({ deleted: removed.id, rpg: buildPublicRpgSnapshot(rpg, localDate) });
    }
  }

  if (method === "POST" && path === "/api/rpg/shop/buy") {
    const body = await readJsonBody(request, 32 * 1024);
    const localDate = getLocalDateParam(url, body?.localDate);
    const { rpg, result: outcome } = await updateRpgState(env.DATA, localDate, (doc) =>
      buyShopItem(doc, body?.itemId)
    );
    return jsonResponse({ outcome, rpg: buildPublicRpgSnapshot(rpg, localDate) });
  }

  if (method === "POST" && path === "/api/rpg/hero/equip") {
    const body = await readJsonBody(request, 32 * 1024);
    const localDate = getLocalDateParam(url, body?.localDate);
    const { rpg, result: item } = await updateRpgState(env.DATA, localDate, (doc) =>
      equipGearItem(doc, body?.gearId)
    );
    return jsonResponse({ item, rpg: buildPublicRpgSnapshot(rpg, localDate) });
  }

  if (method === "POST" && path === "/api/rpg/hero/allocate") {
    const body = await readJsonBody(request, 32 * 1024);
    const localDate = getLocalDateParam(url, body?.localDate);
    const { rpg, result: allocated } = await updateRpgState(env.DATA, localDate, (doc) =>
      allocateStatPoint(doc, body?.stat)
    );
    return jsonResponse({ allocated, rpg: buildPublicRpgSnapshot(rpg, localDate) });
  }

  if (method === "POST" && path === "/api/rpg/hero/skill") {
    const body = await readJsonBody(request, 32 * 1024);
    const localDate = getLocalDateParam(url, body?.localDate);
    const { rpg, result: outcome } = await updateRpgState(env.DATA, localDate, (doc) =>
      castMageSkill(doc, body?.skillId)
    );
    return jsonResponse({ outcome, rpg: buildPublicRpgSnapshot(rpg, localDate) });
  }

  if (method === "PATCH" && path === "/api/rpg/hero") {
    const body = await readJsonBody(request, 32 * 1024);
    const localDate = getLocalDateParam(url, body?.localDate);
    const { rpg } = await updateRpgState(env.DATA, localDate, (doc) => {
      if (typeof body?.name === "string" && body.name.trim()) doc.hero.name = body.name.trim().slice(0, 40);
      if (typeof body?.title === "string" && body.title.trim()) doc.hero.title = body.title.trim().slice(0, 50);
      return doc.hero;
    });
    return jsonResponse({ rpg: buildPublicRpgSnapshot(rpg, localDate) });
  }

  if (method === "POST" && path === "/api/rpg/cron") {
    const body = await readJsonBody(request, 16 * 1024).catch(() => ({}));
    const localDate = getLocalDateParam(url, body?.localDate);
    const { rpg, result: cronReport } = await updateRpgState(env.DATA, localDate, (doc) =>
      runDawnSettlement(doc, localDate, { force: Boolean(body?.force) })
    );
    return jsonResponse({ cronReport, rpg: buildPublicRpgSnapshot(rpg, localDate) });
  }

  return jsonResponse({ error: "Not found" }, 404);
}

const MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".md": "text/markdown; charset=utf-8",
};

function ensureAssetMime(pathname, response) {
  if (!response) return response;
  const dotIdx = pathname.lastIndexOf(".");
  if (dotIdx === -1) return response;
  const ext = pathname.slice(dotIdx).toLowerCase();
  const expected = MIME_MAP[ext];
  if (!expected) return response;
  const current = response.headers.get("Content-Type") || "";
  if (current && !current.includes("octet-stream")) return response;
  const headers = new Headers(response.headers);
  headers.set("Content-Type", expected);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/")) {
        return await handleApi(request, env, url);
      }
      if (env.ASSETS) {
        const assetRes = await env.ASSETS.fetch(request);
        return ensureAssetMime(url.pathname, assetRes);
      }
      return new Response("Not found", { status: 404 });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(
        JSON.stringify({
          message: "worker_request_failed",
          method: request.method,
          path: url.pathname,
          error: message,
        })
      );
      const status =
        message.includes("Invalid JSON") ||
        message.includes("Invalid quest") ||
        message.includes("Invalid stat") ||
        message.includes("PIN must") ||
        message.includes("too large") ||
        message.includes("Need ") ||
        message.includes("required") ||
        message.includes("not found") ||
        message.includes("Not found") ||
        message.includes("No unallocated") ||
        message.includes("Unlocks at") ||
        message.includes("already own") ||
        message.includes("before equipping") ||
        message.includes("does not allow")
          ? 400
          : 500;
      return jsonResponse({ error: message }, status);
    }
  },
};
