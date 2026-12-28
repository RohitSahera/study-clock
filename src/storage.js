import { createDefaultRpgState } from "./rpg.js";

const SETTINGS_KEY = "workspace/settings.json";
const ACTIVE_KEY = "workspace/active.json";
const MANIFEST_KEY = "workspace/manifest.json";
const SECRET_KEY = "workspace/secret.key";
const RPG_KEY = "workspace/rpg.json";

export const DEFAULT_CATEGORIES = [
  "Study",
  "Coding",
  "Reading",
  "Problem Solving",
  "Revision",
  "Deep Work",
];

export function createDefaultSettings() {
  return {
    workspaceName: "Study Clock",
    dailyGoalMinutes: 240,
    weeklyGoalMinutes: 1440,
    floorMinutes: 25,
    targetSessionMinutes: 25,
    dailyAnchorTime: "10:30",
    dailyAnchorTask: "",
    clockStyle: "ring", // "ring" | "lcd"
    ambientSound: "off", // "off" | "brown" | "rain"
    categories: [...DEFAULT_CATEGORIES],
    showCentiseconds: true,
    soundEnabled: true,
    theme: "light",
    pinHash: null,
    pinVersion: 1,
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultActiveState() {
  return {
    id: null,
    taskName: "",
    category: "Study",
    targetMinutes: 25,
    soloMode: "solo", // "solo" | "assisted" | "passive" | null
    status: "idle", // "idle" | "running" | "paused"
    startedAtMs: null,
    sessionStartIso: null,
    accumulatedMs: 0,
    pauseCount: 0,
    totalPausedMs: 0,
    lastPausedAtMs: null,
    distractionCount: 0,
    distractionEvents: [],
    energyStart: null, // null until explicitly tapped (avoids flat default 3s)
    mood: null,
    cognitiveLoad: "medium",
    laps: [],
    updatedAt: new Date().toISOString(),
  };
}

export function toPublicSettings(settings) {
  return {
    workspaceName: settings.workspaceName,
    dailyGoalMinutes: settings.dailyGoalMinutes,
    weeklyGoalMinutes: settings.weeklyGoalMinutes,
    floorMinutes: settings.floorMinutes ?? 25,
    targetSessionMinutes: settings.targetSessionMinutes,
    dailyAnchorTime: settings.dailyAnchorTime || "",
    dailyAnchorTask: settings.dailyAnchorTask || "",
    clockStyle: settings.clockStyle === "lcd" ? "lcd" : "ring",
    ambientSound: ["brown", "rain"].includes(settings.ambientSound) ? settings.ambientSound : "off",
    categories: settings.categories,
    showCentiseconds: settings.showCentiseconds,
    soundEnabled: settings.soundEnabled,
    theme: settings.theme,
    pinEnabled: Boolean(settings.pinHash),
    updatedAt: settings.updatedAt,
  };
}

async function getJsonObject(bucket, key) {
  const obj = await bucket.get(key);
  if (!obj) return { data: null, etag: null };
  const text = await obj.text();
  try {
    return { data: JSON.parse(text), etag: obj.etag };
  } catch {
    return { data: null, etag: obj.etag };
  }
}

async function putJsonObject(bucket, key, data, onlyIf = undefined) {
  const options = {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  };
  if (onlyIf) {
    options.onlyIf = onlyIf;
  }
  return bucket.put(key, JSON.stringify(data), options);
}

/**
 * Optimistic ETag-guarded read-modify-write for R2 JSON documents.
 */
async function updateJsonObject(bucket, key, getDefault, mutate, maxRetries = 4) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const { data, etag } = await getJsonObject(bucket, key);
    const current = data !== null ? data : getDefault();
    const next = await mutate(structuredClone(current));
    const onlyIf = etag ? { etagMatches: etag } : undefined;
    try {
      const result = await putJsonObject(bucket, key, next, onlyIf);
      if (result !== null) {
        return next;
      }
    } catch (err) {
      if (attempt === maxRetries - 1) throw err;
    }
  }
  throw new Error(`Failed to update R2 object ${key} after ${maxRetries} attempts`);
}

export async function getOrCreateSessionSecret(bucket, envSecret) {
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  const existing = await bucket.get(SECRET_KEY);
  if (existing) {
    const val = (await existing.text()).trim();
    if (val.length >= 32) return val;
  }
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const secret = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  await bucket.put(SECRET_KEY, secret, {
    httpMetadata: { contentType: "text/plain; charset=utf-8" },
  });
  return secret;
}

export async function getSettings(bucket) {
  const { data } = await getJsonObject(bucket, SETTINGS_KEY);
  const defaults = createDefaultSettings();
  if (!data) return defaults;
  return {
    ...defaults,
    ...data,
    categories:
      Array.isArray(data.categories) && data.categories.length > 0
        ? data.categories
        : defaults.categories,
  };
}

export async function saveSettings(bucket, patchFn) {
  return updateJsonObject(bucket, SETTINGS_KEY, createDefaultSettings, async (current) => {
    const merged = { ...createDefaultSettings(), ...current };
    const updated = await patchFn(merged);
    updated.updatedAt = new Date().toISOString();
    return updated;
  });
}

export async function getActiveState(bucket) {
  const { data } = await getJsonObject(bucket, ACTIVE_KEY);
  if (!data) return createDefaultActiveState();
  return { ...createDefaultActiveState(), ...data };
}

export async function saveActiveState(bucket, nextState) {
  const normalized = {
    ...createDefaultActiveState(),
    ...nextState,
    updatedAt: new Date().toISOString(),
  };
  await putJsonObject(bucket, ACTIVE_KEY, normalized);
  return normalized;
}

export function getMonthKey(monthStr) {
  if (!/^\d{4}-\d{2}$/.test(monthStr)) {
    throw new Error(`Invalid month key: ${monthStr}`);
  }
  return `months/${monthStr}.json`;
}

export async function getManifest(bucket) {
  const { data } = await getJsonObject(bucket, MANIFEST_KEY);
  if (!data || !Array.isArray(data.months)) {
    return { months: [], updatedAt: null };
  }
  return data;
}

async function ensureMonthInManifest(bucket, monthStr) {
  await updateJsonObject(
    bucket,
    MANIFEST_KEY,
    () => ({ months: [], updatedAt: null }),
    (manifest) => {
      const set = new Set(Array.isArray(manifest.months) ? manifest.months : []);
      set.add(monthStr);
      const months = Array.from(set).sort().reverse();
      return { months, updatedAt: new Date().toISOString() };
    }
  );
}

const VALID_RATINGS = new Set(["deep", "steady", "distracted"]);
const VALID_MOODS = new Set(["sharp", "calm", "restless", "tired", "low_drive"]);
const VALID_LOADS = new Set(["light", "medium", "heavy"]);
const VALID_SOLO_MODES = new Set(["solo", "assisted", "passive"]);
const VALID_TARGET_STATUS = new Set(["completed", "partial", "pivoted"]);
const VALID_DISTRACTION_TAGS = new Set(["phone", "tab", "mind", "stuck", "noise", "fatigue", "other"]);

function normalizeEnergy(val) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.max(1, Math.min(5, Math.round(n)));
}

function normalizeMood(val) {
  return VALID_MOODS.has(val) ? val : null;
}

function normalizeCognitiveLoad(val) {
  return VALID_LOADS.has(val) ? val : null;
}

function normalizeSoloMode(val) {
  return VALID_SOLO_MODES.has(val) ? val : null;
}

function normalizeTargetStatus(val) {
  return VALID_TARGET_STATUS.has(val) ? val : null;
}

function normalizeDistractionTag(tag) {
  if (typeof tag !== "string" || !tag.trim()) return null;
  const cleaned = tag.trim().toLowerCase().slice(0, 32);
  return VALID_DISTRACTION_TAGS.has(cleaned) ? cleaned : cleaned;
}

function normalizeDistractionEvents(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 200).map((evt) => ({
    id: String(evt?.id || crypto.randomUUID()),
    atMs: Math.max(0, Math.round(Number(evt?.atMs) || 0)),
    timestamp:
      typeof evt?.timestamp === "string" && !Number.isNaN(Date.parse(evt.timestamp))
        ? new Date(evt.timestamp).toISOString()
        : null,
    tag: normalizeDistractionTag(evt?.tag),
  }));
}

export function normalizeSessionInput(input) {
  const nowIso = new Date().toISOString();
  const endedAt =
    typeof input.endedAt === "string" && !Number.isNaN(Date.parse(input.endedAt))
      ? new Date(input.endedAt).toISOString()
      : nowIso;

  const durationMs = Math.max(1000, Math.round(Number(input.durationMs) || 0));
  const startedAt =
    typeof input.startedAt === "string" && !Number.isNaN(Date.parse(input.startedAt))
      ? new Date(input.startedAt).toISOString()
      : new Date(Date.parse(endedAt) - durationMs).toISOString();

  const localDate =
    typeof input.localDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.localDate)
      ? input.localDate
      : endedAt.slice(0, 10);

  const rawHour = Number(input.localHour);
  const localHour =
    Number.isInteger(rawHour) && rawHour >= 0 && rawHour <= 23
      ? rawHour
      : new Date(startedAt).getUTCHours();

  const taskName = String(input.taskName || "Focused Work").trim().slice(0, 160) || "Focused Work";
  const category = String(input.category || "Study").trim().slice(0, 48) || "Study";
  const note = String(input.note || "").trim().slice(0, 1000);
  const nextStep = String(input.nextStep || "").trim().slice(0, 240);
  const targetMinutes = Math.max(0, Math.min(1440, Math.round(Number(input.targetMinutes) || 0)));
  const pausedMs = Math.max(0, Math.round(Number(input.pausedMs) || 0));
  const pauseCount = Math.max(0, Math.round(Number(input.pauseCount) || 0));

  const focusRating = VALID_RATINGS.has(input.focusRating) ? input.focusRating : null;
  const distractionEvents = normalizeDistractionEvents(input.distractionEvents);
  const rawDistractionCount =
    input.distractionCount !== undefined
      ? Number(input.distractionCount)
      : distractionEvents.length;
  const distractionCount = Math.max(0, Math.min(500, Math.round(rawDistractionCount || 0)));
  const energyStart = normalizeEnergy(input.energyStart);
  const energyEnd = normalizeEnergy(input.energyEnd);
  const mood = normalizeMood(input.mood);
  const cognitiveLoad = normalizeCognitiveLoad(input.cognitiveLoad);
  const soloMode = normalizeSoloMode(input.soloMode);
  const targetStatus = normalizeTargetStatus(input.targetStatus);

  const laps = Array.isArray(input.laps)
    ? input.laps.slice(0, 200).map((lap, idx) => ({
        id: String(lap.id || crypto.randomUUID()),
        label: String(lap.label || `Lap ${idx + 1}`).trim().slice(0, 100),
        splitMs: Math.max(0, Math.round(Number(lap.splitMs) || 0)),
        totalMs: Math.max(0, Math.round(Number(lap.totalMs) || 0)),
      }))
    : [];

  return {
    id:
      typeof input.id === "string" && input.id.trim()
        ? input.id.trim().slice(0, 64)
        : crypto.randomUUID(),
    taskName,
    category,
    startedAt,
    endedAt,
    durationMs,
    pausedMs,
    pauseCount,
    distractionCount,
    distractionEvents,
    energyStart,
    energyEnd,
    mood,
    cognitiveLoad,
    soloMode,
    targetStatus,
    targetMinutes,
    focusRating,
    note,
    nextStep,
    laps,
    localDate,
    localHour,
    source: input.source === "manual" ? "manual" : "stopwatch",
  };
}

export async function addSession(bucket, input) {
  const session = normalizeSessionInput(input);
  const monthStr = session.localDate.slice(0, 7);
  const key = getMonthKey(monthStr);

  await updateJsonObject(
    bucket,
    key,
    () => ({ month: monthStr, sessions: [] }),
    (doc) => {
      const list = Array.isArray(doc.sessions)
        ? doc.sessions.filter((item) => item && item.id !== session.id)
        : [];
      list.unshift(session);
      list.sort((a, b) => (b.endedAt || "").localeCompare(a.endedAt || ""));
      return { month: monthStr, sessions: list };
    }
  );

  await ensureMonthInManifest(bucket, monthStr);
  return session;
}

export async function listAllSessions(bucket, limitMonths = 12) {
  const manifest = await getManifest(bucket);
  const monthsToRead = manifest.months.slice(0, limitMonths);
  if (monthsToRead.length === 0) return [];

  const docs = await Promise.all(
    monthsToRead.map((m) => getJsonObject(bucket, getMonthKey(m)))
  );

  const all = [];
  for (const { data } of docs) {
    if (data && Array.isArray(data.sessions)) {
      all.push(...data.sessions);
    }
  }
  all.sort((a, b) => (b.endedAt || "").localeCompare(a.endedAt || ""));
  return all;
}

export async function updateSession(bucket, id, monthHint, patch) {
  const manifest = await getManifest(bucket);
  const candidates =
    monthHint && /^\d{4}-\d{2}$/.test(monthHint)
      ? [monthHint, ...manifest.months.filter((m) => m !== monthHint)]
      : manifest.months;

  for (const monthStr of candidates) {
    const key = getMonthKey(monthStr);
    const { data } = await getJsonObject(bucket, key);
    if (!data || !Array.isArray(data.sessions)) continue;
    const found = data.sessions.find((s) => s.id === id);
    if (!found) continue;

    let updatedRecord = null;
    await updateJsonObject(
      bucket,
      key,
      () => ({ month: monthStr, sessions: [] }),
      (doc) => {
        const list = Array.isArray(doc.sessions) ? doc.sessions : [];
        const idx = list.findIndex((s) => s.id === id);
        if (idx === -1) return doc;
        const cur = list[idx];
        const validRatings = new Set(["deep", "steady", "distracted", null]);
        const next = {
          ...cur,
          taskName:
            patch.taskName !== undefined
              ? String(patch.taskName).trim().slice(0, 160) || cur.taskName
              : cur.taskName,
          category:
            patch.category !== undefined
              ? String(patch.category).trim().slice(0, 48) || cur.category
              : cur.category,
          note:
            patch.note !== undefined
              ? String(patch.note).trim().slice(0, 1000)
              : cur.note,
          nextStep:
            patch.nextStep !== undefined
              ? String(patch.nextStep).trim().slice(0, 240)
              : (cur.nextStep ?? ""),
          focusRating:
            patch.focusRating !== undefined && validRatings.has(patch.focusRating)
              ? patch.focusRating
              : cur.focusRating,
          distractionCount:
            patch.distractionCount !== undefined
              ? Math.max(0, Math.min(500, Math.round(Number(patch.distractionCount) || 0)))
              : (cur.distractionCount ?? 0),
          distractionEvents:
            patch.distractionEvents !== undefined
              ? normalizeDistractionEvents(patch.distractionEvents)
              : (cur.distractionEvents ?? []),
          energyStart:
            patch.energyStart !== undefined
              ? normalizeEnergy(patch.energyStart)
              : (cur.energyStart ?? null),
          energyEnd:
            patch.energyEnd !== undefined
              ? normalizeEnergy(patch.energyEnd)
              : (cur.energyEnd ?? null),
          mood:
            patch.mood !== undefined
              ? normalizeMood(patch.mood)
              : (cur.mood ?? null),
          cognitiveLoad:
            patch.cognitiveLoad !== undefined
              ? normalizeCognitiveLoad(patch.cognitiveLoad)
              : (cur.cognitiveLoad ?? null),
          soloMode:
            patch.soloMode !== undefined
              ? normalizeSoloMode(patch.soloMode)
              : (cur.soloMode ?? null),
          targetStatus:
            patch.targetStatus !== undefined
              ? normalizeTargetStatus(patch.targetStatus)
              : (cur.targetStatus ?? null),
          durationMs:
            patch.durationMs !== undefined
              ? Math.max(1000, Math.round(Number(patch.durationMs) || cur.durationMs))
              : cur.durationMs,
          targetMinutes:
            patch.targetMinutes !== undefined
              ? Math.max(0, Math.min(1440, Math.round(Number(patch.targetMinutes) || 0)))
              : cur.targetMinutes,
          laps: Array.isArray(patch.laps)
            ? patch.laps.slice(0, 200).map((lap, i) => ({
                id: String(lap.id || crypto.randomUUID()),
                label: String(lap.label || `Lap ${i + 1}`).trim().slice(0, 100),
                splitMs: Math.max(0, Math.round(Number(lap.splitMs) || 0)),
                totalMs: Math.max(0, Math.round(Number(lap.totalMs) || 0)),
              }))
            : cur.laps,
        };
        list[idx] = next;
        updatedRecord = next;
        return { month: monthStr, sessions: list };
      }
    );
    return updatedRecord;
  }
  return null;
}

export async function deleteSession(bucket, id, monthHint) {
  const manifest = await getManifest(bucket);
  const candidates =
    monthHint && /^\d{4}-\d{2}$/.test(monthHint)
      ? [monthHint, ...manifest.months.filter((m) => m !== monthHint)]
      : manifest.months;

  for (const monthStr of candidates) {
    const key = getMonthKey(monthStr);
    const { data } = await getJsonObject(bucket, key);
    if (!data || !Array.isArray(data.sessions)) continue;
    if (!data.sessions.some((s) => s.id === id)) continue;

    let deleted = false;
    await updateJsonObject(
      bucket,
      key,
      () => ({ month: monthStr, sessions: [] }),
      (doc) => {
        const list = Array.isArray(doc.sessions) ? doc.sessions : [];
        const filtered = list.filter((s) => s.id !== id);
        if (filtered.length !== list.length) {
          deleted = true;
        }
        return { month: monthStr, sessions: filtered };
      }
    );
    if (deleted) return true;
  }
  return false;
}

export async function importSessionsBulk(bucket, sessions) {
  if (!Array.isArray(sessions) || sessions.length === 0) return 0;
  const byMonth = new Map();
  for (const raw of sessions) {
    const normalized = normalizeSessionInput(raw);
    const m = normalized.localDate.slice(0, 7);
    if (!byMonth.has(m)) byMonth.set(m, []);
    byMonth.get(m).push(normalized);
  }

  let addedCount = 0;
  for (const [monthStr, items] of byMonth.entries()) {
    const key = getMonthKey(monthStr);
    await updateJsonObject(
      bucket,
      key,
      () => ({ month: monthStr, sessions: [] }),
      (doc) => {
        const existing = Array.isArray(doc.sessions) ? doc.sessions : [];
        const existingIds = new Set(existing.map((s) => s.id));
        for (const item of items) {
          if (!existingIds.has(item.id)) {
            existing.push(item);
            existingIds.add(item.id);
            addedCount++;
          }
        }
        existing.sort((a, b) => (b.endedAt || "").localeCompare(a.endedAt || ""));
        return { month: monthStr, sessions: existing };
      }
    );
    await ensureMonthInManifest(bucket, monthStr);
  }
  return addedCount;
}

export async function hasRpgState(bucket) {
  const head = await bucket.head(RPG_KEY);
  return Boolean(head);
}

function mergeRpgState(data, localDate) {
  const defaults = createDefaultRpgState(localDate);
  if (!data || typeof data !== "object") return defaults;
  return {
    ...defaults,
    ...data,
    hero: {
      ...defaults.hero,
      ...(data.hero || {}),
      stats: { ...defaults.hero.stats, ...(data.hero?.stats || {}) },
      equipped: { ...defaults.hero.equipped, ...(data.hero?.equipped || {}) },
      ownedGear: Array.isArray(data.hero?.ownedGear)
        ? Array.from(new Set([...defaults.hero.ownedGear, ...data.hero.ownedGear]))
        : defaults.hero.ownedGear,
      rewardedSessionIds: Array.isArray(data.hero?.rewardedSessionIds)
        ? data.hero.rewardedSessionIds.slice(-200)
        : [],
    },
    habits: Array.isArray(data.habits) ? data.habits : defaults.habits,
    dailies: Array.isArray(data.dailies) ? data.dailies : defaults.dailies,
    todos: Array.isArray(data.todos) ? data.todos : defaults.todos,
    rewards: Array.isArray(data.rewards) ? data.rewards : defaults.rewards,
    chronicle: Array.isArray(data.chronicle) ? data.chronicle : defaults.chronicle,
    meta: { ...defaults.meta, ...(data.meta || {}) },
  };
}

export async function getRpgState(bucket, localDate = "") {
  const { data } = await getJsonObject(bucket, RPG_KEY);
  return mergeRpgState(data, localDate);
}

export async function updateRpgState(bucket, localDate, mutateFn) {
  let resultPayload = null;
  const saved = await updateJsonObject(
    bucket,
    RPG_KEY,
    () => createDefaultRpgState(localDate),
    async (current) => {
      const merged = mergeRpgState(current, localDate);
      resultPayload = await mutateFn(merged);
      merged.updatedAt = new Date().toISOString();
      return merged;
    }
  );
  return { rpg: saved, result: resultPayload };
}
