"use client";

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useLenis } from "lenis/react";
import { LuList, LuSquareTerminal, LuX } from "react-icons/lu";
import { useIntro } from "@/components/providers/IntroProvider";
import { FaqSection } from "./FaqSection";
import { FaqTerminal } from "./FaqTerminal";

type View = "normal" | "terminal";
const STORAGE_KEY = "faq-view";

function readSaved(): View | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "normal" || v === "terminal" ? v : null;
  } catch {
    return null;
  }
}

/** FAQ page body: the classic list or the terminal. Asks once on the first visit, then remembers. */
export function FaqViews() {
  const [view, setView] = useState<View>("normal");
  const [asking, setAsking] = useState(false);
  const [picked, setPicked] = useState(false);
  const { done: introDone } = useIntro();

  useEffect(() => {
    const saved = readSaved();
    if (saved) setView(saved);
    else setAsking(true);
  }, []);

  const choose = (v: View, remember = true) => {
    setView(v);
    setAsking(false);
    setPicked(true);
    if (remember) {
      try {
        localStorage.setItem(STORAGE_KEY, v);
      } catch {
        /* private mode: the choice just isn't remembered */
      }
    }
  };

  return (
    <>
      <div className="mb-10 flex flex-wrap items-center gap-3" data-bug-skip>
        <span className="eyebrow !text-ink-2">View</span>
        <div role="group" aria-label="FAQ view" className="inline-flex rounded-full border border-line bg-bg-2 p-1">
          <ViewButton active={view === "normal"} onClick={() => choose("normal")} icon={<LuList size={15} />}>
            Normal
          </ViewButton>
          <ViewButton active={view === "terminal"} onClick={() => choose("terminal")} icon={<LuSquareTerminal size={15} />}>
            Terminal
          </ViewButton>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={view}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          {view === "terminal" ? <FaqTerminal autoFocus={picked} /> : <FaqSection />}
        </motion.div>
      </AnimatePresence>

      <ViewPicker open={asking && introDone} onChoose={choose} />
    </>
  );
}

function ViewButton({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
        active ? "bg-accent text-white" : "text-ink-2 hover:text-ink"
      }`}
    >
      <span aria-hidden>{icon}</span>
      {children}
    </button>
  );
}

function ViewPicker({ open, onChoose }: { open: boolean; onChoose: (v: View, remember?: boolean) => void }) {
  const lenis = useLenis();
  const firstRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const chooseRef = useRef(onChoose);
  useEffect(() => {
    chooseRef.current = onChoose;
  });

  useEffect(() => {
    if (!open) return;
    lenis?.stop();
    const t = window.setTimeout(() => firstRef.current?.focus({ preventScroll: true }), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") chooseRef.current("normal", false);
      // Keep Tab inside the dialog.
      if (e.key === "Tab" && dialogRef.current) {
        const items = dialogRef.current.querySelectorAll<HTMLElement>("button");
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      lenis?.start();
    };
  }, [open, lenis]);

  // Portal to <body>: the page wrapper is transformed during transitions, which would trap `position: fixed`.
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          data-bug-skip
          className="fixed inset-0 z-[60] grid place-items-center bg-[#07060f]/60 p-5 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          onClick={() => onChoose("normal", false)}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="faq-view-title"
            aria-describedby="faq-view-desc"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-2xl rounded-3xl border border-line bg-bg-2 p-6 text-ink shadow-[0_40px_120px_-40px_rgb(7_6_15/0.7)] sm:p-9"
          >
            <button
              type="button"
              onClick={() => onChoose("normal", false)}
              aria-label="Close and use the normal view"
              className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-ink-2 transition-colors hover:text-accent"
            >
              <LuX size={18} />
            </button>
            <p className="eyebrow">FAQs</p>
            <h2 id="faq-view-title" className="mt-3 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              How would you like to browse?
            </h2>
            <p id="faq-view-desc" className="mt-2 text-ink-2">
              Pick one. You can switch any time from the top of the list.
            </p>

            <div className="mt-7 grid gap-4 sm:grid-cols-2">
              <PickCard
                ref={firstRef}
                onClick={() => onChoose("normal")}
                icon={<LuList size={22} />}
                title="Normal view"
                body="The classic list. Click a question to open its answer."
              />
              <PickCard
                onClick={() => onChoose("terminal")}
                icon={<LuSquareTerminal size={22} />}
                title="Terminal view"
                body="Ask me from a command line. Pick a number and watch the answer type out."
                mono
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function PickCard({
  ref,
  onClick,
  icon,
  title,
  body,
  mono = false,
}: {
  ref?: Ref<HTMLButtonElement>;
  onClick: () => void;
  icon: ReactNode;
  title: string;
  body: string;
  mono?: boolean;
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      className={`group flex flex-col items-start gap-3 rounded-2xl border p-5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-accent ${
        mono ? "border-white/10 bg-[#0d0a1e] text-[#e9e6ff]" : "border-line bg-surface text-ink"
      }`}
    >
      <span className={`grid h-11 w-11 place-items-center rounded-xl ${mono ? "bg-white/[0.06] text-accent" : "bg-bg-2 text-accent"}`} aria-hidden>
        {icon}
      </span>
      <span className={`text-lg font-semibold ${mono ? "font-mono" : "font-display"}`}>{title}</span>
      <span className={`text-sm leading-relaxed ${mono ? "font-mono text-[#9a94bd]" : "text-ink-2"}`}>{body}</span>
      {mono && (
        <span aria-hidden className="font-mono text-xs text-accent">
          visitor@shehan:~$ <span className="inline-block h-3 w-1.5 translate-y-0.5 animate-pulse bg-accent" />
        </span>
      )}
    </button>
  );
}
