/* Magnifier for the text portrait: characters near the cursor grow and spread, the rest stay put. */

/** Character cell the portrait was drawn for: JetBrains Mono at 20px is 12px wide, on 17px lines. */
export const CELL_W = 12;
export const CELL_H = 17;
/** Text baseline inside a cell, and the middle of a capital letter above it. */
export const BASELINE = 15;
const CAP_MID = 7;

/** Extra size at the cursor: 1.5 means 2.5 times as big. */
const ZOOM = 1.5;
const EASE_MS = 70;

type Lens = { box: HTMLElement; svg: SVGSVGElement; canvas: HTMLCanvasElement; cols: number; getRows: () => string[] };

/** Starts listening on `box`; returns the cleanup. Mouse and pen only, so touch scrolling is left alone. */
export function attachLens({ box, svg, canvas, cols, getRows }: Lens) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const mouse = { x: 0, y: 0, over: false };
  const lens = { x: 0, y: 0, zoom: 0 };
  let frame = 0;
  let last = 0;

  const draw = (width: number) => {
    const unit = width / (cols * CELL_W);
    const radius = Math.min(100, Math.max(56, width * 0.15));
    const half = Math.ceil(radius + CELL_H * unit);
    const dpr = window.devicePixelRatio || 1;
    const size = Math.round(half * 2 * dpr);
    if (canvas.width !== size) {
      canvas.width = canvas.height = size;
      canvas.style.width = canvas.style.height = `${half * 2}px`;
    }
    canvas.style.transform = `translate(${lens.x - half}px, ${lens.y - half}px)`;

    const style = getComputedStyle(svg);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, half * 2, half * 2);
    // Cover the characters underneath, then draw them again in their new places
    ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
    ctx.beginPath();
    ctx.arc(half, half, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = style.fill;
    ctx.font = `500 20px ${style.fontFamily}`;

    const rows = getRows();
    const cw = CELL_W * unit;
    const ch = CELL_H * unit;
    const reach = radius + cw;
    const lastRow = Math.min(rows.length - 1, Math.ceil((lens.y + reach) / ch));
    for (let r = Math.max(0, Math.floor((lens.y - reach) / ch)); r <= lastRow; r++) {
      const row = rows[r];
      const lastCol = Math.min(row.length - 1, Math.ceil((lens.x + reach) / cw));
      const dy = (r * CELL_H + BASELINE - CAP_MID) * unit - lens.y;
      for (let c = Math.max(0, Math.floor((lens.x - reach) / cw)); c <= lastCol; c++) {
        if (row[c] === " ") continue;
        const dx = (c + 0.5) * cw - lens.x;
        const distance = Math.hypot(dx, dy);
        if (distance > reach) continue;
        // Both the push outwards and the growth fade to nothing at the rim, so there is no visible edge
        const t = Math.min(1, distance / radius);
        const push = 1 + lens.zoom * (1 - t) ** 2;
        const spread = 1 + lens.zoom * (1 - t) * (1 - 3 * t);
        const scale = Math.sqrt(push * spread) * unit * dpr;
        ctx.setTransform(scale, 0, 0, scale, (half + dx * push) * dpr, (half + dy * push) * dpr);
        ctx.fillText(row[c], -CELL_W / 2, CAP_MID);
      }
    }
  };

  const tick = (now: number) => {
    const rect = box.getBoundingClientRect();
    const x = mouse.x - rect.left;
    const y = mouse.y - rect.top;
    const zoom = mouse.over ? ZOOM : 0;
    const k = still.matches ? 1 : 1 - Math.exp(-Math.min(50, now - last) / EASE_MS);
    last = now;
    if (mouse.over) {
      lens.x += (x - lens.x) * k;
      lens.y += (y - lens.y) * k;
    }
    lens.zoom += (zoom - lens.zoom) * k;

    const moving = mouse.over && Math.hypot(x - lens.x, y - lens.y) > 0.1;
    const settled = !moving && Math.abs(zoom - lens.zoom) < 0.01;
    if (settled) lens.zoom = zoom;
    canvas.hidden = lens.zoom === 0;
    if (!canvas.hidden) draw(rect.width);
    frame = settled ? 0 : requestAnimationFrame(tick);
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
    if (canvas.hidden) {
      // Open at the cursor instead of sliding in from where it was last seen
      const rect = box.getBoundingClientRect();
      lens.x = mouse.x - rect.left;
      lens.y = mouse.y - rect.top;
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
    canvas.hidden = true;
    box.removeEventListener("pointermove", move);
    box.removeEventListener("pointerleave", leave);
    window.removeEventListener("scroll", scroll);
  };
}
