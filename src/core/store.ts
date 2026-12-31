import { createEmptyCard, fsrs, Rating, State, type Card, type Grade } from 'ts-fsrs'
import { STEPS } from '../data'
import type { Round } from './planner'

export interface Mem {
  card: Card
  /** games it was answered right in */
  games: string[]
  /** right at least once by building or typing */
  built: boolean
  /** last ten answers, 1 = right */
  hist: number[]
  /** up to three different days it was right */
  days: string[]
  born: string
  graded?: string
}
export interface Save {
  v: 1
  mem: Record<string, Mem>
  /** index of the newest open grammar step */
  step: number
  stepDay: string
  start: number
  runs: { day: string; right: number; total: number }[]
  best: Record<string, number>
  /** score of each timed game by week, for the ghost */
  weeks: Record<string, Record<string, number>>
  lastPlayed: Record<string, string>
  episode: number
  episodeDay: string
  choices: Record<number, number>
  proverbs: number[]
  /** ids of sentences answered wrong, newest first */
  slips: string[]
  aitys: { day: string; won: boolean }[]
  dayOffset: number
  onboarded: boolean
  /** a run in progress, so closing the app loses nothing */
  pending: { day: string; rounds: Round[]; at: number; right: number; total: number; missed: string[] } | null
}
export type Mode = 'test' | 'real'
export interface Prefs { mode: Mode; sound: boolean }

export const FIRST = 2 // the first run opens the letters step and the first two lessons
export const fresh = (): Save => ({
  v: 1, mem: {}, step: FIRST, stepDay: '', start: 0, runs: [], best: {}, weeks: {}, lastPlayed: {}, episode: 0, episodeDay: '',
  choices: {}, proverbs: [], slips: [], aitys: [], dayOffset: 0, onboarded: false, pending: null,
})
export const pad = (n: number) => String(n).padStart(2, '0')
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const nowOf = (s: Save, base = new Date()) => {
  const d = new Date(base); d.setDate(d.getDate() + s.dayOffset); return d
}
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00') - Date.parse(a + 'T12:00')) / 864e5)
export function weekKey(d: Date) { // Monday of that week
  return dayKey(addDays(d, -((d.getDay() + 6) % 7)))
}

// ---------- memory ----------
const F = fsrs({ enable_short_term: false, enable_fuzz: true, request_retention: 0.9, maximum_interval: 365 })
export interface Result { ok: boolean; hint?: boolean; slow?: boolean; built?: boolean; easy?: boolean; game: string }

export function strength(s: Save, id: string): 0 | 1 | 2 {
  const m = s.mem[id]
  if (!m || m.card.stability < 4) return 0
  return m.card.stability < 15 ? 1 : 2
}
export function isDue(m: Mem, now: Date) {
  const end = new Date(now); end.setHours(23, 59, 59, 999)
  return new Date(m.card.due) <= end
}
/** Mutates the save. The schedule moves at most once a day per item, except that a mistake always counts. */
export function record(s: Save, id: string, r: Result, now: Date) {
  const today = dayKey(now)
  let m = s.mem[id]
  if (!m) m = s.mem[id] = { card: createEmptyCard(now), games: [], built: false, hist: [], days: [], born: today }
  const first = m.graded !== today
  if (first || !r.ok) {
    const g: Grade = !r.ok ? Rating.Again : r.easy ? Rating.Easy : r.hint || r.slow ? Rating.Hard : Rating.Good
    if (first || m.card.state === State.Review && m.hist.at(-1) === 1) m.card = F.next(revive(m.card), now, g).card
    m.graded = today
  }
  m.hist = [...m.hist, r.ok ? 1 : 0].slice(-10)
  if (r.ok) {
    if (!m.games.includes(r.game)) m.games.push(r.game)
    if (r.built) m.built = true
    if (!m.days.includes(today)) m.days = [...m.days, today].slice(-3)
  }
}
const revive = (c: Card): Card => ({ ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined })
/** Known = right in two games, on two days, and built or typed at least once */
export const isKnown = (m?: Mem) => !!m && m.built && m.games.length >= 2 && m.days.length >= 2

/** Someone who already knows some Kazakh: earlier words come back for checking over a month */
export function assume(s: Save, ids: string[], now: Date) {
  ids.forEach((id, i) => {
    const c = createEmptyCard(now)
    const due = addDays(now, 1 + (i * 7) % 30)
    s.mem[id] = {
      card: { ...c, state: State.Review, stability: 12, difficulty: 5, reps: 1, scheduled_days: 12, due, last_review: addDays(due, -12) },
      games: [], built: false, hist: [], days: [], born: dayKey(addDays(now, -30)),
    }
  })
}

// ---------- saving ----------
const KEY = (m: Mode) => `kazakh-games:${m}:v1`
const PREFS = 'kazakh-games:prefs'
const mem = new Map<string, string>()
const get = (k: string) => { try { return localStorage.getItem(k) } catch { return mem.get(k) ?? null } }
const set = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { mem.set(k, v) } }
export function loadPrefs(): Prefs {
  try { return { mode: 'test', sound: true, ...JSON.parse(get(PREFS) ?? '{}') } } catch { return { mode: 'test', sound: true } }
}
export const savePrefs = (p: Prefs) => set(PREFS, JSON.stringify(p))
export function parseSave(text: string): Save | null {
  try {
    const o = JSON.parse(text)
    if (o?.v !== 1 || typeof o.mem !== 'object' || !Number.isInteger(o.step)) return null
    return { ...fresh(), ...o, step: Math.max(0, Math.min(STEPS.length - 1, o.step)) }
  } catch { return null }
}
export const load = (m: Mode): Save => parseSave(get(KEY(m)) ?? '') ?? fresh()
export const store = (m: Mode, s: Save) => set(KEY(m), JSON.stringify(s))

export function streak(s: Save, today: string): number {
  const days = [...new Set(s.runs.map(r => r.day))].sort().reverse()
  if (!days.length || dayDiff(days[0], today) > 2) return 0
  let n = 1
  // one missed day in a row is forgiven
  for (let i = 1; i < days.length && dayDiff(days[i], days[i - 1]) <= 2; i++) n++
  return n
}
