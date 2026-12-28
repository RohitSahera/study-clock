// Precision SVG chart builders (theme-aware, minimal, high-signal)

function fmtMinutesShort(mins) {
  const m = Math.round(mins);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

export function renderDailyBarChart(daily14, dailyGoalMinutes, floorMinutes = 25) {
  if (!Array.isArray(daily14) || daily14.length === 0) {
    return `<p class="muted small">No activity yet.</p>`;
  }

  const width = 560;
  const height = 210;
  const padLeft = 38;
  const padRight = 14;
  const padTop = 20;
  const padBottom = 30;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxMinutes = Math.max(dailyGoalMinutes * 1.12, ...daily14.map((d) => d.minutes), 60);
  const barStep = chartW / daily14.length;
  const barW = Math.max(12, barStep * 0.56);
  const goalY = padTop + chartH - (dailyGoalMinutes / maxMinutes) * chartH;
  const floorY = padTop + chartH - (floorMinutes / maxMinutes) * chartH;

  const barsSvg = daily14
    .map((d, idx) => {
      const x = padLeft + idx * barStep + (barStep - barW) / 2;
      const barH = Math.max(d.minutes > 0 ? 4 : 2, (d.minutes / maxMinutes) * chartH);
      const y = padTop + chartH - barH;
      const hitGoal = d.minutes >= dailyGoalMinutes;
      const hitFloor = d.minutes >= floorMinutes;
      const label = d.date.slice(5);
      const showLabel = idx % 2 === 0 || idx === daily14.length - 1;
      const fill = d.minutes === 0
        ? "var(--surface-subtle)"
        : hitGoal
          ? "var(--accent)"
          : hitFloor
            ? "color-mix(in srgb, var(--accent) 56%, var(--surface))"
            : "color-mix(in srgb, var(--accent) 28%, var(--surface-subtle))";

      return `
        <g>
          <title>${d.date}: ${fmtMinutesShort(d.minutes)} (${d.sessions} run${d.sessions === 1 ? "" : "s"})</title>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="5" fill="${fill}" />
          ${showLabel ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="10" fill="var(--muted)">${label}</text>` : ""}
        </g>
      `;
    })
    .join("");

  const midHours = Math.round((maxMinutes / 2 / 60) * 10) / 10;
  const maxHours = Math.round((maxMinutes / 60) * 10) / 10;

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="14-day study minutes chart">
      <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - padRight}" y2="${padTop + chartH}" stroke="var(--border)" stroke-width="1" />
      <line x1="${padLeft}" y1="${padTop + chartH / 2}" x2="${width - padRight}" y2="${padTop + chartH / 2}" stroke="var(--border)" stroke-dasharray="3 3" stroke-width="1" />
      <text x="${padLeft - 6}" y="${padTop + chartH + 3}" text-anchor="end" font-size="10" fill="var(--muted)">0h</text>
      <text x="${padLeft - 6}" y="${padTop + chartH / 2 + 3}" text-anchor="end" font-size="10" fill="var(--muted)">${midHours}h</text>
      <text x="${padLeft - 6}" y="${padTop + 6}" text-anchor="end" font-size="10" fill="var(--muted)">${maxHours}h</text>
      ${barsSvg}
      <line x1="${padLeft}" y1="${floorY.toFixed(1)}" x2="${width - padRight}" y2="${floorY.toFixed(1)}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 3" opacity="0.65" />
      <text x="${padLeft + 4}" y="${Math.max(12, floorY - 4).toFixed(1)}" font-size="9.5" fill="var(--muted)">Floor ${floorMinutes}m</text>
      <line x1="${padLeft}" y1="${goalY.toFixed(1)}" x2="${width - padRight}" y2="${goalY.toFixed(1)}" stroke="var(--amber)" stroke-width="1.3" stroke-dasharray="4 4" />
      <text x="${width - padRight}" y="${Math.max(12, goalY - 5).toFixed(1)}" text-anchor="end" font-size="9.5" font-weight="600" fill="var(--amber)">Goal ${fmtMinutesShort(dailyGoalMinutes)}</text>
    </svg>
  `;
}

export function renderHourlyRhythmChart(hourlyLab) {
  const width = 480;
  const height = 165;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 16;
  const padBottom = 26;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const list = Array.isArray(hourlyLab) ? hourlyLab : [];
  const maxMins = Math.max(...list.map((h) => h.minutes || 0), 10);
  const step = chartW / 24;
  const barW = Math.max(8, step * 0.64);

  const bars = list
    .map((obj, h) => {
      const mins = obj.minutes || 0;
      const hasDanger = (obj.distractions || 0) >= 2;
      const x = padLeft + h * step + (step - barW) / 2;
      const barH = mins > 0 ? Math.max(4, (mins / maxMins) * chartH) : 2;
      const y = padTop + chartH - barH;
      const fill = mins === 0
        ? "var(--surface-subtle)"
        : hasDanger
          ? "var(--amber)"
          : "var(--accent)";
      const showHour = h % 3 === 0;
      const label = h === 0 ? "12a" : h === 12 ? "12p" : h < 12 ? `${h}a` : `${h - 12}p`;
      return `
        <g>
          <title>${String(h).padStart(2, "0")}:00 — ${fmtMinutesShort(mins)} · ${obj.sessions} run(s)${obj.distractions ? ` · ${obj.distractions} slips` : ""}</title>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="3" fill="${fill}" />
          ${showHour ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="10" fill="var(--muted)">${label}</text>` : ""}
        </g>
      `;
    })
    .join("");

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Hourly focus volume and distraction chart">
      ${bars}
    </svg>
  `;
}

export function renderChronoEnergyChart(hourlyLab) {
  if (!Array.isArray(hourlyLab) || hourlyLab.length === 0) {
    return `<p class="muted small">Log sessions to map your circadian rhythm.</p>`;
  }

  const width = 560;
  const height = 190;
  const padLeft = 24;
  const padRight = 24;
  const padTop = 18;
  const padBottom = 28;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxMinutes = Math.max(...hourlyLab.map((h) => h.minutes || 0), 30);
  const step = chartW / 24;
  const barW = Math.max(9, step * 0.58);

  const energyPoints = [];
  const bars = hourlyLab
    .map((hObj, h) => {
      const mins = hObj.minutes || 0;
      const x = padLeft + h * step + (step - barW) / 2;
      const barH = mins > 0 ? Math.max(4, (mins / maxMinutes) * chartH) : 2;
      const y = padTop + chartH - barH;
      const hasDanger = (hObj.distractions || 0) >= 2;
      const isDeep = hObj.deepRate !== null && hObj.deepRate >= 65;
      const fill = mins === 0
        ? "var(--surface-subtle)"
        : hasDanger
          ? "var(--amber)"
          : isDeep
            ? "var(--accent)"
            : "color-mix(in srgb, var(--accent) 52%, var(--surface))";
      const showHour = h % 3 === 0;
      const label = h === 0 ? "12a" : h === 12 ? "12p" : h < 12 ? `${h}a` : `${h - 12}p`;

      if (typeof hObj.avgEnergyStart === "number") {
        const cx = x + barW / 2;
        const cy = padTop + chartH - ((hObj.avgEnergyStart - 1) / 4) * (chartH * 0.85);
        energyPoints.push({ cx, cy, val: hObj.avgEnergyStart, h });
      }

      return `
        <g>
          <title>${String(h).padStart(2, "0")}:00 — ${fmtMinutesShort(mins)} (${hObj.sessions} runs${hObj.deepRate !== null ? `, ${hObj.deepRate}% deep` : ""}${hObj.distractions ? `, ${hObj.distractions} slips` : ""})</title>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="3" fill="${fill}" />
          ${showHour ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="10" fill="var(--muted)">${label}</text>` : ""}
        </g>
      `;
    })
    .join("");

  let energyLineSvg = "";
  if (energyPoints.length >= 2) {
    const pathD = energyPoints.map((pt, i) => `${i === 0 ? "M" : "L"}${pt.cx.toFixed(1)},${pt.cy.toFixed(1)}`).join(" ");
    const dots = energyPoints
      .map((pt) => `<circle cx="${pt.cx.toFixed(1)}" cy="${pt.cy.toFixed(1)}" r="3" fill="var(--ink)" stroke="var(--surface)" stroke-width="1.4"><title>${pt.h}:00 energy ${pt.val}/5</title></circle>`)
      .join("");
    energyLineSvg = `<path d="${pathD}" fill="none" stroke="var(--ink)" stroke-width="1.6" stroke-dasharray="3 3" opacity="0.55" />${dots}`;
  }

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="24-hour chronobiology focus chart">
      <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - padRight}" y2="${padTop + chartH}" stroke="var(--border)" stroke-width="1" />
      ${bars}
      ${energyLineSvg}
    </svg>
  `;
}

export function renderFocusDecayChart(durationBuckets) {
  if (!Array.isArray(durationBuckets) || durationBuckets.every((b) => b.sessions === 0)) {
    return `<p class="muted small">Complete sessions of varied lengths to map focus integrity by duration.</p>`;
  }

  const width = 480;
  const height = 185;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 20;
  const padBottom = 30;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const step = chartW / durationBuckets.length;
  const barW = Math.max(28, step * 0.48);

  const cols = durationBuckets
    .map((b, i) => {
      const x = padLeft + i * step + (step - barW) / 2;
      const score = b.integrityScore ?? 0;
      const hasData = b.sessions > 0 && b.integrityScore !== null;
      const barH = hasData ? Math.max(6, (score / 100) * chartH) : 3;
      const y = padTop + chartH - barH;
      const fill = !hasData
        ? "var(--surface-subtle)"
        : score >= 82
          ? "var(--accent)"
          : score >= 62
            ? "color-mix(in srgb, var(--accent) 55%, var(--surface))"
            : "var(--amber)";

      return `
        <g>
          <title>${b.label}: ${b.sessions} run(s)${hasData ? ` · Integrity ${score}/100` : ""}${b.distractionsPerHour !== null ? ` · ${b.distractionsPerHour}/hr slips` : ""}</title>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="6" fill="${fill}" />
          ${hasData ? `<text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(13, y - 5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--ink)">${score}</text>` : ""}
          <text x="${(x + barW / 2).toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="10" fill="var(--muted)">${b.label}</text>
        </g>
      `;
    })
    .join("");

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Session length vs Focus Integrity">
      <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - padRight}" y2="${padTop + chartH}" stroke="var(--border)" stroke-width="1" />
      <line x1="${padLeft}" y1="${padTop + chartH / 2}" x2="${width - padRight}" y2="${padTop + chartH / 2}" stroke="var(--border)" stroke-dasharray="3 3" stroke-width="1" />
      <text x="${padLeft - 6}" y="${padTop + chartH + 3}" text-anchor="end" font-size="10" fill="var(--muted)">0</text>
      <text x="${padLeft - 6}" y="${padTop + chartH / 2 + 3}" text-anchor="end" font-size="10" fill="var(--muted)">50</text>
      <text x="${padLeft - 6}" y="${padTop + 6}" text-anchor="end" font-size="10" fill="var(--muted)">100</text>
      ${cols}
    </svg>
  `;
}
