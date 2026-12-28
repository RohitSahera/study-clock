function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatDateUTC(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(dateStr, deltaDays) {
  const d = parseLocalDate(dateStr);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return formatDateUTC(d);
}

function getWeekStart(dateStr) {
  const d = parseLocalDate(dateStr);
  const day = d.getUTCDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diffToMon);
  return formatDateUTC(d);
}

function getIsoWeekId(dateStr) {
  const d = parseLocalDate(dateStr);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function daysInMonth(monthStr) {
  const [y, m] = monthStr.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function formatMonthLabel(monthStr) {
  const [y, m] = monthStr.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

function formatShortDate(dateStr) {
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function fmtHour(h) {
  if (h === null || h === undefined || Number.isNaN(h)) return "—";
  const norm = ((h % 24) + 24) % 24;
  const ampm = norm >= 12 ? "PM" : "AM";
  const h12 = norm % 12 === 0 ? 12 : norm % 12;
  return `${h12} ${ampm}`;
}

function daysBetweenInclusive(startStr, endStr) {
  const a = parseLocalDate(startStr).getTime();
  const b = parseLocalDate(endStr).getTime();
  return Math.round((b - a) / 86400000) + 1;
}

function round1(num) {
  return Math.round(num * 10) / 10;
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function avg(values) {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Normalize task names for clean grouping without altering stored raw labels.
 * Collapses case, trailing punctuation, and extra whitespace.
 */
export function normalizeTaskKey(raw) {
  return String(raw || "Focused Work")
    .trim()
    .toLowerCase()
    .replace(/[.,;:!?]+$/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Distinguish real mid-session breaks from the legacy Finish->Pause phantom pause.
 */
export function getRealPauseCount(session) {
  const rawCount = Math.max(0, Number(session?.pauseCount) || 0);
  const pausedMs = Math.max(0, Number(session?.pausedMs) || 0);
  if (rawCount === 0) return 0;
  if (pausedMs < 10000 && rawCount === 1) return 0;
  if (pausedMs < 10000) return Math.max(0, rawCount - 1);
  return rawCount;
}

const DISTRACTION_TAG_META = {
  phone: { label: "Phone / Notifications", kind: "internal" },
  tab: { label: "Tabs / Social Media", kind: "internal" },
  mind: { label: "Mind Wandering", kind: "internal" },
  stuck: { label: "Stuck / Task Friction", kind: "internal" },
  fatigue: { label: "Mental Fatigue", kind: "internal" },
  noise: { label: "Noise / People", kind: "external" },
  other: { label: "Other Interruption", kind: "external" },
};

const MOOD_LABELS = {
  sharp: "Sharp & Alert",
  calm: "Calm & Steady",
  restless: "Restless / Anxious",
  tired: "Tired / Foggy",
  low_drive: "Low Motivation",
};

const SELF_CRITICAL_RE = /\b(not good|bad at|stupid|useless|hate myself|give up|quit|failing|too hard|can't do|cant do|dumb)\b/i;

export const RESEARCH_STUDIES = [
  {
    id: "steel-2007",
    authors: "Piers Steel (2007)",
    title: "The Nature of Procrastination: A Meta-Analytic and Theoretical Review",
    venue: "Psychological Bulletin, 133(1), 65–94",
    url: "https://doi.org/10.1037/0033-2909.133.1.65",
    keyFinding:
      "Procrastination tracks Temporal Motivation Theory: motivation collapses when expectancy of success drops or reward feels distant. Shrinking the initial step (5m) and setting realistic targets sharply increases follow-through.",
    labUsage:
      "Powers the 5-minute ignition button, realistic Floor vs Target goals, and your suggested goal calibration.",
  },
  {
    id: "sirois-pychyl-2013",
    authors: "Fuschia Sirois & Timothy Pychyl (2013)",
    title: "Procrastination and the Priority of Short-Term Mood Regulation",
    venue: "Social and Personality Psychology Compass, 7(2), 115–127",
    url: "https://doi.org/10.1111/spc3.12011",
    keyFinding:
      "Procrastination is rarely a time-management flaw — it is short-term mood repair to escape anxiety, boredom, or feeling incompetent on hard tasks.",
    labUsage:
      "Drives the 'Stuck' slip tag, restlessness tracking, and calm reset prompts instead of punitive streaks.",
  },
  {
    id: "wohl-2010",
    authors: "M. J. A. Wohl, T. A. Pychyl & S. H. Bennett (2010)",
    title: "I Forgive Myself, Now I Can Study: Self-Forgiveness and Procrastination",
    venue: "Personality and Individual Differences, 48(7), 803–808",
    url: "https://doi.org/10.1016/j.paid.2010.01.029",
    keyFinding:
      "Students who forgive themselves after procrastinating show significantly less procrastination before the next exam than those who ruminate in guilt.",
    labUsage:
      "Shapes non-shaming consistency metrics, recovery-day framing, and gentle low-drive session feedback.",
  },
  {
    id: "gollwitzer-2006",
    authors: "Peter M. Gollwitzer & Paschal Sheeran (2006)",
    title: "Implementation Intentions and Goal Achievement: A Meta-Analysis",
    venue: "Advances in Experimental Social Psychology, 38, 69–119",
    url: "https://doi.org/10.1016/S0065-2601(06)38002-1",
    keyFinding:
      "Across 94 studies, concrete 'if-then' plans (when X time/cue arrives, I will do Y) produced a medium-to-large boost (d = 0.65) in goal completion.",
    labUsage:
      "Powers your Daily Study Anchor ('At 10:30 AM, 25m on…') and the 'If stuck → write sub-question' protocol.",
  },
  {
    id: "lally-2010",
    authors: "Phillippa Lally et al. (2010)",
    title: "How Are Habits Formed: Modelling Habit Formation in the Real World",
    venue: "European Journal of Social Psychology, 40(6), 998–1009",
    url: "https://doi.org/10.1002/ejsp.674",
    keyFinding:
      "Automaticity builds over ~66 days on average (range 18–254). Crucially, missing a single day does not derail habit formation.",
    labUsage:
      "Powers your 14-day Show-Up Rate alongside your Floor Streak so one missed day never breaks your momentum.",
  },
  {
    id: "bjork-2011",
    authors: "Elizabeth L. Bjork & Robert A. Bjork (2011)",
    title: "Making Things Hard on Yourself, But in a Good Way: Desirable Difficulties",
    venue: "Psychology and the Real World (pp. 56–64)",
    url: "https://bjorklab.psych.ucla.edu/research/",
    keyFinding:
      "Fluent, effortless study (rereading or letting AI solve first) creates an illusion of competence. Effortful struggle builds lasting retrieval and transfer.",
    labUsage:
      "Inspires the Solo / Assisted / Passive tracker so you see which blocks actually forged independent skill.",
  },
  {
    id: "dunlosky-2013",
    authors: "John Dunlosky, K. A. Rawson, E. J. Marsh, M. J. Nathan & D. T. Willingham (2013)",
    title: "Improving Students' Learning With Effective Learning Techniques",
    venue: "Psychological Science in the Public Interest, 14(1), 4–58",
    url: "https://doi.org/10.1177/1529100612453266",
    keyFinding:
      "Practice testing and distributed (spaced) practice earn the highest utility ratings; passive highlighting, rereading, and cramming rank lowest.",
    labUsage:
      "Separates Active Practice blocks from Passive Lecture watching in Focus Lab diagnostics.",
  },
  {
    id: "roediger-2006",
    authors: "Henry L. Roediger III & Jeffrey D. Karpicke (2006)",
    title: "Test-Enhanced Learning: Taking Memory Tests Improves Long-Term Retention",
    venue: "Psychological Science, 17(3), 249–255",
    url: "https://doi.org/10.1111/j.1467-9280.2006.01693.x",
    keyFinding:
      "Retrieving information from memory vastly outperforms restudying on delayed tests, even though restudying feels easier in the moment.",
    labUsage:
      "Backs the 'Close AI & notes for 15 minutes before checking' rule on hard assignments.",
  },
  {
    id: "kornell-2008",
    authors: "Nate Kornell & Robert A. Bjork (2008)",
    title: "Learning Concepts and Categories: Is Spacing the 'Enemy of Induction'?",
    venue: "Psychological Science, 19(6), 585–592",
    url: "https://doi.org/10.1111/j.1467-9280.2008.02127.x",
    keyFinding:
      "Interleaving distinct problem types improves discrimination and transfer on novel exams, even when blocked practice feels smoother.",
    labUsage:
      "Encourages rotating problem classes (e.g., MLP → Java → Systems) rather than grinding one narrow pattern.",
  },
  {
    id: "mark-2008",
    authors: "Gloria Mark, D. Gudith & U. Klocke (2008)",
    title: "The Cost of Interrupted Work: More Speed and Stress",
    venue: "ACM CHI Proceedings",
    url: "https://doi.org/10.1145/1357054.1357072",
    pdfUrl: "https://www.ics.uci.edu/~gmark/chi08-mark.pdf",
    keyFinding:
      "After an interruption, people average 23 minutes 15 seconds to fully regain deep context, with higher stress and time pressure.",
    labUsage:
      "Powers your Slip Counter, Mean Time Between Distractions (MTBD), and Focus Integrity Score.",
  },
  {
    id: "leroy-2009",
    authors: "Sophie Leroy (2009)",
    title: "Why Is It So Hard to Do My Work? Attention Residue When Switching Tasks",
    venue: "Organizational Behavior and Human Decision Processes, 109(2), 168–181",
    url: "https://doi.org/10.1016/j.obhdp.2009.04.002",
    keyFinding:
      "Switching away from an unfinished task leaves attention residue on the prior task, lowering performance on what comes next.",
    labUsage:
      "Drives the 'Next Step' handoff field (closing the open loop cleanly) and the Zero-vs-Multi-Slip experiment.",
  },
  {
    id: "ericsson-1993",
    authors: "K. Anders Ericsson, R. Krampe & C. Tesch-Römer (1993)",
    title: "The Role of Deliberate Practice in the Acquisition of Expert Performance",
    venue: "Psychological Review, 100(3), 363–406",
    url: "https://doi.org/10.1037/0033-295X.100.3.363",
    keyFinding:
      "Top performers sustain ~3.5–4 hours of genuine deliberate practice per day in 45–90 minute focused blocks, separated by deliberate rest.",
    labUsage:
      "Shapes your Ultradian Decay Curve, realistic daily target caps, and 5-minute break mode.",
  },
  {
    id: "kleitman-brac",
    authors: "Nathaniel Kleitman (1982)",
    title: "Basic Rest-Activity Cycle — 22 Years Later",
    venue: "Sleep, 5(4), 311–317",
    url: "https://doi.org/10.1093/sleep/5.4.311",
    keyFinding:
      "Alertness oscillates in ~90-minute ultradian cycles during waking hours before dropping into natural fatigue troughs.",
    labUsage:
      "Detects which session lengths keep your Focus Integrity crisp vs where drift begins.",
  },
  {
    id: "yerkes-1908",
    authors: "Robert M. Yerkes & John D. Dodson (1908)",
    title: "The Relation of Strength of Stimulus to Rapidity of Habit-Formation",
    venue: "Journal of Comparative Neurology and Psychology, 18(5), 459–482",
    url: "https://doi.org/10.1002/cne.920180503",
    keyFinding:
      "Difficult analytical tasks require well-calibrated arousal and readiness; pushing heavy work while depleted multiplies errors.",
    labUsage:
      "Drives the optional Energy Matrix and recommends light review during low-readiness windows.",
  },
  {
    id: "schmidt-2007",
    authors: "C. Schmidt, F. Collette, C. Cajochen & P. Peigneux (2007)",
    title: "A Time to Think: Circadian Rhythms in Human Cognition",
    venue: "Cognitive Neuropsychology, 24(7), 755–789",
    url: "https://doi.org/10.1080/02643290701754158",
    keyFinding:
      "Executive control and analytical thinking peak inside your biological synchrony window; off-peak hours invite distraction.",
    labUsage:
      "Identifies your Golden Window vs Danger Window from hourly deep-focus and distraction rates.",
  },
  {
    id: "milkman-2014",
    authors: "Katherine L. Milkman, Julia A. Minson & Kevin G. M. Volpp (2014)",
    title: "Holding the Hunger Games Hostage at the Gym: Temptation Bundling",
    venue: "Management Science, 60(2), 283–299",
    url: "https://doi.org/10.1287/mnsc.2013.1784",
    keyFinding:
      "Pairing a valued instant reward with a reluctant effortful habit measurably increased attendance.",
    labUsage:
      "Encourages pairing your daily anchor block with one enjoyable ritual (coffee, favorite ambient sound, calm walk after).",
  },
];

export const STUDY_PROTOCOLS = [
  {
    id: "win-first-5",
    step: "01",
    title: "Win the First 5 Minutes",
    problem: "High friction and big goals make starting feel heavier than the work itself.",
    rule: "Set a 5m Ignition block or 25m target — never Open. Once moving, your brain lowers resistance.",
    cite: "Steel (2007) · Temporal Motivation Theory",
    url: "https://doi.org/10.1037/0033-2909.133.1.65",
  },
  {
    id: "if-then-anchor",
    step: "02",
    title: "Automate With an If-Then Cue",
    problem: "Waiting to 'feel motivated' delegates your career to random mood swings.",
    rule: "Fix one daily anchor: 'At 10:30 AM, I run one 25m Solo block on my #1 problem before checking news or feeds.'",
    cite: "Gollwitzer & Sheeran (2006) · d = 0.65",
    url: "https://doi.org/10.1016/S0065-2601(06)38002-1",
  },
  {
    id: "solo-first-ai-second",
    step: "03",
    title: "Solo First, AI Second",
    problem: "Letting AI explain or code before you struggle creates fluency illusions and self-doubt on solo exams.",
    rule: "Run 15–20m purely solo on paper/editor first. Write down the exact stuck point. Only then ask AI for a targeted hint — never the full answer.",
    cite: "Bjork & Bjork (2011) · Roediger & Karpicke (2006)",
    url: "https://doi.org/10.1111/j.1467-9280.2006.01693.x",
  },
  {
    id: "active-beats-passive",
    step: "04",
    title: "Convert Passive Lectures Into Retrieval",
    problem: "Long passive lecture videos trigger mind wandering and low retention.",
    rule: "Pause every 15 minutes, close the video, and reconstruct the idea or code a tiny 10-line test from memory. Push passive reading out of your peak window.",
    cite: "Dunlosky et al. (2013) · Kornell & Bjork (2008)",
    url: "https://doi.org/10.1177/1529100612453266",
  },
  {
    id: "protect-golden-window",
    step: "05",
    title: "Guard Your Golden Window",
    problem: "Attempting hard problem-solving at night drains willpower and concentrates mind-wandering slips.",
    rule: "Do Heavy/Solo code & proofs inside your peak daytime window. Reserve late evenings for light review, planning tomorrow's Next Step, or rest.",
    cite: "Schmidt et al. (2007) · Circadian Synchrony",
    url: "https://doi.org/10.1080/02643290701754158",
  },
  {
    id: "elastic-habit",
    step: "06",
    title: "Keep a Floor & Drop the Guilt",
    problem: "Setting a 4h all-or-nothing bar turns a 2h day into failure — triggering shame and tomorrow's avoidance.",
    rule: "Protect your 25m Floor every day (even on low-drive days). Never miss twice. When a session feels rough, forgive fast and write one clear Next Step.",
    cite: "Lally et al. (2010) · Wohl et al. (2010) · Sirois & Pychyl (2013)",
    url: "https://doi.org/10.1002/ejsp.674",
  },
];

export const MENTORS_TO_STUDY = [
  {
    id: "karpathy",
    name: "Andrej Karpathy",
    domain: "Deep Learning & First-Principles Code",
    work: "Neural Networks: Zero to Hero + A Recipe for Training Neural Networks",
    why: "Models how world-class ML engineers build systems from scratch — no black-box magic, zero fluff.",
    howToStudy: "Watch 10 minutes, pause, close the video, and write the code yourself from a blank file before checking.",
    url: "https://github.com/karpathy/nn-zero-to-hero",
    secondaryUrl: "https://karpathy.github.io/2019/04/25/recipe/",
    secondaryLabel: "Training Recipe",
  },
  {
    id: "jeremy-howard",
    name: "Jeremy Howard & Rachel Thomas",
    domain: "Applied ML & Top-Down Shipping",
    work: "fast.ai — Practical Deep Learning for Coders",
    why: "Kills perfectionism by shipping a real working model on Day 1, then peeling back theory layer by layer.",
    howToStudy: "Never binge lectures: run every notebook on a Kaggle/personal dataset before moving to the next lesson.",
    url: "https://course.fast.ai/",
    secondaryUrl: null,
    secondaryLabel: null,
  },
  {
    id: "chip-huyen",
    name: "Chip Huyen",
    domain: "ML Systems & AI Engineering",
    work: "Designing Machine Learning Systems & AI Engineering",
    why: "Bridges academic ML / Kaggle notebooks into reliable, production-grade engineering that actually gets hired.",
    howToStudy: "Turn each chapter's tradeoffs into a 1-page architecture sketch for one of your own projects (e.g., FastAPI + model).",
    url: "https://huyenchip.com/books/",
    secondaryUrl: "https://github.com/chiphuyen/machine-learning-systems-design",
    secondaryLabel: "GitHub Notes",
  },
  {
    id: "hamming",
    name: "Richard Hamming",
    domain: "Craft, Taste & Compounding Mastery",
    work: "You and Your Research (1986 Bellcore Lecture)",
    why: "The single sharpest essay on why consistent daily compounding beats raw talent — and how to pick problems that matter.",
    howToStudy: "Re-read once a month for 20 minutes; write down the #1 problem in your field right now.",
    url: "https://www.cs.virginia.edu/~robins/YouAndYourResearch.html",
    secondaryUrl: null,
    secondaryLabel: null,
  },
  {
    id: "terence-tao",
    name: "Terence Tao",
    domain: "Mathematical Depth & Humility",
    work: "Career Advice & \"Does one have to be a genius to do maths?\"",
    why: "A Fields Medalist reminding learners that feeling stuck is normal — mastery comes from steady rigor, not genius myths.",
    howToStudy: "Use whenever impostor syndrome hits: swap 'I'm not good at this' for 'I haven't isolated the sub-lemma yet.'",
    url: "https://terrytao.wordpress.com/career-advice/",
    secondaryUrl: null,
    secondaryLabel: null,
  },
  {
    id: "grant-sanderson",
    name: "Grant Sanderson (3Blue1Brown)",
    domain: "Math & Neural Intuition",
    work: "Essence of Linear Algebra & Neural Networks",
    why: "Builds geometric mental models so formulas stop feeling like arbitrary symbols to memorize.",
    howToStudy: "Watch before solving problem sets, then sketch one key transformation on blank paper from memory.",
    url: "https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab",
    secondaryUrl: null,
    secondaryLabel: null,
  },
  {
    id: "chris-olah",
    name: "Christopher Olah",
    domain: "Visual Explanation & Mechanistic Depth",
    work: "Understanding LSTM Networks (colah's blog)",
    why: "Proof that if you truly understand a deep architecture, you can draw it clearly enough for a newcomer to grasp.",
    howToStudy: "Pick one concept you struggled with each week and draw a clean 1-diagram explanation without looking at notes.",
    url: "https://colah.github.io/posts/2015-08-Understanding-LSTMs/",
    secondaryUrl: null,
    secondaryLabel: null,
  },
];

function computeFocusIntegrityScore(sessions) {
  if (!sessions.length) return null;
  let weightedSum = 0;
  let totalWeight = 0;

  for (const s of sessions) {
    const durMin = Math.max(0.5, Number(s.durationMs || 0) / 60000);
    const hours = durMin / 60;
    const dist = Math.max(0, Number(s.distractionCount) || 0);
    const pauses = getRealPauseCount(s);
    const distPerHr = dist / Math.max(0.25, hours);
    const pausesPerHr = pauses / Math.max(0.25, hours);

    let score = 100 - Math.min(55, distPerHr * 11) - Math.min(20, Math.max(0, pausesPerHr - 1) * 5);

    if (s.focusRating === "deep") score += 6;
    else if (s.focusRating === "distracted") score -= 18;

    if (durMin >= 25 && dist === 0) score += 4;

    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    const weight = Math.max(5, Math.min(120, durMin));
    weightedSum += clamped * weight;
    totalWeight += weight;
  }

  return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : null;
}

function summarizeGroup(items) {
  if (!items.length) {
    return {
      sessions: 0,
      totalMs: 0,
      totalMinutes: 0,
      avgDurationMin: 0,
      deepRate: null,
      distractions: 0,
      distractionsPerHour: null,
      avgEnergyStart: null,
      avgEnergyEnd: null,
      avgEnergyDelta: null,
      integrityScore: null,
    };
  }

  let totalMs = 0;
  let rated = 0;
  let deep = 0;
  let distractions = 0;
  const eStarts = [];
  const eEnds = [];
  const eDeltas = [];

  for (const s of items) {
    const ms = Math.max(0, Number(s.durationMs) || 0);
    totalMs += ms;
    distractions += Math.max(0, Number(s.distractionCount) || 0);
    if (s.focusRating) {
      rated += 1;
      if (s.focusRating === "deep") deep += 1;
    }
    if (typeof s.energyStart === "number") eStarts.push(s.energyStart);
    if (typeof s.energyEnd === "number") eEnds.push(s.energyEnd);
    if (typeof s.energyStart === "number" && typeof s.energyEnd === "number") {
      eDeltas.push(s.energyEnd - s.energyStart);
    }
  }

  const totalHours = totalMs / 3600000;
  const totalMinutes = Math.round(totalMs / 60000);

  return {
    sessions: items.length,
    totalMs,
    totalMinutes,
    avgDurationMin: Math.round(totalMinutes / items.length),
    deepRate: rated > 0 ? Math.round((deep / rated) * 100) : null,
    distractions,
    distractionsPerHour: totalHours >= 0.15 ? round1(distractions / totalHours) : null,
    avgEnergyStart: eStarts.length ? round1(avg(eStarts)) : null,
    avgEnergyEnd: eEnds.length ? round1(avg(eEnds)) : null,
    avgEnergyDelta: eDeltas.length ? round1(avg(eDeltas)) : null,
    integrityScore: computeFocusIntegrityScore(items),
  };
}

function buildPeriodDiagnosis(periodLabel, stats, prevMinutes, goalMinutes, topCat, peakHour, activeDays, floorMinutes) {
  if (stats.sessions === 0) {
    return `No sessions logged in ${periodLabel} yet. Run one 25-minute block to build your baseline.`;
  }

  const parts = [];
  const hoursStr = stats.totalMinutes >= 60 ? `${round1(stats.totalMinutes / 60)}h` : `${stats.totalMinutes}m`;
  const goalPct = goalMinutes > 0 ? Math.round((stats.totalMinutes / goalMinutes) * 100) : null;

  parts.push(
    goalPct !== null
      ? `${hoursStr} across ${stats.sessions} session${stats.sessions === 1 ? "" : "s"} (${activeDays} active day${activeDays === 1 ? "" : "s"}, ${goalPct}% of goal).`
      : `${hoursStr} across ${stats.sessions} session${stats.sessions === 1 ? "" : "s"}.`
  );

  if (prevMinutes > 0) {
    const deltaPct = Math.round(((stats.totalMinutes - prevMinutes) / prevMinutes) * 100);
    if (deltaPct >= 10) parts.push(`Volume rose +${deltaPct}% over the prior period.`);
    else if (deltaPct <= -10) parts.push(`Volume dipped ${Math.abs(deltaPct)}% vs prior — protect your ${floorMinutes}m daily floor first.`);
  }

  if (stats.deepRate !== null && stats.integrityScore !== null) {
    if (stats.integrityScore >= 85 && stats.deepRate >= 65) {
      parts.push(`Strong depth (${stats.deepRate}% deep, Integrity ${stats.integrityScore}/100).`);
    } else if (stats.distractionsPerHour !== null && stats.distractionsPerHour >= 2.5) {
      parts.push(`Distraction load reached ${stats.distractionsPerHour}/hr — tighten blocks to 25–45m inside your peak hours.`);
    } else {
      parts.push(`Integrity averaged ${stats.integrityScore}/100 (${stats.deepRate}% deep).`);
    }
  }

  if (topCat && peakHour !== null) {
    parts.push(`Led by ${topCat}, peaking around ${fmtHour(peakHour)}.`);
  }

  return parts.join(" ");
}

function buildPeriodReport(items, { id, label, startDate, endDate, goalMinutes, prevMinutes, floorMinutes, extra = {} }) {
  const stats = summarizeGroup(items);
  const byDay = new Map();
  const byCat = new Map();
  const byTask = new Map();
  const byHour = Array(24).fill(0);
  let soloCount = 0;
  let assistedCount = 0;
  let passiveCount = 0;

  for (const s of items) {
    const ms = Math.max(0, Number(s.durationMs) || 0);
    const dStr = s.localDate || startDate;
    byDay.set(dStr, (byDay.get(dStr) || 0) + ms);
    const cat = s.category || "Study";
    byCat.set(cat, (byCat.get(cat) || 0) + ms);
    const key = normalizeTaskKey(s.taskName);
    if (!byTask.has(key)) byTask.set(key, { name: (s.taskName || "Focused Work").trim(), ms: 0 });
    byTask.get(key).ms += ms;
    const h = Number.isInteger(s.localHour) && s.localHour >= 0 && s.localHour <= 23 ? s.localHour : 12;
    byHour[h] += ms;
    if (s.soloMode === "solo") soloCount += 1;
    else if (s.soloMode === "assisted") assistedCount += 1;
    else if (s.soloMode === "passive") passiveCount += 1;
  }

  const topCategories = Array.from(byCat.entries())
    .map(([name, ms]) => ({
      name,
      minutes: Math.round(ms / 60000),
      sharePercent: stats.totalMs > 0 ? round1((ms / stats.totalMs) * 100) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 5);

  const topTasks = Array.from(byTask.values())
    .map((v) => ({ name: v.name, minutes: Math.round(v.ms / 60000) }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 6);

  let bestDay = null;
  let bestDayMs = 0;
  let floorHitDays = 0;
  for (const [d, ms] of byDay.entries()) {
    if (Math.round(ms / 60000) >= floorMinutes) floorHitDays += 1;
    if (ms > bestDayMs) {
      bestDayMs = ms;
      bestDay = d;
    }
  }

  let peakHour = null;
  let peakHourMs = 0;
  for (let h = 0; h < 24; h++) {
    if (byHour[h] > peakHourMs) {
      peakHourMs = byHour[h];
      peakHour = h;
    }
  }

  const deltaPrevPercent =
    prevMinutes > 0
      ? Math.round(((stats.totalMinutes - prevMinutes) / prevMinutes) * 100)
      : stats.totalMinutes > 0
        ? 100
        : null;

  const taggedMode = soloCount + assistedCount + passiveCount;
  const diagnosis = buildPeriodDiagnosis(
    label,
    stats,
    prevMinutes,
    goalMinutes,
    topCategories[0]?.name || null,
    peakHour,
    byDay.size,
    floorMinutes
  );

  return {
    id,
    label,
    startDate,
    endDate,
    ...stats,
    goalMinutes,
    goalPercent: goalMinutes > 0 ? Math.min(100, Math.round((stats.totalMinutes / goalMinutes) * 100)) : 0,
    prevMinutes,
    deltaPrevPercent,
    activeDays: byDay.size,
    floorHitDays,
    soloSharePercent: taggedMode > 0 ? Math.round((soloCount / taggedMode) * 100) : null,
    topCategories,
    topTasks,
    bestDay: bestDay ? { date: bestDay, minutes: Math.round(bestDayMs / 60000) } : null,
    peakHour,
    diagnosis,
    ...extra,
  };
}

function buildLabExperiments(sessions, bestWindowStart) {
  const experiments = [];

  // 1. Target Anchor (25–45m target vs Open/60–90m)
  const shortTarget = sessions.filter((s) => s.targetMinutes >= 15 && s.targetMinutes <= 45);
  const longOrOpen = sessions.filter((s) => !s.targetMinutes || s.targetMinutes >= 60);
  if (shortTarget.length >= 2 && longOrOpen.length >= 2) {
    const a = summarizeGroup(shortTarget);
    const b = summarizeGroup(longOrOpen);
    const diff = (a.integrityScore ?? 0) - (b.integrityScore ?? 0);
    experiments.push({
      id: "target-anchor",
      title: "25–45m Target vs Open / Long Targets",
      hypothesis: "Bounded 25–45m targets beat open-ended or marathon goals by keeping urgency high and drift low.",
      studyRef: "Steel (2007) · Temporal Motivation Theory",
      studyUrl: "https://doi.org/10.1037/0033-2909.133.1.65",
      status: Math.abs(diff) < 3 ? "inconclusive" : diff > 0 ? "validated" : "contradicted",
      controlLabel: `Open / 60m+ (n=${longOrOpen.length})`,
      controlMetric: `Integrity ${b.integrityScore ?? "—"}/100 · ${b.distractionsPerHour ?? 0}/hr slips`,
      testLabel: `25–45m Target (n=${shortTarget.length})`,
      testMetric: `Integrity ${a.integrityScore ?? "—"}/100 · ${a.distractionsPerHour ?? 0}/hr slips`,
      deltaText: `${diff >= 0 ? "+" : ""}${diff} integrity pts`,
      verdict:
        diff >= 3
          ? `Validated on you: 25–45m targets score +${diff} pts higher with fewer slips.`
          : diff <= -3
            ? `Your longer/open blocks currently hold up better by ${Math.abs(diff)} pts.`
            : "Both target styles perform similarly so far.",
      protocol: "Keep 25m as your launch target — extend in flow if the problem pulls you forward.",
    });
  }

  // 2. Daytime vs Evening Drift (Before 8 PM vs 8 PM+)
  const daytime = sessions.filter((s) => Number.isInteger(s.localHour) && s.localHour >= 6 && s.localHour < 20);
  const lateNight = sessions.filter((s) => Number.isInteger(s.localHour) && (s.localHour >= 20 || s.localHour < 6));
  if (daytime.length >= 2 && lateNight.length >= 2) {
    const d = summarizeGroup(daytime);
    const n = summarizeGroup(lateNight);
    const distDiff = round1((n.distractionsPerHour ?? 0) - (d.distractionsPerHour ?? 0));
    const intDiff = (d.integrityScore ?? 0) - (n.integrityScore ?? 0);
    experiments.push({
      id: "evening-drift",
      title: "Daytime (6 AM–8 PM) vs Late Night (8 PM+)",
      hypothesis: "Mental wandering and fatigue spike after 8 PM as circadian alertness drops.",
      studyRef: "Schmidt et al. (2007) · Circadian Synchrony",
      studyUrl: "https://doi.org/10.1080/02643290701754158",
      status: intDiff >= 4 || distDiff >= 1 ? "validated" : intDiff <= -4 ? "contradicted" : "inconclusive",
      controlLabel: `8 PM+ Night (n=${lateNight.length})`,
      controlMetric: `Integrity ${n.integrityScore ?? "—"}/100 · ${n.distractionsPerHour ?? 0}/hr slips`,
      testLabel: `Daytime (n=${daytime.length})`,
      testMetric: `Integrity ${d.integrityScore ?? "—"}/100 · ${d.distractionsPerHour ?? 0}/hr slips`,
      deltaText: `${intDiff >= 0 ? "+" : ""}${intDiff} pts · ${n.distractions}/${n.distractions + d.distractions} slips at night`,
      verdict:
        intDiff >= 4 || distDiff >= 1
          ? `Daytime sessions are sharper (${d.deepRate ?? "—"}% deep vs ${n.deepRate ?? "—"}% at night).`
          : "Your focus stays steady after 8 PM — keep logging slips honestly.",
      protocol: "Reserve Heavy solo problem-solving for daytime; switch nights to light recall or rest.",
    });
  }

  // 3. Active vs Passive Cognitive Load
  const activeLoad = sessions.filter((s) => s.cognitiveLoad === "medium" || s.cognitiveLoad === "heavy");
  const passiveLoad = sessions.filter((s) => s.cognitiveLoad === "light");
  if (activeLoad.length >= 2 && passiveLoad.length >= 2) {
    const a = summarizeGroup(activeLoad);
    const p = summarizeGroup(passiveLoad);
    const diff = (a.deepRate ?? 0) - (p.deepRate ?? 0);
    experiments.push({
      id: "active-vs-passive",
      title: "Active Practice (Med/Heavy) vs Passive (Light)",
      hypothesis: "Active problem-solving locks attention far better than light passive lectures or reading.",
      studyRef: "Dunlosky et al. (2013) · Active Testing",
      studyUrl: "https://doi.org/10.1177/1529100612453266",
      status: diff >= 12 || (p.distractionsPerHour ?? 0) > (a.distractionsPerHour ?? 0) + 1 ? "validated" : "inconclusive",
      controlLabel: `Light / Passive (n=${passiveLoad.length})`,
      controlMetric: `${p.deepRate ?? "—"}% deep · ${p.distractionsPerHour ?? 0}/hr slips`,
      testLabel: `Med / Heavy Active (n=${activeLoad.length})`,
      testMetric: `${a.deepRate ?? "—"}% deep · ${a.distractionsPerHour ?? 0}/hr slips`,
      deltaText: `${diff >= 0 ? "+" : ""}${diff}% deep rate`,
      verdict:
        diff >= 12
          ? `Confirmed: Active blocks produce +${diff}% more deep focus and far fewer mind-wandering slips.`
          : "Similar deep rates across loads so far.",
      protocol: "Turn every lecture into active retrieval: pause every 15m and rebuild from blank memory.",
    });
  }

  // 4. Ultradian Block Calibration (40–65m vs >65m or <25m)
  const optimalBlocks = sessions.filter((s) => {
    const m = (s.durationMs || 0) / 60000;
    return m >= 40 && m <= 65;
  });
  const marathonBlocks = sessions.filter((s) => (s.durationMs || 0) / 60000 > 65);
  const shortBlocks = sessions.filter((s) => (s.durationMs || 0) / 60000 < 25);
  const compGroup = marathonBlocks.length >= 2 ? marathonBlocks : shortBlocks;
  const compLabel = marathonBlocks.length >= 2 ? "Marathon (>65m)" : "Short (<25m)";

  if (optimalBlocks.length >= 2 && compGroup.length >= 2) {
    const optStats = summarizeGroup(optimalBlocks);
    const cmpStats = summarizeGroup(compGroup);
    const diff = (optStats.integrityScore ?? 0) - (cmpStats.integrityScore ?? 0);
    experiments.push({
      id: "ultradian-block",
      title: `Ultradian Calibration (40–65m vs ${compLabel})`,
      hypothesis: "40–65 minute blocks preserve focus integrity before fatigue and drift escalate.",
      studyRef: "Ericsson et al. (1993) · Kleitman BRAC",
      studyUrl: "https://doi.org/10.1037/0033-295X.100.3.363",
      status: Math.abs(diff) < 4 ? "inconclusive" : diff > 0 ? "validated" : "contradicted",
      controlLabel: `${compLabel} (n=${compGroup.length})`,
      controlMetric: `Integrity ${cmpStats.integrityScore ?? "—"}/100 · ${cmpStats.deepRate ?? "—"}% deep`,
      testLabel: `40–65m Zone (n=${optimalBlocks.length})`,
      testMetric: `Integrity ${optStats.integrityScore ?? "—"}/100 · ${optStats.deepRate ?? "—"}% deep`,
      deltaText: `${diff >= 0 ? "+" : ""}${diff} integrity pts`,
      verdict:
        diff >= 4
          ? `Confirmed: 40–65m blocks score +${diff} pts higher on Focus Integrity.`
          : diff <= -4
            ? `${compLabel} blocks currently score +${Math.abs(diff)} pts higher.`
            : "Both durations perform similarly on your data so far.",
      protocol: "Take a clean 5-minute reset walk once a block passes 45–60 minutes.",
    });
  }

  // 5. Energy Gate (High 4–5 vs Low 1–2)
  const highEnergy = sessions.filter((s) => typeof s.energyStart === "number" && s.energyStart >= 4);
  const lowEnergy = sessions.filter((s) => typeof s.energyStart === "number" && s.energyStart <= 2);
  if (highEnergy.length >= 2 && lowEnergy.length >= 2) {
    const hStats = summarizeGroup(highEnergy);
    const lStats = summarizeGroup(lowEnergy);
    const diff = (hStats.deepRate ?? 0) - (lStats.deepRate ?? 0);
    experiments.push({
      id: "energy-gate",
      title: "Energy–Performance Gate (4–5 vs 1–2)",
      hypothesis: "Starting charged (4–5) yields substantially deeper output than grinding while depleted (1–2).",
      studyRef: "Yerkes & Dodson (1908)",
      studyUrl: "https://doi.org/10.1002/cne.920180503",
      status: diff >= 10 ? "validated" : diff <= -10 ? "contradicted" : "inconclusive",
      controlLabel: `Low Energy 1–2 (n=${lowEnergy.length})`,
      controlMetric: `${lStats.deepRate ?? "—"}% deep · ${lStats.distractionsPerHour ?? 0}/hr slips`,
      testLabel: `High Energy 4–5 (n=${highEnergy.length})`,
      testMetric: `${hStats.deepRate ?? "—"}% deep · ${hStats.distractionsPerHour ?? 0}/hr slips`,
      deltaText: `${diff >= 0 ? "+" : ""}${diff}% deep rate`,
      verdict:
        diff >= 10
          ? `Confirmed: starting charged boosts deep focus by +${diff}%.`
          : "You stay surprisingly resilient across energy levels.",
      protocol: "On energy 1–2, launch a 5m Ignition or switch to Light review — never force heavy marathons.",
    });
  } else {
    experiments.push({
      id: "energy-gate",
      title: "Energy–Performance Gate (4–5 vs 1–2)",
      hypothesis: "Optional energy check-ins only compute real taps (defaults are left unset to stay honest).",
      studyRef: "Yerkes & Dodson (1908)",
      studyUrl: "https://doi.org/10.1002/cne.920180503",
      status: "needs_data",
      controlLabel: "Low Energy (1–2)",
      controlMetric: `${lowEnergy.length}/2 runs`,
      testLabel: "High Energy (4–5)",
      testMetric: `${highEnergy.length}/2 runs`,
      deltaText: "Awaiting real check-ins",
      verdict: "Tap Energy (1–5) only when you genuinely feel peaked or depleted to unlock real comparisons.",
      protocol: "Skip clicking it on ordinary days — honest sparse data beats flat defaults.",
    });
  }

  // 6. Attention Residue Tax (0 vs 2+ slips)
  const cleanSessions = sessions.filter((s) => (s.distractionCount || 0) === 0 && (s.durationMs || 0) >= 15 * 60000);
  const interruptedSessions = sessions.filter((s) => (s.distractionCount || 0) >= 2 && (s.durationMs || 0) >= 15 * 60000);
  if (cleanSessions.length >= 2 && interruptedSessions.length >= 2) {
    const cStats = summarizeGroup(cleanSessions);
    const iStats = summarizeGroup(interruptedSessions);
    const diff = (cStats.deepRate ?? 0) - (iStats.deepRate ?? 0);
    experiments.push({
      id: "attention-residue",
      title: "Attention Residue Tax (0 vs 2+ Slips)",
      hypothesis: "Even brief context switches leave residue that cuts deep-focus quality.",
      studyRef: "Leroy (2009) · Mark et al. (2008)",
      studyUrl: "https://doi.org/10.1016/j.obhdp.2009.04.002",
      status: diff >= 10 ? "validated" : "inconclusive",
      controlLabel: `2+ Slips (n=${interruptedSessions.length})`,
      controlMetric: `${iStats.deepRate ?? "—"}% deep · Avg ${iStats.avgDurationMin}m`,
      testLabel: `0 Slips (n=${cleanSessions.length})`,
      testMetric: `${cStats.deepRate ?? "—"}% deep · Avg ${cStats.avgDurationMin}m`,
      deltaText: `${diff >= 0 ? "+" : ""}${diff}% deep rate`,
      verdict:
        diff >= 10
          ? `Clean sessions yield +${diff}% higher deep-focus rate.`
          : "Keep logging slips honestly — it sharpens where focus breaks.",
      protocol: "Write down your Next Step before stopping so no open loop bleeds into the next task.",
    });
  }

  return experiments;
}

/**
 * Compute comprehensive study insights, anti-procrastination diagnostics,
 * data quality audit, Focus Lab experiments, Playbook, and period reports.
 */
export function computeInsights(sessions, settings, todayStr) {
  const today = /^\d{4}-\d{2}-\d{2}$/.test(todayStr || "")
    ? todayStr
    : new Date().toISOString().slice(0, 10);

  const dailyGoalMinutes = Math.max(15, Number(settings?.dailyGoalMinutes) || 240);
  const weeklyGoalMinutes = Math.max(dailyGoalMinutes, Number(settings?.weeklyGoalMinutes) || 1440);
  const floorMinutes = Math.max(5, Math.min(dailyGoalMinutes, Number(settings?.floorMinutes) || 25));
  const targetSessionMinutes = Math.max(5, Number(settings?.targetSessionMinutes) || 25);

  const weekStart = getWeekStart(today);
  const weekEnd = addDays(weekStart, 6);
  const prevWeekStart = addDays(weekStart, -7);
  const prevWeekEnd = addDays(weekStart, -1);
  const last7Start = addDays(today, -6);
  const prev7Start = addDays(today, -13);
  const prev7End = addDays(today, -7);

  const byDayMs = new Map();
  const byDayCount = new Map();
  const byDayFirstSession = new Map();
  const byCategoryMs = new Map();
  const byCategoryCount = new Map();
  const byCategorySessions = new Map();
  const byHourMs = Array(24).fill(0);
  const byHourCount = Array(24).fill(0);
  const byHourSessions = Array.from({ length: 24 }, () => []);
  const byTask = new Map();
  const byWeek = new Map();
  const byMonth = new Map();

  let todayMs = 0;
  let todaySessions = 0;
  let weekMs = 0;
  let weekSessions = 0;
  let weekDistractions = 0;
  let prevWeekMs = 0;
  let last7Ms = 0;
  let prev7Ms = 0;
  let totalAllMs = 0;
  let ratedCount = 0;
  let deepCount = 0;
  let totalDistractions = 0;

  const distractionTagCounts = new Map();
  let taggedDistractionCount = 0;
  let internalDistractions = 0;
  let externalDistractions = 0;
  const leakBuckets = [
    { id: "0_5", label: "0–5m (Ignition)", minMin: 0, maxMin: 5, count: 0 },
    { id: "5_20", label: "5–20m", minMin: 5, maxMin: 20, count: 0 },
    { id: "20_45", label: "20–45m", minMin: 20, maxMin: 45, count: 0 },
    { id: "45_plus", label: "45m+", minMin: 45, maxMin: Infinity, count: 0 },
  ];

  const allEnergyStarts = [];
  const allEnergyEnds = [];
  const allEnergyDeltas = [];
  const last7DurationsMin = [];
  const prev7DurationsMin = [];
  const deepDurationsMin = [];
  const allDurationsMin = [];

  // Data quality detectors
  let phantomPauseCount = 0;
  let midnightRollovers = 0;
  const zombiePausedSessions = [];
  let flatDefaultEnergyCount = 0;
  let realBreaksTotal = 0;
  let selfCriticalNotesCount = 0;
  let lowDriveShowsCount = 0;

  const chrono = [...sessions].sort((a, b) => (a.startedAt || "").localeCompare(b.startedAt || ""));
  for (const s of chrono) {
    const dStr = s.localDate || (s.endedAt ? s.endedAt.slice(0, 10) : today);
    if (!byDayFirstSession.has(dStr)) {
      byDayFirstSession.set(dStr, s);
    }
  }

  for (const s of sessions) {
    const durMs = Math.max(0, Number(s.durationMs) || 0);
    const durMin = durMs / 60000;
    const dStr = s.localDate || (s.endedAt ? s.endedAt.slice(0, 10) : today);
    const hour = Number.isInteger(s.localHour) && s.localHour >= 0 && s.localHour <= 23 ? s.localHour : 12;
    const cat = s.category || "Study";
    const taskRaw = (s.taskName || "Focused Work").trim();
    const taskKey = normalizeTaskKey(taskRaw);
    const distCount = Math.max(0, Number(s.distractionCount) || 0);

    if (Number(s.pauseCount) === 1 && (Number(s.pausedMs) || 0) < 10000) phantomPauseCount += 1;
    realBreaksTotal += getRealPauseCount(s);
    if ((s.note || "").includes("Auto-saved at midnight rollover")) midnightRollovers += 1;
    if ((Number(s.pausedMs) || 0) >= 2 * 3600000) {
      zombiePausedSessions.push({
        id: s.id,
        date: dStr,
        taskName: taskRaw,
        pausedMinutes: Math.round(Number(s.pausedMs) / 60000),
      });
    }
    if (s.energyStart === 3 && s.energyEnd === 3) flatDefaultEnergyCount += 1;
    if (s.note && SELF_CRITICAL_RE.test(s.note)) selfCriticalNotesCount += 1;
    if (s.mood === "low_drive" && durMin >= 10) lowDriveShowsCount += 1;

    totalAllMs += durMs;
    totalDistractions += distCount;
    allDurationsMin.push(durMin);

    if (Array.isArray(s.distractionEvents)) {
      for (const evt of s.distractionEvents) {
        if (evt?.tag) {
          const tag = String(evt.tag).toLowerCase();
          distractionTagCounts.set(tag, (distractionTagCounts.get(tag) || 0) + 1);
          taggedDistractionCount += 1;
          const kind = DISTRACTION_TAG_META[tag]?.kind || "external";
          if (kind === "internal") internalDistractions += 1;
          else externalDistractions += 1;
        }
        const atMin = Math.max(0, Number(evt?.atMs) || 0) / 60000;
        const b = leakBuckets.find((lb) => atMin >= lb.minMin && atMin < lb.maxMin);
        if (b && Number(evt?.atMs) > 0) b.count += 1;
      }
    }

    if (typeof s.energyStart === "number") allEnergyStarts.push(s.energyStart);
    if (typeof s.energyEnd === "number") allEnergyEnds.push(s.energyEnd);
    if (typeof s.energyStart === "number" && typeof s.energyEnd === "number") {
      allEnergyDeltas.push(s.energyEnd - s.energyStart);
    }

    byDayMs.set(dStr, (byDayMs.get(dStr) || 0) + durMs);
    byDayCount.set(dStr, (byDayCount.get(dStr) || 0) + 1);
    byCategoryMs.set(cat, (byCategoryMs.get(cat) || 0) + durMs);
    byCategoryCount.set(cat, (byCategoryCount.get(cat) || 0) + 1);
    if (!byCategorySessions.has(cat)) byCategorySessions.set(cat, []);
    byCategorySessions.get(cat).push(s);

    byHourMs[hour] += durMs;
    byHourCount[hour] += 1;
    byHourSessions[hour].push(s);

    const wStart = getWeekStart(dStr);
    if (!byWeek.has(wStart)) byWeek.set(wStart, []);
    byWeek.get(wStart).push(s);

    const mStr = dStr.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(mStr)) {
      if (!byMonth.has(mStr)) byMonth.set(mStr, []);
      byMonth.get(mStr).push(s);
    }

    if (s.focusRating) {
      ratedCount += 1;
      if (s.focusRating === "deep") {
        deepCount += 1;
        if (durMin >= 5) deepDurationsMin.push(durMin);
      }
    }

    if (dStr === today) {
      todayMs += durMs;
      todaySessions += 1;
    }
    if (dStr >= weekStart && dStr <= weekEnd) {
      weekMs += durMs;
      weekSessions += 1;
      weekDistractions += distCount;
    } else if (dStr >= prevWeekStart && dStr <= prevWeekEnd) {
      prevWeekMs += durMs;
    }

    if (dStr >= last7Start && dStr <= today) {
      last7Ms += durMs;
      last7DurationsMin.push(durMin);
    } else if (dStr >= prev7Start && dStr <= prev7End) {
      prev7Ms += durMs;
      prev7DurationsMin.push(durMin);
    }

    if (!byTask.has(taskKey)) {
      byTask.set(taskKey, {
        key: taskKey,
        taskName: taskRaw,
        variantNames: new Set([taskRaw]),
        category: cat,
        sessions: [],
        totalMs: 0,
      });
    }
    const taskEntry = byTask.get(taskKey);
    taskEntry.variantNames.add(taskRaw);
    taskEntry.totalMs += durMs;
    taskEntry.sessions.push({
      id: s.id,
      durationMs: durMs,
      endedAt: s.endedAt,
      localDate: dStr,
      focusRating: s.focusRating,
      targetMinutes: s.targetMinutes || 0,
      distractionCount: distCount,
      energyStart: s.energyStart ?? null,
      energyEnd: s.energyEnd ?? null,
      soloMode: s.soloMode || null,
    });
  }

  // Last 14 days series (with floorMinutes reference)
  const daily14 = [];
  for (let i = 13; i >= 0; i--) {
    const dStr = addDays(today, -i);
    const ms = byDayMs.get(dStr) || 0;
    daily14.push({
      date: dStr,
      minutes: Math.round(ms / 60000),
      sessions: byDayCount.get(dStr) || 0,
      goalMinutes: dailyGoalMinutes,
      floorMinutes,
    });
  }

  // 30-day heatmap
  const heatmap30 = [];
  for (let i = 29; i >= 0; i--) {
    const dStr = addDays(today, -i);
    const ms = byDayMs.get(dStr) || 0;
    const mins = Math.round(ms / 60000);
    const ratio = mins / dailyGoalMinutes;
    let level = 0;
    if (mins > 0 && ratio < 0.35) level = 1;
    else if (ratio >= 0.35 && ratio < 0.75) level = 2;
    else if (ratio >= 0.75 && ratio < 1.0) level = 3;
    else if (ratio >= 1.0) level = 4;
    heatmap30.push({ date: dStr, minutes: mins, sessions: byDayCount.get(dStr) || 0, level });
  }

  // Active-day streaks & Floor streaks
  let currentStreak = 0;
  let cursor = (byDayMs.get(today) || 0) > 0 ? today : addDays(today, -1);
  while ((byDayMs.get(cursor) || 0) > 0) {
    currentStreak++;
    cursor = addDays(cursor, -1);
    if (currentStreak > 3650) break;
  }

  let floorStreak = 0;
  let fCursor = Math.round((byDayMs.get(today) || 0) / 60000) >= floorMinutes ? today : addDays(today, -1);
  while (Math.round((byDayMs.get(fCursor) || 0) / 60000) >= floorMinutes) {
    floorStreak++;
    fCursor = addDays(fCursor, -1);
    if (floorStreak > 3650) break;
  }

  const activeDaysSorted = Array.from(byDayMs.entries())
    .filter(([, ms]) => ms > 0)
    .map(([d]) => d)
    .sort();
  let bestStreak = 0;
  let runStreak = 0;
  let prevActive = null;
  for (const d of activeDaysSorted) {
    runStreak = prevActive && addDays(prevActive, 1) === d ? runStreak + 1 : 1;
    if (runStreak > bestStreak) bestStreak = runStreak;
    prevActive = d;
  }

  // Realistic span show-up rate (from first logged day within last 14d up to today)
  const firstDayStr = activeDaysSorted[0] || today;
  const spanStart = firstDayStr > addDays(today, -13) ? firstDayStr : addDays(today, -13);
  const spanDays = Math.max(1, daysBetweenInclusive(spanStart, today));
  let showUpDays = 0;
  let floorHitSpanDays = 0;
  let goalHitSpanDays = 0;
  let missedDays = 0;
  for (let i = 0; i < spanDays; i++) {
    const dStr = addDays(spanStart, i);
    const mins = Math.round((byDayMs.get(dStr) || 0) / 60000);
    if (mins > 0) {
      showUpDays += 1;
      if (mins >= floorMinutes) floorHitSpanDays += 1;
      if (mins >= dailyGoalMinutes) goalHitSpanDays += 1;
    } else if (dStr < today) {
      missedDays += 1;
    }
  }
  const showUpRate = Math.round((showUpDays / spanDays) * 100);
  const activeDayMinutes = Array.from(byDayMs.values()).map((ms) => Math.round(ms / 60000));
  const medianDailyMinutes = activeDayMinutes.length ? Math.round(median(activeDayMinutes)) : 0;
  const suggestedDailyGoalMinutes = activeDayMinutes.length >= 3
    ? Math.max(60, Math.min(240, Math.round((medianDailyMinutes * 1.1) / 15) * 15))
    : dailyGoalMinutes;
  const goalTooHigh = activeDayMinutes.length >= 5 && goalHitSpanDays / Math.max(1, showUpDays) < 0.3 && dailyGoalMinutes > suggestedDailyGoalMinutes + 30;

  // Categories
  const categories = Array.from(byCategoryMs.entries())
    .map(([name, ms]) => ({
      name,
      totalMs: ms,
      minutes: Math.round(ms / 60000),
      sessions: byCategoryCount.get(name) || 0,
      sharePercent: totalAllMs > 0 ? round1((ms / totalAllMs) * 100) : 0,
    }))
    .sort((a, b) => b.totalMs - a.totalMs);

  // Best 2-hour window & Danger window (highest concentration of distractions)
  let bestWindowStart = null;
  let bestWindowMs = 0;
  for (let h = 0; h < 24; h++) {
    const pairMs = byHourMs[h] + byHourMs[(h + 1) % 24];
    if (pairMs > bestWindowMs) {
      bestWindowMs = pairMs;
      bestWindowStart = h;
    }
  }

  let dangerWindowLabel = null;
  let nightDist = 0;
  for (const h of [20, 21, 22, 23, 0, 1]) {
    nightDist += byHourSessions[h].reduce((acc, s) => acc + (Number(s.distractionCount) || 0), 0);
  }
  if (totalDistractions >= 3 && nightDist / totalDistractions >= 0.5) {
    dangerWindowLabel = "8 PM – 12 AM";
  } else {
    let worstHour = null;
    let worstDist = 0;
    for (let h = 0; h < 24; h++) {
      const cnt = byHourSessions[h].reduce((acc, s) => acc + (Number(s.distractionCount) || 0), 0);
      if (cnt > worstDist) {
        worstDist = cnt;
        worstHour = h;
      }
    }
    if (worstHour !== null && worstDist >= 2) {
      dangerWindowLabel = `${fmtHour(worstHour)} – ${fmtHour((worstHour + 2) % 24)}`;
    }
  }

  // First-block start hour stats
  const firstHours = [];
  for (const s of byDayFirstSession.values()) {
    if (Number.isInteger(s.localHour)) firstHours.push(s.localHour);
  }
  const medianFirstHour = firstHours.length ? Math.round(median(firstHours)) : null;

  // Task progress (normalized!)
  const fragmentedTaskAliases = [];
  const taskStats = Array.from(byTask.values())
    .map((entry) => {
      if (entry.variantNames.size > 1) {
        fragmentedTaskAliases.push(Array.from(entry.variantNames));
      }
      const sorted = [...entry.sessions].sort((a, b) => (a.endedAt || "").localeCompare(b.endedAt || ""));
      const count = sorted.length;
      const avgMs = Math.round(entry.totalMs / count);
      const fastestMs = Math.min(...sorted.map((x) => x.durationMs));
      const longestMs = Math.max(...sorted.map((x) => x.durationMs));
      const latest = sorted[count - 1];
      const totalDist = sorted.reduce((acc, x) => acc + (x.distractionCount || 0), 0);

      let trendPercent = null;
      let trendDirection = "flat";
      if (count >= 2) {
        const splitIdx = Math.max(1, Math.floor(count / 2));
        const earlier = sorted.slice(0, splitIdx);
        const recent = sorted.slice(splitIdx);
        const earlierAvg = earlier.reduce((acc, x) => acc + x.durationMs, 0) / earlier.length;
        const recentAvg = recent.reduce((acc, x) => acc + x.durationMs, 0) / recent.length;
        if (earlierAvg > 0) {
          trendPercent = Math.round(((recentAvg - earlierAvg) / earlierAvg) * 100);
          if (trendPercent <= -8) trendDirection = "faster";
          else if (trendPercent >= 8) trendDirection = "longer";
        }
      }

      return {
        key: entry.key,
        taskName: entry.taskName,
        variantCount: entry.variantNames.size,
        category: entry.category,
        count,
        totalMs: entry.totalMs,
        avgMs,
        fastestMs,
        longestMs,
        lastDate: latest.localDate,
        distractions: totalDist,
        trendPercent,
        trendDirection,
      };
    })
    .sort((a, b) => b.totalMs - a.totalMs);

  // Rolling 7d & sweet spot
  const last7Minutes = Math.round(last7Ms / 60000);
  const prev7Minutes = Math.round(prev7Ms / 60000);
  const rolling7DeltaPercent =
    prev7Minutes > 0
      ? Math.round(((last7Minutes - prev7Minutes) / prev7Minutes) * 100)
      : last7Minutes > 0
        ? 100
        : null;

  const sweetSpotMinutes =
    deepDurationsMin.length >= 2
      ? Math.round(median(deepDurationsMin))
      : allDurationsMin.length >= 3
        ? Math.round(median(allDurationsMin.filter((m) => m >= 10)) || targetSessionMinutes)
        : targetSessionMinutes;

  const totalAllHours = totalAllMs / 3600000;
  const totalAllMinutes = Math.round(totalAllMs / 60000);
  const distractionsPerHour = totalAllHours >= 0.15 ? round1(totalDistractions / totalAllHours) : null;
  const meanTimeBetweenDistractionsMin =
    sessions.length > 0 && totalAllMinutes > 0
      ? totalDistractions > 0
        ? round1(totalAllMinutes / totalDistractions)
        : totalAllMinutes
      : null;
  const focusIntegrityScore = computeFocusIntegrityScore(sessions);

  // Smart pacing
  const todayMinutes = Math.round(todayMs / 60000);
  const weekMinutes = Math.round(weekMs / 60000);
  const remainingWeeklyMinutes = Math.max(0, weeklyGoalMinutes - weekMinutes);
  const daysLeftInWeek = Math.max(1, daysBetweenInclusive(today, weekEnd));
  const daysElapsedInWeek = Math.max(1, daysBetweenInclusive(weekStart, today));
  const evenPaceTodayMinutes = Math.ceil(remainingWeeklyMinutes / daysLeftInWeek);
  const recommendedTotalTodayMinutes =
    remainingWeeklyMinutes === 0
      ? dailyGoalMinutes
      : Math.max(dailyGoalMinutes, Math.min(dailyGoalMinutes * 1.5, evenPaceTodayMinutes));
  const recommendedRemainingTodayMinutes = Math.max(0, Math.round(recommendedTotalTodayMinutes - todayMinutes));
  const expectedWeekSoFar = Math.round((weeklyGoalMinutes / 7) * daysElapsedInWeek);
  let paceStatus = "on_track";
  if (weekMinutes >= weeklyGoalMinutes) paceStatus = "goal_met";
  else if (weekMinutes >= expectedWeekSoFar + 30) paceStatus = "ahead";
  else if (weekMinutes + 45 < expectedWeekSoFar) paceStatus = "behind";

  const blockSize = Math.max(15, Math.min(60, targetSessionMinutes || 25));
  const recommendedBlocksRemaining =
    recommendedRemainingTodayMinutes > 0 ? Math.max(1, Math.ceil(recommendedRemainingTodayMinutes / blockSize)) : 0;

  // Target calibration table
  const targetGroups = new Map();
  for (const s of sessions) {
    const t = Number(s.targetMinutes) || 0;
    const key = t === 0 ? "open" : String(t);
    if (!targetGroups.has(key)) targetGroups.set(key, { key, minutes: t, label: t === 0 ? "Open (no target)" : `${t}m target`, items: [] });
    targetGroups.get(key).items.push(s);
  }
  const targetCalibration = Array.from(targetGroups.values())
    .map((g) => {
      const sum = summarizeGroup(g.items);
      const hitCount = g.minutes > 0 ? g.items.filter((x) => (x.durationMs || 0) >= g.minutes * 60000).length : 0;
      const overshootCount = g.minutes > 0 ? g.items.filter((x) => (x.durationMs || 0) >= g.minutes * 60000 * 1.4).length : 0;
      return {
        label: g.label,
        targetMinutes: g.minutes,
        ...sum,
        hitRate: g.minutes > 0 ? Math.round((hitCount / g.items.length) * 100) : null,
        overshootRate: g.minutes > 0 ? Math.round((overshootCount / g.items.length) * 100) : null,
      };
    })
    .sort((a, b) => (a.targetMinutes || 999) - (b.targetMinutes || 999));

  // Practice Mode stats (Solo / Assisted / Passive)
  const practiceModeStats = [
    { mode: "solo", label: "Solo Recall" },
    { mode: "assisted", label: "AI / Assisted" },
    { mode: "passive", label: "Passive Lecture" },
  ].map((def) => {
    const items = sessions.filter((s) => s.soloMode === def.mode);
    return { ...def, ...summarizeGroup(items) };
  });
  const taggedModeCount = practiceModeStats.reduce((a, r) => a + r.sessions, 0);
  const soloSessionsCount = practiceModeStats[0].sessions;
  const soloSharePercent = taggedModeCount > 0 ? Math.round((soloSessionsCount / taggedModeCount) * 100) : null;

  // Hourly lab, duration buckets, energy matrix, cognitive load, mood, distraction tags
  const hourlyLab = byHourSessions.map((items, h) => {
    const s = summarizeGroup(items);
    return {
      hour: h,
      minutes: s.totalMinutes,
      sessions: s.sessions,
      deepRate: s.deepRate,
      avgEnergyStart: s.avgEnergyStart,
      distractions: s.distractions,
      distractionsPerHour: s.distractionsPerHour,
      integrityScore: s.integrityScore,
    };
  });

  const bucketDefs = [
    { id: "lt20", label: "< 20m", minMin: 0, maxMin: 20 },
    { id: "20_40", label: "20–40m", minMin: 20, maxMin: 40 },
    { id: "40_65", label: "40–65m", minMin: 40, maxMin: 65 },
    { id: "65_95", label: "65–95m", minMin: 65, maxMin: 95 },
    { id: "gt95", label: "95m+", minMin: 95, maxMin: Infinity },
  ];
  const durationBuckets = bucketDefs.map((b) => {
    const items = sessions.filter((s) => {
      const m = (s.durationMs || 0) / 60000;
      return m >= b.minMin && m < b.maxMin;
    });
    return { ...b, ...summarizeGroup(items) };
  });

  const candidateBuckets = durationBuckets.filter((b) => b.minMin >= 20 && b.sessions >= 2 && b.integrityScore !== null);
  let ultradianSweetBucket = null;
  for (const b of candidateBuckets) {
    if (!ultradianSweetBucket || b.integrityScore > ultradianSweetBucket.integrityScore) {
      ultradianSweetBucket = b;
    }
  }

  const energyMatrix = [
    { bucket: "low", label: "Low Energy (1–2)", match: (e) => e <= 2 },
    { bucket: "moderate", label: "Moderate (3)", match: (e) => e === 3 },
    { bucket: "high", label: "High Energy (4–5)", match: (e) => e >= 4 },
  ].map((ed) => {
    const items = sessions.filter((s) => typeof s.energyStart === "number" && ed.match(s.energyStart));
    return { bucket: ed.bucket, label: ed.label, ...summarizeGroup(items) };
  });

  const cognitiveLoadStats = ["light", "medium", "heavy"].map((load) => {
    const items = sessions.filter((s) => s.cognitiveLoad === load);
    return {
      load,
      label: load === "light" ? "Light / Passive" : load === "medium" ? "Medium / Active" : "Heavy Cognitive",
      ...summarizeGroup(items),
    };
  });

  const moodStats = Object.entries(MOOD_LABELS)
    .map(([mood, label]) => {
      const items = sessions.filter((s) => s.mood === mood);
      return { mood, label, ...summarizeGroup(items) };
    })
    .filter((m) => m.sessions > 0)
    .sort((a, b) => b.sessions - a.sessions);

  const distractionTags = Array.from(distractionTagCounts.entries())
    .map(([tag, count]) => ({
      tag,
      label: DISTRACTION_TAG_META[tag]?.label || tag,
      kind: DISTRACTION_TAG_META[tag]?.kind || "external",
      count,
      sharePercent: taggedDistractionCount > 0 ? round1((count / taggedDistractionCount) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Chronotype
  let chronotype = "Collecting Baseline";
  let chronotypeDetail = "Log sessions across different times of day to map your natural peak.";
  if (sessions.length >= 3 && totalAllMs > 0) {
    const morningMs = byHourMs.slice(5, 13).reduce((a, b) => a + b, 0);
    const afternoonMs = byHourMs.slice(13, 19).reduce((a, b) => a + b, 0);
    const eveningMs = [...byHourMs.slice(19, 24), ...byHourMs.slice(0, 5)].reduce((a, b) => a + b, 0);
    if (morningMs >= afternoonMs && morningMs >= eveningMs) {
      chronotype = "Late-Morning Peak";
      chronotypeDetail = `${Math.round((morningMs / totalAllMs) * 100)}% of your volume runs 5 AM – 1 PM.`;
    } else if (afternoonMs >= morningMs && afternoonMs >= eveningMs) {
      chronotype = "Midday / Afternoon Builder";
      chronotypeDetail = `${Math.round((afternoonMs / totalAllMs) * 100)}% of your volume runs 1 PM – 7 PM.`;
    } else {
      chronotype = "Evening Worker";
      chronotypeDetail = `${Math.round((eveningMs / totalAllMs) * 100)}% of your volume runs after 7 PM.`;
    }
  }

  // Last unfinished nextStep (for zero-friction resume on Focus screen!)
  let lastNextStep = null;
  for (const s of sessions) {
    if (s.nextStep && s.nextStep.trim()) {
      lastNextStep = {
        sessionId: s.id,
        taskName: s.taskName,
        category: s.category,
        targetMinutes: s.targetMinutes || 25,
        nextStep: s.nextStep.trim(),
        localDate: s.localDate,
      };
      break;
    }
  }

  // Honest executive takeaways (concise, high-signal, zero fluff)
  const takeaways = [];
  if (sessions.length === 0) {
    takeaways.push({
      type: "start",
      title: "Start with 5 quiet minutes",
      detail: "Tap Start 5m to break friction. Every saved block calibrates your real rhythm.",
    });
  } else {
    takeaways.push({
      type: "consistency",
      title: `You showed up ${showUpDays}/${spanDays} days (${showUpRate}%)`,
      detail:
        missedDays === 1
          ? "Only 1 missed day — per Lally et al. (2010), a single miss does not break habit formation."
          : `Floor streak (${floorMinutes}m+): ${floorStreak} day${floorStreak === 1 ? "" : "s"} · Median active day: ${medianDailyMinutes}m.`,
    });

    if (goalTooHigh) {
      takeaways.push({
        type: "goal",
        title: `Goal gap: ${dailyGoalMinutes}m set vs ${medianDailyMinutes}m median day`,
        detail: `Hitting an ambitious bar only ${Math.round((goalHitSpanDays / Math.max(1, showUpDays)) * 100)}% of days erodes expectancy (Steel, 2007). Lowering your daily target to ${suggestedDailyGoalMinutes}m builds unstoppable momentum.`,
      });
    }

    if (dangerWindowLabel) {
      takeaways.push({
        type: "danger",
        title: `Distraction cluster: ${dangerWindowLabel}`,
        detail: `${nightDist || totalDistractions}/${totalDistractions} slips concentrate late. Protect ${bestWindowStart !== null ? `${fmtHour(bestWindowStart)}–${fmtHour((bestWindowStart + 2) % 24)}` : "daytime"} for hard solo coding.`,
      });
    }

    if (selfCriticalNotesCount > 0 || lowDriveShowsCount > 0) {
      takeaways.push({
        type: "compassion",
        title: "Resilience signal detected",
        detail:
          lowDriveShowsCount > 0
            ? `You still showed up on ${lowDriveShowsCount} low-drive day${lowDriveShowsCount === 1 ? "" : "s"}. Starting while unmotivated is the exact skill that builds mastery.`
            : "Hard problems trigger self-doubt — separate 'I am stuck right now' from 'I am bad at this' (Wohl et al., 2010).",
      });
    }
  }

  // Weekly & monthly reports
  const currentMonth = today.slice(0, 7);
  if (!byWeek.has(weekStart)) byWeek.set(weekStart, []);
  if (!byMonth.has(currentMonth)) byMonth.set(currentMonth, []);

  const sortedWeekStarts = Array.from(byWeek.keys()).sort();
  const weeklyReports = sortedWeekStarts.map((ws) => {
    const we = addDays(ws, 6);
    const prevMins = Math.round((byWeek.get(addDays(ws, -7)) || []).reduce((a, x) => a + (x.durationMs || 0), 0) / 60000);
    const isoId = getIsoWeekId(ws);
    return buildPeriodReport(byWeek.get(ws) || [], {
      id: ws,
      label: ws === weekStart ? `This Week (${formatShortDate(ws)} – ${formatShortDate(we)})` : `${isoId} (${formatShortDate(ws)} – ${formatShortDate(we)})`,
      startDate: ws,
      endDate: we,
      goalMinutes: weeklyGoalMinutes,
      prevMinutes: prevMins,
      floorMinutes,
      extra: { isoWeek: isoId, isCurrent: ws === weekStart },
    });
  }).reverse();

  const sortedMonths = Array.from(byMonth.keys()).sort();
  const monthlyReports = sortedMonths.map((mStr) => {
    const [y, m] = mStr.split("-").map(Number);
    const prevDate = new Date(Date.UTC(y, m - 2, 1));
    const prevMonthStr = `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, "0")}`;
    const prevMins = Math.round((byMonth.get(prevMonthStr) || []).reduce((a, x) => a + (x.durationMs || 0), 0) / 60000);
    const dim = daysInMonth(mStr);
    return buildPeriodReport(byMonth.get(mStr) || [], {
      id: mStr,
      label: formatMonthLabel(mStr),
      startDate: `${mStr}-01`,
      endDate: `${mStr}-${String(dim).padStart(2, "0")}`,
      goalMinutes: Math.round((weeklyGoalMinutes / 7) * dim),
      prevMinutes: prevMins,
      floorMinutes,
      extra: { daysInMonth: dim, isCurrent: mStr === currentMonth },
    });
  }).reverse();

  const experiments = buildLabExperiments(sessions, bestWindowStart);

  return {
    today,
    summary: {
      todayMs,
      todayMinutes,
      todaySessions,
      dailyGoalMinutes,
      dailyProgressPercent: Math.min(100, Math.round((todayMinutes / dailyGoalMinutes) * 100)),
      floorMinutes,
      floorMetToday: todayMinutes >= floorMinutes,
      floorStreak,
      showUpDays,
      spanDays,
      showUpRate,
      missedDays,
      medianDailyMinutes,
      suggestedDailyGoalMinutes,
      goalTooHigh,
      weekMs,
      weekMinutes,
      weekSessions,
      weekDistractions,
      prevWeekMinutes: Math.round(prevWeekMs / 60000),
      weeklyGoalMinutes,
      weeklyProgressPercent: Math.min(100, Math.round((weekMinutes / weeklyGoalMinutes) * 100)),
      totalAllMs,
      totalSessions: sessions.length,
      currentStreak,
      bestStreak,
      avgSessionMinutes: allDurationsMin.length ? Math.round(avg(allDurationsMin)) : 0,
      last7Minutes,
      prev7Minutes,
      rolling7DeltaPercent,
      deepSharePercent: ratedCount > 0 ? Math.round((deepCount / ratedCount) * 100) : null,
      sweetSpotMinutes,
      totalDistractions,
      distractionsPerHour,
      meanTimeBetweenDistractionsMin,
      focusIntegrityScore,
      realBreaksTotal,
      soloSharePercent,
      avgEnergyStart: allEnergyStarts.length ? round1(avg(allEnergyStarts)) : null,
      avgEnergyEnd: allEnergyEnds.length ? round1(avg(allEnergyEnds)) : null,
      avgEnergyDelta: allEnergyDeltas.length ? round1(avg(allEnergyDeltas)) : null,
    },
    recommendation: {
      paceStatus,
      recommendedTotalTodayMinutes: Math.round(recommendedTotalTodayMinutes),
      recommendedRemainingTodayMinutes,
      recommendedBlockMinutes: blockSize,
      recommendedBlocksRemaining,
      remainingWeeklyMinutes,
      daysLeftInWeek,
      bestWindowStart,
      dangerWindowLabel,
      medianFirstHour,
      lastNextStep,
    },
    takeaways,
    daily14,
    heatmap30,
    categories,
    hourlyMs: byHourMs,
    taskStats,
    dataQuality: {
      phantomPauseCount,
      midnightRollovers,
      zombiePausedSessions,
      flatDefaultEnergyCount,
      fragmentedTaskAliases: fragmentedTaskAliases.slice(0, 6),
    },
    lab: {
      profile: {
        chronotype,
        chronotypeDetail,
        peakWindowLabel: bestWindowStart !== null ? `${fmtHour(bestWindowStart)} – ${fmtHour((bestWindowStart + 2) % 24)}` : "—",
        dangerWindowLabel: dangerWindowLabel || "None detected",
        medianFirstBlockLabel: medianFirstHour !== null ? fmtHour(medianFirstHour) : "—",
        ultradianSweetSpotLabel: ultradianSweetBucket ? ultradianSweetBucket.label : `~${sweetSpotMinutes}m`,
        attentionSpanMtbdMin: meanTimeBetweenDistractionsMin,
        focusIntegrityScore,
      },
      hourlyLab,
      durationBuckets,
      targetCalibration,
      practiceModeStats,
      energyMatrix,
      cognitiveLoadStats,
      moodStats,
      distractionBreakdown: {
        totalDistractions,
        taggedCount: taggedDistractionCount,
        internalCount: internalDistractions,
        externalCount: externalDistractions,
        tags: distractionTags,
        leakBuckets,
      },
      experiments,
      protocols: STUDY_PROTOCOLS,
      mentors: MENTORS_TO_STUDY,
      researchStudies: RESEARCH_STUDIES,
    },
    reports: {
      weekly: weeklyReports.slice(0, 12),
      monthly: monthlyReports.slice(0, 12),
    },
  };
}
