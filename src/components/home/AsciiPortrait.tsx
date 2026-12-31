"use client";

import { useInView } from "motion/react";
import { useRef } from "react";
import { PORTRAIT_COLS, PORTRAIT_ROWS, portraitGlow, portraitInk } from "@/data/portrait";

/* Character cell the portrait was drawn for: JetBrains Mono at 20px is 12px wide, on 17px lines. */
const CELL_W = 12;
const CELL_H = 17;

function Rows({ rows, className }: { rows: string[]; className: string }) {
  return (
    <g className={className}>
      {rows.map((row, i) => {
        const text = row.trimStart();
        return (
          text && (
            <text key={i} x={(row.length - text.length) * CELL_W} y={i * CELL_H + 15}>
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
 */
export function AsciiPortrait({ label, className = "" }: { label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const printed = useInView(ref, { once: true, amount: 0.3 });

  return (
    <div ref={ref} role="img" aria-label={label} data-nosnippet className={`pointer-events-none select-none ${className}`}>
      <svg
        aria-hidden
        viewBox={`0 0 ${PORTRAIT_COLS * CELL_W} ${PORTRAIT_ROWS * CELL_H}`}
        className="ascii-portrait block h-auto w-full fill-ink"
        data-printed={printed}
      >
        <Rows rows={portraitInk} className="dark:hidden" />
        <Rows rows={portraitGlow} className="hidden dark:block" />
      </svg>
    </div>
  );
}
