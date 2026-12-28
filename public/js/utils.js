export const $ = (sel) => document.querySelector(sel);
export const $$ = (sel) => Array.from(document.querySelectorAll(sel));

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysLocal(dateStr, delta) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return getLocalDateStr(new Date(y, m - 1, d + delta));
}

export function getEndOfLocalDayMs(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}

export function normalizeTaskKey(raw) {
  return String(raw || "Focused Work")
    .trim()
    .toLowerCase()
    .replace(/[.,;:!?]+$/g, "")
    .replace(/\s+/g, " ");
}

export function getRealPauseCount(session) {
  const rawCount = Math.max(0, Number(session?.pauseCount) || 0);
  const pausedMs = Math.max(0, Number(session?.pausedMs) || 0);
  if (rawCount === 0) return 0;
  if (pausedMs < 10000 && rawCount === 1) return 0;
  if (pausedMs < 10000) return Math.max(0, rawCount - 1);
  return rawCount;
}

export function formatClockParts(ms, { compactHours = false } = {}) {
  const clamped = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(clamped / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const centis = Math.floor((clamped % 1000) / 10);
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  const main = compactHours
    ? (hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`)
    : `${String(hours).padStart(2, "0")}:${mm}:${ss}`;
  return { main, cs: `.${String(centis).padStart(2, "0")}` };
}

export function formatDurationHuman(ms) {
  const mins = Math.round(Math.max(0, ms) / 60000);
  if (mins < 1) {
    const secs = Math.max(1, Math.round(ms / 1000));
    return `${secs}s`;
  }
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatMinutesHuman(mins) {
  const m = Math.max(0, Math.round(mins));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

export function formatTimeOfDay(iso) {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function formatAnchorTime(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function formatDayHeading(dateStr) {
  const today = getLocalDateStr();
  const yesterday = addDaysLocal(today, -1);
  if (dateStr === today) return "Today";
  if (dateStr === yesterday) return "Yesterday";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

export function setSyncBadge(mode, text) {
  const badge = $("#sync-badge");
  const label = $("#sync-text");
  if (!badge || !label) return;
  badge.classList.remove("is-syncing", "is-error");
  if (mode === "syncing") badge.classList.add("is-syncing");
  if (mode === "error") badge.classList.add("is-error");
  badge.setAttribute("title", text);
  label.textContent = text;
}

export function showToast(message) {
  const region = $("#toast-region");
  if (!region) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.classList.add("is-leaving");
    setTimeout(() => el.remove(), 220);
  }, 3000);
}
