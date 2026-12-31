import { STEPS, WORDS, WORD, STORY, isLetter, type Word } from '../data'
import { stepIndex } from '../data/grammar'
import { addDays, dayDiff, dayKey, isDue, type Save } from './store'

export type GameId = 'pair' | 'storm' | 'forge' | 'bazaar' | 'taxi' | 'yurt' | 'detective' | 'messages' | 'caravan' | 'time' | 'impostor' | 'episode' | 'aitys'
export type Twist = 'nohints' | 'fast' | 'kazakh' | 'sound'
export interface GameInfo { id: GameId; name: string; kk: string; line: string; opens: string; steps: string[]; topics: string[]; words: boolean; timed?: boolean }
const t = (s: string) => s.split(' ')
export const GAMES: GameInfo[] = [
  { id: 'pair', name: 'Pair Race', kk: 'Жұп жарысы', line: 'Match words before the clock runs out', opens: 'A1.0', steps: [], topics: [], words: true, timed: true },
  { id: 'storm', name: 'Ending Storm', kk: 'Жалғау дауылы', line: 'Drop each word on the right ending', opens: 'A1.0', steps: t('A1.0 A1.2 A1.3 A1.5 A1.6 A1.8 A1.11 A1.12 A1.13 B1.10'), topics: [], words: false, timed: true },
  { id: 'messages', name: 'Messages', kk: 'Хабарламалар', line: 'Answer people the way they expect', opens: 'A1.1', steps: t('A1.1 A1.2 A1.3 A1.6 A1.8 A1.9 A1.10 A1.13 A1.14 A1.15 A2.1 A2.3 A2.5 A2.6 A2.7 A2.8 A2.9 A2.10 A2.11 A2.13 A2.14 B1.1 B1.3 B1.4 B1.9 B1.10 B1.12 B1.13'), topics: t('A1.1 A1.2 A1.3 A2.3 A2.8 A2.10 B1.2 B1.3 B1.4 B1.5 B1.9'), words: false },
  { id: 'caravan', name: 'Caravan', kk: 'Керуен', line: 'Line the camels up in the right order', opens: 'A1.2', steps: t('A1.2 A1.9 A1.12 A1.15 A2.1 A2.12 B1.1 B1.10 B1.11 B1.13'), topics: [], words: false },
  { id: 'episode', name: 'Episode', kk: 'Хикая', line: 'The story of the missing dombra', opens: 'A1.0', steps: [], topics: [], words: true },
  { id: 'bazaar', name: 'Bazaar', kk: 'Базар', line: 'Run a stall and serve your customers', opens: 'A1.2', steps: t('A1.4 A1.5 A1.12 A1.13 A2.4 A2.7 A2.9 B1.12'), topics: t('A1.5 A1.12 A1.13 A2.6 A2.7 B1.12'), words: true },
  { id: 'detective', name: 'Detective', kk: 'Тергеуші', line: 'Read the clues, find the culprit', opens: 'A1.3', steps: t('A1.3 A1.6 A1.14 A2.2 A2.4 A2.8 A2.11 A2.12 A2.13 B1.2 B1.4 B1.5 B1.9'), topics: t('A1.3 A1.4 A1.15 A2.4 A2.9 A2.10'), words: true },
  { id: 'impostor', name: 'Impostor', kk: 'Жалған сөйлем', line: 'One sentence is wrong. Catch it', opens: 'A1.5', steps: t('A1.1 A1.5 A2.14 B1.6 B1.8 B1.9'), topics: [], words: false },
  { id: 'yurt', name: 'Yurt', kk: 'Киіз үй', line: 'Set up the room before guests arrive', opens: 'A1.6', steps: t('A1.4 A1.6 A1.7 A1.16 A2.2 A2.3 B1.2 B1.7'), topics: t('A1.6 A1.7 A2.2 A2.3 A2.14 B1.11'), words: true },
  { id: 'forge', name: 'Word Forge', kk: 'Сөз ұстасы', line: 'Hammer long words together', opens: 'A1.7', steps: t('A1.7 A1.13 A1.16 B1.3 B1.7 B1.8'), topics: [], words: true },
  { id: 'taxi', name: 'Taxi', kk: 'Такси', line: 'Drive where your passenger says', opens: 'A1.8', steps: t('A1.8 A1.10 A1.11 A2.1 A2.5 B1.11'), topics: t('A1.8 A1.10 A1.11 A2.5 A2.13'), words: true },
  { id: 'time', name: 'Time Machine', kk: 'Уақыт машинасы', line: 'Pull the lever, change the verb', opens: 'A1.9', steps: t('A1.9 A1.14 A1.15 A2.6 A2.8 A2.9 A2.10 A2.13 A2.14 B1.5 B1.6 B1.12'), topics: t('A1.9 A1.14 A2.1 A2.11 A2.12 B1.1 B1.6'), words: true },
]
export const GAME = Object.fromEntries(GAMES.map(g => [g.id, g])) as Record<GameId, GameInfo>
export const gameOpen = (s: Save, g: GameId) => stepIndex(GAME[g].opens) <= s.step
/** Words nobody has a dedicated topic game for are met in Pair Race */
const gid = (step: string) => 'g:' + step

export type Slot = 'spark' | 'meet' | 'stretch' | 'puzzle' | 'episode'
export interface Round { slot: Slot; game: GameId; fresh: Word[]; words: Word[]; steps: string[]; newPattern?: string; twist?: Twist; top: number }

export type Rng = () => number
export const rngFrom = (seed: number): Rng => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296
}
export const shuffle = <X>(a: readonly X[], r: Rng): X[] => {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[b[i], b[j]] = [b[j], b[i]] }
  return b
}
export const pick = <X>(a: readonly X[], r: Rng): X => a[Math.floor(r() * a.length)]

export function dueWords(s: Save, now: Date): Word[] {
  return Object.entries(s.mem).filter(([id, m]) => id.startsWith('w:') && WORD.has(id) && isDue(m, now))
    .sort((a, b) => +new Date(a[1].card.due) - +new Date(b[1].card.due)).map(([id]) => WORD.get(id)!)
}
/** Open patterns, weakest first. Never-practised ones lead. */
export function weakSteps(s: Save, now: Date): string[] {
  return STEPS.slice(s.start, s.step + 1).map(step => {
    const m = s.mem[gid(step)]
    if (!m) return { step, v: -100 + stepIndex(step) }
    const late = (+now - +new Date(m.card.due)) / 864e5
    const wrong = m.hist.filter(x => !x).length
    return { step, v: -late - wrong * 1.5 }
  }).sort((a, b) => a.v - b.v).map(x => x.step)
}
export const wordsMet = (s: Save) => Object.keys(s.mem).filter(k => k.startsWith('w:')).length

export function newWordCount(due: number) { return due > 60 ? 0 : due > 35 ? 3 : 6 }
export function newWords(s: Save, game: GameId, n: number): Word[] {
  const left = WORDS.filter(w => !s.mem[w.id])
  const reach = Math.min(STEPS.length - 1, s.step + 8)
  const level = STEPS[s.step].slice(0, 2)
  const topics = GAME[game].topics
  const mine = left.filter(w => topics.includes(w.step) && stepIndex(w.step) <= reach && (stepIndex(w.step) <= s.step || w.step.startsWith(level)))
  // the first lessons (letters, greetings) are never skipped for a game's own topic
  const basics = left.filter(w => stepIndex(w.step) <= s.start + 1)
  const base = [...basics.slice(0, Math.ceil(n / 2)), ...mine]
  return [...new Set([...base, ...left])].slice(0, n)
}

/** Opens the next step quietly. Returns the new step code or null. */
export function advance(s: Save, now: Date): string | null {
  const today = dayKey(now)
  if (s.step >= STEPS.length - 1 || s.stepDay === today) return null
  const older = s.mem[gid(STEPS[s.step - 1])], newest = s.mem[gid(STEPS[s.step])]
  if (!older || !newest) return null
  const right = older.hist.filter(Boolean).length
  if (older.hist.length < 4 || right / older.hist.length < 0.8 || older.games.length < 2 || older.days.length < 2) return null
  const need = Math.max(0, Math.min(s.step, 17) - FIRST_STEP) * 8 + Math.max(0, s.step - 17) * 15
  if (wordsMet(s) < Math.min(need, WORDS.length)) return null
  const settled = Object.entries(s.mem).filter(([id, m]) => id.startsWith('w:') && dayDiff(m.born, today) >= 5)
    .sort((a, b) => b[1].born.localeCompare(a[1].born)).slice(0, 25)
  if (settled.length && settled.filter(([, m]) => m.days.length >= 2).length / settled.length < 0.8) return null
  s.step++; s.stepDay = today
  return STEPS[s.step]
}
const FIRST_STEP = 2

/** Which game suits this pattern */
export const gamesFor = (step: string) => GAMES.filter(g => g.steps.includes(step)).map(g => g.id)

export interface PlanOpts { voice?: boolean }
export function planRun(s: Save, now: Date, r: Rng, o: PlanOpts = {}): Round[] {
  const today = dayKey(now), top = s.step
  const open = GAMES.filter(g => gameOpen(s, g.id)).map(g => g.id)
  const age = (g: GameId) => (s.lastPlayed[g] ? dayDiff(s.lastPlayed[g], today) : 9) + r() * 0.9
  const used = new Set<GameId>()
  const take = (c: GameId[], score: (g: GameId) => number): GameId | undefined => {
    const g = c.filter(x => open.includes(x) && !used.has(x)).sort((a, b) => score(b) - score(a))[0]
    if (g) used.add(g)
    return g
  }
  const due = dueWords(s, now)
  const weak = weakSteps(s, now)
  const rounds: Round[] = []
  let queue = [...due]
  const words = (n: number, ok: (w: Word) => boolean = () => true) => {
    const got = queue.filter(ok).slice(0, n); queue = queue.filter(w => !got.includes(w)); return got
  }
  const patterns = (g: GameId, n: number) => {
    const mine = weak.filter(x => GAME[g].steps.includes(x))
    return mine.slice(0, n)
  }
  // 1. an easy start
  used.add('pair')
  const spark: Round = { slot: 'spark', game: 'pair', fresh: [], words: words(14), steps: [], top }
  // 2. new words, in a game where they make sense
  const n = newWordCount(due.length)
  const meet = take(['bazaar', 'yurt', 'taxi', 'detective', 'messages', 'time'], g => age(g) + (GAME[g].words ? 1.5 : 0)) ?? 'caravan'
  used.add(meet)
  const freshWords = newWords(s, meet, n)
  // 3. the weakest pattern
  const target = weak[0]
  const g3 = take(gamesFor(target), g => age(g)) ?? take(['caravan', 'storm', 'forge', 'time', 'impostor', 'messages'], age) ?? 'storm'
  used.add(g3)
  const isNew = !s.mem[gid(target)]
  const mix = patterns(g3, 3)
  const steps3 = isNew && GAME[g3].steps.includes(target) ? [target] : mix.includes(target) ? mix : [target, ...mix].slice(0, 3)
  // 4. everything mixed
  const sunday = now.getDay() === 0 && !s.aitys.some(a => a.day === today) && s.runs.length >= 3
  const g4: GameId = sunday ? 'aitys' : take(['detective', 'messages', 'impostor', 'caravan', 'storm', 'yurt', 'bazaar', 'taxi', 'forge', 'time'], g => age(g) + (weak.slice(1, 3).some(x => GAME[g].steps.includes(x)) ? 2 : 0)) ?? 'storm'

  rounds.push(spark)
  rounds.push({ slot: 'meet', game: meet, fresh: freshWords, words: words(8), steps: patterns(meet, 2), top })
  rounds.push({ slot: 'stretch', game: g3, fresh: [], words: words(8), steps: steps3, newPattern: isNew ? target : undefined, top })
  const steps4 = g4 === 'aitys' ? weak.slice(0, 6) : patterns(g4, 4)
  rounds.push({ slot: 'puzzle', game: g4, fresh: [], words: words(8), steps: steps4, top })
  rounds.push({ slot: 'episode', game: 'episode', fresh: [], words: [], steps: [], top })
  // a pattern nobody has shown yet also deserves its card before the mixed round
  if (steps4.length && !s.mem[gid(steps4[0])] && rounds[2].newPattern !== steps4[0]) rounds[3].newPattern = steps4[0]
  // one surprise a day, once the player has found their feet
  if (s.runs.length >= 2) {
    const twists: Twist[] = ['nohints', 'kazakh', ...(o.voice ? ['sound' as const] : [])]
    const at = 2 + Math.floor(r() * 2)
    if (!rounds[at].newPattern) rounds[at].twist = GAME[rounds[at].game]?.timed || rounds[at].game === 'aitys' ? 'fast' : pick(twists, r)
  }
  return rounds
}

/** A single extra game, chosen by the player or by the app */
export function planOne(s: Save, now: Date, r: Rng, game: GameId): Round {
  const info = GAME[game]
  // a game opened early (testing) needs at least its own first step
  const top = Math.max(s.step, info ? stepIndex(info.opens) : 0)
  const allowed = (info?.steps ?? []).filter(x => stepIndex(x) <= top)
  const weak = [...weakSteps(s, now), ...STEPS]
  const steps = game === 'aitys' ? weakSteps(s, now).slice(0, 6) : [...new Set(weak.filter(x => allowed.includes(x)))].slice(0, 3)
  return { slot: 'puzzle', game, fresh: [], words: dueWords(s, now).slice(0, 10), steps, top }
}

/** Filler words: ones already met first, then the easiest of what is open */
export function knownWords(s: Save, top: number): Word[] {
  const met = WORDS.filter(w => s.mem[w.id] && !isLetter(w))
  return met.length >= 24 ? met : [...new Set([...met, ...WORDS.filter(w => !isLetter(w) && stepIndex(w.step) <= Math.max(top, 2))])]
}
export const sceneFor = (s: Save) => STORY[s.episode % STORY.length]
export { addDays }
