"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useIntro } from "@/components/providers/IntroProvider";
import { profile } from "@/data/profile";
import { asset } from "@/lib/asset";
import type { AvatarControls } from "./AvatarScene";

const AvatarScene = dynamic(() => import("./AvatarScene"), { ssr: false });

const TAP_PX = 8;
const TAP_SMILE_MS = 2200;
const KEY_TURN = 0.35;
/** Eye position inside the canvas layer, as a share of its width and height. */
const EYES_AT = { x: 0.5, y: 0.425 };
/** Cursor distance (px) at which the gaze has done most of its travel. */
const LOOK_REACH = 320;

/** Any failure in the 3D view (no WebGL, model missing, lost context) falls back to the still picture. */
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
 * The hero portrait: a 3D avatar that watches the cursor, turns when dragged and smiles on hover or tap.
 * It loads behind the intro, which waits for it. Without WebGL or the model, a still of the avatar shows instead.
 */
export function HeroPortrait({ start }: { start: boolean }) {
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "still">("idle");
  const controls = useRef<AvatarControls>({ yaw: 0, pitch: 0, dragging: false, smiling: false, look: { x: 0, y: 0 }, entered: false, wake: () => {}, redraw: () => {} });
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; travel: number } | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settle = useRef(() => {});
  const { hold } = useIntro();
  const live = status === "ready";

  // Effects run after the first paint, so the intro is already on screen when the download starts.
  useEffect(() => {
    hold(new Promise<void>((resolve) => (settle.current = resolve)));
    setStatus(hasWebGL() ? "loading" : "still");
    return () => settle.current();
  }, [hold]);
  useEffect(() => {
    if (status === "ready" || status === "still") settle.current();
  }, [status]);
  useEffect(() => {
    controls.current.entered = start;
    controls.current.wake();
  }, [start]);
  useEffect(() => () => clearTimeout(tapTimer.current), []);

  // The avatar watches the cursor anywhere on the page, for as long as it is in view.
  useEffect(() => {
    if (!live) return;
    const look = (x: number, y: number) => {
      controls.current.look = { x, y };
      controls.current.redraw();
    };
    const follow = (e: PointerEvent) => {
      const box = stage.current?.getBoundingClientRect();
      if (e.pointerType === "touch" || !box || box.bottom < 0) return;
      const x = (e.clientX - box.left - box.width * EYES_AT.x) / LOOK_REACH;
      const y = (box.top + box.height * EYES_AT.y - e.clientY) / LOOK_REACH;
      look(x / Math.hypot(1, x), y / Math.hypot(1, y));
    };
    const forward = () => look(0, 0);
    window.addEventListener("pointermove", follow, { passive: true });
    document.documentElement.addEventListener("pointerleave", forward);
    return () => {
      window.removeEventListener("pointermove", follow);
      document.documentElement.removeEventListener("pointerleave", forward);
    };
  }, [live]);

  const ready = useCallback(() => setStatus("ready"), []);
  const fail = useCallback(() => setStatus("still"), []);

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
      {/* Sizes the box like a picture would; the avatar is laid over it. */}
      <svg
        aria-hidden
        viewBox="0 0 1024 982"
        width={1024}
        height={982}
        className="h-auto max-h-[62svh] w-auto max-w-full sm:max-h-[70svh] lg:max-h-[86svh]"
      />
      <div
        ref={stage}
        className={`portrait-mask pointer-events-none absolute -inset-x-[7%] -top-[14%] bottom-0 transition-opacity duration-700 ${live || status === "still" ? "" : "opacity-0"}`}
      >
        {status === "still" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={asset("/images/hero-avatar.webp")}
            alt={`3D portrait of ${profile.name}`}
            draggable={false}
            className="h-full w-full object-contain object-bottom"
          />
        ) : (
          status !== "idle" && (
            <Quiet onFail={fail}>
              <AvatarScene controls={controls} onReady={ready} onFail={fail} />
            </Quiet>
          )
        )}
      </div>
    </div>
  );
}
