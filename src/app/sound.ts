import { getApp } from './store.ts';

/** Short sounds made on the device from plain tones, so there is nothing to download. Silent until the first tap,
 *  as phones require, and whenever the player turns sound off. Every sound repeats something shown on screen. */
type Note = [hz: number, at: number, length: number, volume?: number];
const SOUNDS = {
  order: [[520, 0, 0.07], [780, 0.06, 0.09]], good: [[523, 0, 0.12], [659, 0.09, 0.12], [784, 0.18, 0.2]], bad: [[330, 0, 0.16], [247, 0.14, 0.28]],
  moment: [[880, 0, 0.09], [880, 0.15, 0.09], [1175, 0.3, 0.22]], tick: [[1250, 0, 0.025, 0.35]], lead: [[392, 0, 0.12], [587, 0.1, 0.24]],
  called: [[392, 0, 0.18], [523, 0.16, 0.18], [659, 0.32, 0.18], [784, 0.48, 0.55]], lost: [[392, 0, 0.3], [349, 0.28, 0.3], [294, 0.56, 0.6]],
} satisfies Record<string, Note[]>;
export type Sound = keyof typeof SOUNDS;
let ctx: AudioContext | null = null;
if (typeof document !== 'undefined') for (const e of ['pointerup', 'keydown']) addEventListener(e, () => { if (getApp().prefs.sound && typeof AudioContext !== 'undefined') { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume().catch(() => {}); } }, { passive: true });
export function play(name: Sound) {
  if (!ctx || ctx.state !== 'running' || !getApp().prefs.sound || document.hidden) return;
  for (const [hz, at, length, volume = 1] of SOUNDS[name] as Note[]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = 'triangle'; o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13 * volume, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + length); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + length + 0.03);
  }
}
