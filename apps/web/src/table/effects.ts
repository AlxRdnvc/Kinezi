import { useEffect, useRef } from "react";
import type { PlayerView } from "./view.ts";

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
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate;
    const noise = Math.random() * 2 - 1;
    const high = noise - last;
    last = noise;
    let sample = 0;
    for (const offset of kind === "cards" ? [0, 0.043, 0.075] : [0, 0.145]) {
      const x = t - offset;
      if (x < 0) continue;
      const wave = (hz: number) => Math.sin(2 * Math.PI * hz * x);
      if (kind === "cards")
        sample += 0.06 * high * Math.exp(-x * 26) + 0.19 * wave(168) * Math.exp(-x * 54);
      else if (kind === "pass")
        sample += (0.38 * wave(198) + 0.2 * wave(413) + 0.09 * noise) * Math.exp(-x * 39);
      else sample += 0.19 * wave(780) * Math.exp(-x * 14);
    }
    data[i] = sample;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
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
