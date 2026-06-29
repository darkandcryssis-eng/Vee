// Скачивает public-domain полотна Ренессанса с Wikimedia Commons в public/assets/renaissance/.
// Все работы — общественное достояние (авторы умерли >100 лет назад), пригодны для использования.
// Запуск: node scripts/fetch-renaissance-art.mjs
import { mkdir, writeFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUT = join(__dirname, '..', 'public', 'assets', 'renaissance')

// slug → имя файла на Wikimedia Commons (без префикса File:)
const ART = {
  'online-sky': 'Sandro Botticelli - La nascita di Venere - Google Art Project - edited.jpg',
  'agentic-interior': 'Sanzio 01.jpg', // Рафаэль, «Афинская школа» — архитектурный интерьер
  'sidekick-night': 'Leonardo da Vinci - Saint John the Baptist C2RMF retouched.jpg',
  'marketing-pastoral': 'Sandro Botticelli - La Primavera - Google Art Project.jpg',
  'arena-figures': 'Michelangelo, Creation of Adam 01.jpg',
  'market-portrait': 'Mona Lisa, by Leonardo da Vinci, from C2RMF retouched.jpg',
  'analytics-architecture': 'Titian - Bacchus and Ariadne - Google Art Project.jpg',
  'gate-clouds': 'Raffael 010.jpg', // Рафаэль, «Триумф Галатеи» — небо и путти
}

const UA = 'KantHUB-art-fetch/1.0 (educational; contact: kanthub)'

async function resolveUrl(title) {
  const api =
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=1800&titles=' +
    encodeURIComponent('File:' + title)
  const res = await fetch(api, { headers: { 'User-Agent': UA } })
  if (!res.ok) throw new Error(`API ${res.status}`)
  const data = await res.json()
  const pages = data?.query?.pages ?? {}
  const page = Object.values(pages)[0]
  const info = page?.imageinfo?.[0]
  return info?.thumburl || info?.url || null
}

async function download(slug, title) {
  try {
    const url = await resolveUrl(title)
    if (!url) {
      console.warn(`  ✗ ${slug}: не найдено «${title}»`)
      return false
    }
    const res = await fetch(url, { headers: { 'User-Agent': UA } })
    if (!res.ok) {
      console.warn(`  ✗ ${slug}: загрузка ${res.status}`)
      return false
    }
    const buf = Buffer.from(await res.arrayBuffer())
    const file = join(OUT, `${slug}.jpg`)
    await writeFile(file, buf)
    const { size } = await stat(file)
    console.log(`  ✓ ${slug}.jpg — ${(size / 1024).toFixed(0)} KB`)
    return size > 20000
  } catch (e) {
    console.warn(`  ✗ ${slug}: ${e.message}`)
    return false
  }
}

async function main() {
  await mkdir(OUT, { recursive: true })
  console.log('Скачиваю public-domain полотна Ренессанса…')
  for (const [slug, title] of Object.entries(ART)) {
    // eslint-disable-next-line no-await-in-loop
    await download(slug, title)
  }
  console.log('Готово →', OUT)
}

main()
