import { createContext, useContext } from 'react'
import type { Save, Prefs, Result } from './core/store'
import type { Twist } from './core/planner'
export interface App {
  save: Save; prefs: Prefs; now: () => Date; twist?: Twist
  record: (ids: string[], r: Result, slip?: string) => void
  change: (f: (s: Save) => void) => void
}
export const AppCtx = createContext<App>(null!)
export const useApp = () => useContext(AppCtx)

// ---------- voice and sounds ----------
let voice: SpeechSynthesisVoice | null = null
const find = () => { try { voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith('kk')) ?? null } catch { voice = null } }
if (typeof speechSynthesis !== 'undefined') { find(); speechSynthesis.addEventListener?.('voiceschanged', find) }
export const hasVoice = () => !!voice
export function speak(text: string) {
  if (!voice) return
  const u = new SpeechSynthesisUtterance(text.replace(/[«»—]/g, ' ').replace('___', ' '))
  u.voice = voice; u.lang = voice.lang; u.rate = 0.88
  speechSynthesis.cancel(); speechSynthesis.speak(u)
}
let audio: AudioContext | null = null
export function chime(kind: 'ok' | 'no' | 'win' | 'tap', on: boolean) {
  if (!on) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const notes = { ok: [659, 880], no: [220, 185], win: [523, 659, 784, 1047], tap: [520] }[kind]
    notes.forEach((f, i) => {
      const o = audio!.createOscillator(), g = audio!.createGain(), t = audio!.currentTime + i * 0.09
      o.type = 'triangle'; o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'tap' ? 0.03 : 0.09, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
      o.connect(g).connect(audio!.destination); o.start(t); o.stop(t + 0.22)
    })
  } catch { /* sound is optional */ }
}
