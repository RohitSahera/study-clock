// Journal, Overview, Focus Lab, Playbook (How & Who to Study + Research), and Reports views
import {
  renderChronoEnergyChart,
  renderDailyBarChart,
  renderFocusDecayChart,
  renderHourlyRhythmChart,
} from "./charts.js";
import {
  $,
  escapeHtml,
  formatDayHeading,
  formatDurationHuman,
  formatMinutesHuman,
  formatTimeOfDay,
  getRealPauseCount,
  normalizeTaskKey,
} from "./utils.js";

const MODE_LABELS = { solo: "Solo", assisted: "Assisted", passive: "Passive" };
const MOOD_LABELS = {
  sharp: "Sharp",
  calm: "Calm",
  restless: "Restless",
  tired: "Tired",
  low_drive: "Low Drive",
};
const LOAD_LABELS = { light: "Light", medium: "Medium", heavy: "Heavy" };
const TARGET_STATUS_LABELS = { completed: "Done", partial: "Partial", pivoted: "Pivoted" };

function fmtHourShort(h) {
  if (h === null || h === undefined || Number.isNaN(h)) return "—";
  const norm = ((h % 24) + 24) % 24;
  const ampm = norm >= 12 ? "PM" : "AM";
  const h12 = norm % 12 === 0 ? 12 : norm % 12;
  return `${h12} ${ampm}`;
}

export function renderHistoryView(state, onSwitchToFocus) {
  const container = $("#history-container");
  const search = state.historySearch.trim().toLowerCase();
  const catFilter = state.historyCategory;
  const modeFilter = state.historyModeFilter || "all";

  const filtered = state.sessions.filter((s) => {
    if (catFilter !== "all" && s.category !== catFilter) return false;
    if (modeFilter !== "all" && (s.soloMode || "") !== modeFilter) return false;
    if (search) {
      const hay = `${s.taskName} ${s.category} ${s.note || ""} ${s.nextStep || ""} ${s.mood || ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Nothing here yet</h3>
        <p>Start a 5-minute block on Focus, or adjust your filters.</p>
        <button type="button" class="btn btn-primary" id="btn-empty-start">Open Focus</button>
      </div>
    `;
    $("#btn-empty-start")?.addEventListener("click", onSwitchToFocus);
    return;
  }

  if (state.historyMode === "tasks") {
    const groups = new Map();
    for (const s of filtered) {
      const key = normalizeTaskKey(s.taskName);
      if (!groups.has(key)) {
        groups.set(key, {
          taskName: s.taskName,
          category: s.category,
          items: [],
          totalMs: 0,
          distractions: 0,
          variants: new Set([s.taskName.trim()]),
        });
      }
      const g = groups.get(key);
      g.variants.add(s.taskName.trim());
      g.items.push(s);
      g.totalMs += Number(s.durationMs || 0);
      g.distractions += Number(s.distractionCount || 0);
    }

    const rows = Array.from(groups.values())
      .sort((a, b) => b.totalMs - a.totalMs)
      .map((g) => {
        const count = g.items.length;
        const avgMs = Math.round(g.totalMs / count);
        const latest = g.items[0];
        return `
          <tr>
            <td>
              <strong>${escapeHtml(g.taskName)}</strong>
              <div class="muted small">${escapeHtml(g.category)} · Last ${escapeHtml(formatDayHeading(latest.localDate))}${g.variants.size > 1 ? ` · ${g.variants.size} spellings grouped` : ""}${g.distractions > 0 ? ` · ${g.distractions} slip${g.distractions === 1 ? "" : "s"}` : ""}</div>
            </td>
            <td class="num">${count}</td>
            <td class="num"><strong>${escapeHtml(formatDurationHuman(g.totalMs))}</strong></td>
            <td class="num">${escapeHtml(formatDurationHuman(avgMs))}</td>
            <td class="num">
              <button type="button" class="btn btn-secondary btn-sm" data-resume-task="${escapeHtml(g.taskName)}" data-resume-cat="${escapeHtml(g.category)}">Resume</button>
            </td>
          </tr>
        `;
      })
      .join("");

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2>Time by Task</h2>
          <span class="badge">${groups.size} distinct tasks</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Task</th>
                <th class="num">Runs</th>
                <th class="num">Total</th>
                <th class="num">Average</th>
                <th class="num"></th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
    return;
  }

  const byDay = new Map();
  for (const s of filtered) {
    const d = s.localDate || "Unknown";
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(s);
  }

  container.innerHTML = Array.from(byDay.entries())
    .map(([dateStr, items]) => {
      const dayTotalMs = items.reduce((acc, s) => acc + Number(s.durationMs || 0), 0);
      const dayDist = items.reduce((acc, s) => acc + Number(s.distractionCount || 0), 0);
      const itemsHtml = items
        .map((s) => {
          const realBreaks = getRealPauseCount(s);
          const distCount = Number(s.distractionCount || 0);
          const ratingLabel = s.focusRating === "distracted" ? "scattered" : s.focusRating;
          const ratingBadge = ratingLabel
            ? `<span class="badge ${s.focusRating === "deep" ? "badge-accent" : s.focusRating === "distracted" ? "badge-amber" : ""}">${escapeHtml(ratingLabel)}</span>`
            : "";
          const modeBadge = s.soloMode ? `<span class="badge">${escapeHtml(MODE_LABELS[s.soloMode] || s.soloMode)}</span>` : "";
          const distBadge = distCount > 0 ? `<span class="badge badge-amber">${distCount} slip${distCount === 1 ? "" : "s"}</span>` : "";
          const statusBadge = s.targetStatus === "completed"
            ? `<span class="badge badge-success">Done</span>`
            : s.targetStatus
              ? `<span class="badge">${escapeHtml(TARGET_STATUS_LABELS[s.targetStatus] || s.targetStatus)}</span>`
              : "";
          const timeRange = s.source === "manual"
            ? "Manual log"
            : `${formatTimeOfDay(s.startedAt)} – ${formatTimeOfDay(s.endedAt)}`;
          const month = (s.localDate || "").slice(0, 7);

          return `
            <article class="session-item">
              <div class="session-main">
                <div>
                  <div class="session-title-row">
                    <span class="session-title">${escapeHtml(s.taskName)}</span>
                    <span class="badge">${escapeHtml(s.category)}</span>
                    ${modeBadge}
                    ${ratingBadge}
                    ${statusBadge}
                    ${distBadge}
                  </div>
                  <div class="session-sub">
                    <span>${escapeHtml(timeRange)}</span>
                    ${realBreaks > 0 ? `<span>${realBreaks} break${realBreaks === 1 ? "" : "s"}</span>` : ""}
                    ${s.targetMinutes > 0 ? `<span>${s.targetMinutes}m target</span>` : ""}
                    ${s.cognitiveLoad ? `<span>${escapeHtml(LOAD_LABELS[s.cognitiveLoad] || s.cognitiveLoad)}</span>` : ""}
                    ${s.mood ? `<span>${escapeHtml(MOOD_LABELS[s.mood] || s.mood)}</span>` : ""}
                  </div>
                </div>
                <div class="session-right">
                  <span class="session-duration">${escapeHtml(formatDurationHuman(s.durationMs))}</span>
                  <button type="button" class="btn btn-ghost btn-sm" data-resume-task="${escapeHtml(s.taskName)}" data-resume-cat="${escapeHtml(s.category)}">Start</button>
                  <button type="button" class="btn btn-ghost btn-sm" data-edit-id="${escapeHtml(s.id)}" data-edit-month="${escapeHtml(month)}">Edit</button>
                  <button type="button" class="btn-danger-ghost" data-delete-id="${escapeHtml(s.id)}" data-delete-month="${escapeHtml(month)}">Delete</button>
                </div>
              </div>
              ${s.note ? `<div class="session-note">${escapeHtml(s.note)}</div>` : ""}
              ${s.nextStep ? `<div class="session-next">Next: ${escapeHtml(s.nextStep)}</div>` : ""}
            </article>
          `;
        })
        .join("");

      return `
        <div class="day-group">
          <div class="day-group-header">
            <span class="day-group-title">${escapeHtml(formatDayHeading(dateStr))}</span>
            <span class="badge">${items.length} run${items.length === 1 ? "" : "s"} · ${escapeHtml(formatDurationHuman(dayTotalMs))}${dayDist > 0 ? ` · ${dayDist} slip${dayDist === 1 ? "" : "s"}` : ""}</span>
          </div>
          <div class="session-list">${itemsHtml}</div>
        </div>
      `;
    })
    .join("");
}

function renderOverviewSubTab(ins) {
  const { summary, recommendation, takeaways, daily14, heatmap30, categories, lab, taskStats, dataQuality } = ins;

  const headline = summary.totalSessions === 0
    ? "Start with one 5-minute block today."
    : summary.floorMetToday
      ? `Daily floor met · ${formatMinutesHuman(summary.todayMinutes)} logged today.`
      : `${formatMinutesHuman(Math.max(0, summary.floorMinutes - summary.todayMinutes))} left to hit today's ${summary.floorMinutes}m floor.`;

  const subline = summary.totalSessions === 0
    ? "Your real consistency, peak hours, and focus habits will appear here automatically."
    : `You showed up ${summary.showUpDays}/${summary.spanDays} days (${summary.showUpRate}%). Median active day is ${formatMinutesHuman(summary.medianDailyMinutes)}.`;

  const applyGoalBtn = summary.goalTooHigh
    ? `<button type="button" class="btn btn-accent btn-sm" data-apply-suggested-goal="${summary.suggestedDailyGoalMinutes}">Set goal to ${formatMinutesHuman(summary.suggestedDailyGoalMinutes)}</button>`
    : "";

  const takeawaysHtml = takeaways
    .map((t) => `<div class="takeaway-item"><strong>${escapeHtml(t.title)}</strong><p>${escapeHtml(t.detail)}</p></div>`)
    .join("");

  const heatmapHtml = heatmap30
    .map((d) => `<div class="heat-cell" data-level="${d.level}" title="${escapeHtml(d.date)}: ${formatMinutesHuman(d.minutes)} (${d.sessions} runs)"></div>`)
    .join("");

  const categoriesHtml = categories.length
    ? categories
        .map(
          (c) => `
          <div>
            <div class="cat-bar-top">
              <strong>${escapeHtml(c.name)}</strong>
              <span class="muted">${formatMinutesHuman(c.minutes)} (${c.sharePercent}%)</span>
            </div>
            <div class="cat-bar-track">
              <div class="cat-bar-fill" style="width: ${Math.max(3, c.sharePercent)}%"></div>
            </div>
          </div>
        `
        )
        .join("")
    : `<p class="muted small">Complete a session to see your mix.</p>`;

  const taskRowsHtml = taskStats.length
    ? taskStats.slice(0, 10)
        .map((t) => {
          const badge = t.count >= 2 && t.trendDirection === "faster"
            ? `<span class="badge badge-success">${Math.abs(t.trendPercent)}% shorter</span>`
            : t.count >= 2 && t.trendDirection === "longer"
              ? `<span class="badge badge-accent">+${t.trendPercent}% deeper</span>`
              : `<span class="badge">${t.count} run${t.count === 1 ? "" : "s"}</span>`;
          return `
            <tr>
              <td>
                <strong>${escapeHtml(t.taskName)}</strong>
                <div class="muted small">${escapeHtml(t.category)}${t.variantCount > 1 ? ` · ${t.variantCount} variants merged` : ""}</div>
              </td>
              <td class="num"><strong>${escapeHtml(formatDurationHuman(t.totalMs))}</strong></td>
              <td class="num">${escapeHtml(formatDurationHuman(t.avgMs))}</td>
              <td class="num">${badge}</td>
            </tr>
          `;
        })
        .join("")
    : `<tr><td colspan="4" class="muted">No tasks yet.</td></tr>`;

  const dqItems = [];
  if (dataQuality?.phantomPauseCount > 0) {
    dqItems.push(`Filtered ${dataQuality.phantomPauseCount} phantom break count${dataQuality.phantomPauseCount === 1 ? "" : "s"} from the old Finish button bug.`);
  }
  if (dataQuality?.zombiePausedSessions?.length > 0) {
    const sample = dataQuality.zombiePausedSessions.map((z) => `${z.taskName} (${formatMinutesHuman(z.pausedMinutes)} paused)`).join(", ");
    dqItems.push(`Long paused timer detected: ${escapeHtml(sample)}.`);
  }
  if (dataQuality?.midnightRollovers > 0) {
    dqItems.push(`${dataQuality.midnightRollovers} earlier session(s) were auto-saved by midnight rollover.`);
  }
  if (dataQuality?.flatDefaultEnergyCount >= 5) {
    dqItems.push(`${dataQuality.flatDefaultEnergyCount} older runs stayed at default Energy 3/3 — Energy is now unset unless tapped so analytics stay honest.`);
  }
  const dqHtml = dqItems.length
    ? `<div class="card dq-card">
         <div class="card-header"><h3>Data Quality Notes</h3><span class="badge badge-amber">Auto-cleaned</span></div>
         <ul class="dq-list">${dqItems.map((x) => `<li>${x}</li>`).join("")}</ul>
       </div>`
    : "";

  const soloText = summary.soloSharePercent !== null ? `${summary.soloSharePercent}%` : "—";
  const soloFoot = summary.soloSharePercent !== null ? "Solo recall share (tagged)" : "Use Solo / Assisted toggle";

  return `
    <div class="hero-summary">
      <div class="hero-summary-top">
        <div>
          <span class="eyebrow">Honest Diagnosis</span>
          <h2 class="hero-headline">${escapeHtml(headline)}</h2>
          <p class="hero-sub">${escapeHtml(subline)}</p>
        </div>
        ${applyGoalBtn}
      </div>
      <div class="takeaways-grid">${takeawaysHtml}</div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Show-Up Rate</div>
        <div class="kpi-value">${summary.showUpRate}%</div>
        <div class="kpi-foot">${summary.showUpDays}/${summary.spanDays} days · Floor streak ${summary.floorStreak}d</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">This Week</div>
        <div class="kpi-value">${escapeHtml(formatMinutesHuman(summary.weekMinutes))}</div>
        <div class="kpi-foot">${summary.weekSessions} runs · Goal ${escapeHtml(formatMinutesHuman(summary.weeklyGoalMinutes))}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Focus Integrity</div>
        <div class="kpi-value">${summary.focusIntegrityScore !== null ? `${summary.focusIntegrityScore}/100` : "—"}</div>
        <div class="kpi-foot">${summary.deepSharePercent !== null ? `${summary.deepSharePercent}% deep` : "Rate on save"} · ${summary.totalDistractions} slip${summary.totalDistractions === 1 ? "" : "s"}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Solo Practice</div>
        <div class="kpi-value">${soloText}</div>
        <div class="kpi-foot">${soloFoot}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Peak vs Danger</div>
        <div class="kpi-value" style="font-size:1.15rem; padding-top:0.2rem;">${escapeHtml(lab?.profile?.peakWindowLabel || "—")}</div>
        <div class="kpi-foot">Drift: ${escapeHtml(lab?.profile?.dangerWindowLabel || "None")}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3>Last 14 Days</h3>
          <span class="badge">Floor ${summary.floorMinutes}m · Goal ${formatMinutesHuman(summary.dailyGoalMinutes)}</span>
        </div>
        ${renderDailyBarChart(daily14, summary.dailyGoalMinutes, summary.floorMinutes)}
      </div>
      <div class="card">
        <div class="card-header">
          <h3>30-Day Consistency</h3>
          <span class="badge">${heatmap30.filter((d) => d.minutes > 0).length}/30 active</span>
        </div>
        <div class="heatmap-grid">${heatmapHtml}</div>
        <p class="muted small" style="margin:0.85rem 0 0;">Best streak: ${summary.bestStreak} days · Median day: ${formatMinutesHuman(summary.medianDailyMinutes)}</p>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3>Hours of Day</h3>
          <span class="badge">Amber = slip cluster</span>
        </div>
        ${renderHourlyRhythmChart(lab?.hourlyLab || [])}
      </div>
      <div class="card">
        <div class="card-header">
          <h3>Where Your Time Goes</h3>
          <span class="badge">${categories.length} categories</span>
        </div>
        <div class="cat-bar-list">${categoriesHtml}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3>Top Tasks (Normalized)</h3>
        <span class="badge">Case &amp; punctuation merged</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Task</th>
              <th class="num">Total</th>
              <th class="num">Average</th>
              <th class="num">Volume</th>
            </tr>
          </thead>
          <tbody>${taskRowsHtml}</tbody>
        </table>
      </div>
    </div>

    ${dqHtml}
  `;
}

function renderLabSubTab(ins) {
  const lab = ins.lab;
  if (!lab) return `<p class="muted">Lab data unavailable.</p>`;
  const { profile, hourlyLab, durationBuckets, targetCalibration, practiceModeStats, moodStats, cognitiveLoadStats, distractionBreakdown, experiments } = lab;

  const statusBadge = {
    validated: { text: "Confirmed on you", cls: "badge-success" },
    contradicted: { text: "Counter-signal", cls: "badge-amber" },
    inconclusive: { text: "Steady / Tied", cls: "" },
    needs_data: { text: "Needs runs", cls: "badge-accent" },
  };

  const experimentsHtml = experiments
    .map((exp) => {
      const st = statusBadge[exp.status] || statusBadge.inconclusive;
      return `
        <article class="exp-card">
          <div class="exp-header">
            <div>
              <a class="exp-study-link" href="${escapeHtml(exp.studyUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(exp.studyRef)}&nbsp;↗</a>
              <h4>${escapeHtml(exp.title)}</h4>
            </div>
            <span class="badge ${st.cls}">${escapeHtml(st.text)}</span>
          </div>
          <p class="exp-hypothesis">${escapeHtml(exp.hypothesis)}</p>
          <div class="exp-arms">
            <div class="exp-arm"><span class="muted">${escapeHtml(exp.controlLabel)}</span><strong>${escapeHtml(exp.controlMetric)}</strong></div>
            <div class="exp-arm"><span class="muted">${escapeHtml(exp.testLabel)}</span><strong>${escapeHtml(exp.testMetric)}</strong></div>
          </div>
          <div class="exp-verdict"><strong>Finding:</strong> ${escapeHtml(exp.verdict)}</div>
          <div class="exp-protocol"><strong>Rule:</strong> ${escapeHtml(exp.protocol)}</div>
        </article>
      `;
    })
    .join("");

  const targetRowsHtml = targetCalibration
    .map((row) => `
      <tr>
        <td><strong>${escapeHtml(row.label)}</strong></td>
        <td class="num">${row.sessions}</td>
        <td class="num">${row.hitRate !== null ? `${row.hitRate}%` : "—"}</td>
        <td class="num">${row.overshootRate !== null ? `${row.overshootRate}%` : "—"}</td>
        <td class="num">${row.deepRate !== null ? `${row.deepRate}%` : "—"}</td>
        <td class="num">${row.distractionsPerHour ?? 0}/hr</td>
      </tr>
    `)
    .join("");

  const modeRowsHtml = practiceModeStats
    .map((row) => `
      <tr>
        <td><strong>${escapeHtml(row.label)}</strong></td>
        <td class="num">${row.sessions}</td>
        <td class="num">${row.sessions ? `${row.avgDurationMin}m` : "—"}</td>
        <td class="num">${row.deepRate !== null ? `${row.deepRate}%` : "—"}</td>
        <td class="num">${row.distractionsPerHour ?? "—"}</td>
      </tr>
    `)
    .join("");

  const moodRowsHtml = moodStats.length
    ? moodStats.map((m) => `
        <tr>
          <td><strong>${escapeHtml(m.label)}</strong></td>
          <td class="num">${m.sessions}</td>
          <td class="num">${m.deepRate !== null ? `${m.deepRate}%` : "—"}</td>
          <td class="num">${m.distractionsPerHour ?? 0}/hr</td>
          <td class="num">${m.integrityScore !== null ? `${m.integrityScore}` : "—"}</td>
        </tr>
      `).join("")
    : `<tr><td colspan="5" class="muted">Optional feelings appear here once logged.</td></tr>`;

  const loadRowsHtml = cognitiveLoadStats
    .map((row) => `
      <tr>
        <td><strong>${escapeHtml(row.label)}</strong></td>
        <td class="num">${row.sessions}</td>
        <td class="num">${row.deepRate !== null ? `${row.deepRate}%` : "—"}</td>
        <td class="num">${row.distractionsPerHour ?? 0}/hr</td>
        <td class="num">${row.integrityScore ?? "—"}</td>
      </tr>
    `)
    .join("");

  const distTagsHtml = distractionBreakdown.tags.length
    ? distractionBreakdown.tags
        .map((t) => `
          <div>
            <div class="cat-bar-top">
              <strong>${escapeHtml(t.label)}</strong>
              <span class="muted">${t.count} (${t.sharePercent}%)</span>
            </div>
            <div class="cat-bar-track"><div class="cat-bar-fill cat-bar-amber" style="width:${Math.max(4, t.sharePercent)}%"></div></div>
          </div>
        `)
        .join("")
    : `<p class="muted small">Tap <strong>Slip</strong> during a session to see what actually breaks your focus.</p>`;

  const leakHtml = (distractionBreakdown.leakBuckets || [])
    .some((b) => b.count > 0)
    ? (distractionBreakdown.leakBuckets || []).map((b) => `
        <div class="exp-arm">
          <span class="muted">${escapeHtml(b.label)}</span>
          <strong>${b.count} slip${b.count === 1 ? "" : "s"}</strong>
        </div>
      `).join("")
    : "";

  return `
    <div class="hero-summary">
      <div class="hero-summary-top">
        <div>
          <span class="eyebrow">Personal Profile</span>
          <h2 class="hero-headline">${escapeHtml(profile.chronotype)}</h2>
          <p class="hero-sub">${escapeHtml(profile.chronotypeDetail)} Golden window: <strong>${escapeHtml(profile.peakWindowLabel)}</strong> · First block median: <strong>${escapeHtml(profile.medianFirstBlockLabel)}</strong> · Sweet spot: <strong>${escapeHtml(profile.ultradianSweetSpotLabel)}</strong></p>
        </div>
        <span class="badge badge-accent">${profile.focusIntegrityScore !== null ? `Integrity ${profile.focusIntegrityScore}/100` : "Calibrating"}</span>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3>Circadian Curve</h3><span class="badge">Teal = deep · Amber = slips</span></div>
        ${renderChronoEnergyChart(hourlyLab)}
      </div>
      <div class="card">
        <div class="card-header"><h3>Ultradian Decay</h3><span class="badge">Length vs Integrity</span></div>
        ${renderFocusDecayChart(durationBuckets)}
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h3>N-of-1 Self-Experiments</h3><span class="badge">Tested on your real logs</span></div>
      <div class="experiments-grid">${experimentsHtml}</div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3>Target Calibration</h3><span class="badge">Hit % &amp; flow overshoot</span></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Target</th><th class="num">Runs</th><th class="num">Hit</th><th class="num">Flow +40%</th><th class="num">Deep</th><th class="num">Slips/hr</th></tr>
            </thead>
            <tbody>${targetRowsHtml}</tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Distraction Anatomy</h3><span class="badge">${distractionBreakdown.totalDistractions} total · ${distractionBreakdown.internalCount} internal</span></div>
        <div class="cat-bar-list">${distTagsHtml}</div>
        ${leakHtml ? `<div class="exp-arms" style="margin-top:1rem;">${leakHtml}</div>` : ""}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3>Active vs Passive &amp; Mode</h3><span class="badge">Solo / Assisted / Passive</span></div>
        <div class="table-wrap" style="margin-bottom:0.85rem;">
          <table class="data-table">
            <thead><tr><th>Mode</th><th class="num">Runs</th><th class="num">Avg</th><th class="num">Deep</th><th class="num">Slips/hr</th></tr></thead>
            <tbody>${modeRowsHtml}</tbody>
          </table>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Load</th><th class="num">Runs</th><th class="num">Deep</th><th class="num">Slips/hr</th><th class="num">Integrity</th></tr></thead>
            <tbody>${loadRowsHtml}</tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Mood vs Output</h3><span class="badge">How you felt starting</span></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Mood</th><th class="num">Runs</th><th class="num">Deep</th><th class="num">Slips/hr</th><th class="num">Integrity</th></tr></thead>
            <tbody>${moodRowsHtml}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderPlaybookSubTab(state, ins) {
  const view = state.playbookView || "how";
  const protocols = ins.lab?.protocols || [];
  const mentors = ins.lab?.mentors || [];
  const studies = ins.lab?.researchStudies || [];

  const subnav = `
    <div class="playbook-filter">
      <div class="segmented" role="tablist" aria-label="Playbook section">
        <button type="button" class="seg-btn ${view === "how" ? "is-active" : ""}" data-playbook-view="how">How to Study</button>
        <button type="button" class="seg-btn ${view === "who" ? "is-active" : ""}" data-playbook-view="who">Who to Study</button>
        <button type="button" class="seg-btn ${view === "research" ? "is-active" : ""}" data-playbook-view="research">Research (${studies.length})</button>
      </div>
    </div>
  `;

  if (view === "who") {
    return `
      ${subnav}
      <div class="hero-summary">
        <span class="eyebrow">World-Class Primary Sources</span>
        <h2 class="hero-headline">Who to study — and how to avoid passive bingeing</h2>
        <p class="hero-sub">Curated for Machine Learning, Data Science, Systems Engineering, and deep problem-solving mastery. Every resource includes an active rule so watching turns into skill.</p>
      </div>
      <div class="mentors-grid">
        ${mentors.map((m) => `
          <article class="mentor-card">
            <span class="mentor-domain">${escapeHtml(m.domain)}</span>
            <h4>${escapeHtml(m.name)}</h4>
            <div class="mentor-work">${escapeHtml(m.work)}</div>
            <p>${escapeHtml(m.why)}</p>
            <p class="muted"><strong>How to study:</strong> ${escapeHtml(m.howToStudy)}</p>
            <div class="study-links">
              <a class="study-link" href="${escapeHtml(m.url)}" target="_blank" rel="noopener noreferrer">Open Resource ↗</a>
              ${m.secondaryUrl ? `<a class="study-link" href="${escapeHtml(m.secondaryUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(m.secondaryLabel || "More")} ↗</a>` : ""}
            </div>
          </article>
        `).join("")}
      </div>
    `;
  }

  if (view === "research") {
    return `
      ${subnav}
      <div class="hero-summary">
        <span class="eyebrow">Evidence Base</span>
        <h2 class="hero-headline">${studies.length} Peer-Reviewed Studies Behind This Clock</h2>
        <p class="hero-sub">No productivity myths. Every mechanic — the 5m Ignition, Floor streak, Solo mode, Slip tag, and Next Step — traces back to published cognitive and behavioral science.</p>
      </div>
      <div class="studies-grid">
        ${studies.map((st) => `
          <article class="study-card">
            <div class="study-meta">${escapeHtml(st.authors)} · ${escapeHtml(st.venue)}</div>
            <h4><a class="study-title-link" href="${escapeHtml(st.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(st.title)}</a></h4>
            <p><strong>Finding:</strong> ${escapeHtml(st.keyFinding)}</p>
            <p class="muted"><strong>In Study Clock:</strong> ${escapeHtml(st.labUsage)}</p>
            <div class="study-links">
              <a class="study-link" href="${escapeHtml(st.url)}" target="_blank" rel="noopener noreferrer">Paper ↗</a>
              ${st.pdfUrl ? `<a class="study-link" href="${escapeHtml(st.pdfUrl)}" target="_blank" rel="noopener noreferrer">Author PDF ↗</a>` : ""}
            </div>
          </article>
        `).join("")}
      </div>
    `;
  }

  return `
    ${subnav}
    <div class="hero-summary">
      <span class="eyebrow">Anti-Procrastination Operating System</span>
      <h2 class="hero-headline">How to show up consistently and become elite</h2>
      <p class="hero-sub">Built specifically for fighting perfectionism, avoiding AI-crutch illusions, eliminating night-time drift, and turning small daily blocks into compounding mastery.</p>
    </div>
    <div class="protocol-grid">
      ${protocols.map((p) => `
        <article class="protocol-card">
          <span class="protocol-step">PROTOCOL ${escapeHtml(p.step)}</span>
          <h4>${escapeHtml(p.title)}</h4>
          <p class="muted">${escapeHtml(p.problem)}</p>
          <p><strong>Do this:</strong> ${escapeHtml(p.rule)}</p>
          <div class="study-links">
            <a class="study-link" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.cite)}&nbsp;↗</a>
          </div>
        </article>
      `).join("")}
    </div>
  `;
}

function buildMarkdownReport(report, kindLabel) {
  const lines = [
    `# ${kindLabel} Study Report — ${report.label}`,
    "",
    `- **Volume:** ${formatMinutesHuman(report.totalMinutes)} (${report.sessions} runs across ${report.activeDays} active days)`,
    `- **Floor Days Hit:** ${report.floorHitDays ?? report.activeDays}`,
    `- **Goal Attainment:** ${report.goalPercent}% of ${formatMinutesHuman(report.goalMinutes)}`,
    `- **Focus Integrity:** ${report.integrityScore !== null ? `${report.integrityScore}/100` : "—"}`,
    `- **Deep Share:** ${report.deepRate !== null ? `${report.deepRate}%` : "—"}`,
    `- **Solo Share:** ${report.soloSharePercent !== null ? `${report.soloSharePercent}%` : "untagged"}`,
    `- **Slips:** ${report.distractions} (${report.distractionsPerHour ?? 0}/hr)`,
    `- **Peak Hour:** ${fmtHourShort(report.peakHour)}`,
    "",
    "## Summary",
    report.diagnosis,
  ];
  if (report.topTasks?.length) {
    lines.push("", "## Top Tasks");
    for (const t of report.topTasks) lines.push(`- ${t.name}: ${formatMinutesHuman(t.minutes)}`);
  }
  return lines.join("\n");
}

function renderReportsSubTab(state, ins) {
  const reportsObj = ins.reports || { weekly: [], monthly: [] };
  const kind = state.reportKind === "monthly" ? "monthly" : "weekly";
  const list = kind === "monthly" ? reportsObj.monthly : reportsObj.weekly;
  if (!list.length) return `<div class="card"><p class="muted">No reports yet.</p></div>`;

  const selectedId = kind === "monthly" ? state.selectedMonthlyId : state.selectedWeeklyId;
  const current = list.find((r) => r.id === selectedId) || list[0];
  const options = list.map((r) => `<option value="${escapeHtml(r.id)}" ${r.id === current.id ? "selected" : ""}>${escapeHtml(r.label)} (${formatMinutesHuman(r.totalMinutes)})</option>`).join("");
  const md = buildMarkdownReport(current, kind === "monthly" ? "Monthly" : "Weekly");

  return `
    <div class="section-toolbar">
      <div class="toolbar-left">
        <div class="segmented">
          <button type="button" class="seg-btn ${kind === "weekly" ? "is-active" : ""}" data-report-kind="weekly">Weekly</button>
          <button type="button" class="seg-btn ${kind === "monthly" ? "is-active" : ""}" data-report-kind="monthly">Monthly</button>
        </div>
        <select class="select" data-report-select="1">${options}</select>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" data-copy-report="${escapeHtml(md)}">Copy Markdown</button>
    </div>

    <div class="hero-summary">
      <span class="eyebrow">${kind === "monthly" ? "Monthly Report" : "Weekly Report"}</span>
      <h2 class="hero-headline">${escapeHtml(current.label)}</h2>
      <p class="hero-sub">${escapeHtml(current.diagnosis)}</p>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Volume</div><div class="kpi-value">${escapeHtml(formatMinutesHuman(current.totalMinutes))}</div><div class="kpi-foot">${current.goalPercent}% of ${formatMinutesHuman(current.goalMinutes)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Active Days</div><div class="kpi-value">${current.activeDays}</div><div class="kpi-foot">${current.floorHitDays ?? current.activeDays} hit daily floor</div></div>
      <div class="kpi-card"><div class="kpi-label">Integrity</div><div class="kpi-value">${current.integrityScore !== null ? `${current.integrityScore}/100` : "—"}</div><div class="kpi-foot">${current.deepRate !== null ? `${current.deepRate}% deep` : "—"}</div></div>
      <div class="kpi-card"><div class="kpi-label">Slips</div><div class="kpi-value">${current.distractions}</div><div class="kpi-foot">${current.distractionsPerHour ?? 0}/hr · Peak ${fmtHourShort(current.peakHour)}</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3>Categories</h3></div>
        <div class="cat-bar-list">
          ${current.topCategories.length
            ? current.topCategories.map((c) => `
                <div>
                  <div class="cat-bar-top"><strong>${escapeHtml(c.name)}</strong><span class="muted">${formatMinutesHuman(c.minutes)} (${c.sharePercent}%)</span></div>
                  <div class="cat-bar-track"><div class="cat-bar-fill" style="width:${Math.max(4, c.sharePercent)}%"></div></div>
                </div>
              `).join("")
            : `<p class="muted small">No activity.</p>`}
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3>Top Tasks</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Task</th><th class="num">Time</th></tr></thead>
            <tbody>
              ${current.topTasks.length
                ? current.topTasks.map((t) => `<tr><td><strong>${escapeHtml(t.name)}</strong></td><td class="num">${formatMinutesHuman(t.minutes)}</td></tr>`).join("")
                : `<tr><td colspan="2" class="muted">No tasks.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function renderInsightsView(state) {
  const container = $("#insights-container");
  const ins = state.insights;
  if (!ins || !container) return;
  const activeSubTab = state.insightsTab || "overview";

  const navHtml = `
    <div class="insights-subnav">
      <div class="segmented" role="tablist" aria-label="Insights views">
        <button type="button" class="seg-btn ${activeSubTab === "overview" ? "is-active" : ""}" data-insights-tab="overview">Overview</button>
        <button type="button" class="seg-btn ${activeSubTab === "lab" ? "is-active" : ""}" data-insights-tab="lab">Focus Lab</button>
        <button type="button" class="seg-btn ${activeSubTab === "playbook" ? "is-active" : ""}" data-insights-tab="playbook">Playbook</button>
        <button type="button" class="seg-btn ${activeSubTab === "reports" ? "is-active" : ""}" data-insights-tab="reports">Reports</button>
      </div>
    </div>
  `;

  let body = "";
  if (activeSubTab === "lab") body = renderLabSubTab(ins);
  else if (activeSubTab === "playbook") body = renderPlaybookSubTab(state, ins);
  else if (activeSubTab === "reports") body = renderReportsSubTab(state, ins);
  else body = renderOverviewSubTab(ins);

  container.innerHTML = `${navHtml}${body}`;
}
