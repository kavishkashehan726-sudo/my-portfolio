"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode, type RefObject } from "react";

type IntroState = {
  done: boolean;
  finish: () => void;
  /** Asks the preloader to stay up until `until` settles (within its own time limit). */
  hold: (until: Promise<unknown>) => void;
  holds: RefObject<Promise<unknown>[]>;
};

const IntroContext = createContext<IntroState>({ done: true, finish: () => {}, hold: () => {}, holds: { current: [] } });

/** Tracks whether the preloader has handed off to the page, so the hero can time its reveal. */
export function IntroProvider({ children }: { children: ReactNode }) {
  const [done, setDone] = useState(false);
  const holds = useRef<Promise<unknown>[]>([]);
  const hold = useCallback((until: Promise<unknown>) => {
    holds.current.push(until);
  }, []);
  return <IntroContext.Provider value={{ done, finish: () => setDone(true), hold, holds }}>{children}</IntroContext.Provider>;
}

export const useIntro = () => useContext(IntroContext);
