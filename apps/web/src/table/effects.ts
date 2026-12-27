import { useEffect, useRef } from "react";
import type { PlayerView } from "./view.ts";

const playing = new Set<AudioBufferSourceNode>();
let audio: AudioContext | undefined;
const key = "kinezi:effects";
export function effectsEnabled() {
  try {
    return localStorage.getItem(key) !== "off";
  } catch {
    return true;
  }
}
let enabled = effectsEnabled();
export function setEffects(value: boolean) {
  enabled = value;
  try {
    localStorage.setItem(key, value ? "on" : "off");
  } catch {
    /* This tab still honors the choice. */
  }
  if (value) testSpeaker();
  else for (const source of playing) source.stop();
}
function unlock() {
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") void audio.resume().catch(() => {});
    return audio;
  } catch {
    return undefined;
  }
}
function onGesture() {
  if (enabled) unlock();
}
window.addEventListener("click", onGesture, true);
window.addEventListener("keydown", onGesture, true);

function effect(kind: "cards" | "pass" | "alert", test = false) {
  if (!test && (!enabled || document.hidden)) return;
  const ctx = test ? unlock() : audio;
  if (!ctx) return;
  const duration = kind === "cards" ? 0.25 : 0.38;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // A paper slide, flexing corners and a softer impact against felt.
  const pitch = 0.96 + Math.random() * 0.08;
  const gap = 0.135 + Math.random() * 0.018;
  let slow = 0,
    fast = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate;
    const noise = Math.random() * 2 - 1;
    slow += 0.095 * (noise - slow);
    fast += 0.52 * (noise - fast);
    const rub = fast - slow;
    const edge = noise - fast;
    if (kind === "cards") {
      const slide = Math.sin(Math.PI * Math.min(1, t / 0.155));
      let sample = 0.16 * rub * slide * (0.8 + 0.2 * Math.sin(t * 191));
      for (const offset of [0.046, 0.063, 0.092]) {
        const x = t - offset;
        if (x < 0) continue;
        const strength = offset === 0.046 ? 1 : offset === 0.063 ? 0.7 : 0.38;
        const phase = 2 * Math.PI * pitch * x;
        sample +=
          strength *
          (0.39 * edge * Math.exp(-x * 250) +
            (0.32 * rub + 0.105 * Math.sin(phase * 1090)) * Math.exp(-x * 96) +
            (0.22 * Math.sin(phase * 178) + 0.09 * Math.sin(phase * 407)) * Math.exp(-x * 66));
      }
      data[i] = sample;
    } else if (kind === "pass") {
      // Two fingertip strikes. A short skin transient excites damped wood resonances.
      const second = t >= gap;
      const x = second ? t - gap : t;
      const phase = 2 * Math.PI * x * pitch * (second ? 1.047 : 1);
      const attack = 1 - Math.exp(-x * 3600);
      data[i] =
        (second ? 0.83 : 1) *
        attack *
        ((0.32 * rub + 0.15 * edge) * Math.exp(-x * 375) +
          0.25 * Math.sin(phase * 183) * Math.exp(-x * 45) +
          0.28 * Math.sin(phase * 367) * Math.exp(-x * 72) +
          0.18 * Math.sin(phase * 741) * Math.exp(-x * 100) +
          0.12 * Math.sin(phase * 1294) * Math.exp(-x * 155));
    } else {
      for (const offset of [0, 0.145]) {
        const x = t - offset;
        if (x >= 0)
          data[i] = (data[i] ?? 0) + 0.19 * Math.sin(2 * Math.PI * 780 * x) * Math.exp(-x * 14);
      }
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  playing.add(source);
  source.onended = () => playing.delete(source);
  source.start();
}
export function testSpeaker() {
  effect("alert", true);
}

export function useMoveFeedback(view: PlayerView | undefined, version: number, active: boolean) {
  const previous = useRef<{ version: number; deal: number; count: number } | null>(null);
  const deal = view?.deal;
  const count = view?.counts.reduce((a, b) => a + b, 0);
  useEffect(() => {
    if (deal === undefined || count === undefined) return;
    const before = previous.current;
    previous.current = { deal, version, count };
    if (before && before.deal === deal && version > before.version)
      effect(count < before.count ? "cards" : "pass");
  }, [deal, version, count]);
  const mine = active && view && view.self === view.turn ? `${deal}:${version}` : null;
  useEffect(() => {
    if (!mine) return;
    const interval = window.setInterval(() => {
      if (document.hidden || document.querySelector("dialog[open]")) return;
      const target = document.querySelector(".game .player.self.active");
      if (!target) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.animate?.(
        reduced
          ? [{ opacity: 0.6 }, { opacity: 1 }]
          : [0, -5, 5, -5, 5, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 430 },
      );
      if (!reduced && enabled && navigator.userActivation?.hasBeenActive)
        navigator.vibrate?.([75, 55, 75]);
      effect("alert");
    }, 15000);
    return () => window.clearInterval(interval);
  }, [mine]);
}
