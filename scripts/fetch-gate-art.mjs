// Новое public-domain полотно для финальной секции онбординга (которого ещё не было).
// Спокойная архитектурная фреска без наготы, в стиле издания.
import { writeFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUT = join(__dirname, '..', 'public', 'assets', 'renaissance', 'gate-temple.jpg')
const UA = 'KantHUB-art-fetch/1.0 (educational)'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const CANDIDATES = [
  'Pietro Perugino - Christ Handing the Keys to St. Peter - WGA17258.jpg',
  'Perugino, consegna delle chiavi, 1481-82.jpg',
  'Raphael - The Marriage of the Virgin - WGA18608.jpg',
  'Raffaello - Spozalizio - Web Gallery of Art.jpg',
  'Fra Angelico - The Annunciation - WGA00542.jpg',
  'Piero della Francesca 046.jpg',
]

async function resolveUrl(title) {
  const api =
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=1800&titles=' +
    encodeURIComponent('File:' + title)
  const res = await fetch(api, { headers: { 'User-Agent': UA } })
  const data = await res.json()
  const page = Object.values(data?.query?.pages ?? {})[0]
  return page?.imageinfo?.[0]?.thumburl || page?.imageinfo?.[0]?.url || null
}

for (const title of CANDIDATES) {
  try {
    const url = await resolveUrl(title)
    if (!url) {
      console.warn('✗ нет:', title)
      await sleep(1500)
      continue
    }
    const res = await fetch(url, { headers: { 'User-Agent': UA } })
    if (!res.ok) {
      console.warn('… ', res.status, title)
      await sleep(2500)
      continue
    }
    await writeFile(OUT, Buffer.from(await res.arrayBuffer()))
    const { size } = await stat(OUT)
    console.log(`✓ gate-temple.jpg ← «${title}» — ${(size / 1024).toFixed(0)} KB`)
    break
  } catch (e) {
    console.warn('err', title, e.message)
    await sleep(2000)
  }
}
