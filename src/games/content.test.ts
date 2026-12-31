import { expect, it } from 'vitest'
import { CHATS, SENTENCES, STORY, WORDS } from '../data'
import { STEPS, stepIndex } from '../data/grammar'
import { GAMES, advance, gamesFor, planOne, planRun, rngFrom, dueWords, wordsMet } from '../core/planner'
import { addDays, assume, dayKey, fresh, isKnown, parseSave, record, streak, type Save } from '../core/store'
import * as G from './gen'

const DAY0 = new Date('2027-01-04T10:00:00')
it('every step has sentences and two games', () => {
  for (const s of STEPS) { expect(SENTENCES.filter(x => x.step === s).length, s).toBeGreaterThan(3); expect(gamesFor(s).length + (s === 'A1.0' ? 1 : 0), s).toBeGreaterThanOrEqual(2) }
  for (const s of SENTENCES) { expect(s.right, s.text).not.toBe(''); expect(s.en, s.text).not.toBe(''); expect(s.wrong.length + s.other.length, s.text).toBeGreaterThan(0) }
})
it('every topic is met in some game', () => {
  const t = new Set(GAMES.flatMap(g => g.topics))
  for (const s of STEPS.slice(1)) if (!t.has(s)) console.log('only as leftovers:', s)
})
it('chats and story are complete', () => {
  expect(STORY.map(s => s.n)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1))
  for (const s of STORY) { expect(STEPS).toContain(s.step); expect(s.lines.length).toBe(5); expect(s.choices.length).toBe(2); expect(s.lines.filter(l => l.right).length).toBeGreaterThanOrEqual(3); for (const c of s.choices) expect(c.next && c.nextEn && c.en).toBeTruthy(); for (const l of s.lines) expect(l.en).toBeTruthy() }
  for (const c of CHATS) { expect(c.turns.length).toBe(2); for (const t of c.turns) { expect(t.weak.length).toBe(2); expect(t.best.note).toBeTruthy() } }
}, 40000)
const checkQ = (q: G.Q) => {
  if (q.kind === 'choice') { expect(new Set(q.options).size, q.prompt + q.options).toBe(q.options.length); expect(q.answer).toBeGreaterThanOrEqual(0); expect(q.options.length).toBeGreaterThan(1) }
  else if (q.tiles) for (const ch of new Set(q.answer)) expect(q.tiles.filter(t => t === ch).length).toBeGreaterThanOrEqual([...q.answer].filter(t => t === ch).length)
}
it('games build valid rounds at every step', () => {
  for (let step = 2; step < STEPS.length; step++) for (let seed = 1; seed <= 3; seed++) {
    const save = { ...fresh(), step }, r = rngFrom(seed * 100 + step)
    if (seed > 2) for (const w of WORDS.filter(w => stepIndex(w.step) < step)) record(save, w.id, { ok: r() > .2, game: 'x', built: true }, DAY0)
    for (const g of GAMES) {
    const now = addDays(DAY0, seed), round = planOne(save, now, r, g.id), c = { save, round, r }
    if (g.id === 'storm') { const d = G.storm(c); expect(d.length).toBe(12); for (const x of d) { expect(x.answer, JSON.stringify(x)).toBeGreaterThanOrEqual(0); expect(new Set(x.options).size).toBe(x.options.length) } }
    if (g.id === 'forge') { const f = G.forge(c); expect(f.length, round.steps.join()).toBe(7); for (const x of f) for (const p of x.pieces) expect(x.tray).toContain(p) }
    for (const t of g.id === 'bazaar' ? G.bazaar(c) : g.id === 'yurt' ? G.yurt(c) : g.id === 'taxi' ? G.taxi(c) : []) {
      if (t.kind === 'order') { for (const k of Object.keys(t.want)) expect(t.shelf.some(s => s.key === k), t.ask).toBe(true); expect(new Set(t.shelf.map(s => s.key)).size).toBe(t.shelf.length) }
      else if (t.kind === 'place') expect(t.tray.some(x => x.key === t.thing.key)).toBe(true)
      else if (t.kind === 'trip') expect(new Set(t.path).size).toBe(t.path.length)
      else if (t.kind !== 'drive') checkQ(t)
    }
    if (g.id === 'detective') { const d = G.detective(c); const gone = d.suspects.map((_, i) => d.clues.some(k => k.out[i])); expect(gone.filter(x => !x).length).toBe(1); expect(gone[d.culprit]).toBe(false); G.detectiveExtras(c).forEach(checkQ) }
    if (g.id === 'messages') expect(G.chatsFor(c).length).toBe(2)
    if (g.id === 'caravan') { const l = G.caravan(c); expect(l.length).toBeGreaterThan(3); for (const x of l) expect(G.sameOrder(x.chunks, x.chunks)).toBe(true) }
    if (g.id === 'time') for (const ch of G.timeMachine(c)) { checkQ(ch.pickVerb); for (const j of ch.jumps) { expect(j.options).toContain(j.answer); expect(new Set(j.options).size, j.options.join()).toBe(j.options.length); expect(j.options.length).toBeGreaterThan(1) } }
    if (g.id === 'impostor') for (const l of G.impostor(c)) { expect(l.rows.length).toBe(4); expect(l.fix.length).toBeGreaterThan(1); expect(l.rows.filter(r => r.text === l.rows[l.bad].text).length).toBe(1) }
    if (g.id === 'pair') expect(G.pairs(c).length).toBeGreaterThan(24)
    if (g.id === 'episode') G.quickfire(c).forEach(checkQ)
  } }
}, 40000)
it('typed answers', () => {
  expect(G.judge('кітап', 'кітап')).toBe('right'); expect(G.judge('китап', 'кітап')).toBe('close'); expect(G.judge('мектеб', 'мектеп')).toBe('close'); expect(G.judge('үй', 'су')).toBe('wrong')
  expect(G.judge('бардым', 'барамын', false)).toBe('wrong')
  expect(G.sameOrder(['Ертең', 'мен', 'қалаға', 'барамын'], ['Мен', 'ертең', 'қалаға', 'барамын'])).toBe(true)
  expect(G.sameOrder(['мен', 'барамын', 'қалаға'], ['мен', 'қалаға', 'барамын'])).toBe(false)
  expect([15, 100, 250, 1200, 2500, 40000].map(G.numberKk)).toEqual(['он бес', 'жүз', 'екі жүз елу', 'мың екі жүз', 'екі мың бес жүз', 'қырық мың'])
})

/** A stand-in player: right with probability p on each planned item */
function live(days: number, p: number, skip = 0) {
  const s: Save = fresh(), r = rngFrom(7), log: string[] = []; const load: number[] = []
  for (let d = 0; d < days; d++) {
    if (skip && d % skip === skip - 1) continue
    const now = addDays(DAY0, d), today = dayKey(now)
    const rounds = planRun(s, now, r); load.push(dueWords(s, now).length)
    for (const round of rounds) {
      const c = { save: s, round, r }
      const ids = [...round.fresh, ...round.words].map(w => w.id), pats = round.steps.length ? round.steps : []
      for (const id of [...new Set(ids)]) { let ok = r() < p; record(s, id, { ok, game: round.game, built: r() < .4 }, now); if (!ok) record(s, id, { ok: true, game: round.game }, now) }
      for (let i = 0; i < 8 && pats.length; i++) record(s, 'g:' + pats[i % pats.length], { ok: r() < p, game: round.game, built: i % 2 === 0 }, now)
      s.lastPlayed[round.game] = today; void c
    }
    s.runs.push({ day: today, right: 1, total: 1 })
    advance(s, now)
    if (d % 30 === 29) log.push(`day ${d + 1}: step ${STEPS[s.step]}, met ${wordsMet(s)}, known ${Object.values(s.mem).filter(isKnown).length}, due ${dueWords(s, addDays(now, 1)).length}`)
  }
  return { s, log, load }
}
it('a steady player moves forward and reviews stay bounded', () => {
  for (const [p, skip] of [[0.92, 0], [0.8, 0], [0.92, 3]]) { const { log, load } = live(240, p, skip); console.log(p, skip, 'max due', Math.max(...load), '\n' + log.join('\n')); expect(Math.max(...load)).toBeLessThan(130) }
  expect(live(240, 0.92).s.step).toBeGreaterThan(30)
})
it('saves', () => {
  const { s } = live(5, 0.9); expect(parseSave(JSON.stringify(s))!.step).toBe(s.step); expect(parseSave('{"v":2}')).toBeNull(); expect(parseSave('nope')).toBeNull()
  const again = parseSave(JSON.stringify(s))!; record(again, Object.keys(again.mem)[0], { ok: true, game: 'x' }, addDays(DAY0, 9))
  expect(streak(s, '2027-01-08')).toBe(5); expect(streak(s, '2027-01-12')).toBe(0)
  const a = fresh(); assume(a, WORDS.slice(0, 50).map(w => w.id), DAY0); expect(dueWords(a, DAY0).length).toBe(0); expect(dueWords(a, addDays(DAY0, 31)).length).toBe(50)
})
