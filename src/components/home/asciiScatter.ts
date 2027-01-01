/* Hover effect for the text portrait: characters under the cursor fly off and gather again once it has gone. */

/** Character cell the portrait was drawn for: JetBrains Mono at 20px is 12px wide, on 17px lines. */
export const CELL_W = 12;
export const CELL_H = 17;
/** Text baseline inside a cell, and the middle of a capital letter above it. */
export const BASELINE = 15;
const CAP_MID = 7;

/** Room around the portrait for characters that fly past its edge, in px. */
const PAD = 100;
/** Springs: flying off is quick, gathering is slower so it can be seen. */
const AWAY = { stiffness: 130, damping: 17 };
const HOME = { stiffness: 42, damping: 10.5 };

/** Holds an empty cell open; the browser collapses ordinary spaces in SVG text */
const BLANK = "\u00a0";

type Row = { node: Text; text: string; start: number };
type Grain = {
  row: number;
  col: number;
  char: string;
  /** Offset from home and its speed, px */
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  /** Fixed per character, so each one flies its own way: 0–1 */
  a: number;
  b: number;
};
type Scatter = { box: HTMLElement; svg: SVGSVGElement; canvas: HTMLCanvasElement; cols: number };

/** Same number every time for the same character, so nothing jitters */
const noise = (n: number) => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * Starts listening on `box`; returns the cleanup. Mouse and pen only, so touch scrolling is left alone.
 * A character in flight is blanked in the SVG and drawn on the canvas; when it lands the SVG gets it back.
 */
export function attachScatter({ box, svg, canvas, cols }: Scatter) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const mouse = { x: 0, y: 0, over: false };
  const hole = { x: 0, y: 0 };
  const grains = new Map<number, Grain>();
  let group: SVGGElement | undefined;
  let rows: Row[] = [];
  let frame = 0;
  let last = 0;

  const reset = () => {
    grains.clear();
    for (const row of rows) if (row && row.node.data !== row.text) row.node.data = row.text;
  };

  /** Each theme has its own set of characters; read the one on show */
  const readRows = () => {
    const shown = [...svg.querySelectorAll("g")].find((g) => getComputedStyle(g).display !== "none");
    if (shown === group) return;
    reset();
    group = shown;
    rows = [];
    for (const el of shown?.children ?? []) {
      const node = el.firstChild as Text;
      rows[(Number(el.getAttribute("y")) - BASELINE) / CELL_H] = {
        node,
        text: node.data,
        start: Number(el.getAttribute("x")) / CELL_W,
      };
    }
  };

  const tick = (now: number) => {
    readRows();
    const rect = box.getBoundingClientRect();
    const unit = rect.width / (cols * CELL_W);
    const cw = CELL_W * unit;
    const ch = CELL_H * unit;
    const radius = Math.min(72, Math.max(40, rect.width * 0.11));
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;

    const k = 1 - Math.exp(-dt / 0.04);
    const mx = mouse.x - rect.left;
    const my = mouse.y - rect.top;
    hole.x += (mx - hole.x) * k;
    hole.y += (my - hole.y) * k;
    let moving = mouse.over && Math.hypot(mx - hole.x, my - hole.y) > 0.2;

    const changed = new Set<number>();
    const reach = (g: { a: number }) => radius * (0.82 + 0.3 * g.a);
    const homeX = (col: number) => (col + 0.5) * cw;
    const homeY = (row: number) => (row * CELL_H + BASELINE - CAP_MID) * unit;

    if (mouse.over) {
      const far = radius * 1.12;
      for (let r = Math.max(0, Math.floor((hole.y - far) / ch)); r <= Math.ceil((hole.y + far) / ch); r++) {
        const row = rows[r];
        if (!row) continue;
        const to = Math.min(row.start + row.text.length - 1, Math.ceil((hole.x + far) / cw));
        for (let c = Math.max(row.start, Math.floor((hole.x - far) / cw)); c <= to; c++) {
          const key = r * cols + c;
          const char = row.text[c - row.start];
          if (char === " " || char === BLANK || grains.has(key)) continue;
          const a = noise(key + 1);
          if (Math.hypot(homeX(c) - hole.x, homeY(r) - hole.y) > reach({ a })) continue;
          grains.set(key, { row: r, col: c, char, x: 0, y: 0, vx: 0, vy: 0, alpha: 1, a, b: noise(key + 7919) });
          changed.add(r);
        }
      }
    }

    for (const [key, g] of grains) {
      const dx = homeX(g.col) - hole.x;
      const dy = homeY(g.row) - hole.y;
      const away = mouse.over && Math.hypot(dx, dy) < reach(g);
      let tx = 0;
      let ty = 0;
      let fade = 1;
      if (away) {
        // Outwards from the cursor, each at its own angle and distance; most fade on the way, some stay as dust
        const angle = Math.atan2(dy, dx) + (g.b - 0.5) * 1.5;
        const distance = radius * (1.05 + 0.75 * g.a * g.b);
        tx = hole.x + Math.cos(angle) * distance - homeX(g.col);
        ty = hole.y + Math.sin(angle) * distance - homeY(g.row);
        fade = g.b < 0.7 ? 0 : g.b - 0.25;
      }
      if (still.matches) {
        // No flying: the characters are just gone while the cursor is there
        g.x = g.y = g.vx = g.vy = 0;
        g.alpha = away ? 0 : 1;
      } else {
        const spring = away ? AWAY : HOME;
        const stiffness = spring.stiffness * (0.7 + 0.6 * g.a);
        g.vx += ((tx - g.x) * stiffness - g.vx * spring.damping) * dt;
        g.vy += ((ty - g.y) * stiffness - g.vy * spring.damping) * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.alpha += (fade - g.alpha) * (1 - Math.exp(-dt / (away ? 0.12 : 0.2)));
      }
      const resting = Math.hypot(tx - g.x, ty - g.y) < 0.25 && Math.hypot(g.vx, g.vy) < 3 && Math.abs(fade - g.alpha) < 0.03;
      if (!resting) moving = true;
      else if (!away) {
        grains.delete(key);
        changed.add(g.row);
      }
    }

    // Blank the characters in flight, give back the ones that landed
    for (const r of changed) {
      const { node, text, start } = rows[r];
      let data = "";
      for (let i = 0; i < text.length; i++) data += grains.has(r * cols + start + i) ? BLANK : text[i];
      node.data = data;
    }

    canvas.hidden = grains.size === 0;
    if (!canvas.hidden) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      // Never past the sides of the window, or the page would get wider
      const pad = Math.max(0, Math.min(PAD, Math.floor(rect.left), Math.floor(document.documentElement.clientWidth - rect.right)));
      const width = Math.round((rect.width + pad * 2) * dpr);
      const height = Math.round((rect.height + PAD * 2) * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        canvas.style.width = `${width / dpr}px`;
        canvas.style.height = `${height / dpr}px`;
        canvas.style.left = `${-pad}px`;
        canvas.style.top = `${-PAD}px`;
      }
      const style = getComputedStyle(svg);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = style.fill;
      ctx.font = `500 20px ${style.fontFamily}`;
      const scale = unit * dpr;
      for (const g of grains.values()) {
        if (g.alpha < 0.02) continue;
        // Tumbles with distance, upright again at home
        const turn = (g.b - 0.5) * 0.09 * Math.hypot(g.x, g.y);
        const cos = Math.cos(turn) * scale;
        const sin = Math.sin(turn) * scale;
        ctx.globalAlpha = Math.min(1, g.alpha);
        ctx.setTransform(cos, sin, -sin, cos, (pad + homeX(g.col) + g.x) * dpr, (PAD + homeY(g.row) + g.y) * dpr);
        ctx.fillText(g.char, -CELL_W / 2, CAP_MID);
      }
      ctx.globalAlpha = 1;
    }
    frame = moving ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const move = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    if (!mouse.over) {
      // Open at the cursor instead of sliding in from where it was last seen
      const rect = box.getBoundingClientRect();
      hole.x = mouse.x - rect.left;
      hole.y = mouse.y - rect.top;
    }
    mouse.over = true;
    wake();
  };
  const leave = () => {
    mouse.over = false;
    wake();
  };
  const scroll = () => mouse.over && wake();

  box.addEventListener("pointermove", move);
  box.addEventListener("pointerleave", leave);
  window.addEventListener("scroll", scroll, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    reset();
    canvas.hidden = true;
    box.removeEventListener("pointermove", move);
    box.removeEventListener("pointerleave", leave);
    window.removeEventListener("scroll", scroll);
  };
}
