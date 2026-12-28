const COLS = 4;
const ROWS = 6;

// Compact 4x6 sprite grid extracted from Violet Mage spritesheet
export const MAGE_ANIMATIONS = {
  idle: { frames: [0, 0, 0, 1, 2, 3, 1, 0], stepMs: 240 },
  running: { frames: [4, 5, 6, 7], stepMs: 130 },
  waving: { frames: [8, 9, 10, 9, 10, 11], stepMs: 165 },
  jumping: { frames: [12, 13, 14, 15, 14, 13], stepMs: 120 },
  failed: { frames: [16, 17, 18, 19, 19, 17], stepMs: 220 },
  waiting: { frames: [20, 21, 20, 23], stepMs: 260 },
  review: { frames: [20, 21, 22, 21, 23], stepMs: 240 },
};

export function createVioletMageController() {
  let baseMood = "idle";
  let overrideMood = null;
  let overrideUntil = 0;
  let frameCursor = 0;
  let lastStepAt = 0;
  let timerId = null;

  function activeAnimKey(now = Date.now()) {
    if (overrideMood && now < overrideUntil && MAGE_ANIMATIONS[overrideMood]) {
      return overrideMood;
    }
    if (overrideMood && now >= overrideUntil) {
      overrideMood = null;
      overrideUntil = 0;
    }
    return MAGE_ANIMATIONS[baseMood] ? baseMood : "idle";
  }

  function paintSlots() {
    const now = Date.now();
    const key = activeAnimKey(now);
    const anim = MAGE_ANIMATIONS[key] || MAGE_ANIMATIONS.idle;
    if (now - lastStepAt >= anim.stepMs) {
      lastStepAt = now;
      frameCursor = (frameCursor + 1) % anim.frames.length;
    }
    const frameIdx = anim.frames[frameCursor % anim.frames.length];
    const col = frameIdx % COLS;
    const row = Math.floor(frameIdx / COLS);
    const posX = (col / (COLS - 1)) * 100;
    const posY = (row / (ROWS - 1)) * 100;

    document.querySelectorAll("[data-violet-mage-sprite]").forEach((el) => {
      el.style.backgroundPosition = `${posX}% ${posY}%`;
      el.dataset.anim = key;
    });
  }

  function start() {
    if (timerId) return;
    paintSlots();
    timerId = setInterval(paintSlots, 90);
  }

  function setBaseMood(mood) {
    const next = MAGE_ANIMATIONS[mood] ? mood : "idle";
    if (next !== baseMood) {
      baseMood = next;
      if (!overrideMood) {
        frameCursor = 0;
        lastStepAt = 0;
      }
      paintSlots();
    }
  }

  function triggerMood(mood, durationMs = 2200) {
    if (!MAGE_ANIMATIONS[mood]) return;
    overrideMood = mood;
    overrideUntil = Date.now() + durationMs;
    frameCursor = 0;
    lastStepAt = 0;
    paintSlots();
  }

  function refreshDom() {
    paintSlots();
  }

  return { start, setBaseMood, triggerMood, refreshDom };
}

export function renderSpriteMarkup(sizeClass = "mage-sprite-md", label = "Violet Mage companion") {
  return `<div class="mage-sprite ${sizeClass}" data-violet-mage-sprite role="img" aria-label="${label}"></div>`;
}
