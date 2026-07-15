function readableText(text: string) {
  return text
    .replace(/\r/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
}

function normalizeLines(text: string) {
  return readableText(text)
    .split('\n')
    .map((line) => line.replace(/^[\s•\-–—#>]+/, '').trim())
    .filter(Boolean)
}

function uniq(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))]
}

function take(lines: string[], test: (line: string) => boolean) {
  return uniq(lines.filter(test)).slice(0, 4)
}

export default function OrderDescription({ text, compact = false }: { text: string; compact?: boolean }) {
  const lines = normalizeLines(text)
  const source = lines.length ? lines : [text.trim()].filter(Boolean)
  const money = take(source, (line) => /(₽|руб|р\.|\$|usd|оплат|бюджет|ставк|гонорар|зарплат|предоплат)/i.test(line))
  const timing = take(source, (line) => /(срок|дедлайн|сегодня|завтра|недел|дн|час|срочн|когда|период)/i.test(line))
  const contact = take(source, (line) => /(t\.me|telegram|телеграм|@[\w_]{4,}|контакт|писать|личк|лс|почт|email|whatsapp)/i.test(line))
  const requirements = take(source, (line) =>
    /(нуж|ищ|треб|монтаж|смонт|reels|shorts|youtube|ролик|видео|субтитр|цвет|motion|анимац|правк|тз|референс|формат|хронометраж)/i.test(line),
  )
  const used = new Set([...money, ...timing, ...contact, ...requirements])
  const rest = uniq(source.filter((line) => !used.has(line))).slice(0, compact ? 3 : 6)

  const sections = [
    { title: 'Задача', items: requirements.length ? requirements : source.slice(0, compact ? 2 : 3) },
    { title: 'Условия', items: [...money, ...timing] },
    { title: 'Контакт', items: contact },
    { title: 'Детали', items: rest },
  ].filter((section) => section.items.length > 0)

  return (
    <div className={`order-desc ${compact ? 'compact' : ''}`}>
      {sections.map((section) => (
        <section className="order-desc-section" key={section.title}>
          <b>{section.title}</b>
          <ul>
            {section.items.map((item, index) => (
              <li key={`${section.title}-${index}`}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
