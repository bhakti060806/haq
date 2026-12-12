"use client";

import { useEffect, useRef } from "react";

export type OrbState = "idle" | "listen" | "think" | "speak";

type Props = {
  state?: OrbState;
  size?: number;
  /** "simulated" adds a speech-like amplitude flutter while speaking (no mic access needed). */
  audioMode?: "off" | "simulated";
  className?: string;
};

type Motion = { speed: number; wobble: number; pulse: number; spin: number };

const MOTION: Record<OrbState, Motion> = {
  idle: { speed: 0.35, wobble: 0.05, pulse: 0.0, spin: 0.2 },
  listen: { speed: 0.7, wobble: 0.09, pulse: 0.025, spin: 0.4 },
  think: { speed: 1.1, wobble: 0.07, pulse: 0.015, spin: 1.6 },
  speak: { speed: 0.95, wobble: 0.13, pulse: 0.06, spin: 0.6 },
};

// Warm saffron + blue watercolor washes (hex, painted at partial alpha).
const WASHES = ["#f08a24", "#3b6fd8", "#f6b54a", "#7aa7ff", "#d9640f"];

/** Soft, organic watercolor orb on a 2D canvas. Gradients only (no ctx.filter) so Safari matches Chrome. */
export function OrbBloop({ state = "idle", size = 170, audioMode = "off", className }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useRef<Motion>({ ...MOTION.idle }); // eased toward the target so state changes glide
  const clock = useRef(0);

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = size * dpr;
    c.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = MOTION[state];
    const r = size / 2;
    let raf = 0;
    let last = performance.now();

    const blob = (cx: number, cy: number, br: number, phase: number, color: string, wobble: number, t: number) => {
      ctx.beginPath();
      for (let k = 0; k <= 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        const rr = br * (1 + wobble * Math.sin(3 * a + t * 2 + phase) + wobble * 0.5 * Math.sin(5 * a - t * 1.4 + phase));
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (k) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, br * 1.15);
      g.addColorStop(0, `${color}b3`);
      g.addColorStop(0.6, `${color}55`);
      g.addColorStop(1, `${color}00`);
      ctx.fillStyle = g;
      ctx.fill();
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const m = motion.current;
      const ease = reduce ? 1 : Math.min(1, dt * 3);
      for (const k of Object.keys(m) as (keyof Motion)[]) m[k] += (target[k] - m[k]) * ease;
      clock.current += dt * m.speed;
      const t = clock.current;
      const talk = audioMode === "simulated" && state === "speak"
        ? 0.55 + 0.45 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 2.9))
        : 1;

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(r, r, r * (0.9 + m.pulse * talk * Math.sin(t * 6)), 0, Math.PI * 2);
      ctx.clip();

      const paper = ctx.createRadialGradient(r * 0.8, r * 0.7, 0, r, r, r);
      paper.addColorStop(0, "#fffaf2");
      paper.addColorStop(1, "#fde7cf");
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, size, size);

      WASHES.forEach((color, i) => {
        const a = t * (0.5 + i * 0.15) + i * 1.3 + t * m.spin * 0.3;
        blob(r + Math.cos(a) * r * 0.36, r + Math.sin(a * 1.3) * r * 0.3,
             r * (0.5 + 0.08 * Math.sin(t + i)), i * 1.7, color, m.wobble * talk, t);
      });

      const shine = ctx.createRadialGradient(r * 0.65, r * 0.55, 0, r * 0.65, r * 0.55, r * 0.7);
      shine.addColorStop(0, "#ffffffa0");
      shine.addColorStop(1, "#ffffff00");
      ctx.fillStyle = shine;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();

      if (!reduce) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [state, size, audioMode]);

  return (
    <canvas
      ref={canvas}
      className={className}
      style={{ width: size, height: size, display: "block", filter: "drop-shadow(0 12px 28px #d9640f40)" }}
      role="img"
      aria-label={`Sevika Tai voice orb: ${state}`}
    />
  );
}

export default OrbBloop;
