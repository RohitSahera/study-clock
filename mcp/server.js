import crypto from "node:crypto";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { LocalFileBucket, getDefaultDataDir } from "../desktop/local-bucket.js";
import { computeInsights } from "../src/insights.js";
import { buildPublicRpgSnapshot, grantStudySessionRewards, runDawnSettlement } from "../src/rpg.js";
import {
  addSession,
  createDefaultActiveState,
  getActiveState,
  getSettings,
  hasRpgState,
  listAllSessions,
  saveActiveState,
  toPublicSettings,
  updateRpgState,
} from "../src/storage.js";

const SERVER_NAME = "study-clock-mcp";
const SERVER_VERSION = "1.0.0";
const PROTOCOL_VERSION = "2024-11-05";

function todayLocalDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function currentElapsedMs(active, nowMs = Date.now()) {
  if (!active) return 0;
  const acc = Number(active.accumulatedMs || 0);
  if (active.status === "running" && active.startedAtMs) {
    return acc + Math.max(0, nowMs - Number(active.startedAtMs));
  }
  return acc;
}

export const TOOLS = [
  {
    name: "get_study_status",
    description: "Get the live Study Clock stopwatch state (idle/running/paused), active task, category, and elapsed duration.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_today_focus",
    description: "Get today's completed study sessions, total focused minutes, daily goal progress, and active session status.",
    inputSchema: {
      type: "object",
      properties: {
        localDate: { type: "string", description: "Optional YYYY-MM-DD date (defaults to today local time)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_study_insights",
    description: "Compute full Focus Lab analytics: streaks, pacing recommendations, task speed trends, energy matrix, distractions, and weekly/monthly summaries.",
    inputSchema: {
      type: "object",
      properties: {
        localDate: { type: "string", description: "Optional YYYY-MM-DD date (defaults to today local time)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "list_sessions",
    description: "List recent study sessions with optional category, date range, and limit filters.",
    inputSchema: {
      type: "object",
      properties: {
        category: { type: "string", description: "Filter by exact category name." },
        sinceDate: { type: "string", description: "Filter sessions with localDate >= YYYY-MM-DD." },
        limit: { type: "integer", minimum: 1, maximum: 200, description: "Max sessions to return (default 25)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "start_study_session",
    description: "Start a new live Study Clock session for a task and category.",
    inputSchema: {
      type: "object",
      properties: {
        taskName: { type: "string", description: "What you are studying right now." },
        category: { type: "string", description: "Study category (e.g. Study, Coding, Reading, Problem Solving)." },
        targetMinutes: { type: "integer", minimum: 5, maximum: 240, description: "Target duration in minutes." },
        energyStart: { type: "integer", minimum: 1, maximum: 5, description: "Starting energy level (1-5)." },
      },
      required: ["taskName"],
      additionalProperties: false,
    },
  },
  {
    name: "pause_study_session",
    description: "Pause the currently running Study Clock stopwatch.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "resume_study_session",
    description: "Resume a paused Study Clock stopwatch.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "log_distraction",
    description: "Record a distraction event (tag and optional note) on the active study session.",
    inputSchema: {
      type: "object",
      properties: {
        tag: { type: "string", description: "Short tag (e.g. phone, social, context-switch, fatigue)." },
        note: { type: "string", description: "Optional short note describing the distraction." },
      },
      required: ["tag"],
      additionalProperties: false,
    },
  },
  {
    name: "finish_study_session",
    description: "Stop the active Study Clock session, persist it to local history, recalculate insights, and grant RPG rewards if enabled.",
    inputSchema: {
      type: "object",
      properties: {
        focusRating: { type: "integer", minimum: 1, maximum: 5, description: "Optional self-rating from 1 to 5." },
        energyEnd: { type: "integer", minimum: 1, maximum: 5, description: "Optional ending energy level (1-5)." },
        notes: { type: "string", description: "Optional session reflection note." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_rpg_status",
    description: "Get the optional RPG study companion snapshot (hero level, XP, gold, habits, dailies, and todos).",
    inputSchema: {
      type: "object",
      properties: {
        localDate: { type: "string", description: "Optional YYYY-MM-DD date." },
      },
      additionalProperties: false,
    },
  },
];

export function createStudyClockMcp(options = {}) {
  const dataDir = options.dataDir || getDefaultDataDir();
  const bucket = options.bucket || new LocalFileBucket(dataDir);

  async function callTool(name, args = {}) {
    const localDate = /^\d{4}-\d{2}-\d{2}$/.test(args?.localDate || "") ? args.localDate : todayLocalDate();

    switch (name) {
      case "get_study_status": {
        const [active, settings] = await Promise.all([getActiveState(bucket), getSettings(bucket)]);
        const elapsedMs = currentElapsedMs(active);
        return {
          status: active.status,
          taskName: active.taskName || null,
          category: active.category,
          elapsedMs,
          elapsedMinutes: Math.round((elapsedMs / 60000) * 100) / 100,
          targetMinutes: active.targetMinutes,
          pauseCount: active.pauseCount,
          distractionCount: active.distractionCount,
          dailyGoalMinutes: settings.dailyGoalMinutes,
          dataDir,
        };
      }

      case "get_today_focus": {
        const [active, settings, sessions] = await Promise.all([
          getActiveState(bucket),
          getSettings(bucket),
          listAllSessions(bucket, 24),
        ]);
        const todaysSessions = sessions.filter((s) => s.localDate === localDate);
        const completedMs = todaysSessions.reduce((sum, s) => sum + Number(s.durationMs || 0), 0);
        const completedMinutes = Math.round((completedMs / 60000) * 10) / 10;
        const activeMs = currentElapsedMs(active);
        const totalMinutes = Math.round(((completedMs + activeMs) / 60000) * 10) / 10;
        return {
          localDate,
          completedSessions: todaysSessions.length,
          completedMinutes,
          activeElapsedMinutes: Math.round((activeMs / 60000) * 10) / 10,
          totalMinutes,
          dailyGoalMinutes: settings.dailyGoalMinutes,
          goalProgressPct: Math.min(100, Math.round((totalMinutes / Math.max(1, settings.dailyGoalMinutes)) * 100)),
          activeStatus: active.status,
          activeTask: active.taskName || null,
          sessions: todaysSessions.map((s) => ({
            id: s.id,
            taskName: s.taskName,
            category: s.category,
            durationMinutes: Math.round((Number(s.durationMs || 0) / 60000) * 10) / 10,
            distractionCount: s.distractionCount || 0,
            focusRating: s.focusRating ?? null,
            endedAt: s.endedAt,
          })),
        };
      }

      case "get_study_insights": {
        const [settings, sessions] = await Promise.all([getSettings(bucket), listAllSessions(bucket, 24)]);
        const insights = computeInsights(sessions, settings, localDate);
        return {
          localDate,
          sessionCount: sessions.length,
          settings: toPublicSettings(settings),
          insights,
        };
      }

      case "list_sessions": {
        const sessions = await listAllSessions(bucket, 24);
        const limit = Math.max(1, Math.min(200, Number(args.limit) || 25));
        const filtered = sessions
          .filter((s) => (!args.category || s.category === args.category))
          .filter((s) => (!args.sinceDate || (s.localDate || "") >= args.sinceDate))
          .slice(0, limit);
        return { count: filtered.length, sessions: filtered };
      }

      case "start_study_session": {
        const taskName = String(args.taskName || "").trim();
        if (!taskName) throw new Error("taskName is required");
        const settings = await getSettings(bucket);
        const nowMs = Date.now();
        const next = {
          ...createDefaultActiveState(),
          id: `ses_${crypto.randomBytes(6).toString("hex")}`,
          taskName: taskName.slice(0, 120),
          category: String(args.category || settings.categories?.[0] || "Study").trim().slice(0, 48),
          targetMinutes: Math.max(5, Math.min(240, Number(args.targetMinutes) || settings.targetSessionMinutes || 25)),
          status: "running",
          startedAtMs: nowMs,
          sessionStartIso: new Date(nowMs).toISOString(),
          accumulatedMs: 0,
          energyStart: args.energyStart ? Math.max(1, Math.min(5, Number(args.energyStart))) : null,
        };
        const saved = await saveActiveState(bucket, next);
        return { started: true, active: saved };
      }

      case "pause_study_session": {
        const active = await getActiveState(bucket);
        if (active.status !== "running") {
          return { paused: false, reason: `Timer is currently ${active.status}`, active };
        }
        const nowMs = Date.now();
        const elapsed = currentElapsedMs(active, nowMs);
        const saved = await saveActiveState(bucket, {
          ...active,
          status: "paused",
          accumulatedMs: elapsed,
          startedAtMs: null,
          lastPausedAtMs: nowMs,
          pauseCount: Number(active.pauseCount || 0) + 1,
        });
        return { paused: true, elapsedMinutes: Math.round((elapsed / 60000) * 100) / 100, active: saved };
      }

      case "resume_study_session": {
        const active = await getActiveState(bucket);
        if (active.status !== "paused") {
          return { resumed: false, reason: `Timer is currently ${active.status}`, active };
        }
        const nowMs = Date.now();
        const pauseDelta = active.lastPausedAtMs ? Math.max(0, nowMs - Number(active.lastPausedAtMs)) : 0;
        const saved = await saveActiveState(bucket, {
          ...active,
          status: "running",
          startedAtMs: nowMs,
          lastPausedAtMs: null,
          totalPausedMs: Number(active.totalPausedMs || 0) + pauseDelta,
        });
        return { resumed: true, active: saved };
      }

      case "log_distraction": {
        const tag = String(args.tag || "").trim().slice(0, 48);
        if (!tag) throw new Error("tag is required");
        const active = await getActiveState(bucket);
        if (active.status === "idle") {
          return { logged: false, reason: "No active session to attach distraction to." };
        }
        const events = Array.isArray(active.distractionEvents) ? [...active.distractionEvents] : [];
        events.push({
          at: new Date().toISOString(),
          tag,
          note: String(args.note || "").trim().slice(0, 200),
        });
        const saved = await saveActiveState(bucket, {
          ...active,
          distractionCount: Number(active.distractionCount || 0) + 1,
          distractionEvents: events,
        });
        return { logged: true, distractionCount: saved.distractionCount, active: saved };
      }

      case "finish_study_session": {
        const active = await getActiveState(bucket);
        const nowMs = Date.now();
        const durationMs = currentElapsedMs(active, nowMs);
        if (active.status === "idle" || durationMs < 1000) {
          throw new Error("No active session with at least 1 second elapsed.");
        }
        const settings = await getSettings(bucket);
        const session = await addSession(bucket, {
          taskName: active.taskName || "Focused Study",
          category: active.category || "Study",
          targetMinutes: active.targetMinutes || settings.targetSessionMinutes || 25,
          durationMs: Math.round(durationMs),
          pausedMs: Math.round(Number(active.totalPausedMs || 0)),
          pauseCount: Number(active.pauseCount || 0),
          distractionCount: Number(active.distractionCount || 0),
          distractionEvents: active.distractionEvents || [],
          energyStart: active.energyStart ?? null,
          energyEnd: args.energyEnd ?? null,
          mood: active.mood ?? null,
          cognitiveLoad: active.cognitiveLoad || "medium",
          focusRating: args.focusRating ?? null,
          notes: String(args.notes || "").trim().slice(0, 1000),
          startedAt: active.sessionStartIso || new Date(nowMs - durationMs).toISOString(),
          endedAt: new Date(nowMs).toISOString(),
          localDate,
        });

        await saveActiveState(bucket, {
          ...createDefaultActiveState(),
          category: session.category,
          targetMinutes: settings.targetSessionMinutes || 25,
        });

        let rpgEvent = null;
        if (await hasRpgState(bucket)) {
          const { result } = await updateRpgState(bucket, localDate, (doc) =>
            grantStudySessionRewards(doc, session)
          );
          rpgEvent = result;
        }

        const sessions = await listAllSessions(bucket, 24);
        const insights = computeInsights(sessions, settings, localDate);
        return {
          saved: true,
          session,
          todayMinutes: insights?.summary?.todayMinutes ?? Math.round(durationMs / 60000),
          rpgEvent,
        };
      }

      case "get_rpg_status": {
        const { rpg } = await updateRpgState(bucket, localDate, (doc) => runDawnSettlement(doc, localDate));
        return { rpg: buildPublicRpgSnapshot(rpg, localDate) };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  async function handleRpc(msg) {
    const { id, method, params } = msg;

    if (method === "notifications/initialized" || method === "notifications/cancelled") {
      return null;
    }

    if (method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        },
      };
    }

    if (method === "ping") {
      return { jsonrpc: "2.0", id, result: {} };
    }

    if (method === "tools/list") {
      return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    }

    if (method === "tools/call") {
      try {
        const data = await callTool(params?.name, params?.arguments || {});
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          },
        };
      } catch (err) {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
          },
        };
      }
    }

    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    };
  }

  return { handleRpc, callTool, dataDir };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const mcp = createStudyClockMcp();
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }) + "\n"
      );
      return;
    }
    const res = await mcp.handleRpc(msg);
    if (res) {
      process.stdout.write(JSON.stringify(res) + "\n");
    }
  });
}
