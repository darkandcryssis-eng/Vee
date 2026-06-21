import fs from 'node:fs'
import { isVideoText, isOrderIntent, isSpam, htmlToText, extractBudget } from '../server/orders.ts'
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  'Accept-Language': 'ru,en;q=0.9',
}
async function get(url, ms = 15000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms)
  try { const r = await fetch(url, { headers: HEADERS, signal: c.signal }); return { status: r.status, text: await r.text() } }
  catch (e) { return { status: 0, error: e.message, text: '' } } finally { clearTimeout(t) }
}
function parseFl(html) {
  const chunks = html.split(/id="project-item\d+"/).slice(1)
  const orders = []
  for (const chunk of chunks) {
    const link = chunk.match(/href="(\/projects\/\d+\/[^"]+\.html)"[^>]*>([\s\S]*?)<\/a>/i)
    if (!link) continue
    const title = htmlToText(link[2])
    const price = htmlToText(chunk.match(/b-post__price[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? '')
    const desc = htmlToText(chunk.match(/b-post__txt[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? '')
    const text = `${title}\n${desc}\n${price}`.trim()
    if (text.length < 20 || !isVideoText(text) || !isOrderIntent(text) || isSpam(text)) continue
    orders.push({ title: title.slice(0, 60), budget: extractBudget(text), url: 'https://www.fl.ru' + link[1] })
  }
  return orders
}
const urls = [
  'https://www.fl.ru/projects/',
  'https://www.fl.ru/projects/?kind=5',
]
const out = []
for (const u of urls) {
  const r = await get(u)
  const chunks = (r.text.split(/id="project-item\d+"/).length - 1)
  const o = parseFl(r.text)
  out.push(`${u} [${r.status}] items=${chunks} videoOrders=${o.length}`)
  o.slice(0, 5).forEach((x) => out.push(`   • ${x.title} | ${x.budget}₽`))
}
fs.writeFileSync('probe-out.txt', out.join('\n'), 'utf8')
console.log('done')
