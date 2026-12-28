const SVG_NS = "http://www.w3.org/2000/svg";

export const DIGIT_SEGMENTS = {
  "0": new Set(["a", "b", "c", "d", "e", "f"]),
  "1": new Set(["b", "c"]),
  "2": new Set(["a", "b", "g", "e", "d"]),
  "3": new Set(["a", "b", "g", "c", "d"]),
  "4": new Set(["f", "g", "b", "c"]),
  "5": new Set(["a", "f", "g", "c", "d"]),
  "6": new Set(["a", "f", "e", "d", "c", "g"]),
  "7": new Set(["a", "b", "c"]),
  "8": new Set(["a", "b", "c", "d", "e", "f", "g"]),
  "9": new Set(["a", "b", "c", "d", "f", "g"]),
};

const SEGMENT_POLYGONS = [
  ["a", "5,2 47,2 38,11 14,11"],
  ["b", "41,14 50,5 50,44 47.5,46.5 41,41"],
  ["c", "41,55 47.5,49.5 50,52 50,91 41,82"],
  ["d", "14,85 38,85 47,94 5,94"],
  ["e", "2,52 4.5,49.5 11,55 11,82 2,91"],
  ["f", "2,5 11,14 11,41 4.5,46.5 2,44"],
  ["g", "12,43 40,43 45,48 40,53 12,53 7,48"],
];

function createSvgElement(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs)) {
    el.setAttribute(key, String(val));
  }
  return el;
}

function buildDigitSlot() {
  const svg = createSvgElement("svg", {
    class: "seg-digit",
    viewBox: "0 0 68 96",
    "aria-hidden": "true",
  });
  const group = createSvgElement("g", { transform: "translate(14, 0) skewX(-8)" });
  const parts = new Map();
  for (const [seg, points] of SEGMENT_POLYGONS) {
    const poly = createSvgElement("polygon", { points, class: "seg-part" });
    group.appendChild(poly);
    parts.set(seg, poly);
  }
  svg.appendChild(group);

  let currentChar = "";
  return {
    el: svg,
    setChar(ch) {
      if (ch === currentChar) return;
      currentChar = ch;
      const active = DIGIT_SEGMENTS[ch];
      for (const [seg, poly] of parts.entries()) {
        poly.classList.toggle("is-on", Boolean(active && active.has(seg)));
      }
    },
  };
}

function buildColonSlot() {
  const svg = createSvgElement("svg", {
    class: "seg-colon",
    viewBox: "0 0 26 96",
    "aria-hidden": "true",
  });
  const group = createSvgElement("g", { transform: "translate(14, 0) skewX(-8)" });
  group.appendChild(createSvgElement("rect", { x: 1, y: 25, width: 10, height: 10, rx: 1.2, fill: "currentColor" }));
  group.appendChild(createSvgElement("rect", { x: 1, y: 61, width: 10, height: 10, rx: 1.2, fill: "currentColor" }));
  svg.appendChild(group);
  return { el: svg, setChar() {} };
}

function buildDotSlot() {
  const svg = createSvgElement("svg", {
    class: "seg-dot",
    viewBox: "0 0 18 96",
    "aria-hidden": "true",
  });
  const group = createSvgElement("g", { transform: "translate(14, 0) skewX(-8)" });
  group.appendChild(createSvgElement("rect", { x: -2, y: 84, width: 10, height: 10, rx: 1.2, fill: "currentColor" }));
  svg.appendChild(group);
  return { el: svg, setChar() {} };
}

/**
 * Mounts an SVG 7-segment display inside rootEl and caches slot DOM nodes
 * so 60fps updates only toggle changed digit segments without DOM churn.
 */
export function createSevenSegDisplay(rootEl) {
  rootEl.innerHTML = "";

  const mainGroup = document.createElement("span");
  mainGroup.className = "seg-main";

  const csGroup = document.createElement("span");
  csGroup.className = "seg-cs";

  const dotSlot = buildDotSlot();
  const csDigit1 = buildDigitSlot();
  const csDigit2 = buildDigitSlot();
  csGroup.append(dotSlot.el, csDigit1.el, csDigit2.el);

  rootEl.append(mainGroup, csGroup);

  let mainPattern = "";
  let mainSlots = [];
  let prevLabel = "";
  let prevShowCs = null;

  function ensureMainLayout(pattern) {
    if (pattern === mainPattern) return;
    mainPattern = pattern;
    mainGroup.innerHTML = "";
    mainSlots = [];
    for (const ch of pattern) {
      const slot = ch === ":" ? buildColonSlot() : buildDigitSlot();
      mainGroup.appendChild(slot.el);
      mainSlots.push(slot);
    }
  }

  return {
    update(mainStr, csStr, showCs) {
      const pattern = mainStr.replace(/\d/g, "d");
      ensureMainLayout(pattern);

      for (let i = 0; i < mainStr.length; i++) {
        mainSlots[i].setChar(mainStr[i]);
      }

      if (showCs !== prevShowCs) {
        prevShowCs = showCs;
        csGroup.classList.toggle("hidden", !showCs);
      }

      if (showCs) {
        const cleanCs = (csStr || ".00").replace(".", "").padStart(2, "0");
        csDigit1.setChar(cleanCs[0] || "0");
        csDigit2.setChar(cleanCs[1] || "0");
      }

      const fullLabel = showCs ? `${mainStr}${csStr}` : mainStr;
      if (fullLabel !== prevLabel) {
        prevLabel = fullLabel;
        rootEl.setAttribute("aria-label", fullLabel);
      }
    },
  };
}
