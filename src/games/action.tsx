import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { chime, speak, useApp } from '../app'
import type { Word } from '../data'
import { dayKey, addDays, weekKey } from '../core/store'
import { Ask, ChoiceView, Label, QView, Say, Steps, Verdict, useTally, type GameProps } from '../ui/bits'
import * as G from './gen'
import { strength } from '../core/store'
import { shuffle } from '../core/planner'
import { judge } from './gen'
import { KzKeys } from '../ui/bits'

function useGhost(game: string) {
  const { save, now } = useApp()
  return useMemo(() => {
    const last = save.weeks[weekKey(addDays(now(), -7))]?.[game]
    return last !== undefined ? { score: last, label: 'You, last week' } : save.best[game] !== undefined ? { score: save.best[game], label: 'Your best' } : null
    // fixed for the length of one round
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
function Ghost({ g, score }: { g: ReturnType<typeof useGhost>; score: number }) {
  if (!g || !g.score) return <p className="score">Score <b>{score}</b></p>
  const top = Math.max(g.score, score, 1)
  return <div className="ghost" aria-label={`You ${score}, ${g.label} ${g.score}`}>
    <span>You <b>{score}</b></span><div><i style={{ width: `${(score / top) * 100}%` }} /><i className="g" style={{ width: `${(g.score / top) * 100}%` }} /></div><span>{g.label} <b>{g.score}</b></span>
  </div>
}

// ---------- Pair Race ----------
export function PairRace({ ctx, done }: GameProps) {
  const app = useApp(), T = useTally(ctx, done), ghost = useGhost('pair')
  const words = useMemo(() => G.pairs(ctx), [ctx])
  const secs = app.twist === 'fast' ? 40 : 60
  const [left, setLeft] = useState<(Word | null)[]>(() => words.slice(0, 5))
  const [right, setRight] = useState<(Word | null)[]>(() => shuffle(words.slice(0, 5), ctx.r))
  const next = useRef(5), missed = useRef(new Set<string>()), solved = useRef(new Set<string>())
  const [sel, setSel] = useState<{ side: 'l' | 'r'; i: number } | null>(null)
  const [flash, setFlash] = useState<{ l: number; r: number; ok: boolean } | null>(null)
  const [time, setTime] = useState(secs), [score, setScore] = useState(0), [over, setOver] = useState(false)
  useEffect(() => {
    if (over) return
    const t = setInterval(() => { if (!document.hidden) setTime(x => x - 1) }, 1000)
    return () => clearInterval(t)
  }, [over])
  useEffect(() => { if (time <= 0) setOver(true) }, [time])
  const tap = (side: 'l' | 'r', i: number) => {
    if (over || flash) return
    const w = (side === 'l' ? left : right)[i]
    if (!w) return
    if (side === 'l') speak(w.kk)
    if (!sel || sel.side === side) { setSel({ side, i }); return }
    const l = side === 'l' ? i : sel.i, r = side === 'r' ? i : sel.i
    const a = left[l]!, b = right[r]!, ok = a.id === b.id
    setSel(null); setFlash({ l, r, ok })
    if (ok) {
      T.answer([a.id], !missed.current.has(a.id)); solved.current.add(a.id)
      setScore(s => s + 1)
    } else { missed.current.add(a.id); missed.current.add(b.id); chime('no', app.prefs.sound) }
    setTimeout(() => {
      setFlash(null)
      if (!ok) return
      const L = [...left], R = [...right]; L[l] = null; R[r] = null
      const empty = L.filter(x => !x).length
      if (empty >= 2 || next.current >= words.length) {
        const add = words.slice(next.current, next.current + empty); next.current += add.length
        const spotsL = L.flatMap((x, k) => (x ? [] : [k])), spotsR = shuffle(R.flatMap((x, k) => (x ? [] : [k])), ctx.r)
        add.forEach((w, k) => { L[spotsL[k]] = w; R[spotsR[k]] = w })
      }
      setLeft(L); setRight(R)
      if (L.every(x => !x)) setOver(true)
    }, ok ? 160 : 450)
  }
  useEffect(() => { if (over) for (const id of missed.current) if (!solved.current.has(id)) T.answer([id], false) // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over])
  const cls = (side: 'l' | 'r', i: number) => 'pair' + (sel?.side === side && sel.i === i ? ' sel' : '') + (flash && flash[side] === i ? (flash.ok ? ' good' : ' bad') : '')
  if (over) return <div className="q center"><h2>{score} pairs in {secs} seconds</h2><Ghost g={ghost} score={score} /><button className="btn" autoFocus onClick={() => T.finish(score)}>Next</button></div>
  return <div className="q">
    <div className="clock"><i style={{ width: `${(time / secs) * 100}%` }} /><b>{time}</b></div>
    <Ghost g={ghost} score={score} />
    <div className="pairs">
      <div>{left.map((w, i) => <button key={i} lang="kk" className={cls('l', i)} disabled={!w} onClick={() => tap('l', i)}>{w?.kk ?? ' '}</button>)}</div>
      <div>{right.map((w, i) => <button key={i} className={cls('r', i)} disabled={!w} onClick={() => tap('r', i)}>{w?.short ?? ' '}</button>)}</div>
    </div>
  </div>
}

// ---------- Ending Storm ----------
export function Storm({ ctx, done }: GameProps) {
  const app = useApp(), T = useTally(ctx, done), ghost = useGhost('storm')
  const drops = useMemo(() => G.storm(ctx), [ctx])
  const [i, setI] = useState(0), [got, setGot] = useState<number | null>(null), [combo, setCombo] = useState(0), [score, setScore] = useState(0), [over, setOver] = useState(false)
  const d = drops[i], ms = (app.twist === 'fast' ? 0.6 : 1) * Math.max(4200, 8500 - i * 330)
  const lock = useRef(false)
  const next = useCallback(() => { lock.current = false; setGot(null); if (i + 1 >= drops.length) setOver(true); else setI(i + 1) }, [i, drops.length])
  const answer = (k: number) => {
    if (lock.current) return
    lock.current = true; setGot(k)
    const ok = k === d.answer
    T.answer(d.ids, ok); speak(d.full)
    if (ok) { setCombo(c => c + 1); setScore(s => s + 10 + combo * 2); setTimeout(next, 650) } else setCombo(0)
  }
  if (over) return <div className="q center"><h2>The storm has cleared</h2><Ghost g={ghost} score={score} /><button className="btn" autoFocus onClick={() => T.finish(score)}>Next</button></div>
  const glued = d.steps === 'A1.0' ? d.show : d.full
  return <div className="q storm">
    <Ghost g={ghost} score={score} />
    <p className="label big">{d.en}</p>
    <div className="sky-box">
      <svg className="clouds" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden><path d="M0 0h400v30q-20 24-52 10-22 24-58 6-26 22-62 2-30 24-68 2-32 22-70 0-40 20-90-12z" /></svg>
      <div key={i} lang="kk" className={'drop' + (got !== null ? ' still' : '')} style={{ animationDuration: ms + 'ms' }} onAnimationEnd={e => { if (e.animationName === 'fall') answer(-1) }}>{got === null ? d.show : glued}</div>
      {combo > 1 && <span className="combo">{combo} in a row</span>}
    </div>
    <div className={'buckets n' + d.options.length}>{d.options.map((o, k) => <button key={o} lang="kk" className={got !== null && k === d.answer ? 'good' : got === k ? 'bad' : ''} onClick={() => answer(k)}>{d.steps === 'A1.0' ? o : d.steps === 'A1.3' ? o + '?' : '-' + o}</button>)}</div>
    {got !== null && got !== d.answer && <Verdict ok={false} right={d.steps === 'A1.0' ? `${d.full}: ${d.options[d.answer]}` : d.full} next={next} />}
  </div>
}

// ---------- Word Forge ----------
export function ForgeGame({ ctx, done }: GameProps) {
  const T = useTally(ctx, done)
  const items = useMemo(() => [...G.forge(ctx), ...G.leftovers(ctx, ctx.round.words.filter(G.thingWord), 5)], [ctx])
  return <Steps items={items} done={() => T.finish()} render={(x, next) => 'kind' in x
    ? <QView q={x} onDone={(ok, e) => { T.answer(x.ids, ok, e); next() }} />
    : <Anvil f={x} onDone={(ok, hint) => { T.answer(x.ids, ok, { hint, built: true }); next() }} />} />
}
function Anvil({ f, onDone }: { f: G.Forge; onDone: (ok: boolean, hint: boolean) => void }) {
  const app = useApp()
  const [placed, setPlaced] = useState<number[]>([]), [crack, setCrack] = useState<number | null>(null), [slips, setSlips] = useState(0), [hint, setHint] = useState(false)
  const full = placed.length === f.pieces.length
  const hit = (i: number) => {
    if (full || crack !== null) return
    if (f.tray[i] === f.pieces[placed.length]) { chime('tap', app.prefs.sound); setPlaced([...placed, i]); if (placed.length + 1 === f.pieces.length) speak(f.full) }
    else { setCrack(i); setSlips(s => s + 1); chime('no', app.prefs.sound); setTimeout(() => setCrack(null), 700) }
  }
  return <div className="q">
    <Label>Forge this word</Label>
    <div className="prompt"><h2>{f.en}</h2></div>
    <div className="anvil"><div className="bar-hot" lang="kk">{placed.map((i, k) => <span key={k}>{f.tray[i]}</span>)}{crack !== null && <span className="crack">{f.tray[crack]}</span>}{!full && crack === null && <span className="empty"> </span>}</div>
      <svg viewBox="0 0 240 70" aria-hidden><path d="M20 6h170q34 0 46 14-26 14-66 14h-24q0 14 20 22v10H64V56q22-8 22-22H56Q30 32 20 6z" fill="var(--iron)" /><path d="M20 6h170q34 0 46 14l-4 2Q214 14 186 14H26z" fill="var(--iron-light)" /></svg></div>
    <div className="tiles">{f.tray.map((p, i) => <button key={i} lang="kk" className={'tile wide' + (crack === i ? ' bad' : '')} disabled={placed.includes(i) || full} onClick={() => hit(i)}>{p}</button>)}</div>
    {!full && app.twist !== 'nohints' && !hint && <button className="quiet" onClick={() => setHint(true)}>Hint</button>}
    {!full && hint && <p className="en">The next piece starts with “{f.pieces[placed.length][0]}”.</p>}
    {full && <Verdict ok={slips === 0} close={slips === 0 ? undefined : false} right={f.pieces.join(' · ')} next={() => onDone(slips === 0, hint)} />}
  </div>
}

// ---------- Caravan ----------
export function Caravan({ ctx, done }: GameProps) {
  const T = useTally(ctx, done)
  const items = useMemo(() => [...G.caravan(ctx), ...G.leftovers(ctx, [], 5)], [ctx])
  return <Steps items={items} done={() => T.finish()} render={(x, next) => 'kind' in x
    ? <QView q={x} onDone={(ok, e) => { T.answer(x.ids, ok, e); next() }} />
    : <Camels l={x} onDone={(ok, hint) => { T.answer([G.gid(x.s.step)], ok, { hint, built: true, slip: x.s.id }); next() }} />} />
}
export const Camel = () => <svg viewBox="0 0 100 80" aria-hidden><path d="M12 74V46q0-12 12-13 3-15 11-15t10 13h5q2-13 10-13t11 16q6 1 8-6l3-13q2-9 10-8l8 3q1 5-5 6l-4 1-3 17q-3 12-11 15v25h-6V56H30v18h-6V54l-5 5v15z" fill="var(--camel)" /><path d="M35 18q8 0 10 13h5q2-13 10-13" fill="none" stroke="var(--camel-dark)" strokeWidth="3" /></svg>
function Camels({ l, onDone }: { l: G.Line; onDone: (ok: boolean, hint: boolean) => void }) {
  const { twist } = useApp()
  const [row, setRow] = useState<number[]>([]), [res, setRes] = useState<boolean | null>(null), [help, setHelp] = useState(false)
  const check = () => { setRes(G.sameOrder(row.map(i => l.tray[i]), l.chunks)); speak(l.s.text) }
  const kk = twist === 'kazakh' || twist === 'nohints'
  return <div className="q">
    <Label>Load the camels in order</Label>
    <div className="prompt"><h2>{l.s.en}</h2></div>
    <div className={'caravan' + (res ? ' go' : '')}>{row.length === 0 && <p className="en">Tap the words below. The verb usually goes last.</p>}{row.map(i => <button key={i} lang="kk" disabled={res !== null} onClick={() => setRow(row.filter(x => x !== i))}><span>{l.tray[i]}</span><Camel /></button>)}</div>
    <div className="tiles">{l.tray.map((w, i) => <button key={i} lang="kk" className="tile wide" disabled={row.includes(i) || res !== null} onClick={() => setRow([...row, i])}>{w}</button>)}</div>
    {!kk && !help && res === null && <button className="quiet" onClick={() => setHelp(true)}>Hint</button>}
    {help && res === null && <p className="en" lang="kk">{l.chunks[0]} … {l.chunks.at(-1)}</p>}
    {res === null ? <button className="btn" disabled={!row.length} onClick={check}>Go</button> : <Verdict ok={res} right={l.s.text} next={() => onDone(res, help)} />}
  </div>
}

// ---------- Time Machine ----------
export function TimeMachine({ ctx, done }: GameProps) {
  const T = useTally(ctx, done)
  const items = useMemo(() => {
    const ch = G.timeMachine(ctx)
    return [...ch.flatMap(c => [c.pickVerb, ...c.jumps]), ...G.timeExtras(ctx, ch)]
  }, [ctx])
  return <Steps items={items} done={() => T.finish()} render={(x, next) => 'kind' in x
    ? <QView q={x} onDone={(ok, e) => { T.answer(x.ids, ok, e); next() }} />
    : <JumpView j={x} level={strength(ctx.save, x.ids[0])} onDone={(ok, e) => { T.answer(x.ids, ok, e); next() }} />} />
}
function JumpView({ j, level, onDone }: { j: G.Jump; level: number; onDone: (ok: boolean, x: { hint?: boolean; built?: boolean }) => void }) {
  const { twist } = useApp()
  const [pulled, setPulled] = useState(false), [got, setGot] = useState<string | null>(null), [text, setText] = useState('')
  const typing = level === 2
  const verdict = got === null ? null : typing ? judge(got, j.answer) : got === j.answer ? 'right' : 'wrong'
  // a wrong person or tense is never "close"
  const ok = verdict === 'right' || verdict === 'close' && !j.options.includes(got!)
  const answer = (v: string) => { if (got === null && v.trim()) { setGot(v.trim().toLowerCase()); speak(`${j.who} ${j.answer}`) } }
  return <div className="q">
    <Label>Pull the lever, change the verb</Label>
    <div className={'machine' + (pulled ? ' on' : '')}>
      <p lang="kk" className="was">{j.from}</p>
      <button type="button" className="lever" onClick={() => setPulled(true)} disabled={pulled} aria-label={'Pull the lever: ' + j.lever}><svg viewBox="0 0 90 90" aria-hidden><rect x="15" y="66" width="60" height="16" rx="8" fill="var(--iron)" /><g className="arm"><path d="M45 70V24" stroke="var(--iron-light)" strokeWidth="8" strokeLinecap="round" /><circle cx="45" cy="18" r="13" fill="var(--berry)" /><circle cx="41" cy="14" r="4" fill="#fff" opacity=".5" /></g></svg></button>
      <p className="dial"><b>{twist === 'kazakh' ? j.leverKk : j.lever}</b></p>
      {pulled && <p lang="kk" className="now">{j.who} {got !== null ? j.answer : '…'}</p>}
    </div>
    {!pulled ? <button className="btn" onClick={() => setPulled(true)}>Pull the lever</button> : typing ? <form onSubmit={e => { e.preventDefault(); answer(text) }}>
      <input id="verb" className="field" lang="kk" autoFocus autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} aria-label="The new verb form" value={text} disabled={got !== null} onChange={e => setText(e.target.value)} />
      <KzKeys add={c => setText(t => t + c)} back={() => setText(t => t.slice(0, -1))} />
      {got === null && <button className="btn" disabled={!text}>Check</button>}
    </form> : <div className="opts">{j.options.map(o => <button key={o} lang="kk" disabled={got !== null} className={'opt' + (got !== null && o === j.answer ? ' good' : got === o ? ' bad' : '')} onClick={() => answer(o)}>{o}</button>)}</div>}
    {got !== null && <Verdict ok={ok} close={ok && verdict === 'close'} right={`${j.who} ${j.answer}`} next={() => onDone(ok, { built: typing, hint: verdict === 'close' })} />}
  </div>
}

// ---------- Impostor ----------
export function Impostor({ ctx, done }: GameProps) {
  const T = useTally(ctx, done), items = useMemo(() => G.impostor(ctx), [ctx])
  return <Steps items={items} done={() => T.finish()} render={(x, next) => <LineupView l={x} onDone={ok => { const s = x.rows[x.bad].s; T.answer([G.gid(s.step)], ok, { built: true, slip: s.id }); next() }} />} />
}
function LineupView({ l, onDone }: { l: G.Lineup; onDone: (ok: boolean) => void }) {
  const app = useApp()
  const [cleared, setCleared] = useState<number[]>([]), [found, setFound] = useState(false), [fix, setFix] = useState<number | null>(null)
  const s = l.rows[l.bad].s, ok = found && fix === l.answer && cleared.length === 0
  return <div className="q">
    <Label>{found ? 'Now fix it' : 'Which sentence is wrong?'}</Label>
    <div className="lineup">{l.rows.map((r, i) => <button key={i} lang="kk" disabled={found || cleared.includes(i)} className={found && i === l.bad ? 'caught' : cleared.includes(i) ? 'clear' : ''} onClick={() => { if (i === l.bad) { setFound(true); chime('tap', app.prefs.sound) } else { setCleared([...cleared, i]); chime('no', app.prefs.sound) } }}>
      <svg viewBox="0 0 40 40" aria-hidden><circle cx="20" cy="15" r="9" fill="#efb98d" /><path d="M4 40q0-15 16-15t16 15z" fill="var(--rule)" /><path d="M8 13q12-9 24 0l-3-8q-9-6-18 0z" fill={found && i === l.bad ? 'var(--berry)' : 'var(--deep)'} /></svg>
      <span>{found && i === l.bad && fix !== null ? s.text : r.text}{cleared.includes(i) && <em lang="en"> This one is fine: {r.s.en}</em>}</span></button>)}</div>
    {found && <><p className="en">It should mean: {s.en}</p><div className="opts">{l.fix.map((f, i) => <button key={f} lang="kk" disabled={fix !== null} className={'opt' + (fix !== null && i === l.answer ? ' good' : fix === i ? ' bad' : '')} onClick={() => { setFix(i); speak(s.text) }}>{f}</button>)}</div></>}
    {fix !== null && <Verdict ok={ok} right={s.text} note={!ok && fix === l.answer ? 'Fixed, but it took more than one try to find.' : undefined} next={() => onDone(ok)} />}
  </div>
}

// ---------- Aitys ----------
export function Aitys({ ctx, done }: GameProps) {
  const app = useApp(), T = useTally(ctx, done), qs = useMemo(() => G.quickfire(ctx), [ctx])
  const [i, setI] = useState(0), [me, setMe] = useState(0), [rival, setRival] = useState(0)
  const answered = useRef(false), secs = app.twist === 'fast' ? 9 : 14
  const step = useCallback((ok: boolean, extra = {}) => {
    if (answered.current) return
    answered.current = true
    T.answer(qs[i].ids, ok, { ...extra, slip: qs[i].slip }); if (ok) setMe(m => m + 1)
    if (ctx.r() < 0.66) setRival(x => x + 1)
    setI(n => n + 1)
  }, [T, qs, i, ctx])
  useEffect(() => { answered.current = false }, [i])
  if (i >= qs.length) {
    const won = me >= rival
    return <div className="q center"><h2>{won ? 'You won the aitys' : 'The rival won this time'}</h2><p className="en">{me} to {rival}. {won ? 'The crowd is on its feet.' : 'Every answer you missed will come back this week.'}</p>
      <button className="btn" autoFocus onClick={() => { app.change(s => { s.aitys.push({ day: dayKey(app.now()), won }) }); T.finish(me) }}>Next</button></div>
  }
  return <div className="q">
    <div className="duel"><span>You <b>{me}</b></span><div><i style={{ width: `${(me / qs.length) * 100}%` }} /></div><div className="them"><i style={{ width: `${(rival / qs.length) * 100}%` }} /></div><span>Rival <b>{rival}</b></span></div>
    <TimedChoice key={i} q={qs[i]} secs={secs} onDone={step} />
  </div>
}
function TimedChoice({ q, secs, onDone }: { q: G.ChoiceQ; secs: number; onDone: (ok: boolean, x?: object) => void }) {
  const [late, setLate] = useState(false), box = useRef<HTMLDivElement>(null)
  return <div ref={box}><div className="fuse"><i style={{ animationDuration: secs + 's' }} onAnimationEnd={() => { if (!box.current?.querySelector('.verdict')) setLate(true) }} /></div>
    {late ? <div className="q"><h2 lang={q.promptKk ? 'kk' : 'en'}>{q.prompt}</h2><Verdict ok={false} right={q.slip ? q.say : q.options[q.answer]} note="Time ran out." next={() => onDone(false)} /></div> : <ChoiceView q={q} onDone={onDone} />}</div>
}
export { Ask, Say }
