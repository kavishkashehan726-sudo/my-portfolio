"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { profile } from "@/data/profile";
import { asset } from "@/lib/asset";
import type { AvatarControls } from "./AvatarScene";

const AvatarScene = dynamic(() => import("./AvatarScene"), { ssr: false });

const TAP_PX = 8;
const TAP_SMILE_MS = 2200;
const KEY_TURN = 0.35;

/** Any failure in the 3D view (no WebGL, model missing, lost context) leaves the illustration in place. */
class Quiet extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function hasWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

/**
 * The hero portrait: a 3D avatar that turns when dragged and smiles on hover or tap.
 * The illustration sizes the box, shows while the model loads and stays if it can't.
 */
export function HeroPortrait({ start }: { start: boolean }) {
  const [status, setStatus] = useState<"image" | "loading" | "ready">("image");
  const controls = useRef<AvatarControls>({ yaw: 0, pitch: 0, dragging: false, smiling: false, wake: () => {} });
  const drag = useRef<{ id: number; x: number; y: number; travel: number } | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const live = status === "ready";

  // The model waits for the intro, so it never competes with the first paint.
  useEffect(() => {
    if (start && hasWebGL()) setStatus("loading");
  }, [start]);
  useEffect(() => () => clearTimeout(tapTimer.current), []);

  const ready = useCallback(() => setStatus("ready"), []);
  const fail = useCallback(() => setStatus("image"), []);

  const smile = (on: boolean) => {
    clearTimeout(tapTimer.current);
    controls.current.smiling = on;
    controls.current.wake();
  };

  const release = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    controls.current.dragging = false;
    controls.current.wake();
    if (e.type === "pointerup" && e.pointerType !== "mouse" && d.travel < TAP_PX) {
      smile(true);
      tapTimer.current = setTimeout(() => smile(false), TAP_SMILE_MS);
    }
  };

  return (
    <div
      className="relative touch-pan-y select-none rounded-3xl outline-offset-4"
      {...(live && {
        role: "group",
        tabIndex: 0,
        "data-cursor": true,
        "aria-label": `3D portrait of ${profile.name}. Use the left and right arrow keys to turn it.`,
        onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && smile(true),
        onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && smile(false),
        onFocus: (e: React.FocusEvent) => e.currentTarget.matches(":focus-visible") && smile(true),
        onBlur: () => smile(false),
        onPointerDown: (e: React.PointerEvent) => {
          if (e.button !== 0 || drag.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, travel: 0 };
          controls.current.dragging = true;
        },
        onPointerMove: (e: React.PointerEvent) => {
          // The mouse may already be over the portrait when it goes live, so no enter event comes.
          if (e.pointerType === "mouse" && !controls.current.smiling) smile(true);
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          d.x = e.clientX;
          d.y = e.clientY;
          d.travel += Math.hypot(dx, dy);
          controls.current.yaw += dx * 0.009;
          controls.current.pitch = Math.max(-0.2, Math.min(0.25, controls.current.pitch + dy * 0.003));
          controls.current.wake();
        },
        onPointerUp: release,
        onPointerCancel: release,
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          controls.current.yaw += e.key === "ArrowLeft" ? -KEY_TURN : KEY_TURN;
          controls.current.wake();
        },
      })}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={asset("/images/hero-portrait.webp")}
        alt={live ? "" : `Illustrated portrait of ${profile.name}`}
        width={1024}
        height={982}
        draggable={false}
        className={`portrait-mask h-auto max-h-[62svh] w-auto max-w-full object-contain object-bottom drop-shadow-[0_30px_60px_rgba(0,0,0,.35)] transition-opacity duration-700 sm:max-h-[70svh] lg:max-h-[86svh] ${live ? "opacity-0" : ""}`}
      />
      {status !== "image" && (
        <div
          aria-hidden
          className={`portrait-mask pointer-events-none absolute -inset-x-[7%] -top-[14%] bottom-0 transition-opacity duration-700 ${live ? "" : "opacity-0"}`}
        >
          <Quiet onFail={fail}>
            <AvatarScene controls={controls} onReady={ready} onFail={fail} />
          </Quiet>
        </div>
      )}
    </div>
  );
}
