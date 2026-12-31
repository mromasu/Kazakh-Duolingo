// A bot that plays every game in a real browser with random taps and fails on any error.
// Usage: npm run build && npx vite preview --port 4199 & node scripts/play.mjs [shotsDir] [game ...]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
const [shots, ...only] = process.argv.slice(2)
if (shots) mkdirSync(shots, { recursive: true })
const URL = process.env.URL ?? 'http://localhost:4199/'
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const problems = []
async function open(name, size = { width: 390, height: 844 }) {
  const c = await browser.newContext({ viewport: size, deviceScaleFactor: 1, colorScheme: process.env.DARK ? 'dark' : 'light' }), p = await c.newPage()
  p.on('pageerror', e => problems.push(`${name}: ${e.message}`)); p.on('console', m => m.type() === 'error' && problems.push(`${name}: ${m.text()}`))
  await p.clock.install({ time: process.env.DAY ?? '2027-01-04T10:00:00' }); await p.goto(URL); return p
}
/** Plays correctly, reading each question from the mounted component */
const SMART = () => {
  if (document.documentElement.scrollWidth > innerWidth + 1) return 'WIDE'
  const $ = q => [...document.querySelectorAll('.play ' + q)], ok = $('.verdict .btn')[0]
  if (ok) { if ($('.verdict.no').length) window.__miss = (window.__miss ?? []).concat($('.q')[0].innerText.replace(/\n+/g, ' | ').slice(0, 260)); ok.click(); return 'next' }
  const host = $('.line.cur')[0] ?? $('.q').at(-1); if (!host) return 'none'
  let f = host[Object.keys(host).find(k => k.startsWith('__reactFiber'))], p = null
  const has = x => x && (x.o || x.p?.kind || x.t?.kind || x.d || x.f || x.l || x.j || x.q || x.chat)
  while (f && !(p = has(f.memoizedProps) ? f.memoizedProps : null)) f = f.return
  const click = e => (e?.click(), e ? 'ok' : 'none'), byText = (q, t) => click($(q + ':not(:disabled)').find(b => b.textContent.trim() === t))
  const type = v => { const i = $('.field')[0]; if (i.value) return click($('form .btn')[0]); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); return 'typed' }
  if (p?.l?.right) return byText('.opt', p.l.right)
  if (p?.q) { const q = p.q; if (q.kind === 'choice') return byText('.opt', q.options[q.answer]); if (!q.tiles) return type(q.answer); const w = $('.slot')[0].textContent.trim(); return w === q.answer ? click($('.btn')[0]) : byText('.tile', q.answer[w.length]) }
  if (p?.o) { for (const [k, n] of Object.entries(p.o.want)) { const b = $('.shelf button')[p.o.shelf.findIndex(g => g.key === k)]; if (+(b.querySelector('b')?.textContent ?? 0) < n) return click(b) } return byText('.btn', 'Міне!') }
  if (p?.p?.kind) { const b = $('.shelf button')[p.p.tray.findIndex(g => g.key === p.p.thing.key)]; return click(b.classList.contains('in') ? $(`[aria-label="Place ${p.p.furniture}${p.p.spot}"]`)[0] : b) }
  if (p?.t?.kind) return click($('.town button')[p.t.path[$('.town .good').length]])
  if (p?.d) { const n = $('polyline')[0].getAttribute('points').split(' ').length - 1; return click($('.wheel button')[{ L: 0, S: 1, R: 2 }[p.d.steps[n].m]]) }
  if (p?.f) return byText('.tile', p.f.pieces[$('.bar-hot span:not(.empty)').length])
  if (p?.j) { const j = p.j; if (!$('.machine.on').length) return click($('.lever')[0]); return $('.field').length ? type(j.answer) : byText('.opt', j.answer) }
  if (p?.l?.rows) return $('.caught').length ? byText('.opt', p.l.fix[p.l.answer]) : click($('.lineup button')[p.l.bad])
  if (p?.l?.chunks) { const n = $('.caravan button').length; return n < p.l.chunks.length ? byText('.tile', p.l.chunks[n]) : click($('.btn')[0]) }
  if (p?.chat) { const n = $('.bubble.me').length, t = p.chat.turns[n]; if (!t) return click($('.btn')[0]); if ($('.opts').length) return byText('.opt', t.best.kk); const w = t.best.kk.split(' '), i = $('.slot button').length; return i < w.length ? byText('.tile', w[i]) : click($('.btn')[0]) }
  const any = $('.buckets button, .play .pair:not(:disabled)')
  return click(any.length ? any[Math.floor(Math.random() * any.length)] : $('.btn:not(:disabled)')[0] ?? $('.opt:not(:disabled)')[0])
}
const TAP = () => {
  const vis = e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed'
  const all = [...document.querySelectorAll('.play button:not(:disabled)')].filter(e => vis(e) && !e.classList.contains('x') && !e.classList.contains('say') && !e.closest('.keys'))
  if (document.documentElement.scrollWidth > innerWidth + 1) return 'WIDE'
  const f = document.querySelector('.play .field:not(:disabled)')
  if (f && !f.value) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(f, 'барамын'); f.dispatchEvent(new Event('input', { bubbles: true })); return 'typed' }
  const main = all.filter(e => e.closest('.verdict') || e.classList.contains('btn'))
  const rest = all.filter(e => !main.includes(e) && !e.classList.contains('quiet') && !e.closest('.log') && !(e.closest('.line')))
  const b = main.length && (Math.random() < .45 || !rest.length) ? main.at(-1) : rest[Math.floor(Math.random() * rest.length)]
  b?.click(); return b ? b.className || b.textContent : 'none'
}
async function drive(p, name, over, secs = 45) {
  const t0 = Date.now(); let n = 0, wide = false, last = ''
  while (Date.now() - t0 < secs * 1000) {
    if (await p.evaluate(over)) return n
    last = await p.evaluate(process.env.SMART ? SMART : TAP); n++
    if (last === 'WIDE' && !wide) { wide = true; problems.push(name + ': page wider than the screen'); break }
    if (shots && [2, 6, 15].includes(n)) await p.screenshot({ path: `${shots}/${name}-${n}.png` })
    await p.clock.runFor(700); await p.waitForTimeout(25)
  }
  problems.push(`${name}: did not finish (last: ${last})`); if (shots) await p.screenshot({ path: `${shots}/${name}-stuck.png` })
}
const titles = ['Pair Race', 'Ending Storm', 'Messages', 'Caravan', 'Episode', 'Bazaar', 'Detective', 'Impostor', 'Yurt', 'Word Forge', 'Taxi', 'Time Machine', 'Aitys'].filter(t => !only.length || only.includes(t))
const level = Number(process.env.TOPICS ?? 0)
await Promise.all([...titles.map(async t => {
  const p = await open(t); await p.click('.opt')
  if (level) { await p.click('nav button:nth-child(3)'); for (let i = 0; i < level; i++) await p.click('text=Open 5 more topics'); await p.click('.x') }
  await p.click('nav button:nth-child(1)'); await p.click(`.games button:has(b:text-is("${t}"))`)
  const n = await drive(p, t.replace(/ /g, ''), () => /\d+ of \d+$/.test(document.querySelector('.q.center h1')?.textContent ?? ''))
  for (const m of await p.evaluate(() => window.__miss ?? [])) console.log('  marked wrong:', t, m)
  if (n) console.log(t, 'finished after', n, 'taps:', await p.textContent('.q.center h1'))
}), ...((only.length && only[0] !== 'run') || process.env.NORUN ? [] : [(async () => {
  const p = await open('run'); if (shots) await p.screenshot({ path: `${shots}/welcome.png` }); await p.click('.opt')
  if (shots) await p.screenshot({ path: `${shots}/home.png` })
  await p.click('.btn.huge')
  const n = await drive(p, 'run', () => !!document.querySelector('.finish'), 60)
  if (n) { console.log('whole run finished after', n, 'taps'); if (shots) await p.screenshot({ path: `${shots}/finish.png` }); await p.click('text=See you tomorrow'); console.log('home says:', await p.textContent('.home p')); await p.reload(); console.log('after reload:', await p.textContent('.home p')); for (let d = 2; d <= Number(process.env.DAYS ?? 1); d++) { await p.click('nav button:nth-child(3)'); await p.click('text=Jump one day'); if (d % 3 === 0) await p.click('text=Open 5 more topics'); await p.click('.x'); await p.click('.btn.huge'); const m = await drive(p, 'day' + d, () => !!document.querySelector('.finish'), 40); if (!m) break; console.log('day', d, 'finished,', (await p.textContent('.sheet')).slice(0, 160)); await p.click('text=See you tomorrow') } console.log('missed while playing right:', await p.evaluate(() => (window.__miss ?? []).join('\n'))); console.log('keys:', await p.evaluate(() => Object.keys(localStorage).join())) }
})()])])
await browser.close()
console.log(problems.length ? 'PROBLEMS\n' + [...new Set(problems)].join('\n') : 'no errors'); process.exit(problems.length ? 1 : 0)
