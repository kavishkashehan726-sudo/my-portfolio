"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useReducedMotion } from "motion/react";
import { LuRotateCcw } from "react-icons/lu";
import { faqs } from "@/data/faqs";
import { terminal } from "@/data/terminal";

type Line =
  | { kind: "text"; text: string; tone?: "accent" | "muted" }
  | { kind: "cmd"; text: string }
  | { kind: "option"; text: string; key: string; group: number };

type Stage = "menu" | "faq" | "again" | "ended";

const PROMPT = `${terminal.user}@${terminal.host}:~$`;
const TICK_MS = 16;
const CHARS_PER_TICK = 2;

const text = (t: string, tone?: "accent" | "muted"): Line => ({ kind: "text", text: t, tone });
const cmd = (t: string): Line => ({ kind: "cmd", text: t });
const option = (key: string, label: string, group: number): Line => ({ kind: "option", key, text: `${key}  ${label}`, group });

const menuLines = (group: number) => terminal.menu.map((m, i) => option(String(i + 1), m.label, group));
const faqLines = (group: number) => [
  text(terminal.otherIntro, "muted"),
  ...faqs.map((f, i) => option(String(i + 1), f.q, group)),
  option("0", "Back to the main menu", group),
];
const startLines = (): Line[] => [text(terminal.greeting[0], "accent"), text(terminal.greeting[1]), ...menuLines(0)];

/** The group number of the newest set of options. Only that set is clickable. */
function latestGroup(lines: Line[]) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (l.kind === "option") return l.group;
  }
  return -1;
}

export function FaqTerminal({ autoFocus = false }: { autoFocus?: boolean }) {
  const reduce = useReducedMotion();
  const [lines, setLines] = useState<Line[]>(startLines);
  const [stage, setStage] = useState<Stage>("menu");
  /** Lines fully typed so far, and characters typed of the next one. */
  const [done, setDone] = useState(0);
  const [chars, setChars] = useState(0);
  const [value, setValue] = useState("");
  /** Where "y" (another question) leads: back to the FAQ list if the visitor came from it. */
  const [returnTo, setReturnTo] = useState<"menu" | "faq">("menu");

  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const engaged = useRef(autoFocus);

  const busy = done < lines.length;
  const group = latestGroup(lines);

  // Typing animation: reveal the next line a few characters at a time. Echoed commands appear at once.
  useEffect(() => {
    if (!busy) return;
    const line = lines[done];
    if (reduce || line.kind === "cmd") {
      setDone(reduce ? lines.length : done + 1);
      setChars(0);
      return;
    }
    const t = window.setTimeout(() => {
      if (chars + CHARS_PER_TICK >= line.text.length) {
        setDone(done + 1);
        setChars(0);
      } else {
        setChars(chars + CHARS_PER_TICK);
      }
    }, chars === 0 ? 140 : TICK_MS);
    return () => window.clearTimeout(t);
  }, [busy, lines, done, chars, reduce]);

  // Keep the newest line in view.
  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [done, chars]);

  // Put the cursor back in the prompt once typing finishes, but only after the visitor has used the terminal
  // (so phones don't open the keyboard on page load).
  useEffect(() => {
    if (!busy && stage !== "ended" && engaged.current) inputRef.current?.focus({ preventScroll: true });
  }, [busy, stage]);

  const push = (...add: Line[]) => setLines((prev) => [...prev, ...add]);

  const showMenu = () => {
    push(text("Main menu:", "muted"), ...menuLines(group + 1));
    setStage("menu");
  };
  const showFaqs = () => {
    push(...faqLines(group + 1));
    setStage("faq");
  };
  const askAgain = (from: "menu" | "faq") => {
    setReturnTo(from);
    push(text(terminal.again, "muted"), option("y", "Yes", group + 1), option("n", "No, exit", group + 1));
    setStage("again");
  };
  const end = () => {
    push(text(terminal.goodbye[0], "accent"), text(terminal.goodbye[1], "muted"));
    setStage("ended");
  };

  const run = (raw: string) => {
    engaged.current = true;
    const input = raw.trim();
    const v = input.toLowerCase();
    push(cmd(input));
    if (!v) return;

    if (v === "exit" || v === "quit") return end();
    if (v === "menu" || v === "help") return showMenu();
    if (v === "clear") {
      setLines([text("Main menu:", "muted"), ...menuLines(group + 1)]);
      setDone(0);
      setChars(0);
      setStage("menu");
      return;
    }

    const n = Number(v);
    if (stage === "menu") {
      if (n === terminal.menu.length) return showFaqs();
      const item = Number.isInteger(n) ? terminal.menu[n - 1] : undefined;
      if (item) {
        push(...item.answer.map((a) => text(a)));
        return askAgain("menu");
      }
    } else if (stage === "faq") {
      if (v === "0") return showMenu();
      const f = Number.isInteger(n) ? faqs[n - 1] : undefined;
      if (f) {
        push(text(f.q, "accent"), text(f.a));
        return askAgain("faq");
      }
    } else if (stage === "again") {
      if (v === "y" || v === "yes") return returnTo === "faq" ? showFaqs() : showMenu();
      if (v === "n" || v === "no") return end();
      return push(text('Please type "y" or "n".', "muted"));
    }
    push(text(terminal.notFound(input), "muted"));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    run(value);
    setValue("");
  };

  const restart = () => {
    engaged.current = true;
    setLines(startLines());
    setDone(0);
    setChars(0);
    setStage("menu");
    setReturnTo("menu");
  };

  return (
    <div className="max-w-4xl overflow-hidden rounded-2xl border border-line bg-[#0d0a1e] font-mono text-[0.92rem] text-[#e9e6ff] shadow-[0_30px_80px_-30px_rgb(23_19_46/0.55)] sm:text-[0.95rem]">
      {/* Window bar */}
      <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.04] px-4 py-3">
        <span aria-hidden className="h-3 w-3 rounded-full bg-[#ff5f57]" />
        <span aria-hidden className="h-3 w-3 rounded-full bg-[#febc2e]" />
        <span aria-hidden className="h-3 w-3 rounded-full bg-[#28c840]" />
        <p className="ml-3 truncate text-xs text-[#9a94bd]">
          {terminal.user}@{terminal.host}: ~
        </p>
      </div>

      <div
        ref={bodyRef}
        data-lenis-prevent
        onClick={() => {
          engaged.current = true;
          if (!busy) inputRef.current?.focus({ preventScroll: true });
        }}
        className="h-[min(62vh,560px)] overflow-y-auto px-4 py-5 [color-scheme:dark] sm:px-6"
      >
        <div role="log" aria-live="polite" className="space-y-1.5">
          {lines.slice(0, done + 1).map((line, i) => {
            const typing = i === done;
            const shown = typing ? line.text.slice(0, chars) : line.text;
            if (typing && line.kind !== "cmd" && chars === 0) return null;

            if (line.kind === "cmd") {
              return (
                <p key={i} className="break-words pt-2">
                  <span className="text-accent">{PROMPT}</span> {line.text}
                </p>
              );
            }

            if (line.kind === "option") {
              const current = line.group === group && stage !== "ended";
              const active = current && !typing && !busy;
              const [key, ...rest] = shown.split("  ");
              return (
                <p key={i} aria-hidden={typing || undefined} className="pl-2">
                  {active ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        run(line.key);
                      }}
                      className="group text-left"
                    >
                      <span className="text-accent">[{key}]</span>{" "}
                      <span className="underline-offset-4 group-hover:underline">{rest.join("  ")}</span>
                    </button>
                  ) : (
                    <span className={current ? "" : "text-[#9a94bd]"}>
                      <span className={current ? "text-accent" : ""}>[{key}]</span> {rest.join("  ")}
                    </span>
                  )}
                  {typing && <Caret />}
                </p>
              );
            }

            return (
              <p
                key={i}
                aria-hidden={typing || undefined}
                className={`break-words leading-relaxed ${
                  line.tone === "accent" ? "text-accent" : line.tone === "muted" ? "text-[#9a94bd]" : ""
                }`}
              >
                {shown}
                {typing && <Caret />}
              </p>
            );
          })}
        </div>

        {!busy && stage !== "ended" && (
          <form onSubmit={onSubmit} className="flex items-center gap-2 pt-3">
            <label htmlFor="faq-terminal-input" className="shrink-0 text-accent">
              {PROMPT}
              <span className="sr-only"> Type a number and press Enter</span>
            </label>
            <input
              id="faq-terminal-input"
              ref={inputRef}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="send"
              className="min-w-0 flex-1 bg-transparent text-[#e9e6ff] caret-accent outline-none focus-visible:outline-none"
            />
          </form>
        )}

        {!busy && stage === "ended" && (
          <button
            type="button"
            onClick={restart}
            className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs text-[#e9e6ff] transition-colors hover:border-accent hover:text-accent"
          >
            <LuRotateCcw size={14} aria-hidden /> Start a new session
          </button>
        )}
      </div>
    </div>
  );
}

function Caret() {
  return <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-[0.55em] translate-y-[0.15em] animate-pulse bg-accent" />;
}
