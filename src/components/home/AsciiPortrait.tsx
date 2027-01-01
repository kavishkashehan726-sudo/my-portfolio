"use client";

import { useInView } from "motion/react";
import { useEffect, useRef } from "react";
import { PORTRAIT_COLS, PORTRAIT_ROWS, portraitGlow, portraitInk } from "@/data/portrait";
import { attachScatter, BASELINE, CELL_H, CELL_W } from "./asciiScatter";

/** The line-by-line print in globals.css takes 1.8 s; the hover effect waits for it. */
const PRINT_MS = 1900;

function Rows({ rows, className }: { rows: string[]; className: string }) {
  return (
    <g className={className}>
      {rows.map((row, i) => {
        const text = row.trimStart();
        return (
          text && (
            <text key={i} x={(row.length - text.length) * CELL_W} y={i * CELL_H + BASELINE}>
              {text}
            </text>
          )
        );
      })}
    </g>
  );
}

/**
 * Portrait made of text, printed line by line the first time it scrolls into view.
 * Light pages need the dark parts dense and dark pages the bright parts, so each theme has its own set.
 * It is an SVG so the tiny characters scale with the box and ignore the browser's minimum font size.
 * Under the mouse the characters scatter, then gather again (asciiScatter.ts).
 */
export function AsciiPortrait({ label, className = "" }: { label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const printed = useInView(ref, { once: true, amount: 0.3 });
  const svg = useRef<SVGSVGElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!printed) return;
    let detach: (() => void) | undefined;
    const timer = setTimeout(() => {
      if (!ref.current || !svg.current || !canvas.current) return;
      detach = attachScatter({ box: ref.current, svg: svg.current, canvas: canvas.current, cols: PORTRAIT_COLS });
    }, PRINT_MS);
    return () => {
      clearTimeout(timer);
      detach?.();
    };
  }, [printed]);

  return (
    <div ref={ref} role="img" aria-label={label} data-nosnippet className={`relative select-none [clip-path:inset(-120px_-120px_0)] ${className}`}>
      <svg
        ref={svg}
        aria-hidden
        viewBox={`0 0 ${PORTRAIT_COLS * CELL_W} ${PORTRAIT_ROWS * CELL_H}`}
        className="ascii-portrait block h-auto w-full fill-ink"
        data-printed={printed}
      >
        <Rows rows={portraitInk} className="dark:hidden" />
        <Rows rows={portraitGlow} className="hidden dark:block" />
      </svg>
      <canvas ref={canvas} hidden aria-hidden className="pointer-events-none absolute max-w-none" />
    </div>
  );
}
