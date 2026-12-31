import { useEffect, useMemo, useRef, useState } from 'react'
import { chime, speak, useApp } from '../app'
import { STORY, WORD, type Chat, type SceneLine, type Turn } from '../data'
import { dayKey } from '../core/store'
import { shuffle } from '../core/planner'
import { strength } from '../core/store'
import { Ask, Label, QView, Say, Steps, Verdict, useTally, type GameProps } from '../ui/bits'
import * as G from './gen'

/** Bazaar, Yurt and Taxi share one loop of staged tasks and questions */
export function SceneGame({ ctx, done }: GameProps) {
  const T = useTally(ctx, done)
  const items = useMemo(() => (ctx.round.game === 'bazaar' ? G.bazaar(ctx) : ctx.round.game === 'yurt' ? G.yurt(ctx) : G.taxi(ctx)), [ctx])
  return <Steps<G.Task> items={items} done={() => T.finish()} render={(x, next) => {
    const end = (ok: boolean, e = {}) => { T.answer(x.ids, ok, e); next() }
    switch (x.kind) {
      case 'order': return <OrderView o={x} onDone={end} />
      case 'place': return <PlaceView p={x} onDone={end} />
      case 'trip': return <TripView t={x} onDone={end} />
      case 'drive': return <DriveView d={x} onDone={end} />
      default: return <QView q={x} onDone={end} />
    }
  }} />
}
type End = (ok: boolean, x?: { hint?: boolean; built?: boolean }) => void

function Customer({ n }: { n: number }) {
  const hue = ['#d6264f', '#2266cc', '#2c9a4b', '#8a4fbf'][n % 4]
  return <svg className="customer" viewBox="0 0 90 100" aria-hidden><path d="M8 100q0-34 37-34t37 34z" fill={hue} /><path d="M38 60h14v14q-7 6-14 0z" fill="#d99a6c" /><ellipse cx="45" cy="42" rx="20" ry="23" fill="#efb98d" /><path d="M23 38q0-26 22-26t22 26q-8-10-22-10T23 38z" fill="#2b1d1a" /><path d="M22 27q23-18 46 0l-4-13Q45 0 26 14z" fill="#fff" /><path d="M24 24q21-14 42 0" fill="none" stroke={hue} strokeWidth="3" /><circle cx="37" cy="43" r="2.4" /><circle cx="53" cy="43" r="2.4" /><path d="M38 53q7 6 14 0" fill="none" stroke="#8d4b32" strokeWidth="2.4" strokeLinecap="round" /></svg>
}
function OrderView({ o, onDone }: { o: G.Order; onDone: End }) {
  const app = useApp()
  const [cart, setCart] = useState<Record<string, number>>({}), [res, setRes] = useState<boolean | null>(null), [hint, setHint] = useState(false)
  const n = Object.values(cart).reduce((a, b) => a + b, 0)
  const give = () => { const keys = new Set([...Object.keys(cart).filter(k => cart[k]), ...Object.keys(o.want)]); const ok = [...keys].every(k => (cart[k] ?? 0) === (o.want[k] ?? 0)); setRes(ok); speak(ok ? 'Рақмет!' : o.ask) }
  const face = useMemo(() => o.ask.length, [o])
  return <div className="q">
    <Label>Serve your customer</Label>
    <div className="counter"><Customer n={face} /><Ask kk={o.ask} en={o.en} onHint={() => setHint(true)} /></div>
    <div className="awning" aria-hidden />
    <div className="shelf">{o.shelf.map(g => <button key={g.key} disabled={res !== null} className={cart[g.key] ? 'in' : ''} aria-label={(g.label || g.key) + (cart[g.key] ? `, ${cart[g.key]} in the basket` : '')} onClick={() => { chime('tap', app.prefs.sound); setCart({ ...cart, [g.key]: ((cart[g.key] ?? 0) + 1) % 10 }) }}>
      <span className="emoji" style={g.tint ? { background: g.tint, borderRadius: 14, boxShadow: 'inset 0 0 0 2px #0002' } : undefined}>{g.emoji ?? '📦'}</span>{!g.emoji || g.key.startsWith('p') ? <small>{g.label}</small> : app.save.mem[g.key]?.days.length ? null : <small>{g.label}</small>}{!!cart[g.key] && <b>{cart[g.key]}</b>}</button>)}</div>
    {res === null ? <div className="row"><button className="btn ghosty" disabled={!n} onClick={() => setCart({})}>Empty basket</button><button className="btn" disabled={!n} onClick={give} lang="kk">Міне!</button></div>
      : <Verdict ok={res} right={o.en} next={() => onDone(res, { hint })} />}
  </div>
}

// ---------- Yurt ----------
const XY: Record<string, Partial<Record<G.Spot, [number, number]>>> = {
  үстел: { on: [100, 88], under: [100, 142], beside: [36, 146] },
  төсек: { on: [262, 92], under: [262, 150], beside: [184, 146] },
  сандық: { on: [414, 80], inside: [414, 116], front: [414, 168] },
}
function PlaceView({ p, onDone }: { p: G.Place; onDone: End }) {
  const [thing, setThing] = useState<string | null>(null), [spot, setSpot] = useState<string | null>(null), [hint, setHint] = useState(false)
  const deep = p.spot !== 'on' || p.furniture === 'сандық' || p.ids.includes('g:A2.2')
  const res = spot === null ? null : thing === p.thing.key && spot === p.furniture + p.spot
  const spots = Object.entries(XY).flatMap(([f, m]) => Object.entries(m).filter(([s]) => deep || s === 'on').map(([s, [x, y]]) => ({ id: f + s, x, y })))
  const target = XY[p.furniture][p.spot]!
  return <div className="q">
    <Label>Put it in its place</Label>
    <Ask kk={p.ask} en={p.en} onHint={() => setHint(true)} />
    <div className="room">
      <svg viewBox="0 0 480 200" aria-hidden>
        <path d="M0 200V70Q240-40 480 70v130z" fill="var(--room)" /><g stroke="var(--lattice)" strokeWidth="3" opacity=".55">{Array.from({ length: 13 }, (_, i) => <path key={i} d={`M${i * 40 - 20} 128l40-66M${i * 40 + 20} 128l-40-66`} />)}</g>
        <path d="M0 126h480v10H0z" fill="var(--berry)" /><path d="M0 129h480" stroke="var(--gold)" strokeWidth="3" strokeDasharray="10 8" /><path d="M0 136h480v64H0z" fill="var(--rug)" /><path d="M40 188q40-26 80 0t80 0 80 0 80 0 80 0" fill="none" stroke="var(--gold)" strokeWidth="3" opacity=".7" />
        <g><rect x="58" y="106" width="86" height="10" rx="4" fill="#a8622c" /><path d="M66 116v44M136 116v44" stroke="#7d4520" strokeWidth="8" strokeLinecap="round" /></g>
        <g><rect x="212" y="112" width="104" height="22" rx="6" fill="#3f7fc4" /><rect x="214" y="100" width="34" height="16" rx="7" fill="#fff" /><path d="M210 84v74M318 104v54" stroke="#7d4520" strokeWidth="8" strokeLinecap="round" /></g>
        <g><rect x="376" y="98" width="78" height="48" rx="6" fill="#b3372f" /><path d="M376 114h78" stroke="var(--gold)" strokeWidth="4" /><rect x="408" y="108" width="14" height="14" rx="3" fill="var(--gold)" /></g>
      </svg>
      {(['үстел', 'төсек', 'сандық'] as const).map((f, i) => <span key={f} lang="kk" className="tag" style={{ left: `${[21, 55, 86.5][i]}%` }}>{f}</span>)}
      {spots.map(s => <button key={s.id} className={'spot' + (res !== null && s.id === p.furniture + p.spot ? ' good' : spot === s.id ? ' bad' : '')} style={{ left: `${(s.x / 480) * 100}%`, top: `${(s.y / 200) * 100}%` }} disabled={!thing || res !== null} aria-label={'Place ' + s.id} onClick={() => { setSpot(s.id); speak(p.ask) }}>{spot === s.id && res ? p.thing.emoji : ''}</button>)}
      {res === false && <span className="placed" style={{ left: `${(target[0] / 480) * 100}%`, top: `${(target[1] / 200) * 100}%` }}>{p.thing.emoji}</span>}
    </div>
    <div className="shelf three">{p.tray.map(g => <button key={g.key} disabled={res !== null} className={thing === g.key ? 'in' : ''} aria-label={g.label} aria-pressed={thing === g.key} onClick={() => setThing(g.key)}><span className="emoji">{g.emoji}</span><ItemName g={g} /></button>)}</div>
    {res === null ? <p className="en">{thing ? 'Now tap the place.' : 'Pick the thing, then tap a circle.'}</p> : <Verdict ok={res} right={p.en} next={() => onDone(res, { hint })} />}
  </div>
}
function ItemName({ g }: { g: G.Good }) { const { save } = useApp(); return save.mem[g.key]?.days.length ? null : <small>{g.label}</small> }

// ---------- Taxi ----------
function TripView({ t, onDone }: { t: G.Trip; onDone: End }) {
  const { save } = useApp()
  const [path, setPath] = useState<number[]>([]), [hint, setHint] = useState(false)
  const wrongAt = path.findIndex((p, i) => p !== t.path[i]), res = wrongAt >= 0 ? false : path.length === t.path.length ? true : null
  const car = path.length ? t.places[path.at(-1)!] : null
  return <div className="q">
    <Label>Drive the passenger</Label>
    <Ask kk={t.ask} en={t.en} onHint={() => setHint(true)} />
    <div className="town">{t.places.map((p, i) => <button key={p.w} lang="kk" style={{ gridColumn: p.x + 1, gridRow: p.y + 1 }} disabled={res !== null || path.includes(i)} className={path.includes(i) ? (wrongAt >= 0 && path[wrongAt] === i ? 'bad' : 'good') : ''} onClick={() => setPath([...path, i])}><span className="emoji">{p.emoji}</span>{Object.keys(save.mem).some(k => k.endsWith(':' + p.w) && save.mem[k].days.length) ? null : <small lang="en">{p.label}</small>}</button>)}
      <span className="car" style={{ left: `${((car?.x ?? 1) + 0.5) * 33.33}%`, top: `${((car?.y ?? 1) + 0.5) * 33.33}%` }} aria-hidden>🚕</span></div>
    {res === null ? <p className="en">{path.length ? 'Now tap where to go next.' : 'Tap where the trip starts, then where it goes.'}</p> : <Verdict ok={res} right={t.en} next={() => onDone(res, { hint })} />}
  </div>
}
function DriveView({ d, onDone }: { d: G.Drive; onDone: End }) {
  const app = useApp()
  const [n, setN] = useState(0), [bad, setBad] = useState(false), [hint, setHint] = useState(false)
  const end = n === d.steps.length || bad
  // the car drives on a small grid; heading 0 = up, clockwise
  const pts = useMemo(() => {
    let x = 0, y = 0, h = 0; const out = [{ x, y, h: 0 }]
    for (const s of d.steps) { if (s.m !== 'S') h += s.m === 'R' ? 1 : -1; const k = ((h % 4) + 4) % 4; x += [0, 1, 0, -1][k]; y += [-1, 0, 1, 0][k]; out.push({ x, y, h }) }
    return out
  }, [d])
  const minX = Math.min(...pts.map(p => p.x)), minY = Math.min(...pts.map(p => p.y)), W = Math.max(...pts.map(p => p.x)) - minX + 1, H = Math.max(...pts.map(p => p.y)) - minY + 1
  const px = (p: { x: number; y: number }) => [(p.x - minX) * 70 + 45, (p.y - minY) * 70 + 45]
  const go = (m: G.Move) => { if (end) return; if (d.steps[n].m === m) { chime('tap', app.prefs.sound); setN(n + 1) } else setBad(true) }
  const [cx, cy] = px(pts[n])
  return <div className="q">
    <Label>Follow the directions</Label>
    <Ask kk={d.ask} en={d.en} onHint={() => setHint(true)} />
    <div className="drive"><svg viewBox={`0 0 ${Math.max(W, 3) * 70 + 20} ${Math.max(H, 2) * 70 + 20}`} aria-hidden>
      {Array.from({ length: Math.max(W, 3) + 1 }, (_, i) => <path key={'v' + i} d={`M${i * 70 + 45 - 0} 0v900`} stroke="var(--road)" strokeWidth="26" />)}{Array.from({ length: Math.max(H, 2) + 1 }, (_, i) => <path key={'h' + i} d={`M0 ${i * 70 + 45}h900`} stroke="var(--road)" strokeWidth="26" />)}
      <polyline points={pts.slice(0, n + 1).map(p => px(p).join()).join(' ')} fill="none" stroke="var(--gold)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <g style={{ transform: `translate(${cx}px,${cy}px) rotate(${pts[n].h * 90}deg)`, transition: 'transform .35s' }}><rect x="-10" y="-17" width="20" height="34" rx="7" fill="var(--gold)" stroke="#5b4300" strokeWidth="2" /><rect x="-7" y="-9" width="14" height="8" rx="2" fill="#23405a" /><rect x="-7" y="7" width="14" height="5" rx="2" fill="#23405a" /></g></svg></div>
    {end ? <Verdict ok={!bad} right={bad ? `${d.steps[n].kk} = ${d.steps[n].en}` : undefined} next={() => onDone(!bad, { hint })} />
      : <div className="wheel"><button onClick={() => go('L')} aria-label="Turn left">↰</button><button onClick={() => go('S')} aria-label="Go straight">↑</button><button onClick={() => go('R')} aria-label="Turn right">↱</button></div>}
  </div>
}

// ---------- Detective ----------
const COAT: Record<string, string> = { қызыл: '#d6264f', көк: '#2266cc', жасыл: '#2c9a4b' }
function Face({ s }: { s: G.Suspect }) {
  const hair = s.hair === 'қара' ? '#241a1c' : '#d9a437', y = 22 - s.height * 3.4
  return <svg viewBox="0 0 100 120" aria-hidden><path d="M88 12v96" stroke="var(--rule)" strokeWidth="2" />{[0, 1, 2, 3, 4, 5].map(i => <path key={i} d={`M84 ${22 + i * 15}h8`} stroke="var(--rule)" strokeWidth="2" />)}
    <g transform={`translate(0 ${y})`}>{s.long && <path d="M22 40q0-30 26-30t26 30v44H22z" fill={hair} />}<path d="M10 150V96q0-22 38-22t38 22v54z" fill={COAT[s.coat]} /><path d="M41 62h14v16q-7 6-14 0z" fill="#d99a6c" /><ellipse cx="48" cy="44" rx="20" ry="23" fill="#efb98d" /><path d="M27 42q-1-30 21-30t21 30q-6-13-21-13T27 42z" fill={hair} /><circle cx="40" cy="45" r="2.5" /><circle cx="56" cy="45" r="2.5" /><path d="M42 56q6 4 12 0" fill="none" stroke="#8d4b32" strokeWidth="2.4" strokeLinecap="round" />{s.hat && <><path d="M24 25q24-14 48 0l-5-18q-19-10-38 0z" fill="#fff" stroke="#23262b" strokeWidth="1.5" /><path d="M25 22q23-12 46 0" fill="none" stroke="var(--gold)" strokeWidth="4" /></>}</g></svg>
}
export function Detective({ ctx, done }: GameProps) {
  const T = useTally(ctx, done), { save, twist } = useApp()
  const c = useMemo(() => G.detective(ctx), [ctx]), extras = useMemo(() => G.detectiveExtras(ctx), [ctx])
  const [n, setN] = useState(0), [gone, setGone] = useState<boolean[]>(c.suspects.map(() => false)), [marks, setMarks] = useState<number[]>([]), [res, setRes] = useState<boolean | null>(null), [hint, setHint] = useState(false), [phase, setPhase] = useState<'case' | 'found' | 'extra'>('case')
  const clue = c.clues[n], past = ctx.round.top >= 15
  if (phase === 'extra') return <Steps items={extras} done={() => T.finish()} render={(q, next) => <QView q={q} onDone={(ok, e) => { T.answer(q.ids, ok, e); next() }} />} />
  const check = () => { const ok = c.suspects.every((_, i) => marks.includes(i) === clue.out[i]); setRes(ok); T.answer(clue.ids, ok, { hint }) }
  const next = () => { setGone(g => g.map((x, i) => x || clue.out[i])); setMarks([]); setRes(null); setHint(false); if (n + 1 >= c.clues.length) setPhase('found'); else setN(n + 1) }
  const met = (kk: string) => Object.keys(save.mem).some(k => k.endsWith(':' + kk) && save.mem[k].days.length)
  return <div className="q">
    {phase === 'case' ? <><Label>Cross out everyone who does not fit</Label><p className="en">The key is gone. Clue {n + 1} of {c.clues.length}</p><Ask kk={clue.kk} en={clue.en} onHint={() => setHint(true)} /></> : <><p className="label">Case closed</p><h2 lang="kk">Кілтті {c.suspects[c.culprit].name} алды!</h2></>}
    <div className="suspects">{c.suspects.map((s, i) => { const out = gone[i] || (phase === 'case' && marks.includes(i)); return <button key={s.name} disabled={gone[i] || res !== null || phase !== 'case'} aria-pressed={out} className={(out ? 'out' : '') + (gone[i] ? ' gone' : '') + (res === false && clue.out[i] !== marks.includes(i) ? ' bad' : '') + (phase === 'found' && i === c.culprit ? ' good' : '')} onClick={() => setMarks(marks.includes(i) ? marks.filter(x => x !== i) : [...marks, i])}>
      <Face s={s} /><b lang="kk">{s.name}</b><small lang="kk">{s.job}</small>{!met(s.job) && twist !== 'nohints' && <small className="gloss">{WORD_BY(s.job)}</small>}{past && <small lang="kk">кеше: {s.place}</small>}</button> })}</div>
    {phase === 'found' ? <button className="btn" autoFocus onClick={() => (extras.length ? setPhase('extra') : T.finish())}>Next</button>
      : res === null ? <button className="btn" onClick={check}>{marks.length ? `Cross out ${marks.length}` : 'Nobody can be ruled out'}</button>
        : <Verdict ok={res} right={clue.en} note={clue.rumour ? 'The ending -ыпты means the speaker only heard it, so it proves nothing.' : undefined} next={next} />}
  </div>
}
const WORD_BY = (kk: string) => { for (const w of WORD.values()) if (w.kk === kk) return w.short; return '' }

// ---------- Messages ----------
export function Messages({ ctx, done }: GameProps) {
  const T = useTally(ctx, done), chats = useMemo(() => G.chatsFor(ctx), [ctx]), extra = useMemo(() => [...G.sentencesFor(ctx, 2).map(s => G.gapQ(s, ctx.r)), ...G.leftovers(ctx, [], 8)], [ctx])
  const items: (Chat | G.Q)[] = [...chats, ...extra]
  return <Steps items={items} done={() => T.finish()} render={(x, next) => 'turns' in x ? <ChatView chat={x} build={strength(ctx.save, G.gid(x.step)) > 0} r={ctx.r} onTurn={(ok, e) => T.answer([G.gid(x.step)], ok, e)} onDone={next} /> : <QView q={x} onDone={(ok, e) => { T.answer(x.ids, ok, e); next() }} />} />
}
function Mood({ v }: { v: number }) {
  return <svg className="mood" viewBox="0 0 40 40" role="img" aria-label={v > 0 ? 'pleased' : v < 0 ? 'annoyed' : 'calm'}><circle cx="20" cy="20" r="18" fill={v < 0 ? '#e8806c' : 'var(--gold)'} /><circle cx="14" cy="17" r="2.6" fill="#3a2a00" /><circle cx="26" cy="17" r="2.6" fill="#3a2a00" /><path d={v > 0 ? 'M11 24q9 10 18 0' : v < 0 ? 'M12 29q8-8 16 0' : 'M13 27h14'} fill="none" stroke="#3a2a00" strokeWidth="2.6" strokeLinecap="round" /></svg>
}
function ChatView({ chat, build, r, onTurn, onDone }: { chat: Chat; build: boolean; r: () => number; onTurn: (ok: boolean, x: { hint?: boolean; built?: boolean }) => void; onDone: () => void }) {
  const [log, setLog] = useState<{ me: boolean; kk: string; en: string }[]>([]), [n, setN] = useState(0), [mood, setMood] = useState(0), end = useRef<HTMLDivElement>(null)
  const t = chat.turns[n]
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [log, n])
  useEffect(() => { if (t) speak(t.them) }, [t])
  return <div className="q chat">
    <header><Mood v={mood} /><div><b lang="kk">{chat.who}</b><small>{chat.role}</small></div></header>
    <div className="log">{log.map((m, i) => <Bubble key={i} {...m} />)}{t && <Bubble me={false} kk={t.them} en={t.themEn} />}<div ref={end} /></div>
    {t ? <TurnView key={n} t={t} build={build} r={r} onDone={(ok, x) => { onTurn(ok, x); setMood(m => Math.max(-1, Math.min(1, m + (ok ? 1 : -1)))); setLog([...log, { me: false, kk: t.them, en: t.themEn }, { me: true, kk: t.best.kk, en: t.best.note }]); setN(n + 1) }} />
      : <button className="btn" autoFocus onClick={onDone}>Next</button>}
  </div>
}
function Bubble({ me, kk, en }: { me: boolean; kk: string; en: string }) {
  const [open, setOpen] = useState(false)
  return <div className={'bubble' + (me ? ' me' : '')}><button type="button" onClick={() => setOpen(!open)}><span lang="kk">{kk}</span>{open && <small>{en}</small>}</button>{!me && <Say text={kk} />}</div>
}
function TurnView({ t, build, r, onDone }: { t: Turn; build: boolean; r: () => number; onDone: (ok: boolean, x: { built?: boolean }) => void }) {
  const opts = useMemo(() => shuffle([{ ...t.best, good: true }, ...t.weak.map(w => ({ ...w, good: false }))], r), [t, r])
  const words = t.best.kk.split(' '), canBuild = build && words.length >= 3
  const tray = useMemo(() => shuffle([...words, ...t.weak.flatMap(w => w.kk.split(' ')).filter(w => !words.includes(w)).slice(0, 2)], r), [t]) // eslint-disable-line react-hooks/exhaustive-deps
  const [got, setGot] = useState<number | null>(null), [row, setRow] = useState<number[]>([]), [res, setRes] = useState<boolean | null>(null)
  if (canBuild) return <>
    <p className="label">{t.task}</p>
    <div className="slot words" lang="kk">{row.map(i => <button key={i} disabled={res !== null} onClick={() => setRow(row.filter(x => x !== i))}>{tray[i]}</button>)}</div>
    <div className="tiles">{tray.map((w, i) => <button key={i} lang="kk" className="tile wide" disabled={row.includes(i) || res !== null} onClick={() => setRow([...row, i])}>{w}</button>)}</div>
    {res === null ? <button className="btn" disabled={!row.length} onClick={() => { setRes(row.map(i => tray[i]).join(' ') === t.best.kk); speak(t.best.kk) }}>Send</button> : <Verdict ok={res} right={t.best.kk} next={() => onDone(res, { built: true })} />}
  </>
  const ok = got !== null && opts[got].good
  return <><p className="label">{t.task}</p>
    <div className="opts one">{opts.map((o, i) => <button key={i} lang="kk" className={'opt' + (got !== null && o.good ? ' good' : got === i ? ' bad' : '')} disabled={got !== null} onClick={() => { setGot(i); speak(o.kk) }}>{o.kk}</button>)}</div>
    {got !== null && <Verdict ok={ok} right={t.best.kk} note={ok ? undefined : opts[got].note + '.'} next={() => onDone(ok, {})} />}</>
}

// ---------- Episode ----------
export function Episode({ ctx, done }: GameProps) {
  const T = useTally(ctx, done), app = useApp()
  const today = dayKey(app.now())
  const [idx] = useState(() => (app.save.episodeDay === today && app.save.episode > 0 && app.prefs.mode === 'real' ? app.save.episode - 1 : app.save.episode))
  const scene = STORY[idx % STORY.length], before = idx > 0 ? STORY[(idx - 1) % STORY.length] : null
  const prev = before?.choices[app.save.choices[idx - 1] ?? 0]
  const missed = useMemo(() => {
    const ids = (app.save.pending?.missed ?? []).filter(id => id.startsWith('w:') && WORD.has(id)).slice(0, 5)
    return ids.map(id => G.typeable(WORD.get(id)!) && ctx.r() < 0.5 ? G.spell(WORD.get(id)!, ctx.r, false) : G.wordChoice(WORD.get(id)!, ctx.r))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [part, setPart] = useState<'words' | 'story'>(missed.length ? 'words' : 'story'), [n, setN] = useState(0), [picked, setPicked] = useState<number | null>(null)
  if (part === 'words') return <><p className="label big">First, words you missed today</p><Steps items={missed} done={() => setPart('story')} render={(q, next) => <QView q={q} onDone={(ok, e) => { T.answer(q.ids, ok, e); next() }} />} /></>
  const line = scene.lines[n], step = G.gid(scene.step)
  const choose = (i: number) => {
    setPicked(i); speak(scene.choices[i].kk)
    app.change(s => { s.choices[idx] = i; if (s.episode === idx) { s.episode = idx + 1; s.episodeDay = today } })
  }
  return <div className="q story">
    <header><h2 lang="kk">{scene.title}</h2><p className="en">{idx >= STORY.length ? 'Second telling. ' : ''}Episode {scene.n}: {scene.titleEn}</p></header>
    {prev && <Line kk={prev.next} en={prev.nextEn} old />}
    {scene.lines.slice(0, n).map((l, i) => <Line key={i} kk={l.text} en={l.en} />)}
    {line ? <StoryLine key={n} l={line} r={ctx.r} onDone={(ok, asked) => { if (asked) T.answer([step], ok); setN(n + 1) }} />
      : <div className="fork">{picked === null ? <><p className="label">What do you do?</p>{scene.choices.map((c, i) => <button key={i} className="opt" onClick={() => choose(i)}><span lang="kk">{c.kk}</span><small>{c.en}</small></button>)}</> : <><Line kk={scene.choices[picked].kk} en={scene.choices[picked].en} /><p className="tbc" lang="kk">Жалғасы бар...</p><p className="en">To be continued{app.prefs.mode === 'real' ? ' tomorrow' : ''}</p><button className="btn" autoFocus onClick={() => T.finish()}>Next</button></>}</div>}
  </div>
}
function Line({ kk, en, old }: { kk: string; en: string; old?: boolean }) {
  const [open, setOpen] = useState(!!old)
  return <div className={'line' + (old ? ' old' : '')}><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><span lang="kk">{kk}</span>{open && <small>{en}</small>}</button><Say text={kk} /></div>
}
function StoryLine({ l, r, onDone }: { l: SceneLine; r: () => number; onDone: (ok: boolean, asked: boolean) => void }) {
  const opts = useMemo(() => shuffle([l.right, ...l.wrong], r), [l, r]), [got, setGot] = useState<string | null>(null)
  if (!l.right) return <><Line kk={l.text} en={l.en} /><button className="btn" autoFocus onClick={() => onDone(true, false)}>Next</button></>
  return <><p className="line cur" lang="kk">{l.before}<span className="gap">{got !== null ? l.right : ' '}</span>{l.after}</p><p className="en">{l.en}</p>
    <div className="opts">{opts.map(o => <button key={o} lang="kk" disabled={got !== null} className={'opt' + (got !== null && o === l.right ? ' good' : got === o ? ' bad' : '')} onClick={() => { setGot(o); speak(l.text) }}>{o}</button>)}</div>
    {got !== null && <Verdict ok={got === l.right} right={l.text} next={() => onDone(got === l.right, true)} />}</>
}
