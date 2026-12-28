// Habitica-inspired RPG engine tailored for Study & Deep Focus sessions.

export const XP_BASE = 50;
export const MAX_CHRONICLE = 30;
export const MAX_REWARDED_SESSIONS = 200;

export const GEAR_CATALOG = [
  {
    id: "wand_apprentice",
    slot: "weapon",
    name: "Apprentice Quill",
    cost: 0,
    starter: true,
    icon: "🪶",
    bonuses: { str: 0, int: 1, con: 0, per: 0 },
    desc: "A balanced feather quill tuned for crisp lecture notes.",
  },
  {
    id: "wand_amethyst",
    slot: "weapon",
    name: "Amethyst Focus Wand",
    cost: 45,
    icon: "🪄",
    bonuses: { str: 1, int: 3, con: 0, per: 1 },
    desc: "Channels wandering attention into sharp deep-work sprints.",
  },
  {
    id: "staff_lucidity",
    slot: "weapon",
    name: "Staff of Deep Lucidity",
    cost: 110,
    icon: "🔮",
    bonuses: { str: 2, int: 6, con: 0, per: 2 },
    desc: "Amplifies Mana and XP harvested from high-focus study blocks.",
  },
  {
    id: "blade_thesis",
    slot: "weapon",
    name: "Thesis Blade",
    cost: 165,
    icon: "⚔️",
    bonuses: { str: 4, int: 5, con: 1, per: 3 },
    desc: "Cuts cleanly through dense problem sets and long syllabus backlogs.",
  },
  {
    id: "robe_novice",
    slot: "armor",
    name: "Scholarly Robe",
    cost: 0,
    starter: true,
    icon: "👘",
    bonuses: { str: 0, int: 0, con: 1, per: 0 },
    desc: "Simple ink-stained robes stitched for late-night study halls.",
  },
  {
    id: "cloak_stillness",
    slot: "armor",
    name: "Cloak of Stillness",
    cost: 55,
    icon: "🧥",
    bonuses: { str: 0, int: 2, con: 4, per: 0 },
    desc: "Softens mental fatigue and reduces HP lost from missed dailies.",
  },
  {
    id: "vestments_sanctuary",
    slot: "armor",
    name: "Sanctuary Vestments",
    cost: 130,
    icon: "🛡️",
    bonuses: { str: 0, int: 4, con: 7, per: 2 },
    desc: "Woven wards that protect endurance during heavy exam weeks.",
  },
  {
    id: "circlet_recall",
    slot: "helm",
    name: "Circlet of Recall",
    cost: 60,
    icon: "👑",
    bonuses: { str: 0, int: 3, con: 0, per: 3 },
    desc: "Sharpens active recall and uncovers extra Gold drops.",
  },
  {
    id: "crown_polymath",
    slot: "helm",
    name: "Crown of the Polymath",
    cost: 140,
    icon: "💠",
    bonuses: { str: 1, int: 6, con: 2, per: 5 },
    desc: "Masterwork diadem forged for disciplined cross-domain scholars.",
  },
  {
    id: "prism_chronos",
    slot: "accessory",
    name: "Chronos Prism",
    cost: 50,
    icon: "⏳",
    bonuses: { str: 1, int: 2, con: 0, per: 2 },
    desc: "Refracts every Pomodoro minute into brighter insight and loot.",
  },
  {
    id: "lantern_clarity",
    slot: "accessory",
    name: "Lantern of Clarity",
    cost: 120,
    icon: "🏮",
    bonuses: { str: 3, int: 4, con: 1, per: 4 },
    desc: "Keeps conceptual fog at bay across deep reading marathons.",
  },
];

export const POTION_CATALOG = [
  {
    id: "tonic_focus",
    name: "Elixir of Vitality",
    cost: 25,
    icon: "🧪",
    desc: "Restores +20 HP immediately after tough fatigue or missed quests.",
  },
  {
    id: "tonic_mana",
    name: "Inkwell of Ether",
    cost: 30,
    icon: "💧",
    desc: "Restores +20 Mana (MP) for extra Mage spells.",
  },
  {
    id: "streak_shield",
    name: "Aegis Scroll",
    cost: 40,
    icon: "🛡️",
    desc: "Stores +1 Streak Shield. Automatically blocks 1 missed Daily at dawn.",
  },
];

export const MAGE_SKILLS = [
  {
    id: "spark_surge",
    name: "Spark Surge",
    cost: 10,
    unlockLevel: 1,
    icon: "✨",
    desc: "Convert Mana into scholar momentum (+14+INT XP and +6 Gold).",
  },
  {
    id: "arcane_mend",
    name: "Arcane Mend",
    cost: 12,
    unlockLevel: 1,
    icon: "💜",
    desc: "Channel calm restoration to recover +14+CON HP.",
  },
  {
    id: "deep_flow",
    name: "Deep Flow Burst",
    cost: 16,
    unlockLevel: 2,
    icon: "⚡",
    desc: "Strike all active quests with scholarly brilliance (+24+INT XP, +10 Gold, +10 task charge).",
  },
  {
    id: "monk_aura",
    name: "Monk Mode Aura",
    cost: 18,
    unlockLevel: 3,
    icon: "🌀",
    desc: "Conjure a Streak Shield (or +16 XP/+12 HP if stocked) to protect study streaks.",
  },
];

const STARTER_GEAR_IDS = GEAR_CATALOG.filter((g) => g.starter).map((g) => g.id);

export function xpRequiredForLevel(level) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  return Math.round(XP_BASE * lv + Math.pow(lv - 1, 1.55) * 28);
}

export function getGearById(id) {
  return GEAR_CATALOG.find((g) => g.id === id) || null;
}

export function getPotionById(id) {
  return POTION_CATALOG.find((p) => p.id === id) || null;
}

export function getSkillById(id) {
  return MAGE_SKILLS.find((s) => s.id === id) || null;
}

export function computeGearBonuses(equipped = {}) {
  const total = { str: 0, int: 0, con: 0, per: 0 };
  for (const slot of ["weapon", "armor", "helm", "accessory"]) {
    const item = getGearById(equipped[slot]);
    if (!item) continue;
    total.str += Number(item.bonuses.str) || 0;
    total.int += Number(item.bonuses.int) || 0;
    total.con += Number(item.bonuses.con) || 0;
    total.per += Number(item.bonuses.per) || 0;
  }
  return total;
}

export function computeEffectiveStats(hero = {}) {
  const base = {
    str: Number(hero.stats?.str) || 0,
    int: Number(hero.stats?.int) || 0,
    con: Number(hero.stats?.con) || 0,
    per: Number(hero.stats?.per) || 0,
  };
  const gear = computeGearBonuses(hero.equipped || {});
  return {
    base,
    gear,
    total: {
      str: base.str + gear.str,
      int: base.int + gear.int,
      con: base.con + gear.con,
      per: base.per + gear.per,
    },
  };
}

export function computeMaxHp(hero) {
  const { total } = computeEffectiveStats(hero);
  return 50 + Math.max(0, total.con) * 2;
}

export function computeMaxMp(hero) {
  const { total } = computeEffectiveStats(hero);
  const level = Math.max(1, Number(hero?.level) || 1);
  return 30 + total.int * 2 + (level - 1) * 3;
}

function makeId(prefix = "rpg") {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function normalizeTags(raw) {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(
        raw
          .map((t) => String(t).trim().replace(/^#/, "").toLowerCase())
          .filter(Boolean)
          .slice(0, 6)
      )
    );
  }
  if (typeof raw === "string") {
    return Array.from(
      new Set(
        raw
          .split(/[,\s]+/)
          .map((t) => t.trim().replace(/^#/, "").toLowerCase())
          .filter(Boolean)
          .slice(0, 6)
      )
    );
  }
  return [];
}

function normalizeChecklist(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === "string") {
        const text = item.trim().slice(0, 120);
        return text ? { id: makeId("chk"), text, completed: false } : null;
      }
      if (item && typeof item.text === "string") {
        const text = item.text.trim().slice(0, 120);
        if (!text) return null;
        return {
          id: typeof item.id === "string" && item.id ? item.id : makeId("chk"),
          text,
          completed: Boolean(item.completed),
        };
      }
      return null;
    })
    .filter(Boolean)
    .slice(0, 20);
}

function normalizeDaysOfWeek(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return [0, 1, 2, 3, 4, 5, 6];
  const valid = Array.from(
    new Set(raw.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))
  ).sort((a, b) => a - b);
  return valid.length > 0 ? valid : [0, 1, 2, 3, 4, 5, 6];
}

export function isDailyDueOnDate(daily, localDate) {
  if (!daily) return false;
  if (!localDate || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) return true;
  const days = normalizeDaysOfWeek(daily.daysOfWeek);
  const [y, m, d] = localDate.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return days.includes(dow);
}

function clampTaskValue(v) {
  const num = Number(v);
  if (!Number.isFinite(num)) return 0;
  return Math.max(-20, Math.min(20, Math.round(num * 10) / 10));
}

export function getTaskStrengthTier(value = 0) {
  const v = Number(value) || 0;
  if (v <= -10) return "crimson";
  if (v <= -3) return "ember";
  if (v < 3) return "neutral";
  if (v < 10) return "emerald";
  return "azure";
}

function addChronicle(rpg, type, title, detail = "") {
  if (!Array.isArray(rpg.chronicle)) rpg.chronicle = [];
  rpg.chronicle.unshift({
    id: makeId("chr"),
    at: new Date().toISOString(),
    type,
    title: String(title || "").slice(0, 100),
    detail: String(detail || "").slice(0, 180),
  });
  if (rpg.chronicle.length > MAX_CHRONICLE) {
    rpg.chronicle.length = MAX_CHRONICLE;
  }
}

export function createDefaultRpgState(localDate = "") {
  const today =
    localDate && /^\d{4}-\d{2}-\d{2}$/.test(localDate)
      ? localDate
      : new Date().toISOString().slice(0, 10);

  return {
    version: 1,
    hero: {
      name: "Violet Mage",
      title: "Apprentice Scholar",
      level: 1,
      hp: 52,
      maxHp: 52,
      xp: 0,
      mp: 38,
      maxMp: 38,
      gold: 18,
      streakShields: 1,
      unallocatedStatPoints: 0,
      faintedCount: 0,
      stats: {
        str: 2,
        int: 4,
        con: 2,
        per: 2,
      },
      equipped: {
        weapon: "wand_apprentice",
        armor: "robe_novice",
        helm: null,
        accessory: null,
      },
      ownedGear: [...STARTER_GEAR_IDS],
      lastCronDate: today,
      rewardedSessionIds: [],
    },
    habits: [
      {
        id: "hab_deep_sprint",
        title: "Deep Work Sprint (25m+)",
        notes: "Unbroken single-task focus without tab drifting.",
        up: true,
        down: false,
        value: 2,
        difficulty: "medium",
        tags: ["deepwork", "focus"],
        counterUp: 0,
        counterDown: 0,
        createdAt: new Date().toISOString(),
      },
      {
        id: "hab_phone_vault",
        title: "Phone Out of Reach",
        notes: "+ When locked away before study, - when checking feeds mid-block.",
        up: true,
        down: true,
        value: 1,
        difficulty: "easy",
        tags: ["environment"],
        counterUp: 0,
        counterDown: 0,
        createdAt: new Date().toISOString(),
      },
      {
        id: "hab_active_recall",
        title: "Active Recall & Summarize",
        notes: "Close the notes and explain one core concept from memory.",
        up: true,
        down: false,
        value: 2,
        difficulty: "hard",
        tags: ["recall", "study"],
        counterUp: 0,
        counterDown: 0,
        createdAt: new Date().toISOString(),
      },
    ],
    dailies: [
      {
        id: "dai_study_block",
        title: "Complete 1 Focused Study Block",
        notes: "Run Stopwatch for at least 25 minutes and rate your focus.",
        completed: false,
        streak: 0,
        value: 1,
        difficulty: "medium",
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        tags: ["study"],
        checklist: [
          { id: "chk_desk", text: "Clear desk & close unrelated tabs", completed: false },
          { id: "chk_intent", text: "Pick one exact chapter or problem", completed: false },
          { id: "chk_save", text: "Log session in Study Stopwatch", completed: false },
        ],
        lastCompletedDate: null,
        createdAt: new Date().toISOString(),
      },
      {
        id: "dai_spaced_review",
        title: "Spaced Repetition Review (15m)",
        notes: "Revisit yesterday's hardest flashcards or formulas.",
        completed: false,
        streak: 0,
        value: 0,
        difficulty: "easy",
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        tags: ["recall"],
        checklist: [],
        lastCompletedDate: null,
        createdAt: new Date().toISOString(),
      },
      {
        id: "dai_plan_tomorrow",
        title: "Set Tomorrow's #1 Study Target",
        notes: "Zero friction when opening the desk tomorrow.",
        completed: false,
        streak: 0,
        value: 0,
        difficulty: "easy",
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        tags: ["planning"],
        checklist: [],
        lastCompletedDate: null,
        createdAt: new Date().toISOString(),
      },
    ],
    todos: [
      {
        id: "tod_weekly_roadmap",
        title: "Map This Week's Hardest Topics",
        notes: "Break big syllabus modules into 45m stopwatch targets.",
        completed: false,
        value: 0,
        difficulty: "medium",
        dueDate: "",
        tags: ["planning"],
        checklist: [
          { id: "chk_t1", text: "List top 3 priority chapters", completed: false },
          { id: "chk_t2", text: "Assign heavy vs light load blocks", completed: false },
        ],
        completedAt: null,
        createdAt: new Date().toISOString(),
      },
      {
        id: "tod_clean_notes",
        title: "Organize Notes & Mistake Log",
        notes: "Collect tricky questions into one revision sheet.",
        completed: false,
        value: 0,
        difficulty: "easy",
        dueDate: "",
        tags: ["study"],
        checklist: [],
        completedAt: null,
        createdAt: new Date().toISOString(),
      },
    ],
    rewards: [
      {
        id: "rew_chai",
        title: "Guilt-Free Coffee / Chai Break (15m)",
        notes: "Step away from screens, stretch, and enjoy a warm cup.",
        cost: 15,
        tags: ["break"],
        createdAt: new Date().toISOString(),
      },
      {
        id: "rew_walk",
        title: "Music Walk or Episode Break (30m)",
        notes: "Recharge guilt-free after solid focus.",
        cost: 30,
        tags: ["leisure"],
        createdAt: new Date().toISOString(),
      },
      {
        id: "rew_leisure",
        title: "Evening Zero-Guilt Leisure Pass (1h)",
        notes: "Earned through real effort — books, games, or hangouts.",
        cost: 55,
        tags: ["reward"],
        createdAt: new Date().toISOString(),
      },
    ],
    chronicle: [
      {
        id: makeId("chr"),
        at: new Date().toISOString(),
        type: "init",
        title: "Arcane Study Sanctuary Awakened",
        detail: "Violet Mage joined your desk. Study blocks now earn XP, Gold, and Mana.",
      },
    ],
    meta: {
      totalSessionsRewarded: 0,
      habitsScored: 0,
      dailiesDone: 0,
      todosDone: 0,
    },
    updatedAt: new Date().toISOString(),
  };
}

function difficultyMultiplier(difficulty) {
  if (difficulty === "trivial") return 0.7;
  if (difficulty === "hard") return 1.55;
  if (difficulty === "medium") return 1.15;
  return 1.0;
}

function clampHeroPools(hero) {
  hero.maxHp = computeMaxHp(hero);
  hero.maxMp = computeMaxMp(hero);
  hero.hp = Math.max(0, Math.min(hero.maxHp, Math.round(Number(hero.hp) || 0)));
  hero.mp = Math.max(0, Math.min(hero.maxMp, Math.round(Number(hero.mp) || 0)));
  hero.gold = Math.max(0, Math.round(Number(hero.gold) || 0));
  hero.xp = Math.max(0, Math.round(Number(hero.xp) || 0));
  hero.streakShields = Math.max(0, Math.round(Number(hero.streakShields) || 0));
}

function applyHeroRewards(rpg, { xp = 0, gold = 0, mp = 0, hp = 0 } = {}) {
  const hero = rpg.hero;
  const { total } = computeEffectiveStats(hero);
  const xpBoost = 1 + total.int * 0.02;
  const goldBoost = 1 + total.per * 0.025;

  const xpGained = xp > 0 ? Math.max(1, Math.round(xp * xpBoost)) : 0;
  const goldGained = gold > 0 ? Math.max(1, Math.round(gold * goldBoost)) : 0;
  const mpGained = Math.max(0, Math.round(mp));
  const hpGained = Math.max(0, Math.round(hp));

  hero.xp += xpGained;
  hero.gold += goldGained;
  hero.mp += mpGained;
  hero.hp += hpGained;

  let levelUps = 0;
  while (hero.xp >= xpRequiredForLevel(hero.level)) {
    hero.xp -= xpRequiredForLevel(hero.level);
    hero.level += 1;
    levelUps += 1;
    hero.unallocatedStatPoints = (Number(hero.unallocatedStatPoints) || 0) + 1;
    hero.maxHp = computeMaxHp(hero);
    hero.maxMp = computeMaxMp(hero);
    hero.hp = hero.maxHp;
    hero.mp = hero.maxMp;
    addChronicle(
      rpg,
      "levelup",
      `Level Up! Reached Level ${hero.level}`,
      "HP & Mana fully restored, +1 Stat Point unlocked."
    );
  }

  clampHeroPools(hero);
  return { xpGained, goldGained, mpGained, hpGained, levelUps };
}

function applyHeroDamage(rpg, rawDamage = 0, reason = "Missed study daily") {
  const hero = rpg.hero;
  const { total } = computeEffectiveStats(hero);
  const mitigation = Math.min(0.45, total.con * 0.025);
  const dmg = Math.max(1, Math.round(rawDamage * (1 - mitigation)));
  hero.hp -= dmg;

  let fainted = false;
  if (hero.hp <= 0) {
    fainted = true;
    hero.faintedCount = (Number(hero.faintedCount) || 0) + 1;
    hero.level = Math.max(1, hero.level - 1);
    hero.xp = 0;
    hero.gold = Math.max(0, Math.floor(hero.gold * 0.75));
    hero.maxHp = computeMaxHp(hero);
    hero.maxMp = computeMaxMp(hero);
    hero.hp = Math.round(hero.maxHp * 0.75);
    hero.mp = Math.round(hero.maxMp * 0.5);
    addChronicle(
      rpg,
      "faint",
      "Mage Exhausted (HP hit 0)",
      `${reason}. Revived at Lv ${hero.level} with 75% HP.`
    );
  } else {
    clampHeroPools(hero);
  }
  return { damage: dmg, fainted };
}

function findTaskList(rpg, type) {
  if (type === "habit" || type === "habits") return rpg.habits;
  if (type === "daily" || type === "dailies") return rpg.dailies;
  if (type === "todo" || type === "todos") return rpg.todos;
  if (type === "reward" || type === "rewards") return rpg.rewards;
  throw new Error(`Invalid quest type: ${type}`);
}

export function createRpgTask(rpg, type, payload = {}) {
  const title = typeof payload.title === "string" ? payload.title.trim().slice(0, 140) : "";
  if (!title) throw new Error("Quest title is required.");
  const notes = typeof payload.notes === "string" ? payload.notes.trim().slice(0, 400) : "";
  const tags = normalizeTags(payload.tags);
  const difficulty = ["trivial", "easy", "medium", "hard"].includes(payload.difficulty)
    ? payload.difficulty
    : "medium";
  const now = new Date().toISOString();

  if (type === "habit" || type === "habits") {
    const task = {
      id: makeId("hab"),
      title,
      notes,
      up: payload.up === undefined ? true : Boolean(payload.up),
      down: payload.down === undefined ? true : Boolean(payload.down),
      value: 0,
      difficulty,
      tags,
      counterUp: 0,
      counterDown: 0,
      createdAt: now,
    };
    if (!task.up && !task.down) task.up = true;
    rpg.habits.unshift(task);
    rpg.updatedAt = now;
    return task;
  }

  if (type === "daily" || type === "dailies") {
    const task = {
      id: makeId("dai"),
      title,
      notes,
      completed: false,
      streak: 0,
      value: 0,
      difficulty,
      daysOfWeek: normalizeDaysOfWeek(payload.daysOfWeek),
      tags,
      checklist: normalizeChecklist(payload.checklist),
      lastCompletedDate: null,
      createdAt: now,
    };
    rpg.dailies.unshift(task);
    rpg.updatedAt = now;
    return task;
  }

  if (type === "todo" || type === "todos") {
    const dueDate =
      typeof payload.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(payload.dueDate)
        ? payload.dueDate
        : "";
    const task = {
      id: makeId("tod"),
      title,
      notes,
      completed: false,
      value: 0,
      difficulty,
      dueDate,
      tags,
      checklist: normalizeChecklist(payload.checklist),
      completedAt: null,
      createdAt: now,
    };
    rpg.todos.unshift(task);
    rpg.updatedAt = now;
    return task;
  }

  if (type === "reward" || type === "rewards") {
    const cost = Math.max(1, Math.min(5000, Math.round(Number(payload.cost) || 15)));
    const task = {
      id: makeId("rew"),
      title,
      notes,
      cost,
      tags,
      createdAt: now,
    };
    rpg.rewards.unshift(task);
    rpg.updatedAt = now;
    return task;
  }

  throw new Error(`Invalid quest type: ${type}`);
}

export function updateRpgTask(rpg, type, id, patch = {}) {
  const list = findTaskList(rpg, type);
  const task = list.find((t) => t.id === id);
  if (!task) throw new Error("Quest not found.");

  if (typeof patch.title === "string") {
    const title = patch.title.trim().slice(0, 140);
    if (!title) throw new Error("Quest title is required.");
    task.title = title;
  }
  if (typeof patch.notes === "string") {
    task.notes = patch.notes.trim().slice(0, 400);
  }
  if (patch.tags !== undefined) {
    task.tags = normalizeTags(patch.tags);
  }
  if (patch.difficulty && ["trivial", "easy", "medium", "hard"].includes(patch.difficulty)) {
    task.difficulty = patch.difficulty;
  }
  if (type === "habit" || type === "habits") {
    if (patch.up !== undefined) task.up = Boolean(patch.up);
    if (patch.down !== undefined) task.down = Boolean(patch.down);
    if (!task.up && !task.down) task.up = true;
  }
  if (type === "daily" || type === "dailies") {
    if (patch.daysOfWeek !== undefined) task.daysOfWeek = normalizeDaysOfWeek(patch.daysOfWeek);
    if (patch.checklist !== undefined) task.checklist = normalizeChecklist(patch.checklist);
  }
  if (type === "todo" || type === "todos") {
    if (patch.dueDate !== undefined) {
      task.dueDate =
        typeof patch.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(patch.dueDate)
          ? patch.dueDate
          : "";
    }
    if (patch.checklist !== undefined) task.checklist = normalizeChecklist(patch.checklist);
  }
  if (type === "reward" || type === "rewards") {
    if (patch.cost !== undefined) {
      task.cost = Math.max(1, Math.min(5000, Math.round(Number(patch.cost) || 15)));
    }
  }
  if (patch.toggleChecklistId && Array.isArray(task.checklist)) {
    const chk = task.checklist.find((c) => c.id === patch.toggleChecklistId);
    if (chk) chk.completed = !chk.completed;
  }

  rpg.updatedAt = new Date().toISOString();
  return task;
}

export function deleteRpgTask(rpg, type, id) {
  const list = findTaskList(rpg, type);
  const idx = list.findIndex((t) => t.id === id);
  if (idx === -1) throw new Error("Quest not found.");
  const [removed] = list.splice(idx, 1);
  rpg.updatedAt = new Date().toISOString();
  return removed;
}

export function scoreHabit(rpg, id, direction = "up") {
  const habit = rpg.habits.find((h) => h.id === id);
  if (!habit) throw new Error("Habit not found.");

  const dir = direction === "down" ? "down" : "up";
  if (dir === "up" && !habit.up) throw new Error("Habit does not allow + scoring.");
  if (dir === "down" && !habit.down) throw new Error("Habit does not allow - scoring.");

  const mult = difficultyMultiplier(habit.difficulty);
  rpg.meta = rpg.meta || {};
  rpg.meta.habitsScored = (Number(rpg.meta.habitsScored) || 0) + 1;

  if (dir === "up") {
    habit.counterUp = (Number(habit.counterUp) || 0) + 1;
    habit.value = clampTaskValue((Number(habit.value) || 0) + 1);
    const critChance = 0.08 + computeEffectiveStats(rpg.hero).total.str * 0.01;
    const crit = Math.random() < Math.min(0.35, critChance) ? 1.5 : 1;
    const rewards = applyHeroRewards(rpg, {
      xp: Math.round(8 * mult * crit),
      gold: Math.round(4 * mult * crit),
      mp: Math.round(3 * mult),
    });
    if (crit > 1) {
      addChronicle(rpg, "crit", `Critical Habit: ${habit.title}`, `+${rewards.xpGained} XP, +${rewards.goldGained} Gold`);
    }
    rpg.updatedAt = new Date().toISOString();
    return { kind: "habit", direction: "up", task: habit, crit: crit > 1, ...rewards };
  }

  habit.counterDown = (Number(habit.counterDown) || 0) + 1;
  habit.value = clampTaskValue((Number(habit.value) || 0) - 1.5);
  const hit = applyHeroDamage(rpg, Math.round(5 * mult), `Slipped on habit: ${habit.title}`);
  rpg.updatedAt = new Date().toISOString();
  return { kind: "habit", direction: "down", task: habit, ...hit };
}

export function toggleDaily(rpg, id, localDate = "") {
  const daily = rpg.dailies.find((d) => d.id === id);
  if (!daily) throw new Error("Daily quest not found.");
  const mult = difficultyMultiplier(daily.difficulty);
  const today =
    localDate && /^\d{4}-\d{2}-\d{2}$/.test(localDate)
      ? localDate
      : new Date().toISOString().slice(0, 10);

  rpg.meta = rpg.meta || {};

  if (!daily.completed) {
    daily.completed = true;
    daily.streak = (Number(daily.streak) || 0) + 1;
    daily.value = clampTaskValue((Number(daily.value) || 0) + 1);
    daily.lastCompletedDate = today;
    rpg.meta.dailiesDone = (Number(rpg.meta.dailiesDone) || 0) + 1;

    const checklistBonus = Array.isArray(daily.checklist)
      ? daily.checklist.filter((c) => c.completed).length * 2
      : 0;
    const streakBonus = Math.min(10, Math.floor(daily.streak / 3) * 2);
    const rewards = applyHeroRewards(rpg, {
      xp: Math.round((14 + checklistBonus + streakBonus) * mult),
      gold: Math.round((7 + Math.floor(streakBonus / 2)) * mult),
      mp: Math.round(5 * mult),
      hp: 1,
    });
    addChronicle(
      rpg,
      "daily",
      `Daily Cleared: ${daily.title}`,
      `Streak ${daily.streak} · +${rewards.xpGained} XP, +${rewards.goldGained} Gold`
    );
    rpg.updatedAt = new Date().toISOString();
    return { kind: "daily", completed: true, task: daily, ...rewards };
  }

  // Undo completion on same day (never negative gold/level)
  daily.completed = false;
  daily.streak = Math.max(0, (Number(daily.streak) || 0) - 1);
  daily.value = clampTaskValue((Number(daily.value) || 0) - 1);
  rpg.hero.xp = Math.max(0, rpg.hero.xp - Math.round(12 * mult));
  rpg.hero.gold = Math.max(0, rpg.hero.gold - Math.round(6 * mult));
  clampHeroPools(rpg.hero);
  rpg.updatedAt = new Date().toISOString();
  return { kind: "daily", completed: false, task: daily, xpGained: 0, goldGained: 0, mpGained: 0 };
}

export function toggleTodo(rpg, id) {
  const todo = rpg.todos.find((t) => t.id === id);
  if (!todo) throw new Error("To-Do quest not found.");
  const mult = difficultyMultiplier(todo.difficulty);
  rpg.meta = rpg.meta || {};

  if (!todo.completed) {
    todo.completed = true;
    todo.completedAt = new Date().toISOString();
    todo.value = clampTaskValue((Number(todo.value) || 0) + 1);
    rpg.meta.todosDone = (Number(rpg.meta.todosDone) || 0) + 1;
    const checklistDone = Array.isArray(todo.checklist)
      ? todo.checklist.filter((c) => c.completed).length
      : 0;
    const rewards = applyHeroRewards(rpg, {
      xp: Math.round((18 + checklistDone * 3) * mult),
      gold: Math.round((10 + checklistDone * 2) * mult),
      mp: Math.round(6 * mult),
    });
    addChronicle(
      rpg,
      "todo",
      `Quest Complete: ${todo.title}`,
      `+${rewards.xpGained} XP, +${rewards.goldGained} Gold`
    );
    rpg.updatedAt = new Date().toISOString();
    return { kind: "todo", completed: true, task: todo, ...rewards };
  }

  todo.completed = false;
  todo.completedAt = null;
  rpg.hero.xp = Math.max(0, rpg.hero.xp - Math.round(14 * mult));
  rpg.hero.gold = Math.max(0, rpg.hero.gold - Math.round(8 * mult));
  clampHeroPools(rpg.hero);
  rpg.updatedAt = new Date().toISOString();
  return { kind: "todo", completed: false, task: todo, xpGained: 0, goldGained: 0, mpGained: 0 };
}

export function buyCustomReward(rpg, id) {
  const reward = rpg.rewards.find((r) => r.id === id);
  if (!reward) throw new Error("Reward not found.");
  const cost = Math.max(1, Number(reward.cost) || 15);
  if (rpg.hero.gold < cost) {
    throw new Error(`Need ${cost} Gold to claim "${reward.title}" (have ${rpg.hero.gold}).`);
  }
  rpg.hero.gold -= cost;
  clampHeroPools(rpg.hero);
  addChronicle(rpg, "reward", `Reward Claimed: ${reward.title}`, `Spent ${cost} Gold`);
  rpg.updatedAt = new Date().toISOString();
  return { kind: "reward", reward, spentGold: cost };
}

export function buyShopItem(rpg, itemId) {
  const gear = getGearById(itemId);
  if (gear) {
    if (!Array.isArray(rpg.hero.ownedGear)) rpg.hero.ownedGear = [...STARTER_GEAR_IDS];
    if (rpg.hero.ownedGear.includes(gear.id)) {
      throw new Error(`You already own ${gear.name}.`);
    }
    if (rpg.hero.gold < gear.cost) {
      throw new Error(`Need ${gear.cost} Gold for ${gear.name} (have ${rpg.hero.gold}).`);
    }
    rpg.hero.gold -= gear.cost;
    rpg.hero.ownedGear.push(gear.id);
    rpg.hero.equipped[gear.slot] = gear.id;
    clampHeroPools(rpg.hero);
    addChronicle(rpg, "gear", `Purchased & Equipped: ${gear.name}`, `Spent ${gear.cost} Gold`);
    rpg.updatedAt = new Date().toISOString();
    return { kind: "gear", item: gear, spentGold: gear.cost };
  }

  const potion = getPotionById(itemId);
  if (potion) {
    if (rpg.hero.gold < potion.cost) {
      throw new Error(`Need ${potion.cost} Gold for ${potion.name} (have ${rpg.hero.gold}).`);
    }
    rpg.hero.gold -= potion.cost;
    let effect = "";
    if (potion.id === "tonic_focus") {
      rpg.hero.hp += 20;
      effect = "Restored +20 HP";
    } else if (potion.id === "tonic_mana") {
      rpg.hero.mp += 20;
      effect = "Restored +20 MP";
    } else if (potion.id === "streak_shield") {
      rpg.hero.streakShields = (Number(rpg.hero.streakShields) || 0) + 1;
      effect = "Added +1 Streak Shield";
    }
    clampHeroPools(rpg.hero);
    addChronicle(rpg, "potion", `Used ${potion.name}`, effect);
    rpg.updatedAt = new Date().toISOString();
    return { kind: "potion", item: potion, spentGold: potion.cost, effect };
  }

  throw new Error("Shop item not found.");
}

export function equipGearItem(rpg, gearId) {
  const gear = getGearById(gearId);
  if (!gear) throw new Error("Gear item not found.");
  const owned = Array.isArray(rpg.hero.ownedGear) ? rpg.hero.ownedGear : STARTER_GEAR_IDS;
  if (!owned.includes(gear.id)) {
    throw new Error(`Buy ${gear.name} before equipping it.`);
  }
  rpg.hero.equipped[gear.slot] = gear.id;
  clampHeroPools(rpg.hero);
  rpg.updatedAt = new Date().toISOString();
  return gear;
}

export function allocateStatPoint(rpg, statKey) {
  const key = String(statKey || "").toLowerCase();
  if (!["str", "int", "con", "per"].includes(key)) {
    throw new Error(`Invalid stat: ${statKey}`);
  }
  if ((Number(rpg.hero.unallocatedStatPoints) || 0) <= 0) {
    throw new Error("No unallocated Stat Points available.");
  }
  rpg.hero.stats[key] = (Number(rpg.hero.stats[key]) || 0) + 1;
  rpg.hero.unallocatedStatPoints -= 1;
  clampHeroPools(rpg.hero);
  rpg.updatedAt = new Date().toISOString();
  return { stat: key, value: rpg.hero.stats[key], remaining: rpg.hero.unallocatedStatPoints };
}

export function castMageSkill(rpg, skillId) {
  const skill = getSkillById(skillId);
  if (!skill) throw new Error("Skill not found.");
  if (rpg.hero.level < skill.unlockLevel) {
    throw new Error(`Unlocks at Level ${skill.unlockLevel}.`);
  }
  if (rpg.hero.mp < skill.cost) {
    throw new Error(`Need ${skill.cost} MP to cast ${skill.name} (have ${rpg.hero.mp} MP).`);
  }

  rpg.hero.mp -= skill.cost;
  const { total } = computeEffectiveStats(rpg.hero);
  let detail = "";
  let outcome = { skill, spentMp: skill.cost, xpGained: 0, goldGained: 0, hpGained: 0, levelUps: 0 };

  if (skill.id === "spark_surge") {
    const res = applyHeroRewards(rpg, {
      xp: 14 + total.int * 2,
      gold: 6 + total.per,
    });
    outcome = { ...outcome, ...res };
    detail = `+${res.xpGained} XP, +${res.goldGained} Gold`;
  } else if (skill.id === "arcane_mend") {
    const heal = 14 + total.con * 2 + total.int;
    rpg.hero.hp += heal;
    clampHeroPools(rpg.hero);
    outcome.hpGained = heal;
    detail = `Restored +${heal} HP`;
  } else if (skill.id === "deep_flow") {
    for (const h of rpg.habits) {
      h.value = clampTaskValue((Number(h.value) || 0) + 0.5);
    }
    const res = applyHeroRewards(rpg, {
      xp: 22 + total.int * 3,
      gold: 10 + total.per * 2,
    });
    outcome = { ...outcome, ...res };
    detail = `+${res.xpGained} XP, +${res.goldGained} Gold, boosted active habits`;
  } else if (skill.id === "monk_aura") {
    rpg.hero.streakShields = (Number(rpg.hero.streakShields) || 0) + 1;
    const res = applyHeroRewards(rpg, { xp: 10 + total.int, hp: 6 });
    outcome = { ...outcome, ...res };
    detail = `+1 Streak Shield, +${res.xpGained} XP, +${res.hpGained} HP`;
  }

  clampHeroPools(rpg.hero);
  addChronicle(rpg, "skill", `Cast ${skill.name}`, detail);
  rpg.updatedAt = new Date().toISOString();
  return { ...outcome, detail };
}

export function grantStudySessionRewards(rpg, session = {}) {
  if (!session || typeof session !== "object") {
    return { skipped: true, xpGained: 0, goldGained: 0, mpGained: 0, hpGained: 0, levelUps: 0 };
  }
  const sessionId = typeof session.id === "string" ? session.id : "";
  if (!Array.isArray(rpg.hero.rewardedSessionIds)) {
    rpg.hero.rewardedSessionIds = [];
  }
  if (sessionId && rpg.hero.rewardedSessionIds.includes(sessionId)) {
    return {
      alreadyRewarded: true,
      xpGained: 0,
      goldGained: 0,
      mpGained: 0,
      hpGained: 0,
      levelUps: 0,
    };
  }

  const durationMs = Math.max(0, Number(session.durationMs) || 0);
  if (durationMs < 10000) {
    return {
      skipped: true,
      reason: "Session shorter than 10 seconds",
      xpGained: 0,
      goldGained: 0,
      mpGained: 0,
      hpGained: 0,
      levelUps: 0,
    };
  }

  const minutes = durationMs / 60000;
  const focusMult =
    session.focusRating === "deep"
      ? 1.35
      : session.focusRating === "steady"
      ? 1.1
      : session.focusRating === "distracted"
      ? 0.8
      : 1.0;
  const loadMult =
    session.cognitiveLoad === "heavy"
      ? 1.2
      : session.cognitiveLoad === "light"
      ? 0.9
      : 1.0;
  const distractions = Math.max(0, Number(session.distractionCount) || 0);
  const distractionFactor = Math.max(0.65, 1 - Math.min(distractions, 7) * 0.05);

  const rawXp = Math.max(4, Math.round(minutes * 1.4 * focusMult * loadMult * distractionFactor));
  const rawGold = Math.max(
    2,
    Math.round((minutes * 0.65 + (session.focusRating === "deep" ? 4 : 1)) * distractionFactor)
  );
  const rawMp = Math.max(
    2,
    Math.round(minutes * 0.4 + (session.focusRating === "deep" ? 4 : 1))
  );
  const rawHp =
    minutes >= 20 && (session.focusRating === "deep" || distractions <= 1)
      ? Math.min(6, Math.max(2, Math.floor(minutes / 15) + 1))
      : 0;

  const rewards = applyHeroRewards(rpg, {
    xp: rawXp,
    gold: rawGold,
    mp: rawMp,
    hp: rawHp,
  });

  if (sessionId) {
    rpg.hero.rewardedSessionIds.push(sessionId);
    if (rpg.hero.rewardedSessionIds.length > MAX_REWARDED_SESSIONS) {
      rpg.hero.rewardedSessionIds = rpg.hero.rewardedSessionIds.slice(-MAX_REWARDED_SESSIONS);
    }
  }
  rpg.meta = rpg.meta || {};
  rpg.meta.totalSessionsRewarded = (Number(rpg.meta.totalSessionsRewarded) || 0) + 1;

  const minsLabel = `${Math.max(1, Math.round(minutes))}m`;
  const titleLabel = session.title || session.category || "Study Block";
  addChronicle(
    rpg,
    "study",
    `Studied ${minsLabel}: ${titleLabel}`,
    `+${rewards.xpGained} XP, +${rewards.goldGained} Gold, +${rewards.mpGained} MP${
      rewards.hpGained > 0 ? `, +${rewards.hpGained} HP` : ""
    }`
  );
  rpg.updatedAt = new Date().toISOString();
  return {
    kind: "study",
    ...rewards,
  };
}

export function runDawnSettlement(rpg, localDate = "", { force = false } = {}) {
  const targetDate =
    localDate && /^\d{4}-\d{2}-\d{2}$/.test(localDate)
      ? localDate
      : new Date().toISOString().slice(0, 10);

  const prevDate = rpg.hero.lastCronDate || targetDate;
  if (!force && prevDate >= targetDate) {
    return { ran: false, date: targetDate, damage: 0, missedCount: 0, shieldsUsed: 0, fainted: false };
  }

  let missedCount = 0;
  let totalRawDamage = 0;
  let shieldsUsed = 0;
  const checkDate = force ? targetDate : prevDate;

  for (const daily of rpg.dailies) {
    const wasDue = isDailyDueOnDate(daily, checkDate);
    if (wasDue && !daily.completed) {
      if ((Number(rpg.hero.streakShields) || 0) > 0) {
        rpg.hero.streakShields -= 1;
        shieldsUsed += 1;
      } else {
        missedCount += 1;
        daily.streak = 0;
        daily.value = clampTaskValue((Number(daily.value) || 0) - 2);
        totalRawDamage += Math.round(8 * difficultyMultiplier(daily.difficulty));
      }
    }
    daily.completed = false;
    if (Array.isArray(daily.checklist)) {
      for (const c of daily.checklist) c.completed = false;
    }
  }

  // Natural dawn mana recovery (+8 MP)
  rpg.hero.mp = (Number(rpg.hero.mp) || 0) + 8;

  let hit = { damage: 0, fainted: false };
  if (totalRawDamage > 0) {
    hit = applyHeroDamage(rpg, totalRawDamage, `${missedCount} missed study dailies`);
  } else {
    clampHeroPools(rpg.hero);
  }

  rpg.hero.lastCronDate = targetDate;
  addChronicle(
    rpg,
    "dawn",
    `Dawn Settlement (${targetDate})`,
    missedCount > 0
      ? `Dailies reset. ${missedCount} missed (-${hit.damage} HP).`
      : shieldsUsed > 0
      ? `Dailies reset. ${shieldsUsed} Streak Shield absorbed damage.`
      : "Clean dawn! All dailies cleared & +8 MP recovered."
  );
  rpg.updatedAt = new Date().toISOString();

  return {
    ran: true,
    date: targetDate,
    missedCount,
    shieldsUsed,
    damage: hit.damage,
    fainted: hit.fainted,
  };
}

export function buildPublicRpgSnapshot(rpg, localDate = "") {
  const eff = computeEffectiveStats(rpg.hero);
  const maxHp = computeMaxHp(rpg.hero);
  const maxMp = computeMaxMp(rpg.hero);
  const xpToNext = xpRequiredForLevel(rpg.hero.level);

  const equippedItems = {};
  for (const slot of ["weapon", "armor", "helm", "accessory"]) {
    equippedItems[slot] = getGearById(rpg.hero.equipped?.[slot]);
  }

  const today =
    localDate && /^\d{4}-\d{2}-\d{2}$/.test(localDate)
      ? localDate
      : rpg.hero.lastCronDate || new Date().toISOString().slice(0, 10);

  return {
    hero: {
      name: rpg.hero.name || "Violet Mage",
      title: rpg.hero.title || "Apprentice Scholar",
      level: rpg.hero.level || 1,
      hp: Math.min(maxHp, rpg.hero.hp ?? maxHp),
      maxHp,
      xp: rpg.hero.xp || 0,
      xpToNext,
      mp: Math.min(maxMp, rpg.hero.mp ?? maxMp),
      maxMp,
      gold: rpg.hero.gold || 0,
      streakShields: rpg.hero.streakShields || 0,
      unallocatedStatPoints: rpg.hero.unallocatedStatPoints || 0,
      faintedCount: rpg.hero.faintedCount || 0,
      stats: eff.base,
      gearBonuses: eff.gear,
      effectiveStats: eff.total,
      equipped: rpg.hero.equipped || {},
      equippedItems,
      ownedGear: Array.isArray(rpg.hero.ownedGear) ? rpg.hero.ownedGear : STARTER_GEAR_IDS,
      lastCronDate: rpg.hero.lastCronDate || today,
    },
    tasks: {
      habits: (rpg.habits || []).map((h) => ({ ...h, tier: getTaskStrengthTier(h.value) })),
      dailies: (rpg.dailies || []).map((d) => ({
        ...d,
        dueToday: isDailyDueOnDate(d, today),
        tier: getTaskStrengthTier(d.value),
      })),
      todos: (rpg.todos || []).map((t) => ({ ...t, tier: getTaskStrengthTier(t.value) })),
      rewards: (rpg.rewards || []).map((r) => ({ ...r })),
    },
    catalog: {
      gear: GEAR_CATALOG,
      potions: POTION_CATALOG,
      skills: MAGE_SKILLS,
    },
    chronicle: Array.isArray(rpg.chronicle) ? rpg.chronicle.slice(0, MAX_CHRONICLE) : [],
    meta: rpg.meta || {},
  };
}
