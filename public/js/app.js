import { createSevenSegDisplay } from "./sevenseg.js";
import {
  playDistractionBlip,
  playFinishChime,
  playStartTick,
  playTargetChime,
  setAmbientSound,
} from "./sound.js";
import {
  $,
  $$,
  escapeHtml,
  formatAnchorTime,
  formatClockParts,
  formatDurationHuman,
  formatMinutesHuman,
  getEndOfLocalDayMs,
  getLocalDateStr,
  setSyncBadge,
  showToast,
} from "./utils.js";
import { renderHistoryView, renderInsightsView } from "./views.js";

const LOCAL_ACTIVE_KEY = "sc_active_state_v2";
const LOCAL_PENDING_KEY = "sc_pending_sessions_v1";
const RING_RADIUS = 142;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const lcdDisplay = createSevenSegDisplay($("#lcd-display"));

const AMBIENT_ORDER = ["off", "brown", "rain"];
const AMBIENT_LABELS = { off: "Sound: Off", brown: "Sound: Brown", rain: "Sound: Rain" };
const MODE_LABELS = { solo: "Solo", assisted: "Assisted", passive: "Passive" };

const state = {
  locked: false,
  settings: {
    workspaceName: "Study Clock",
    dailyGoalMinutes: 240,
    weeklyGoalMinutes: 1440,
    floorMinutes: 25,
    targetSessionMinutes: 25,
    dailyAnchorTime: "10:30",
    dailyAnchorTask: "",
    clockStyle: "ring",
    ambientSound: "off",
    categories: ["Study", "Coding", "Reading", "Problem Solving", "Revision", "Deep Work"],
    showCentiseconds: true,
    soundEnabled: true,
    theme: "light",
    pinEnabled: false,
  },
  active: {
    id: null,
    taskName: "",
    category: "Study",
    targetMinutes: 25,
    soloMode: "solo",
    status: "idle",
    startedAtMs: null,
    sessionStartIso: null,
    accumulatedMs: 0,
    pauseCount: 0,
    totalPausedMs: 0,
    lastPausedAtMs: null,
    distractionCount: 0,
    distractionEvents: [],
    energyStart: null,
    mood: null,
    cognitiveLoad: "medium",
    laps: [],
    updatedAt: null,
  },
  sessions: [],
  insights: null,
  currentTab: "focus",
  insightsTab: "overview",
  playbookView: "how",
  reportKind: "weekly",
  selectedWeeklyId: null,
  selectedMonthlyId: null,
  historyMode: "sessions",
  historySearch: "",
  historyCategory: "all",
  historyModeFilter: "all",
  finishRating: "deep",
  finishTargetStatus: "completed",
  targetChimeFired: false,
  breakMode: false,
  breakEndsAtMs: null,
  breakIntervalId: null,
  _launchBreakAfterSave: false,
  slipTagTimer: null,
  whisperTimer: null,
  rafId: null,
  bgWorker: null,
  bgIntervalId: null,
  lastTitleSecond: -1,
  syncTimer: null,
  isFullscreen: false,
  savingFinish: false,
  staleSessionPending: null,
};

function buildDialTicks() {
  const g = $("#dial-ticks");
  if (!g) return;
  const parts = [];
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * 2 * Math.PI;
    const isMajor = i % 5 === 0;
    const rOuter = 154;
    const rInner = isMajor ? 148 : 151;
    const x1 = 160 + rInner * Math.cos(angle);
    const y1 = 160 + rInner * Math.sin(angle);
    const x2 = 160 + rOuter * Math.cos(angle);
    const y2 = 160 + rOuter * Math.sin(angle);
    parts.push(`<line class="dial-tick ${isMajor ? "is-major" : ""}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" />`);
  }
  g.innerHTML = parts.join("");
  const arc = $("#dial-arc");
  if (arc) {
    arc.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
    arc.style.strokeDashoffset = `${RING_CIRCUMFERENCE}`;
  }
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  let payload = null;
  if ((res.headers.get("content-type") || "").includes("application/json")) {
    payload = await res.json();
  }
  if (!res.ok) {
    if (res.status === 401) {
      state.locked = true;
      renderLockState();
    }
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }
  return payload;
}

function getElapsedMs(active = state.active) {
  if (active.status === "running" && active.startedAtMs) {
    return (active.accumulatedMs || 0) + Math.max(0, Date.now() - active.startedAtMs);
  }
  return active.accumulatedMs || 0;
}

function saveLocalActive() {
  try { localStorage.setItem(LOCAL_ACTIVE_KEY, JSON.stringify(state.active)); } catch { /* ignore */ }
}

function loadLocalActive() {
  try {
    const raw = localStorage.getItem(LOCAL_ACTIVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function syncActiveToR2(immediate = false) {
  saveLocalActive();
  if (state.syncTimer) {
    clearTimeout(state.syncTimer);
    state.syncTimer = null;
  }
  const send = async () => {
    if (state.locked) return;
    setSyncBadge("syncing", "Syncing");
    try {
      await apiFetch("/api/active", { method: "PUT", body: JSON.stringify(state.active) });
      setSyncBadge("ok", "Synced");
    } catch {
      setSyncBadge("error", "Offline");
    }
  };
  if (immediate) send();
  else state.syncTimer = setTimeout(send, 450);
}

function queuePendingSession(payload) {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_PENDING_KEY) || "[]");
    list.push(payload);
    localStorage.setItem(LOCAL_PENDING_KEY, JSON.stringify(list));
  } catch { /* ignore */ }
}

async function flushPendingSessions() {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(LOCAL_PENDING_KEY) || "[]"); } catch { list = []; }
  if (!Array.isArray(list) || list.length === 0) return;

  const remaining = [];
  for (const item of list) {
    try {
      const res = await apiFetch(`/api/sessions?localDate=${encodeURIComponent(getLocalDateStr())}`, {
        method: "POST",
        body: JSON.stringify({ ...item, resetActive: false }),
      });
      state.sessions = res.sessions;
      state.insights = res.insights;
    } catch {
      remaining.push(item);
    }
  }
  localStorage.setItem(LOCAL_PENDING_KEY, JSON.stringify(remaining));
  if (remaining.length < list.length) {
    showToast("Synced offline session(s)");
    renderAll();
  }
}

function applyTheme(theme) {
  const t = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", t);
  $("#icon-sun").classList.toggle("hidden", t !== "dark");
  $("#icon-moon").classList.toggle("hidden", t === "dark");
}

function applyClockStyle() {
  const isLcd = state.settings.clockStyle === "lcd";
  $("#ring-dial").classList.toggle("hidden", isLcd);
  $("#lcd-dial").classList.toggle("hidden", !isLcd);
}

function renderLockState() {
  $("#lock-overlay").classList.toggle("hidden", !state.locked);
  $("#lock-title").textContent = state.settings.workspaceName || "Workspace Locked";
  $("#btn-lock-now").classList.toggle("hidden", !state.settings.pinEnabled);
  if (state.locked) {
    $("#unlock-pin-input").value = "";
    $("#unlock-error").classList.add("hidden");
    setTimeout(() => $("#unlock-pin-input").focus(), 40);
  }
}

function renderCategories() {
  const cats = state.settings.categories || ["Study"];
  const opts = cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  const catSel = $("#category-select");
  catSel.innerHTML = opts;
  catSel.value = cats.includes(state.active.category) ? state.active.category : cats[0];
  $("#finish-category").innerHTML = opts;
  $("#session-category").innerHTML = opts;
  const filterEl = $("#history-category-filter");
  const prev = filterEl.value || "all";
  filterEl.innerHTML = `<option value="all">All categories</option>` + opts;
  filterEl.value = cats.includes(prev) ? prev : "all";
}

function renderTargetPills() {
  const target = Number(state.active.targetMinutes) || 0;
  $$("#target-pills .t-pill").forEach((btn) => {
    btn.classList.toggle("is-active", Number(btn.dataset.target) === target);
  });
}

function renderContextControls() {
  const mode = state.active.soloMode || "solo";
  $$("#solo-mode-group .ctx-pill").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.solo === mode);
  });
  const e = state.active.energyStart;
  $$("#energy-dots .e-dot").forEach((btn) => {
    const val = Number(btn.dataset.energy);
    btn.classList.toggle("is-filled", typeof e === "number" && val <= e);
  });
  const amb = state.settings.ambientSound || "off";
  const ambBtn = $("#btn-ambient");
  if (ambBtn) {
    ambBtn.textContent = AMBIENT_LABELS[amb] || "Sound: Off";
    ambBtn.classList.toggle("is-on", amb !== "off");
  }
}

function renderDailyBar() {
  const s = state.insights?.summary;
  if (!s) return;
  $("#strip-today-time").textContent = formatMinutesHuman(s.todayMinutes);
  $("#strip-daily-goal").textContent = formatMinutesHuman(s.dailyGoalMinutes);
  $("#strip-progress-fill").style.width = `${s.dailyProgressPercent}%`;
  const floorPct = Math.max(4, Math.min(96, Math.round((s.floorMinutes / s.dailyGoalMinutes) * 100)));
  $("#strip-floor-tick").style.left = `${floorPct}%`;
  $("#strip-floor-tick").title = `Daily floor: ${s.floorMinutes}m`;

  const cons = $("#strip-consistency");
  if (s.floorMetToday) {
    cons.textContent = `Floor met · ${s.showUpRate}% show-up`;
    cons.classList.add("is-met");
  } else {
    cons.textContent = s.totalSessions > 0
      ? `${s.showUpDays}/${s.spanDays} days · Floor ${s.floorMinutes}m`
      : `Floor ${s.floorMinutes}m`;
    cons.classList.remove("is-met");
  }
}

function updateIntentEyebrow() {
  const el = $("#intent-eyebrow");
  if (!el) return;
  const isIdle = state.active.status === "idle" && !state.breakMode && !state.staleSessionPending;
  if (!isIdle) {
    el.classList.add("hidden");
    return;
  }
  const cur = (state.active.taskName || "").trim().toLowerCase();
  const nextInfo = state.insights?.recommendation?.lastNextStep;
  const lastSession = state.sessions[0];
  if (cur && nextInfo && cur === (nextInfo.taskName || "").trim().toLowerCase()) {
    el.textContent = `Next step · ${nextInfo.nextStep}`;
    el.classList.remove("hidden");
  } else if (cur && lastSession && cur === (lastSession.taskName || "").trim().toLowerCase()) {
    el.textContent = "Pick up where you left off";
    el.classList.remove("hidden");
  } else {
    el.classList.add("hidden");
  }
}

function renderResumeAndAnchor() {
  const isIdle = state.active.status === "idle" && !state.breakMode && !state.staleSessionPending;
  updateIntentEyebrow();
  const nextInfo = state.insights?.recommendation?.lastNextStep;

  const anchorBtn = $("#anchor-line");
  const { dailyAnchorTime, dailyAnchorTask, floorMinutes } = state.settings;
  if (dailyAnchorTime || dailyAnchorTask) {
    anchorBtn.classList.remove("hidden");
    const tText = dailyAnchorTime ? `At ${formatAnchorTime(dailyAnchorTime)}` : "Daily anchor";
    const taskText = dailyAnchorTask || nextInfo?.taskName || "one focused block";
    anchorBtn.textContent = `${tText}, ${floorMinutes}m solo on ${taskText}`;
  } else {
    anchorBtn.classList.add("hidden");
  }

  // Recent quick chips (subtle)
  const seen = new Set();
  const recents = [];
  for (const s of state.sessions) {
    const key = `${s.taskName.toLowerCase()}::${s.category}`;
    if (seen.has(key)) continue;
    seen.add(key);
    recents.push(s);
    if (recents.length >= 4) break;
  }
  const wrap = $("#recent-tasks-wrap");
  wrap.classList.toggle("hidden", !isIdle || recents.length === 0);
  if (recents.length > 0) {
    $("#recent-tasks-list").innerHTML = recents
      .map(
        (s) => `
        <button type="button" class="recent-chip" data-recent-task="${escapeHtml(s.taskName)}" data-recent-cat="${escapeHtml(s.category)}" data-recent-target="${Number(s.targetMinutes || 25)}">
          <span>${escapeHtml(s.taskName)}</span>
          <span class="recent-chip-cat">${escapeHtml(s.category)}</span>
        </button>`
      )
      .join("");
  }
}

function showWhisper(msg, ms = 7000) {
  const el = $("#tactical-whisper");
  if (!el) return;
  if (state.whisperTimer) clearTimeout(state.whisperTimer);
  el.textContent = msg;
  el.classList.remove("hidden");
  state.whisperTimer = setTimeout(() => el.classList.add("hidden"), ms);
}

function renderClockFrame() {
  const card = $("#instrument-card");
  if (state.breakMode && state.breakEndsAtMs) {
    const remMs = Math.max(0, state.breakEndsAtMs - Date.now());
    const { main } = formatClockParts(remMs, { compactHours: true });
    $("#clock-main").textContent = main;
    $("#clock-cs").textContent = "";
    $("#clock-cs").classList.add("hidden");
    $("#clock-caption").textContent = "5m break · step away & breathe";
    $("#lcd-caption").textContent = "5m break";
    lcdDisplay.update(main, ".00", false);
    const pct = 1 - remMs / (5 * 60000);
    $("#dial-arc").style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - pct)}`;
    document.title = `Break ${main} · Study Clock`;
    if (remMs <= 0) {
      stopBreakMode(true);
    }
    return;
  }

  const elapsedMs = getElapsedMs();
  const targetMin = Number(state.active.targetMinutes) || 0;
  const targetMs = targetMin * 60000;
  const isOver = targetMin > 0 && elapsedMs >= targetMs;
  const { main, cs } = formatClockParts(elapsedMs, { compactHours: true });

  // Precision Ring: when running with a target and not yet over, show remaining or elapsed cleanly
  let ringMain = main;
  let ringCs = cs;
  let caption = "Ready";
  if (state.active.status === "running") {
    if (targetMin > 0 && !isOver) {
      const rem = formatClockParts(targetMs - elapsedMs, { compactHours: true });
      ringMain = rem.main;
      ringCs = rem.cs;
      caption = `${formatDurationHuman(elapsedMs)} elapsed · ${targetMin}m goal`;
    } else if (isOver) {
      caption = `Over target +${formatDurationHuman(elapsedMs - targetMs)}`;
    } else {
      caption = "Open session · stay with one task";
    }
  } else if (state.active.status === "paused") {
    caption = "Paused";
  } else {
    ringMain = targetMin > 0 ? `${String(targetMin).padStart(2, "0")}:00` : "00:00";
    ringCs = ".00";
    caption = targetMin > 0 ? `${targetMin}m focus block` : "Open stopwatch";
  }

  $("#clock-main").textContent = ringMain;
  $("#clock-cs").textContent = ringCs;
  $("#clock-cs").classList.toggle("hidden", !state.settings.showCentiseconds || state.active.status === "idle");
  $("#clock-readout").setAttribute("aria-label", ringMain);
  $("#clock-caption").textContent = caption;
  $("#lcd-caption").textContent = caption;
  lcdDisplay.update(ringMain, ringCs, state.settings.showCentiseconds && state.active.status !== "idle");

  // Update SVG ring arc
  const arc = $("#dial-arc");
  if (arc) {
    let frac = 0;
    if (targetMin > 0 && state.active.status !== "idle") {
      frac = Math.min(1, elapsedMs / targetMs);
    } else if (state.active.status !== "idle") {
      frac = ((elapsedMs / 1000) % 60) / 60;
    }
    arc.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - frac)}`;
  }

  // Target-hit prompt (once!)
  const hitStrip = $("#target-hit-strip");
  if (isOver && state.active.status === "running") {
    card.classList.add("is-target-hit");
    hitStrip.classList.remove("hidden");
    $("#target-hit-text").textContent = targetMin === 5
      ? "5m ignition done — momentum started."
      : `${targetMin}m target complete.`;
    if (!state.targetChimeFired) {
      state.targetChimeFired = true;
      playTargetChime(state.settings.soundEnabled);
    }
  } else {
    card.classList.remove("is-target-hit");
    hitStrip.classList.add("hidden");
  }

  const totalSec = Math.floor(elapsedMs / 1000);
  if (state.active.status === "running") {
    if (totalSec !== state.lastTitleSecond) {
      state.lastTitleSecond = totalSec;
      document.title = `${ringMain} · ${state.active.taskName?.trim() || "Focus"}`;
    }
  } else if (state.lastTitleSecond !== -1) {
    state.lastTitleSecond = -1;
    document.title = state.settings.workspaceName || "Study Clock";
  }
}

function renderControls() {
  const status = state.active.status;
  const isRunning = status === "running";
  const isIdle = status === "idle";
  const distCount = state.active.distractionCount || 0;
  const targetMin = Number(state.active.targetMinutes) || 0;

  document.body.classList.toggle("is-running", isRunning && state.currentTab === "focus");
  $("#instrument-card").classList.toggle("is-running", isRunning);
  $("#instrument-card").classList.toggle("is-break", state.breakMode);

  const btnSP = $("#btn-start-pause");
  if (state.breakMode) {
    btnSP.textContent = "End Break";
    btnSP.className = "btn btn-secondary btn-xl";
  } else if (isRunning) {
    btnSP.textContent = "Pause";
    btnSP.className = "btn btn-secondary btn-xl";
  } else if (status === "paused") {
    btnSP.textContent = "Resume";
    btnSP.className = "btn btn-primary btn-xl";
  } else {
    btnSP.textContent = "Start";
    btnSP.className = "btn btn-primary btn-xl";
  }

  $("#btn-ignite-5").classList.toggle("hidden", !isIdle || state.breakMode || targetMin === 5);
  $("#btn-slip").classList.toggle("hidden", isIdle || state.breakMode);
  $("#btn-slip").classList.toggle("has-slips", distCount > 0);
  $("#slip-badge").textContent = String(distCount);
  $("#btn-finish").classList.toggle("hidden", isIdle || state.breakMode);
  $("#btn-reset").classList.toggle("hidden", isIdle || state.breakMode);
  $("#target-pills").classList.toggle("hidden", !isIdle || state.breakMode);

  renderResumeAndAnchor();
}

function startBreakMode() {
  if (state.active.status === "running") {
    openFinishModal();
    return;
  }
  state.breakMode = true;
  state.breakEndsAtMs = Date.now() + 5 * 60000;
  renderControls();
  renderClockFrame();
  if (state.breakIntervalId) clearInterval(state.breakIntervalId);
  state.breakIntervalId = setInterval(renderClockFrame, 250);
}

function stopBreakMode(chime = false) {
  state.breakMode = false;
  state.breakEndsAtMs = null;
  if (state.breakIntervalId) {
    clearInterval(state.breakIntervalId);
    state.breakIntervalId = null;
  }
  if (chime) {
    playTargetChime(state.settings.soundEnabled);
    showToast("Break finished — ready when you are.");
  }
  document.title = state.settings.workspaceName || "Study Clock";
  renderControls();
  renderClockFrame();
}

function stopBackgroundTicker() {
  if (state.bgWorker) {
    try { state.bgWorker.postMessage("stop"); state.bgWorker.terminate(); } catch { /* ignore */ }
    state.bgWorker = null;
  }
  if (state.bgIntervalId) {
    clearInterval(state.bgIntervalId);
    state.bgIntervalId = null;
  }
}

function startBackgroundTicker() {
  if (state.bgWorker || state.bgIntervalId) return;
  const onTick = () => {
    if (state.active.status !== "running") { stopBackgroundTicker(); return; }
    if (document.hidden) renderClockFrame();
  };
  try {
    const src = `let t=null;self.onmessage=e=>{if(e.data==="start"){if(t)clearInterval(t);t=setInterval(()=>self.postMessage(1),500);}else{if(t)clearInterval(t);t=null;}};`;
    const url = URL.createObjectURL(new Blob([src], { type: "application/javascript" }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = onTick;
    worker.postMessage("start");
    state.bgWorker = worker;
  } catch { /* fallback below */ }
  state.bgIntervalId = setInterval(onTick, 500);
}

function ensureRafLoop() {
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  const tick = () => {
    renderClockFrame();
    state.rafId = state.active.status === "running" && !document.hidden ? requestAnimationFrame(tick) : null;
  };
  renderClockFrame();
  if (state.active.status === "running") {
    startBackgroundTicker();
    if (!document.hidden) state.rafId = requestAnimationFrame(tick);
  } else {
    stopBackgroundTicker();
  }
}

function resetActiveState(keepMeta = true) {
  state.active = {
    id: null,
    taskName: keepMeta ? state.active.taskName : "",
    category: state.active.category || state.settings.categories?.[0] || "Study",
    targetMinutes: keepMeta ? (Number(state.active.targetMinutes) || 25) : (state.settings.targetSessionMinutes || 25),
    soloMode: state.active.soloMode || "solo",
    status: "idle",
    startedAtMs: null,
    sessionStartIso: null,
    accumulatedMs: 0,
    pauseCount: 0,
    totalPausedMs: 0,
    lastPausedAtMs: null,
    distractionCount: 0,
    distractionEvents: [],
    energyStart: null,
    mood: null,
    cognitiveLoad: "medium",
    laps: [],
    updatedAt: new Date().toISOString(),
  };
  state.targetChimeFired = false;
  if (!keepMeta) $("#task-name-input").value = "";
  $("#slip-tag-strip").classList.add("hidden");
  renderControls();
  renderContextControls();
  ensureRafLoop();
  syncActiveToR2(true);
}

function startStopwatch() {
  if (state.breakMode) { stopBreakMode(false); return; }
  if (state.active.status === "running") return;
  const now = Date.now();
  if (state.active.status === "idle") {
    state.active.id = crypto.randomUUID();
    state.active.sessionStartIso = new Date(now).toISOString();
    state.active.accumulatedMs = 0;
    state.active.pauseCount = 0;
    state.active.totalPausedMs = 0;
    state.active.lastPausedAtMs = null;
    state.active.distractionCount = 0;
    state.active.distractionEvents = [];
    state.active.laps = [];
    state.targetChimeFired = false;
  } else if (state.active.status === "paused" && state.active.lastPausedAtMs) {
    state.active.totalPausedMs = (state.active.totalPausedMs || 0) + Math.max(0, now - state.active.lastPausedAtMs);
    state.active.lastPausedAtMs = null;
  }
  state.active.startedAtMs = now;
  state.active.status = "running";
  playStartTick(state.settings.soundEnabled);
  if (state.settings.ambientSound && state.settings.ambientSound !== "off") {
    setAmbientSound(state.settings.ambientSound);
  }
  renderControls();
  ensureRafLoop();
  syncActiveToR2(true);
}

function pauseStopwatch() {
  if (state.active.status !== "running") return;
  const now = Date.now();
  state.active.accumulatedMs = getElapsedMs();
  state.active.startedAtMs = null;
  state.active.lastPausedAtMs = now;
  state.active.pauseCount = (state.active.pauseCount || 0) + 1;
  state.active.status = "paused";
  setAmbientSound("off");
  renderControls();
  ensureRafLoop();
  syncActiveToR2(true);
}

function toggleStartPause() {
  if (state.breakMode) { stopBreakMode(false); return; }
  if (state.active.status === "running") pauseStopwatch();
  else startStopwatch();
}

function recordSlip() {
  if (state.active.status === "idle" || state.breakMode) return;
  const atMs = getElapsedMs();
  state.active.distractionCount = (state.active.distractionCount || 0) + 1;
  state.active.distractionEvents = [
    ...(state.active.distractionEvents || []),
    { id: crypto.randomUUID(), atMs, timestamp: new Date().toISOString(), tag: null },
  ];
  playDistractionBlip(state.settings.soundEnabled);
  renderControls();
  syncActiveToR2(true);

  const strip = $("#slip-tag-strip");
  strip.classList.remove("hidden");
  if (state.slipTagTimer) clearTimeout(state.slipTagTimer);
  state.slipTagTimer = setTimeout(() => strip.classList.add("hidden"), 5500);
}

function applySlipTag(tag) {
  const evts = state.active.distractionEvents || [];
  if (evts.length > 0) {
    evts[evts.length - 1].tag = tag;
    syncActiveToR2(true);
  }
  $("#slip-tag-strip").classList.add("hidden");
  if (tag === "stuck") {
    showWhisper("Stuck is normal. Write the exact sub-question blocking you — give it 5 solo minutes before checking hints.", 9000);
  } else if (tag === "mind") {
    showWhisper("Noticed mind wandering — take one breath and solve the next tiny line.", 5000);
  }
}

function openFinishModal() {
  const elapsed = getElapsedMs();
  if (elapsed < 1000) {
    showToast("Track at least 1 second before saving.");
    return;
  }
  // Freeze snapshot WITHOUT incrementing pauseCount (fixes legacy phantom 1-break bug!)
  state._finishSnapshotElapsedMs = elapsed;
  state._finishWasRunning = state.active.status === "running";
  if (state._finishWasRunning) {
    if (state.rafId) { cancelAnimationFrame(state.rafId); state.rafId = null; }
  }
  setAmbientSound("off");

  const d = state.active.distractionCount || 0;
  const realBreaks = (state.active.totalPausedMs || 0) >= 10000 ? state.active.pauseCount || 0 : 0;
  $("#finish-duration-text").textContent = formatClockParts(elapsed, { compactHours: true }).main;
  $("#finish-breaks-text").textContent = `${realBreaks} break${realBreaks === 1 ? "" : "s"}`;
  $("#finish-slips-text").textContent = `${d} slip${d === 1 ? "" : "s"}`;
  $("#finish-mode-text").textContent = MODE_LABELS[state.active.soloMode || "solo"] || "Solo";
  $("#finish-task-name").value = state.active.taskName.trim() || "Focused Study";
  $("#finish-category").value = state.active.category || state.settings.categories[0] || "Study";
  $("#finish-solo-mode").value = state.active.soloMode || "solo";
  $("#finish-load").value = state.active.soloMode === "passive" ? "light" : "medium";
  $("#finish-mood").value = state.active.mood || "";
  $("#finish-energy-end").value = "";
  $("#finish-distraction-count").value = String(d);
  $("#finish-next-step").value = "";
  $("#finish-note").value = "";

  const targetMin = Number(state.active.targetMinutes) || 0;
  state.finishTargetStatus = targetMin > 0 && elapsed < targetMin * 60000 ? "partial" : "completed";
  $$("#finish-target-status-group .choice-btn").forEach((b) =>
    b.classList.toggle("is-active", b.dataset.tstatus === state.finishTargetStatus)
  );
  state.finishRating = d === 0 ? "deep" : d <= 2 ? "steady" : "distracted";
  $$("#finish-rating-group .choice-btn").forEach((b) =>
    b.classList.toggle("is-active", b.dataset.rating === state.finishRating)
  );

  const gentle = $("#finish-gentle-note");
  if (state.finishTargetStatus === "partial" || d >= 3) {
    gentle.textContent = "Showing up when it feels hard matters more than perfection. Write one tiny next step for tomorrow.";
    gentle.classList.remove("hidden");
  } else {
    gentle.classList.add("hidden");
  }

  $("#modal-finish").classList.remove("hidden");
  setTimeout(() => $("#finish-next-step").focus(), 40);
}

function resumeIfCancelledFinish() {
  if (state._finishWasRunning && state.active.status === "running") {
    ensureRafLoop();
    if (state.settings.ambientSound && state.settings.ambientSound !== "off") {
      setAmbientSound(state.settings.ambientSound);
    }
  }
  state._finishWasRunning = false;
  state._finishSnapshotElapsedMs = null;
}

async function submitFinishSession(e) {
  e.preventDefault();
  if (state.savingFinish) return;
  state.savingFinish = true;
  try {
    const durationMs = Math.max(1000, Math.round(state._finishSnapshotElapsedMs || getElapsedMs()));
    const now = new Date();
    const startedAt = state.active.sessionStartIso || new Date(now.getTime() - durationMs).toISOString();
    const startDt = new Date(startedAt);
    const todayStr = getLocalDateStr(now);
    const startDateStr = Number.isNaN(startDt.getTime()) ? todayStr : getLocalDateStr(startDt);
    const isPriorDay = startDateStr < todayStr;
    const endedAt = isPriorDay
      ? new Date(Math.min(now.getTime(), getEndOfLocalDayMs(startDateStr))).toISOString()
      : now.toISOString();

    const endEnergyRaw = $("#finish-energy-end").value;
    const payload = {
      id: state.active.id || crypto.randomUUID(),
      taskName: $("#finish-task-name").value.trim() || "Focused Study",
      category: $("#finish-category").value || "Study",
      startedAt,
      endedAt,
      durationMs,
      pausedMs: state.active.totalPausedMs || 0,
      pauseCount: state.active.pauseCount || 0, // honest real breaks only
      distractionCount: Math.max(0, Math.round(Number($("#finish-distraction-count").value) || 0)),
      distractionEvents: state.active.distractionEvents || [],
      energyStart: state.active.energyStart ?? null,
      energyEnd: endEnergyRaw ? Number(endEnergyRaw) : null,
      mood: $("#finish-mood").value || null,
      cognitiveLoad: $("#finish-load").value || "medium",
      soloMode: $("#finish-solo-mode").value || "solo",
      targetStatus: state.finishTargetStatus,
      targetMinutes: Number(state.active.targetMinutes) || 0,
      focusRating: state.finishRating,
      note: $("#finish-note").value.trim(),
      nextStep: $("#finish-next-step").value.trim(),
      laps: state.active.laps || [],
      localDate: isPriorDay ? startDateStr : todayStr,
      localHour: Number.isNaN(startDt.getTime()) ? now.getHours() : startDt.getHours(),
      source: "stopwatch",
      resetActive: true,
    };

    const shouldOfferBreak = state.finishTargetStatus === "completed" && durationMs >= 20 * 60000;
    const launchBreak = Boolean(state._launchBreakAfterSave);
    state._launchBreakAfterSave = false;
    state._finishWasRunning = false;
    state._finishSnapshotElapsedMs = null;
    $("#modal-finish").classList.add("hidden");
    playFinishChime(state.settings.soundEnabled);
    setSyncBadge("syncing", "Saving");
    resetActiveState(false);

    try {
      const res = await apiFetch(`/api/sessions?localDate=${encodeURIComponent(todayStr)}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      state.sessions = res.sessions;
      state.insights = res.insights;
      setSyncBadge("ok", "Synced");
      renderAll();
      showToast(`Saved ${formatDurationHuman(durationMs)} · ${payload.taskName}`);
      if (launchBreak) {
        startBreakMode();
      } else if (shouldOfferBreak) {
        showWhisper("Good block. Step away for 5 minutes before the next round.", 7000);
      }
    } catch {
      queuePendingSession(payload);
      setSyncBadge("error", "Offline");
      showToast("Saved offline — will sync when connected.");
    }
  } finally {
    state.savingFinish = false;
  }
}

function checkStaleActiveSession() {
  if (state.active.status === "idle") {
    state.staleSessionPending = null;
    $("#stale-banner").classList.add("hidden");
    return;
  }
  const today = getLocalDateStr();
  const startDt = state.active.sessionStartIso ? new Date(state.active.sessionStartIso) : null;
  const fromPriorDay = startDt && !Number.isNaN(startDt.getTime()) && getLocalDateStr(startDt) < today;
  const pausedLong = state.active.status === "paused" && state.active.lastPausedAtMs && (Date.now() - state.active.lastPausedAtMs > 2 * 3600000);

  if (fromPriorDay || pausedLong) {
    const dur = formatDurationHuman(getElapsedMs());
    const pausedDur = pausedLong ? formatDurationHuman(Date.now() - state.active.lastPausedAtMs) : null;
    state.staleSessionPending = { fromPriorDay, pausedLong };
    $("#stale-banner-text").textContent = pausedLong
      ? `Previous timer "${state.active.taskName || "Study"}" was paused ${pausedDur}. Keep ${dur} or discard?`
      : `Timer "${state.active.taskName || "Study"}" is from a previous day (${dur}). Keep or discard?`;
    $("#stale-banner").classList.remove("hidden");
  } else {
    state.staleSessionPending = null;
    $("#stale-banner").classList.add("hidden");
  }
}

function renderAll() {
  $("#workspace-title").textContent = state.settings.workspaceName || "Study Clock";
  applyTheme(state.settings.theme);
  applyClockStyle();
  renderLockState();
  renderCategories();
  renderTargetPills();
  renderContextControls();
  renderDailyBar();
  renderControls();
  ensureRafLoop();
  renderHistoryView(state, () => switchTab("focus"));
  renderInsightsView(state);
}

function switchTab(tabName) {
  state.currentTab = tabName;
  $$(".nav-tab").forEach((btn) => btn.classList.toggle("is-active", btn.dataset.tab === tabName));
  $$(".tab-view").forEach((view) => view.classList.toggle("is-active", view.id === `view-${tabName}`));
  document.body.classList.toggle("is-running", state.active.status === "running" && tabName === "focus");
}

function openSessionModal(editSession = null, editMonth = "") {
  if (editSession) {
    $("#session-modal-title").textContent = "Edit Session";
    $("#session-edit-id").value = editSession.id;
    $("#session-edit-month").value = editMonth;
    $("#session-task-name").value = editSession.taskName;
    $("#session-category").value = editSession.category;
    $("#session-minutes").value = Math.max(1, Math.round(editSession.durationMs / 60000));
    $("#session-date").value = editSession.localDate;
    $("#session-date").disabled = true;
    $("#session-solo-mode").value = editSession.soloMode || "";
    $("#session-rating").value = editSession.focusRating || "";
    $("#session-distractions").value = String(editSession.distractionCount || 0);
    $("#session-load").value = editSession.cognitiveLoad || "";
    $("#session-mood").value = editSession.mood || "";
    $("#session-next-step").value = editSession.nextStep || "";
    $("#session-note").value = editSession.note || "";
  } else {
    $("#session-modal-title").textContent = "Log Past Session";
    $("#session-edit-id").value = "";
    $("#session-edit-month").value = "";
    $("#session-task-name").value = "";
    $("#session-category").value = state.settings.categories[0] || "Study";
    $("#session-minutes").value = state.settings.targetSessionMinutes || 25;
    $("#session-date").value = getLocalDateStr();
    $("#session-date").disabled = false;
    $("#session-solo-mode").value = "solo";
    $("#session-rating").value = "deep";
    $("#session-distractions").value = "0";
    $("#session-load").value = "medium";
    $("#session-mood").value = "";
    $("#session-next-step").value = "";
    $("#session-note").value = "";
  }
  $("#modal-session").classList.remove("hidden");
  setTimeout(() => $("#session-task-name").focus(), 40);
}

async function submitSessionModal(e) {
  e.preventDefault();
  const editId = $("#session-edit-id").value;
  const editMonth = $("#session-edit-month").value;
  const taskName = $("#session-task-name").value.trim();
  const category = $("#session-category").value;
  const durationMs = Math.max(1, Math.round(Number($("#session-minutes").value) || 25)) * 60000;
  const localDate = $("#session-date").value || getLocalDateStr();
  const body = {
    taskName,
    category,
    durationMs,
    soloMode: $("#session-solo-mode").value || null,
    focusRating: $("#session-rating").value || null,
    distractionCount: Math.max(0, Math.round(Number($("#session-distractions").value) || 0)),
    cognitiveLoad: $("#session-load").value || null,
    mood: $("#session-mood").value || null,
    nextStep: $("#session-next-step").value.trim(),
    note: $("#session-note").value.trim(),
  };

  $("#modal-session").classList.add("hidden");
  setSyncBadge("syncing", "Saving");
  try {
    if (editId) {
      const res = await apiFetch(
        `/api/sessions/${encodeURIComponent(editId)}?month=${encodeURIComponent(editMonth)}&localDate=${encodeURIComponent(getLocalDateStr())}`,
        { method: "PATCH", body: JSON.stringify(body) }
      );
      state.sessions = res.sessions;
      state.insights = res.insights;
      showToast("Session updated");
    } else {
      const now = new Date();
      const [y, m, d] = localDate.split("-").map(Number);
      const ended = localDate === getLocalDateStr() ? now : new Date(y, m - 1, d, 12, 0, 0);
      const started = new Date(ended.getTime() - durationMs);
      const res = await apiFetch(`/api/sessions?localDate=${encodeURIComponent(getLocalDateStr())}`, {
        method: "POST",
        body: JSON.stringify({
          ...body,
          startedAt: started.toISOString(),
          endedAt: ended.toISOString(),
          localDate,
          localHour: started.getHours(),
          source: "manual",
          resetActive: false,
        }),
      });
      state.sessions = res.sessions;
      state.insights = res.insights;
      showToast(`Logged ${taskName}`);
    }
    setSyncBadge("ok", "Synced");
    renderAll();
  } catch (err) {
    setSyncBadge("error", "Error");
    showToast(err.message);
  }
}

function openSettingsModal() {
  $("#set-workspace-name").value = state.settings.workspaceName || "Study Clock";
  $("#set-clock-style").value = state.settings.clockStyle || "ring";
  $("#set-floor-minutes").value = state.settings.floorMinutes ?? 25;
  $("#set-daily-goal").value = state.settings.dailyGoalMinutes;
  $("#set-weekly-goal").value = state.settings.weeklyGoalMinutes;
  $("#set-target-session").value = state.settings.targetSessionMinutes;
  $("#set-anchor-time").value = state.settings.dailyAnchorTime || "";
  $("#set-anchor-task").value = state.settings.dailyAnchorTask || "";
  $("#set-categories").value = (state.settings.categories || []).join(", ");
  $("#set-centiseconds").checked = Boolean(state.settings.showCentiseconds);
  $("#set-sound").checked = Boolean(state.settings.soundEnabled);
  $("#set-pin").value = "";
  $("#btn-remove-pin").classList.toggle("hidden", !state.settings.pinEnabled);
  $("#pin-status-hint").textContent = state.settings.pinEnabled ? "PIN active." : "Open access.";
  $("#modal-settings").classList.remove("hidden");
}

async function submitSettings(e) {
  e.preventDefault();
  const payload = {
    workspaceName: $("#set-workspace-name").value.trim(),
    clockStyle: $("#set-clock-style").value,
    floorMinutes: Number($("#set-floor-minutes").value),
    dailyGoalMinutes: Number($("#set-daily-goal").value),
    weeklyGoalMinutes: Number($("#set-weekly-goal").value),
    targetSessionMinutes: Number($("#set-target-session").value),
    dailyAnchorTime: $("#set-anchor-time").value.trim(),
    dailyAnchorTask: $("#set-anchor-task").value.trim(),
    categories: $("#set-categories").value.split(",").map((c) => c.trim()).filter(Boolean),
    showCentiseconds: $("#set-centiseconds").checked,
    soundEnabled: $("#set-sound").checked,
    localDate: getLocalDateStr(),
  };
  const newPin = $("#set-pin").value.trim();
  if (newPin) {
    if (newPin.length < 4) { showToast("PIN needs 4+ characters."); return; }
    payload.newPin = newPin;
  }
  setSyncBadge("syncing", "Saving");
  try {
    const res = await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify(payload) });
    state.settings = res.settings;
    state.insights = res.insights;
    $("#modal-settings").classList.add("hidden");
    setSyncBadge("ok", "Synced");
    showToast("Settings saved");
    renderAll();
  } catch (err) {
    setSyncBadge("error", "Error");
    showToast(err.message);
  }
}

async function toggleFullscreen() {
  state.isFullscreen = !state.isFullscreen;
  $("#instrument-card").classList.toggle("is-fullscreen", state.isFullscreen);
  if (state.isFullscreen && document.documentElement.requestFullscreen) {
    try { await document.documentElement.requestFullscreen(); } catch { /* CSS fallback */ }
  } else if (!state.isFullscreen && document.fullscreenElement) {
    try { await document.exitFullscreen(); } catch { /* ignore */ }
  }
}

function cycleAmbientSound() {
  const cur = state.settings.ambientSound || "off";
  const next = AMBIENT_ORDER[(AMBIENT_ORDER.indexOf(cur) + 1) % AMBIENT_ORDER.length];
  state.settings.ambientSound = next;
  renderContextControls();
  if (state.active.status === "running" || next === "off") {
    setAmbientSound(next);
  } else {
    setAmbientSound(next);
  }
  apiFetch("/api/settings", { method: "PUT", body: JSON.stringify({ ambientSound: next, localDate: getLocalDateStr() }) }).catch(() => {});
  showToast(AMBIENT_LABELS[next]);
}

function bindEvents() {
  $$(".nav-tab").forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));

  $("#btn-theme").addEventListener("click", async () => {
    const nextTheme = state.settings.theme === "dark" ? "light" : "dark";
    state.settings.theme = nextTheme;
    applyTheme(nextTheme);
    try { await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify({ theme: nextTheme, localDate: getLocalDateStr() }) }); } catch { /* ignore */ }
  });

  $("#btn-lock-now").addEventListener("click", async () => {
    await apiFetch("/api/auth/lock", { method: "POST" });
    state.locked = true;
    renderLockState();
  });

  $("#form-unlock").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await apiFetch("/api/auth/unlock", { method: "POST", body: JSON.stringify({ pin: $("#unlock-pin-input").value }) });
      state.locked = false;
      renderLockState();
      await bootstrap();
    } catch (err) {
      $("#unlock-error").textContent = err.message;
      $("#unlock-error").classList.remove("hidden");
    }
  });

  $("#task-name-input").addEventListener("input", (e) => {
    state.active.taskName = e.target.value;
    updateIntentEyebrow();
    syncActiveToR2(false);
  });

  $("#category-select").addEventListener("change", (e) => {
    state.active.category = e.target.value;
    syncActiveToR2(true);
  });

  $("#solo-mode-group").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-solo]");
    if (!btn) return;
    state.active.soloMode = btn.dataset.solo;
    renderContextControls();
    syncActiveToR2(true);
  });

  $("#energy-dots").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-energy]");
    if (!btn) return;
    const val = Number(btn.dataset.energy);
    state.active.energyStart = state.active.energyStart === val ? null : val;
    renderContextControls();
    syncActiveToR2(true);
  });

  $("#target-pills").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-target]");
    if (!btn) return;
    state.active.targetMinutes = Number(btn.dataset.target) || 0;
    state.targetChimeFired = false;
    renderTargetPills();
    renderControls();
    renderClockFrame();
    syncActiveToR2(true);
  });

  $("#btn-ignite-5").addEventListener("click", () => {
    state.active.targetMinutes = 5;
    renderTargetPills();
    startStopwatch();
  });

  $("#btn-start-pause").addEventListener("click", toggleStartPause);
  $("#btn-slip").addEventListener("click", recordSlip);
  $("#btn-finish").addEventListener("click", openFinishModal);
  $("#btn-hit-finish").addEventListener("click", openFinishModal);
  $("#btn-start-break").addEventListener("click", () => {
    state.finishTargetStatus = "completed";
    state._launchBreakAfterSave = true;
    openFinishModal();
  });
  $("#btn-extend-10").addEventListener("click", () => {
    const curMin = Math.ceil(getElapsedMs() / 60000);
    state.active.targetMinutes = curMin + 10;
    state.targetChimeFired = false;
    renderTargetPills();
    renderClockFrame();
    syncActiveToR2(true);
    showToast(`Extended to ${state.active.targetMinutes}m`);
  });
  $("#btn-reset").addEventListener("click", () => {
    if (getElapsedMs() >= 5000 && !window.confirm("Discard this active session?")) return;
    setAmbientSound("off");
    resetActiveState(true);
  });

  $("#slip-tag-strip").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-slip-tag]");
    if (btn) applySlipTag(btn.dataset.slipTag);
  });

  $("#btn-ambient").addEventListener("click", cycleAmbientSound);
  $("#btn-fullscreen").addEventListener("click", toggleFullscreen);
  $("#anchor-line").addEventListener("click", openSettingsModal);

  $("#btn-stale-keep").addEventListener("click", () => {
    state.staleSessionPending = null;
    $("#stale-banner").classList.add("hidden");
    openFinishModal();
  });

  $("#btn-stale-discard").addEventListener("click", () => {
    state.staleSessionPending = null;
    $("#stale-banner").classList.add("hidden");
    resetActiveState(false);
    showToast("Discarded stale timer");
  });

  $("#recent-tasks-list").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-recent-task]");
    if (!chip) return;
    state.active.taskName = chip.dataset.recentTask;
    state.active.category = chip.dataset.recentCat;
    state.active.targetMinutes = Number(chip.dataset.recentTarget) || 25;
    $("#task-name-input").value = state.active.taskName;
    renderCategories();
    renderTargetPills();
    renderClockFrame();
    syncActiveToR2(true);
  });

  // Finish modal choices
  $("#finish-target-status-group").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tstatus]");
    if (!btn) return;
    state.finishTargetStatus = btn.dataset.tstatus;
    $$("#finish-target-status-group .choice-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.tstatus === state.finishTargetStatus));
  });
  $("#finish-rating-group").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-rating]");
    if (!btn) return;
    state.finishRating = btn.dataset.rating;
    $$("#finish-rating-group .choice-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.rating === state.finishRating));
  });
  $("#form-finish").addEventListener("submit", submitFinishSession);

  $("#btn-manual-log").addEventListener("click", () => openSessionModal(null));
  $("#form-session").addEventListener("submit", submitSessionModal);
  $("#btn-settings").addEventListener("click", openSettingsModal);
  $("#form-settings").addEventListener("submit", submitSettings);

  $("#btn-remove-pin").addEventListener("click", async () => {
    if (!window.confirm("Remove PIN lock?")) return;
    const res = await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify({ newPin: "", localDate: getLocalDateStr() }) });
    state.settings = res.settings;
    renderLockState();
    $("#btn-remove-pin").classList.add("hidden");
    showToast("PIN removed");
  });

  $("#import-json-input").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const sessions = Array.isArray(parsed) ? parsed : parsed.sessions;
      const res = await apiFetch(`/api/import?localDate=${encodeURIComponent(getLocalDateStr())}`, {
        method: "POST",
        body: JSON.stringify({ sessions }),
      });
      state.sessions = res.sessions;
      state.insights = res.insights;
      renderAll();
      showToast(`Imported ${res.importedCount} session(s)`);
    } catch (err) {
      showToast(`Import failed: ${err.message}`);
    } finally {
      e.target.value = "";
    }
  });

  // Journal filters
  $("#history-search").addEventListener("input", (e) => {
    state.historySearch = e.target.value;
    renderHistoryView(state, () => switchTab("focus"));
  });
  $("#history-category-filter").addEventListener("change", (e) => {
    state.historyCategory = e.target.value;
    renderHistoryView(state, () => switchTab("focus"));
  });
  $("#history-mode-filter").addEventListener("change", (e) => {
    state.historyModeFilter = e.target.value;
    renderHistoryView(state, () => switchTab("focus"));
  });
  $$("[data-history-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.historyMode = btn.dataset.historyMode;
      $$("[data-history-mode]").forEach((b) => b.classList.toggle("is-active", b.dataset.historyMode === state.historyMode));
      renderHistoryView(state, () => switchTab("focus"));
    });
  });

  $("#history-container").addEventListener("click", async (e) => {
    const resumeBtn = e.target.closest("[data-resume-task]");
    if (resumeBtn) {
      state.active.taskName = resumeBtn.dataset.resumeTask;
      state.active.category = resumeBtn.dataset.resumeCat;
      $("#task-name-input").value = state.active.taskName;
      renderCategories();
      switchTab("focus");
      syncActiveToR2(true);
      return;
    }
    const editBtn = e.target.closest("[data-edit-id]");
    if (editBtn) {
      const s = state.sessions.find((x) => x.id === editBtn.dataset.editId);
      if (s) openSessionModal(s, editBtn.dataset.editMonth);
      return;
    }
    const delBtn = e.target.closest("[data-delete-id]");
    if (delBtn && window.confirm("Delete this session?")) {
      setSyncBadge("syncing", "Deleting");
      try {
        const res = await apiFetch(
          `/api/sessions/${encodeURIComponent(delBtn.dataset.deleteId)}?month=${encodeURIComponent(delBtn.dataset.deleteMonth)}&localDate=${encodeURIComponent(getLocalDateStr())}`,
          { method: "DELETE" }
        );
        state.sessions = res.sessions;
        state.insights = res.insights;
        setSyncBadge("ok", "Synced");
        renderAll();
        showToast("Deleted");
      } catch (err) {
        setSyncBadge("error", "Error");
        showToast(err.message);
      }
    }
  });

  // Insights interactions
  $("#insights-container").addEventListener("click", async (e) => {
    const subTab = e.target.closest("[data-insights-tab]");
    if (subTab) {
      state.insightsTab = subTab.dataset.insightsTab;
      renderInsightsView(state);
      return;
    }
    const pbView = e.target.closest("[data-playbook-view]");
    if (pbView) {
      state.playbookView = pbView.dataset.playbookView;
      renderInsightsView(state);
      return;
    }
    const rKind = e.target.closest("[data-report-kind]");
    if (rKind) {
      state.reportKind = rKind.dataset.reportKind;
      renderInsightsView(state);
      return;
    }
    const applyGoal = e.target.closest("[data-apply-suggested-goal]");
    if (applyGoal) {
      const goalMin = Number(applyGoal.dataset.applySuggestedGoal);
      try {
        const res = await apiFetch("/api/settings", {
          method: "PUT",
          body: JSON.stringify({ dailyGoalMinutes: goalMin, weeklyGoalMinutes: goalMin * 6, localDate: getLocalDateStr() }),
        });
        state.settings = res.settings;
        state.insights = res.insights;
        renderAll();
        showToast(`Daily goal calibrated to ${formatMinutesHuman(goalMin)}`);
      } catch (err) {
        showToast(err.message);
      }
      return;
    }
    const copyBtn = e.target.closest("[data-copy-report]");
    if (copyBtn) {
      try {
        await navigator.clipboard.writeText(copyBtn.dataset.copyReport || "");
        showToast("Copied Markdown report");
      } catch {
        showToast("Copy failed");
      }
    }
  });

  $("#insights-container").addEventListener("change", (e) => {
    const sel = e.target.closest("[data-report-select]");
    if (!sel) return;
    if (state.reportKind === "monthly") state.selectedMonthlyId = sel.value;
    else state.selectedWeeklyId = sel.value;
    renderInsightsView(state);
  });

  // Modal close
  $$("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.close;
      $(`#${id}`)?.classList.add("hidden");
      if (id === "modal-finish") { state._launchBreakAfterSave = false; resumeIfCancelledFinish(); }
    });
  });
  $$(".modal-backdrop").forEach((bd) => {
    bd.addEventListener("click", (e) => {
      if (e.target === bd) {
        bd.classList.add("hidden");
        if (bd.id === "modal-finish") { state._launchBreakAfterSave = false; resumeIfCancelledFinish(); }
      }
    });
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (state.locked) return;
    const anyModal = $$(".modal-backdrop").some((m) => !m.classList.contains("hidden"));
    if (e.key === "Escape") {
      if (anyModal) {
        $$(".modal-backdrop").forEach((m) => m.classList.add("hidden"));
        resumeIfCancelledFinish();
        return;
      }
      if (state.isFullscreen) { toggleFullscreen(); return; }
    }
    if (anyModal) return;
    const tag = (e.target?.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (state.currentTab !== "focus") return;

    if (e.code === "Space") { e.preventDefault(); toggleStartPause(); }
    else if (e.key === "d" || e.key === "D") { e.preventDefault(); recordSlip(); }
    else if (e.key === "s" || e.key === "S") { e.preventDefault(); if (state.active.status !== "idle") openFinishModal(); }
    else if (e.key === "m" || e.key === "M") { e.preventDefault(); cycleAmbientSound(); }
    else if (e.key === "f" || e.key === "F") { e.preventDefault(); toggleFullscreen(); }
    else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      if (state.active.status !== "idle" && (getElapsedMs() < 5000 || window.confirm("Discard active session?"))) {
        setAmbientSound("off");
        resetActiveState(true);
      }
    }
  });

  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && state.isFullscreen) {
      state.isFullscreen = false;
      $("#instrument-card").classList.remove("is-fullscreen");
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkStaleActiveSession();
    if (state.active.status === "running") {
      if (!document.hidden) ensureRafLoop();
      else renderClockFrame();
    }
  });

  window.addEventListener("online", flushPendingSessions);
}

async function bootstrap() {
  buildDialTicks();
  try {
    const today = getLocalDateStr();
    const data = await apiFetch(`/api/bootstrap?localDate=${encodeURIComponent(today)}`);
    if (data.locked) {
      state.locked = true;
      state.settings.workspaceName = data.workspaceName || "Study Clock";
      state.settings.theme = data.theme || "light";
      applyTheme(state.settings.theme);
      renderLockState();
      return;
    }

    state.locked = false;
    state.settings = { ...state.settings, ...data.settings };
    state.sessions = data.sessions || [];
    state.insights = data.insights;

    const remoteActive = data.active || state.active;
    const localActive = loadLocalActive();
    if (localActive && localActive.updatedAt && remoteActive.updatedAt && localActive.updatedAt > remoteActive.updatedAt) {
      state.active = { ...state.active, ...localActive };
    } else {
      state.active = { ...state.active, ...remoteActive };
    }
    if (state.active.status === "idle" && !(state.active.taskName || "").trim()) {
      const src = state.insights?.recommendation?.lastNextStep || state.sessions[0];
      if (src) {
        state.active.taskName = src.taskName || "";
        if (src.category && state.settings.categories.includes(src.category)) {
          state.active.category = src.category;
        }
      }
    }
    $("#task-name-input").value = state.active.taskName || "";

    checkStaleActiveSession();
    renderAll();
    setSyncBadge("ok", "Synced");
    flushPendingSessions();
  } catch (err) {
    setSyncBadge("error", "Offline");
    showToast(`Sync issue: ${err.message}`);
  }
}

bindEvents();
bootstrap();
