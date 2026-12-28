import { renderSpriteMarkup } from "./avatar.js";

function esc(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function pct(val, max) {
  const m = Math.max(1, Number(max) || 1);
  return Math.max(0, Math.min(100, Math.round(((Number(val) || 0) / m) * 100)));
}

function formatDayChip(dayIndex) {
  return ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][dayIndex] || "";
}

function formatStatBadges(bonuses = {}) {
  const parts = [];
  for (const [k, label] of [
    ["str", "STR"],
    ["int", "INT"],
    ["con", "CON"],
    ["per", "PER"],
  ]) {
    const val = Number(bonuses[k]) || 0;
    if (val > 0) parts.push(`+${val} ${label}`);
  }
  return parts.join(" · ") || "Cosmetic";
}

function formatRelTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function renderHeroHud(rpg, { compact = false, moodText = "Focused & ready" } = {}) {
  if (!rpg?.hero) return "";
  const h = rpg.hero;
  const hpPct = pct(h.hp, h.maxHp);
  const xpPct = pct(h.xp, h.xpToNext);
  const mpPct = pct(h.mp, h.maxMp);
  const pts = Number(h.unallocatedStatPoints) || 0;

  if (compact) {
    return `
      <div class="hero-hud-compact-row">
        <div class="hero-hud-compact-id">
          ${renderSpriteMarkup("mage-sprite-xs", `${esc(h.name)} sprite`)}
          <div>
            <strong>${esc(h.name)}</strong>
            <span class="level-pill">Lv ${h.level}</span>
            <span class="muted small">${esc(h.title)}</span>
          </div>
        </div>
        <div class="hero-hud-compact-bars">
          <span class="hud-mini-pill hp" title="HP ${h.hp}/${h.maxHp}">❤️ ${h.hp}/${h.maxHp}</span>
          <span class="hud-mini-pill xp" title="XP ${h.xp}/${h.xpToNext}">⭐ ${h.xp}/${h.xpToNext}</span>
          <span class="hud-mini-pill mp" title="MP ${h.mp}/${h.maxMp}">💧 ${h.mp}/${h.maxMp}</span>
          <span class="hud-mini-pill gold" title="Gold">🪙 ${h.gold}</span>
          <span class="hud-mini-pill shield" title="Streak Shields">🛡️ ${h.streakShields}</span>
          ${pts > 0 ? `<button type="button" class="hud-stat-alert" data-hud-action="open-hero">+${pts} Stat</button>` : ""}
        </div>
        <div class="hero-hud-controls">
          <button type="button" class="btn btn-ghost btn-sm" data-hud-action="toggle-compact" title="Expand companion bar">▾ Expand</button>
        </div>
      </div>
    `;
  }

  return `
    <div class="hero-hud-grid">
      <div class="hero-hud-avatar-wrap">
        <button type="button" class="hero-avatar-stage" data-hud-action="open-hero" title="Open Hero &amp; Shop">
          ${renderSpriteMarkup("mage-sprite-sm", `${esc(h.name)} sprite`)}
        </button>
        <div class="hero-identity">
          <div class="hero-name-row">
            <strong>${esc(h.name)}</strong>
            <span class="level-pill">Lv ${h.level}</span>
          </div>
          <div class="hero-title-row">
            <span class="muted small">${esc(h.title)}</span>
            <span class="hero-mood-pill">${esc(moodText)}</span>
          </div>
          <div class="hero-equipped-mini">
            ${h.equippedItems?.weapon ? `<span title="${esc(h.equippedItems.weapon.name)}">${h.equippedItems.weapon.icon}</span>` : ""}
            ${h.equippedItems?.armor ? `<span title="${esc(h.equippedItems.armor.name)}">${h.equippedItems.armor.icon}</span>` : ""}
            ${h.equippedItems?.helm ? `<span title="${esc(h.equippedItems.helm.name)}">${h.equippedItems.helm.icon}</span>` : ""}
            ${h.equippedItems?.accessory ? `<span title="${esc(h.equippedItems.accessory.name)}">${h.equippedItems.accessory.icon}</span>` : ""}
          </div>
        </div>
      </div>

      <div class="hero-hud-bars">
        <div class="rpg-bar-row">
          <div class="rpg-bar-label"><span>❤️ Health</span><span>${h.hp} / ${h.maxHp}</span></div>
          <div class="rpg-bar-track"><div class="rpg-bar-fill bar-hp" style="width:${hpPct}%"></div></div>
        </div>
        <div class="rpg-bar-row">
          <div class="rpg-bar-label"><span>⭐ Experience</span><span>${h.xp} / ${h.xpToNext}</span></div>
          <div class="rpg-bar-track"><div class="rpg-bar-fill bar-xp" style="width:${xpPct}%"></div></div>
        </div>
        <div class="rpg-bar-row">
          <div class="rpg-bar-label"><span>💧 Mana</span><span>${h.mp} / ${h.maxMp}</span></div>
          <div class="rpg-bar-track"><div class="rpg-bar-fill bar-mp" style="width:${mpPct}%"></div></div>
        </div>
      </div>

      <div class="hero-hud-right">
        <div class="hero-economy-chips">
          <span class="eco-chip gold" title="Gold earned from study &amp; quests">🪙 <strong>${h.gold}</strong> Gold</span>
          <span class="eco-chip shield" title="Protects streaks on missed dailies at dawn">🛡️ <strong>${h.streakShields}</strong> Shields</span>
          ${pts > 0 ? `<button type="button" class="hud-stat-alert" data-hud-action="open-hero">+${pts} Stat Point${pts > 1 ? "s" : ""}</button>` : ""}
        </div>
        <div class="hero-hud-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-hud-action="dawn-cron" title="Run dawn daily settlement check">🌅 Dawn Check</button>
          <button type="button" class="btn btn-ghost btn-sm" data-hud-action="toggle-compact" title="Collapse companion bar">▴ Compact</button>
        </div>
      </div>
    </div>
  `;
}

function renderTags(tags = []) {
  if (!Array.isArray(tags) || tags.length === 0) return "";
  return `<div class="rpg-tags">${tags
    .map((t) => `<button type="button" class="rpg-tag-chip" data-rpg-tag="${esc(t)}">#${esc(t)}</button>`)
    .join("")}</div>`;
}

function renderChecklist(type, task, expandedSet) {
  const list = Array.isArray(task.checklist) ? task.checklist : [];
  if (list.length === 0) return "";
  const doneCount = list.filter((c) => c.completed).length;
  const isOpen = expandedSet.has(task.id);
  return `
    <div class="rpg-checklist-wrap">
      <button type="button" class="rpg-checklist-toggle" data-rpg-action="toggle-checklist-open" data-id="${esc(task.id)}">
        <span>${isOpen ? "▾" : "▸"} Checklist ${doneCount}/${list.length}</span>
      </button>
      ${
        isOpen
          ? `<div class="rpg-checklist-items">
              ${list
                .map(
                  (c) => `
                <label class="rpg-chk-item ${c.completed ? "is-done" : ""}">
                  <input type="checkbox" ${c.completed ? "checked" : ""} data-rpg-action="toggle-chk" data-type="${type}" data-id="${esc(task.id)}" data-chk-id="${esc(c.id)}" />
                  <span>${esc(c.text)}</span>
                </label>`
                )
                .join("")}
            </div>`
          : ""
      }
    </div>
  `;
}

function renderHabitCard(habit) {
  return `
    <article class="rpg-card tier-${esc(habit.tier || "neutral")}" data-task-id="${esc(habit.id)}">
      <div class="rpg-habit-rails">
        <button type="button" class="rpg-rail-btn rail-up ${habit.up ? "" : "is-disabled"}" ${
    habit.up ? "" : "disabled"
  } data-rpg-action="score-habit" data-id="${esc(habit.id)}" data-dir="up" title="Score positive habit (+)">+</button>
      </div>
      <div class="rpg-card-body">
        <div class="rpg-card-head">
          <h4 class="rpg-card-title">${esc(habit.title)}</h4>
          <button type="button" class="rpg-edit-btn" data-rpg-action="edit-task" data-type="habit" data-id="${esc(habit.id)}" title="Edit habit">⋯</button>
        </div>
        ${habit.notes ? `<p class="rpg-card-notes">${esc(habit.notes)}</p>` : ""}
        <div class="rpg-card-meta">
          <span class="rpg-diff-badge diff-${esc(habit.difficulty)}">${esc(habit.difficulty)}</span>
          <span class="muted small">+${habit.counterUp || 0} / -${habit.counterDown || 0}</span>
        </div>
        ${renderTags(habit.tags)}
      </div>
      <div class="rpg-habit-rails">
        <button type="button" class="rpg-rail-btn rail-down ${habit.down ? "" : "is-disabled"}" ${
    habit.down ? "" : "disabled"
  } data-rpg-action="score-habit" data-id="${esc(habit.id)}" data-dir="down" title="Score negative slip (-)">−</button>
      </div>
    </article>
  `;
}

function renderDailyCard(daily, expandedChecklists) {
  const days = Array.isArray(daily.daysOfWeek) ? daily.daysOfWeek : [0, 1, 2, 3, 4, 5, 6];
  const scheduleText =
    days.length === 7 ? "Every day" : days.map((d) => formatDayChip(d)).join(" ");

  return `
    <article class="rpg-card tier-${esc(daily.tier || "neutral")} ${daily.completed ? "is-completed" : ""} ${
    daily.dueToday ? "" : "is-not-due"
  }" data-task-id="${esc(daily.id)}">
      <div class="rpg-check-rail">
        <button type="button" class="rpg-check-box ${daily.completed ? "is-checked" : ""}" data-rpg-action="toggle-daily" data-id="${esc(
    daily.id
  )}" aria-label="Toggle daily completion">
          ${daily.completed ? "✓" : ""}
        </button>
      </div>
      <div class="rpg-card-body">
        <div class="rpg-card-head">
          <h4 class="rpg-card-title">${esc(daily.title)}</h4>
          <button type="button" class="rpg-edit-btn" data-rpg-action="edit-task" data-type="daily" data-id="${esc(daily.id)}" title="Edit daily">⋯</button>
        </div>
        ${daily.notes ? `<p class="rpg-card-notes">${esc(daily.notes)}</p>` : ""}
        <div class="rpg-card-meta">
          <span class="rpg-streak-badge" title="Current streak">🔥 ${daily.streak || 0}</span>
          <span class="rpg-diff-badge diff-${esc(daily.difficulty)}">${esc(daily.difficulty)}</span>
          <span class="muted small">${daily.dueToday ? "Due today" : "Rest day"} · ${esc(scheduleText)}</span>
        </div>
        ${renderChecklist("daily", daily, expandedChecklists)}
        ${renderTags(daily.tags)}
      </div>
    </article>
  `;
}

function renderTodoCard(todo, expandedChecklists) {
  return `
    <article class="rpg-card tier-${esc(todo.tier || "neutral")} ${todo.completed ? "is-completed" : ""}" data-task-id="${esc(todo.id)}">
      <div class="rpg-check-rail">
        <button type="button" class="rpg-check-box ${todo.completed ? "is-checked" : ""}" data-rpg-action="toggle-todo" data-id="${esc(
    todo.id
  )}" aria-label="Toggle To-Do completion">
          ${todo.completed ? "✓" : ""}
        </button>
      </div>
      <div class="rpg-card-body">
        <div class="rpg-card-head">
          <h4 class="rpg-card-title">${esc(todo.title)}</h4>
          <button type="button" class="rpg-edit-btn" data-rpg-action="edit-task" data-type="todo" data-id="${esc(todo.id)}" title="Edit To-Do">⋯</button>
        </div>
        ${todo.notes ? `<p class="rpg-card-notes">${esc(todo.notes)}</p>` : ""}
        <div class="rpg-card-meta">
          <span class="rpg-diff-badge diff-${esc(todo.difficulty)}">${esc(todo.difficulty)}</span>
          ${todo.dueDate ? `<span class="rpg-due-pill">Due ${esc(todo.dueDate)}</span>` : ""}
        </div>
        ${renderChecklist("todo", todo, expandedChecklists)}
        ${renderTags(todo.tags)}
      </div>
    </article>
  `;
}

function renderRewardCard(reward, gold) {
  const canAfford = Number(gold) >= Number(reward.cost);
  return `
    <article class="rpg-card tier-reward" data-task-id="${esc(reward.id)}">
      <div class="rpg-card-body">
        <div class="rpg-card-head">
          <h4 class="rpg-card-title">${esc(reward.title)}</h4>
          <button type="button" class="rpg-edit-btn" data-rpg-action="edit-task" data-type="reward" data-id="${esc(reward.id)}" title="Edit reward">⋯</button>
        </div>
        ${reward.notes ? `<p class="rpg-card-notes">${esc(reward.notes)}</p>` : ""}
        ${renderTags(reward.tags)}
      </div>
      <div class="rpg-reward-rail">
        <button type="button" class="rpg-buy-btn ${canAfford ? "" : "is-locked"}" data-rpg-action="buy-reward" data-id="${esc(
    reward.id
  )}" title="Claim reward">
          <span class="coin-icon">🪙</span>
          <span>${reward.cost}</span>
        </button>
      </div>
    </article>
  `;
}

export function renderTasksBoardView(rpg, state = {}) {
  if (!rpg?.tasks) return `<div class="panel muted">Loading quests...</div>`;
  const search = (state.rpgSearch || "").trim().toLowerCase();
  const tag = (state.rpgTag || "").trim().toLowerCase();
  const colFilter = state.rpgColFilter || { dailies: "all", todos: "active" };
  const expandedChecklists = state.expandedChecklists || new Set();

  const matchesFilter = (task) => {
    if (tag && (!Array.isArray(task.tags) || !task.tags.includes(tag))) return false;
    if (!search) return true;
    const hay = `${task.title || ""} ${task.notes || ""} ${(task.tags || []).join(" ")}`.toLowerCase();
    return hay.includes(search);
  };

  const allTags = Array.from(
    new Set([
      ...(rpg.tasks.habits || []).flatMap((t) => t.tags || []),
      ...(rpg.tasks.dailies || []).flatMap((t) => t.tags || []),
      ...(rpg.tasks.todos || []).flatMap((t) => t.tags || []),
      ...(rpg.tasks.rewards || []).flatMap((t) => t.tags || []),
    ])
  ).sort();

  const habits = (rpg.tasks.habits || []).filter(matchesFilter);

  const dailies = (rpg.tasks.dailies || []).filter((d) => {
    if (!matchesFilter(d)) return false;
    if (colFilter.dailies === "due") return d.dueToday && !d.completed;
    if (colFilter.dailies === "done") return d.completed;
    return true;
  });

  const todos = (rpg.tasks.todos || []).filter((t) => {
    if (!matchesFilter(t)) return false;
    if (colFilter.todos === "active") return !t.completed;
    if (colFilter.todos === "done") return t.completed;
    return true;
  });

  const rewards = (rpg.tasks.rewards || []).filter(matchesFilter);
  const hero = rpg.hero || {};
  const owned = new Set(hero.ownedGear || []);
  const previewGear = (rpg.catalog?.gear || []).filter((g) => !owned.has(g.id)).slice(0, 2);
  const previewPotions = (rpg.catalog?.potions || []).slice(0, 2);

  return `
    <div class="rpg-toolbar">
      <div class="rpg-search-wrap">
        <input id="rpg-search-input" type="search" class="input" placeholder="Search quests, notes, or #tags..." value="${esc(
          state.rpgSearch || ""
        )}" />
      </div>
      <div class="rpg-tag-bar">
        <button type="button" class="pill ${!tag ? "is-selected" : ""}" data-rpg-tag="">All Tags</button>
        ${allTags
          .map(
            (t) =>
              `<button type="button" class="pill ${tag === t ? "is-selected" : ""}" data-rpg-tag="${esc(t)}">#${esc(t)}</button>`
          )
          .join("")}
      </div>
    </div>

    <div class="rpg-board">
      <!-- HABITS -->
      <section class="rpg-col">
        <header class="rpg-col-head">
          <div>
            <h3>Habits</h3>
            <span class="muted small">Build focus discipline</span>
          </div>
          <span class="col-count">${habits.length}</span>
        </header>
        <form class="rpg-quick-add" data-quick-type="habit">
          <input type="text" class="input" placeholder="+ Add Habit..." required maxlength="140" />
          <button type="submit" class="btn btn-primary btn-sm">Add</button>
        </form>
        <div class="rpg-col-list">
          ${
            habits.length > 0
              ? habits.map(renderHabitCard).join("")
              : `<div class="rpg-empty muted small">No matching habits. Add one above!</div>`
          }
        </div>
      </section>

      <!-- DAILIES -->
      <section class="rpg-col">
        <header class="rpg-col-head">
          <div>
            <h3>Dailies</h3>
            <span class="muted small">Due each scheduled day</span>
          </div>
          <div class="col-subfilters">
            <button type="button" class="mini-tab ${colFilter.dailies === "all" ? "is-active" : ""}" data-col-filter="dailies:all">All</button>
            <button type="button" class="mini-tab ${colFilter.dailies === "due" ? "is-active" : ""}" data-col-filter="dailies:due">Due</button>
            <button type="button" class="mini-tab ${colFilter.dailies === "done" ? "is-active" : ""}" data-col-filter="dailies:done">Done</button>
          </div>
        </header>
        <form class="rpg-quick-add" data-quick-type="daily">
          <input type="text" class="input" placeholder="+ Add Study Daily..." required maxlength="140" />
          <button type="submit" class="btn btn-primary btn-sm">Add</button>
        </form>
        <div class="rpg-col-list">
          ${
            dailies.length > 0
              ? dailies.map((d) => renderDailyCard(d, expandedChecklists)).join("")
              : `<div class="rpg-empty muted small">No dailies in this filter.</div>`
          }
        </div>
      </section>

      <!-- TO-DOS -->
      <section class="rpg-col">
        <header class="rpg-col-head">
          <div>
            <h3>To Do's</h3>
            <span class="muted small">Syllabus goals &amp; tasks</span>
          </div>
          <div class="col-subfilters">
            <button type="button" class="mini-tab ${colFilter.todos === "active" ? "is-active" : ""}" data-col-filter="todos:active">Active</button>
            <button type="button" class="mini-tab ${colFilter.todos === "done" ? "is-active" : ""}" data-col-filter="todos:done">Done</button>
          </div>
        </header>
        <form class="rpg-quick-add" data-quick-type="todo">
          <input type="text" class="input" placeholder="+ Add Study To-Do..." required maxlength="140" />
          <button type="submit" class="btn btn-primary btn-sm">Add</button>
        </form>
        <div class="rpg-col-list">
          ${
            todos.length > 0
              ? todos.map((t) => renderTodoCard(t, expandedChecklists)).join("")
              : `<div class="rpg-empty muted small">All To-Do quests cleared!</div>`
          }
        </div>
      </section>

      <!-- REWARDS & SHOP PREVIEW -->
      <section class="rpg-col">
        <header class="rpg-col-head">
          <div>
            <h3>Rewards</h3>
            <span class="muted small">Guilt-free study breaks</span>
          </div>
          <span class="eco-chip gold small">🪙 ${hero.gold || 0}</span>
        </header>
        <form class="rpg-quick-add" data-quick-type="reward">
          <input type="text" class="input" placeholder="+ Add Break Reward (15🪙)..." required maxlength="140" />
          <button type="submit" class="btn btn-primary btn-sm">Add</button>
        </form>
        <div class="rpg-col-list">
          ${
            rewards.length > 0
              ? rewards.map((r) => renderRewardCard(r, hero.gold)).join("")
              : `<div class="rpg-empty muted small">Add custom break rewards above.</div>`
          }
        </div>

        <div class="mini-armory-box">
          <div class="mini-armory-head">
            <strong>Quick Armory &amp; Tonics</strong>
            <button type="button" class="btn btn-ghost btn-sm" data-rpg-action="goto-hero">Full Shop →</button>
          </div>
          <div class="mini-armory-items">
            ${[...previewPotions, ...previewGear]
              .map(
                (item) => `
              <button type="button" class="mini-shop-item ${Number(hero.gold) >= item.cost ? "" : "is-locked"}" data-rpg-action="buy-shop" data-item-id="${esc(
                  item.id
                )}" title="${esc(item.desc)}">
                <span>${item.icon} ${esc(item.name)}</span>
                <span class="mini-shop-cost">🪙 ${item.cost}</span>
              </button>`
              )
              .join("")}
          </div>
        </div>
      </section>
    </div>
  `;
}

export function renderHeroShopView(rpg) {
  if (!rpg?.hero) return `<div class="panel muted">Loading hero sanctuary...</div>`;
  const h = rpg.hero;
  const eff = h.effectiveStats || {};
  const base = h.stats || {};
  const gearBonus = h.gearBonuses || {};
  const owned = new Set(h.ownedGear || []);
  const pts = Number(h.unallocatedStatPoints) || 0;

  return `
    <div class="hero-layout">
      <!-- LEFT COLUMN: COMPANION STAGE + IDENTITY + CHRONICLE -->
      <div class="hero-left-col">
        <section class="panel hero-sanctuary-card">
          <div class="sanctuary-stage">
            <div class="sanctuary-backdrop">
              ${renderSpriteMarkup("mage-sprite-lg", `${esc(h.name)} sprite`)}
            </div>
            <div class="sanctuary-pose-row">
              <span class="muted small">Test Pose:</span>
              <button type="button" class="pill" data-hero-action="pose" data-pose="waving">👋 Wave</button>
              <button type="button" class="pill" data-hero-action="pose" data-pose="jumping">🎉 Celebrate</button>
              <button type="button" class="pill" data-hero-action="pose" data-pose="review">📖 Study</button>
              <button type="button" class="pill" data-hero-action="pose" data-pose="running">⚡ Sprint</button>
            </div>
          </div>

          <form id="form-hero-profile" class="hero-profile-form">
            <div class="field-row">
              <label class="field">
                <span>Companion Name</span>
                <input id="hero-name-input" type="text" class="input" value="${esc(h.name)}" maxlength="40" required />
              </label>
              <label class="field">
                <span>Scholar Title</span>
                <input id="hero-title-input" type="text" class="input" value="${esc(h.title)}" maxlength="50" required />
              </label>
            </div>
            <div class="hero-profile-footer">
              <span class="muted small">Completed sessions rewarded: <strong>${rpg.meta?.totalSessionsRewarded || 0}</strong></span>
              <button type="submit" class="btn btn-primary btn-sm">Update Title</button>
            </div>
          </form>
        </section>

        <section class="panel">
          <div class="panel-header">
            <h3>Hero Chronicle</h3>
            <span class="muted small">Recent milestones &amp; spells</span>
          </div>
          <div class="chronicle-list">
            ${
              (rpg.chronicle || []).length > 0
                ? rpg.chronicle
                    .slice(0, 12)
                    .map(
                      (c) => `
                  <div class="chronicle-item chronicle-${esc(c.type || "info")}">
                    <div class="chronicle-main">
                      <strong>${esc(c.title)}</strong>
                      ${c.detail ? `<p class="muted small">${esc(c.detail)}</p>` : ""}
                    </div>
                    <span class="muted small">${formatRelTime(c.at)}</span>
                  </div>`
                    )
                    .join("")
                : `<p class="muted small">No chronicle entries yet. Start a Stopwatch block or complete a Daily!</p>`
            }
          </div>
        </section>
      </div>

      <!-- RIGHT COLUMN: STATS + TONICS + SCHOLAR WARDROBE -->
      <div class="hero-right-col">
        <section class="panel">
          <div class="panel-header">
            <div>
              <h3>Attributes &amp; Scholar Stats</h3>
              <p class="muted small">Every Level Up grants +1 Stat Point. Gear bonuses apply automatically.</p>
            </div>
            <span class="level-pill">${pts} pt${pts === 1 ? "" : "s"} available</span>
          </div>
          <div class="stats-rpg-grid">
            ${[
              ["str", "STR · Grit", "Increases critical habit luck", "⚔️"],
              ["int", "INT · Focus", "Boosts XP & Max Mana (+2 MP/pt)", "🔮"],
              ["con", "CON · Endurance", "Boosts Max HP (+2/pt) & mitigates dawn loss", "🛡️"],
              ["per", "PER · Insight", "Boosts Gold drops from study & quests", "🧭"],
            ]
              .map(([k, title, desc, ico]) => {
                const b = Number(base[k]) || 0;
                const g = Number(gearBonus[k]) || 0;
                const t = Number(eff[k]) || b + g;
                return `
                  <div class="stat-rpg-card">
                    <div class="stat-rpg-top">
                      <span>${ico} <strong>${title}</strong></span>
                      <span class="stat-total">${t}</span>
                    </div>
                    <p class="muted small">${desc}</p>
                    <div class="stat-rpg-foot">
                      <span class="small">Base ${b}${g > 0 ? ` + Gear ${g}` : ""}</span>
                      <button type="button" class="btn btn-ghost btn-sm" ${
                        pts > 0 ? "" : "disabled"
                      } data-hero-action="alloc-stat" data-stat="${k}">+1 ${k.toUpperCase()}</button>
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </section>

        <section class="panel">
          <div class="panel-header">
            <h3>Tonics &amp; Streak Shields</h3>
            <span class="eco-chip gold">🪙 ${h.gold || 0} Gold</span>
          </div>
          <div class="wardrobe-grid">
            ${(rpg.catalog?.potions || [])
              .map(
                (p) => `
              <div class="gear-card">
                <div class="gear-card-head">
                  <span class="gear-icon">${p.icon}</span>
                  <div>
                    <strong>${esc(p.name)}</strong>
                    <div class="muted small">${esc(p.desc)}</div>
                  </div>
                </div>
                <div class="gear-card-foot">
                  <span class="eco-chip gold small">🪙 ${p.cost}</span>
                  <button type="button" class="btn btn-primary btn-sm" ${
                    Number(h.gold) >= p.cost ? "" : "disabled"
                  } data-hero-action="buy-shop" data-item-id="${esc(p.id)}">Buy &amp; Use</button>
                </div>
              </div>`
              )
              .join("")}
          </div>
        </section>

        <section class="panel">
          <div class="panel-header">
            <h3>Scholar Wardrobe &amp; Armory</h3>
            <span class="muted small">Equip owned relics or unlock new study gear</span>
          </div>
          <div class="wardrobe-grid">
            ${(rpg.catalog?.gear || [])
              .map((g) => {
                const isOwned = owned.has(g.id);
                const isEquipped = h.equipped?.[g.slot] === g.id;
                return `
                  <div class="gear-card ${isEquipped ? "is-equipped" : ""}">
                    <div class="gear-card-head">
                      <span class="gear-icon">${g.icon}</span>
                      <div>
                        <div class="gear-title-line">
                          <strong>${esc(g.name)}</strong>
                          <span class="slot-pill">${esc(g.slot)}</span>
                        </div>
                        <div class="gear-bonus-line">${esc(formatStatBadges(g.bonuses))}</div>
                        <p class="muted small">${esc(g.desc)}</p>
                      </div>
                    </div>
                    <div class="gear-card-foot">
                      ${
                        isEquipped
                          ? `<span class="equipped-badge">✓ Equipped</span>`
                          : isOwned
                          ? `<button type="button" class="btn btn-ghost btn-sm" data-hero-action="equip-gear" data-gear-id="${esc(
                              g.id
                            )}">Equip</button>`
                          : `<button type="button" class="btn btn-primary btn-sm" ${
                              Number(h.gold) >= g.cost ? "" : "disabled"
                            } data-hero-action="buy-shop" data-item-id="${esc(g.id)}">Buy 🪙 ${g.cost}</button>`
                      }
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
          <p class="muted small sprite-credit">
            Companion artwork: Violet Mage sprite (<a href="/assets/violet-mage-LICENSE.md" target="_blank" rel="noopener noreferrer">license notice</a>).
          </p>
        </section>
      </div>
    </div>
  `;
}

export function renderSkillDock(rpg, { open = false } = {}) {
  if (!rpg?.hero || !rpg?.catalog?.skills) return "";
  const h = rpg.hero;
  if (!open) {
    return `
      <button type="button" class="skill-dock-fab" data-skill-action="toggle-dock" title="Open Violet Mage Skills">
        <span>✨ Mage Skills</span>
        <span class="dock-mp-pill">💧 ${h.mp}/${h.maxMp}</span>
      </button>
    `;
  }

  return `
    <div class="skill-dock-drawer">
      <div class="skill-dock-head">
        <div>
          <strong>Violet Mage Spells</strong>
          <span class="dock-mp-pill">💧 ${h.mp} / ${h.maxMp} MP</span>
        </div>
        <button type="button" class="btn-icon" data-skill-action="toggle-dock" aria-label="Minimize spells">✕</button>
      </div>
      <div class="skill-dock-list">
        ${rpg.catalog.skills
          .map((s) => {
            const lockedLevel = h.level < s.unlockLevel;
            const lowMp = h.mp < s.cost;
            return `
              <button type="button" class="skill-cast-btn ${
                lockedLevel || lowMp ? "is-disabled" : ""
              }" data-skill-action="cast" data-skill-id="${esc(s.id)}" title="${esc(s.desc)}">
                <div class="skill-cast-left">
                  <span class="skill-icon">${s.icon}</span>
                  <div>
                    <strong>${esc(s.name)}</strong>
                    <div class="muted small">${esc(s.desc)}</div>
                  </div>
                </div>
                <span class="skill-cost-badge">${
                  lockedLevel ? `Lv ${s.unlockLevel}` : `${s.cost} MP`
                }</span>
              </button>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

export function buildTaskEditModalFields(type, task = {}) {
  const days = new Set(Array.isArray(task.daysOfWeek) ? task.daysOfWeek : [0, 1, 2, 3, 4, 5, 6]);
  const checklistText = Array.isArray(task.checklist)
    ? task.checklist.map((c) => `${c.completed ? "[x] " : ""}${c.text}`).join("\n")
    : "";

  let extra = "";
  if (type === "habit" || type === "habits") {
    extra = `
      <div class="field-row">
        <label class="checkbox-field">
          <input id="rpg-edit-up" type="checkbox" ${task.up !== false ? "checked" : ""} />
          <span>Allow Positive (+)</span>
        </label>
        <label class="checkbox-field">
          <input id="rpg-edit-down" type="checkbox" ${task.down !== false ? "checked" : ""} />
          <span>Allow Negative (−)</span>
        </label>
      </div>
    `;
  } else if (type === "daily" || type === "dailies") {
    extra = `
      <div class="field">
        <span>Active Days</span>
        <div class="days-row">
          ${[0, 1, 2, 3, 4, 5, 6]
            .map(
              (d) => `
            <label class="day-chip-check">
              <input type="checkbox" class="rpg-edit-day" value="${d}" ${days.has(d) ? "checked" : ""} />
              <span>${formatDayChip(d)}</span>
            </label>`
            )
            .join("")}
        </div>
      </div>
      <label class="field">
        <span>Checklist Items (one per line)</span>
        <textarea id="rpg-edit-checklist" class="textarea" rows="3" placeholder="Step 1&#10;Step 2">${esc(
          checklistText
        )}</textarea>
      </label>
    `;
  } else if (type === "todo" || type === "todos") {
    extra = `
      <label class="field">
        <span>Due Date (optional)</span>
        <input id="rpg-edit-due" type="date" class="input" value="${esc(task.dueDate || "")}" />
      </label>
      <label class="field">
        <span>Checklist Items (one per line)</span>
        <textarea id="rpg-edit-checklist" class="textarea" rows="3" placeholder="Step 1&#10;Step 2">${esc(
          checklistText
        )}</textarea>
      </label>
    `;
  } else if (type === "reward" || type === "rewards") {
    extra = `
      <label class="field">
        <span>Gold Cost</span>
        <input id="rpg-edit-cost" type="number" class="input" min="1" max="5000" value="${Number(task.cost) || 15}" />
      </label>
    `;
  }

  return `
    <label class="field">
      <span>Title</span>
      <input id="rpg-edit-title" type="text" class="input" required maxlength="140" value="${esc(task.title || "")}" />
    </label>
    <label class="field">
      <span>Notes</span>
      <textarea id="rpg-edit-notes" class="textarea" rows="2" maxlength="400">${esc(task.notes || "")}</textarea>
    </label>
    ${
      type !== "reward" && type !== "rewards"
        ? `
      <label class="field">
        <span>Difficulty</span>
        <select id="rpg-edit-difficulty" class="select">
          ${["trivial", "easy", "medium", "hard"]
            .map(
              (d) => `<option value="${d}" ${task.difficulty === d ? "selected" : ""}>${d[0].toUpperCase() + d.slice(1)}</option>`
            )
            .join("")}
        </select>
      </label>`
        : ""
    }
    <label class="field">
      <span>Tags (comma separated)</span>
      <input id="rpg-edit-tags" type="text" class="input" placeholder="deepwork, recall" value="${esc(
        (task.tags || []).join(", ")
      )}" />
    </label>
    ${extra}
  `;
}
