// Draws assets/streak.svg (daily contribution streak) in the ansh.awasthy.me theme.
// Runs daily from .github/workflows/streak.yml; locally: GITHUB_TOKEN=$(gh auth token) node scripts/streak.mjs
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { writeFile } from 'node:fs/promises'
import process from 'node:process'

const LOGIN = 'anshawasthy'

// Current streak counts back from today; a day with no contributions yet today doesn't break it.
export const streaks = (days) => {
  let longest = 0, run = 0
  for (const d of days) { run = d.count ? run + 1 : 0; longest = Math.max(longest, run) }
  let i = days.length - 1
  if (i >= 0 && !days[i].count) i--
  let current = 0
  while (i >= 0 && days[i].count) { current++; i-- }
  return { current, longest }
}
const t = (counts) => streaks(counts.map((count) => ({ count })))
assert.deepEqual(t([1, 1, 0, 1, 1, 1]), { current: 3, longest: 3 })
assert.deepEqual(t([1, 1, 1, 0, 2, 0]), { current: 1, longest: 3 })
assert.deepEqual(t([0, 0]), { current: 0, longest: 0 })

const token = process.env.GITHUB_TOKEN
assert(token, 'GITHUB_TOKEN is required')
const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { authorization: `bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ query: `{ user(login: "${LOGIN}") { contributionsCollection { contributionCalendar {
    totalContributions weeks { contributionDays { date contributionCount } } } } } }` }),
})
const json = await res.json()
assert(res.ok && !json.errors, `GitHub API: ${res.status} ${JSON.stringify(json.errors)}`)
const cal = json.data.user.contributionsCollection.contributionCalendar
const weeks = cal.weeks.map((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })))
const days = weeks.flat()
const { current, longest } = streaks(days)
const streakDates = new Set(days.slice(days.length - current - (days.at(-1).count ? 0 : 1)).filter((d) => d.count).map((d) => d.date))

// ---- theme (same tokens as the README artwork) ----
const c = { bg: '#0a0a0a', fg: '#ededed', muted: '#8c8c8c', line: '#262626', empty: '#171717' }
const levels = ['#74291f', '#b0452d', '#d9592a', '#f07a35', '#f5b990']
const max = Math.max(1, ...days.map((d) => d.count))
const level = (n) => levels[Math.min(4, Math.floor((n / max) * 5))]
const B = "'B',system-ui,sans-serif", M = "'M',ui-monospace,monospace"
const text = (x, y, s, { f = B, size = 24, fill = c.fg, w = 400, ls = 0, anchor = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-family="${f}" font-size="${size}" font-weight="${w}" letter-spacing="${ls}" fill="${fill}" text-anchor="${anchor}">${s}</text>`
const eyebrow = (x, y, s, anchor) => text(x, y, s.toUpperCase(), { f: M, size: 17, fill: c.muted, ls: 2, anchor })
const updated = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })

const stat = (x, n, label, big) => `${text(x, 190, n, { size: big ? 132 : 84, w: 700, ls: big ? -5 : -3, fill: big ? 'url(#spec)' : c.fg })}
${eyebrow(x + 4, 228, label)}`

const cell = 17, gap = 4, gx = 40, gy = 290
const grid = weeks.map((w, wi) => w.map((d) => {
  const dow = new Date(d.date + 'T00:00:00Z').getUTCDay()
  const live = streakDates.has(d.date)
  return `<rect x="${gx + wi * (cell + gap)}" y="${gy + dow * (cell + gap)}" width="${cell}" height="${cell}" rx="3" fill="${d.count ? level(d.count) : c.empty}"${live ? ` class="live" style="animation-delay:${(((wi * 7 + dow) % 20) * 0.08).toFixed(2)}s"` : ''}><title>${d.date}: ${d.count}</title></rect>`
}).join('')).join('')
const H = gy + 7 * (cell + gap) + 66

const body = `<rect width="1200" height="${H}" fill="${c.bg}"/>
<rect width="1200" height="${H}" fill="url(#grid)"/>
<circle cx="64" cy="68" r="5" fill="url(#spec)"/>${eyebrow(80, 74, 'Daily streak')}${eyebrow(1160, 74, `Updated ${updated}`, 'end')}
${stat(40, String(current), current === 1 ? 'day current streak' : 'days current streak', true)}
${stat(470, String(longest), 'longest streak')}
${stat(810, String(cal.totalContributions), 'contributions · 12 months')}
<rect x="40" y="256" width="1120" height="2" fill="${c.line}"/>
${grid}
${eyebrow(40, H - 22, 'Less')}${levels.map((l, i) => `<rect x="${112 + i * 24}" y="${H - 37}" width="17" height="17" rx="3" fill="${l}"/>`).join('')}${eyebrow(240, H - 22, 'More')}
${eyebrow(1160, H - 22, current ? 'Keep the chain going ↗' : 'Start a new chain today', 'end')}`

// Fonts: Google Fonts subset to exactly the glyphs drawn, embedded so GitHub renders the real typefaces.
const used = [...new Set(body.replace(/<title>[^<]*<\/title>/g, '').replace(/<[^>]+>/g, '').replace(/\s/g, ''))].join('')
const face = async (name, family, axes) => {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:${axes}&text=${encodeURIComponent(used)}`, {
    headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' },
  })).text()
  const src = css.match(/url\((https:[^)]+)\)/)?.[1]
  assert(src, `no font file for ${family}`)
  return `@font-face{font-family:'${name}';src:url(data:font/woff2;base64,${Buffer.from(await (await fetch(src)).arrayBuffer()).toString('base64')}) format('woff2');font-weight:100 900}`
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${H}" viewBox="0 0 1200 ${H}">
<defs><linearGradient id="spec" x1="0" y1="0" x2="1" y2=".18"><stop offset="0" stop-color="#f07a35"/><stop offset="1" stop-color="#f5b990"/></linearGradient>
<pattern id="grid" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="1" fill="${c.fg}" opacity=".08"/></pattern>
<clipPath id="panel"><rect width="1200" height="${H}" rx="28"/></clipPath></defs>
<style>${await face('B', 'Bricolage+Grotesque', 'opsz,wght@12..96,400..800')}${await face('M', 'JetBrains+Mono', 'wght@400..500')}
.live{animation:live 2.4s ease-in-out infinite}@keyframes live{50%{opacity:.45}}</style>
<g clip-path="url(#panel)">${body}</g>
<rect x="1" y="1" width="1198" height="${H - 2}" rx="27" fill="none" stroke="${c.line}" stroke-width="2"/></svg>`

await writeFile(new URL('../assets/streak.svg', import.meta.url), svg)
console.log(`streak.svg: current ${current}, longest ${longest}, total ${cal.totalContributions}`)
