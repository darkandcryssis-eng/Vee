import { useMemo, useState } from 'react'
import { type Order, analyzeMarketFloor, exchangeById } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import Portal from '@/components/Portal'
import { IconBolt, IconShield, IconSparkle, IconExternal } from '@/components/icons'
import { handleExternalClick, openExternal } from '@/lib/openExternal'
import { neuroRespond, neuroAnalyzeOrder, type OrderRisk } from '@/lib/api'
import { haptic } from '@/lib/telegram'
import { Button, FilterPill, IconButton, SourceBadge, Textarea, Input } from '@/components/ui'
import useDialogFocus from '@/hooks/useDialogFocus'

function fillTemplate(body: string, vars: Record<string, string | number>) {
  return body.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`))
}

function yearsWord(n: number) {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return 'год'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'года'
  return 'лет'
}

const DEFAULT_TEMPLATE =
  'Здравствуйте! Видел заказ «{title}». Готов взяться — опыт {years} {yearsWord} в видеомонтаже. ' +
  'Предлагаю {price} ₽ и сделаю в срок, примеры работ покажу по запросу. Когда удобно обсудить детали?'

const STYLE_OPTIONS: { id: string; label: string }[] = [
  { id: 'friendly', label: 'Дружелюбный' },
  { id: 'formal', label: 'Официальный' },
  { id: 'cute', label: 'Мягкий' },
  { id: 'confident', label: 'Уверенный' },
  { id: 'short', label: 'Кратко' },
]

/** Ищет прямой контакт заказчика: t.me-ссылку или @username в тексте (не канал-источник, не бот). */
function extractCustomerContact(text: string, excludeSlug?: string): { username: string; url: string } | null {
  const exclude = (excludeSlug ?? '').toLowerCase()
  const SERVICE = new Set(['joinchat', 'share', 'addstickers', 'addlist', 'proxy', 'socks', 's', 'iv'])
  const isBad = (u: string) => {
    const low = u.toLowerCase()
    return !low || low === exclude || low.endsWith('bot') || SERVICE.has(low)
  }
  // 1) Явные ссылки t.me/username рядом с контактным словом или просто в тексте.
  const links = [...text.matchAll(/t\.me\/(\+?[a-zA-Z0-9_]{4,32})/g)].map((m) => m[1])
  for (const u of links) {
    if (u.startsWith('+')) continue
    if (!isBad(u)) return { username: u, url: `https://t.me/${u}` }
  }
  // 2) @username рядом с «контактным» словом — наиболее вероятный контакт заказчика.
  const near = text.match(
    /(?:пис(?:ать|ьмо)?|пиши(?:те)?|связ|контакт|по\s+вопрос|отклик|тг|telegram|телеграм|dm|личк|\bлс\b|в\s+л\.?с)[^@\n]{0,40}@([a-zA-Z][a-zA-Z0-9_]{4,31})/i,
  )
  if (near && !isBad(near[1])) return { username: near[1], url: `https://t.me/${near[1]}` }
  // 3) Иначе — первый подходящий @username из текста.
  const mentions = [...text.matchAll(/@([a-zA-Z][a-zA-Z0-9_]{4,31})/g)].map((m) => m[1])
  const found = mentions.find((u) => !isBad(u))
  return found ? { username: found, url: `https://t.me/${found}` } : null
}

export default function ResponseModal({
  order,
  onClose,
  canNeuro = false,
  proUrl = '',
}: {
  order: Order
  onClose: () => void
  canNeuro?: boolean
  proUrl?: string
}) {
  const dialogRef = useDialogFocus<HTMLDivElement>(true, onClose)
  const profile = useStore((s) => s.profile)
  const sendResponse = useStore((s) => s.sendResponse)
  const discoveredOrders = useStore((s) => s.discoveredOrders)
  const myTemplate = useStore((s) => s.myTemplate)
  const setMyTemplate = useStore((s) => s.setMyTemplate)
  const portfolioUrl = useStore((s) => s.portfolioUrl)
  const setPortfolioUrl = useStore((s) => s.setPortfolioUrl)
  const [style, setStyle] = useState('friendly')

  const ex = exchangeById(order.exchangeId)
  const isTelegramSource = ex.type === 'telegram'
  const contact = useMemo(
    () => (isTelegramSource ? extractCustomerContact(`${order.title}\n${order.description}`, ex.parserSlug) : null),
    [isTelegramSource, order.title, order.description, ex.parserSlug],
  )

  const hasBudget = order.budget > 0
  const priceAnalysis = useMemo(() => analyzeMarketFloor(order, discoveredOrders ?? []), [order, discoveredOrders])
  const recommendedPrice = Math.round(Math.max(priceAnalysis.suggested, order.marketFloor ?? 0) / 100) * 100
  const [price, setPrice] = useState<number>(hasBudget ? order.budget : recommendedPrice)

  const vars = {
    title: order.title,
    years: profile.years,
    yearsWord: yearsWord(profile.years),
    price,
    niche: order.niche,
  }
  const buildText = (tpl: string) => fillTemplate(tpl || DEFAULT_TEMPLATE, vars)
  const [text, setText] = useState(() => buildText(myTemplate))
  const [savedTip, setSavedTip] = useState('')

  const onPriceChange = (val: number) => {
    setPrice(val)
    setText((prev) => prev.replace(/\d[\d\s]*\s*₽/g, `${val} ₽`))
  }

  const saveTemplate = () => {
    haptic('light')
    setMyTemplate(text)
    setSavedTip('Шаблон сохранён')
    window.setTimeout(() => setSavedTip(''), 1800)
  }
  const insertTemplate = () => {
    haptic('light')
    setText(buildText(myTemplate))
  }

  // ---- PRO: AI-отклик и разбор заказа ----
  const [aiBusy, setAiBusy] = useState(false)
  const [riskBusy, setRiskBusy] = useState(false)
  const [risk, setRisk] = useState<OrderRisk | null>(null)
  const [aiError, setAiError] = useState('')

  const genResponse = async () => {
    if (aiBusy) return
    haptic('light')
    setAiError('')
    setAiBusy(true)
    const res = await neuroRespond(
      { title: order.title, description: order.description, budget: order.budget, niche: order.niche, recommended: recommendedPrice, language: order.language },
      { years: profile.years, tier: profile.tier, name: profile.name },
      style,
    )
    setAiBusy(false)
    if (res.ok && res.text) {
      setText(res.text)
      if (res.price && res.price > 0) onPriceChange(Math.round(res.price / 100) * 100)
      haptic('success')
    } else {
      setAiError(
        res.error === 'pro_required'
          ? 'Доступно в Scout PRO.'
          : res.error === 'limit_reached'
            ? 'Дневной лимит AI-откликов исчерпан (60 раз). Лимит обновится завтра.'
            : 'Не удалось сгенерировать. Попробуй ещё раз.',
      )
    }
  }

  const runRisk = async () => {
    if (riskBusy) return
    haptic('light')
    setAiError('')
    setRiskBusy(true)
    const res = await neuroAnalyzeOrder({
      id: order.id,
      title: order.title,
      description: order.description,
      budget: order.budget,
      recommended: recommendedPrice,
    })
    setRiskBusy(false)
    if (res.ok && res.risk) setRisk(res.risk)
    else {
      setAiError(
        res.error === 'pro_required'
          ? 'Доступно в Scout PRO.'
          : res.error === 'limit_reached'
            ? 'Дневной лимит разборов заказа исчерпан (40 раз). Лимит обновится завтра.'
            : 'Не удалось проверить заказ.',
      )
    }
  }

  const submit = async () => {
    const ok = sendResponse(
      { orderId: order.id, orderTitle: order.title, sourceId: order.exchangeId, sourceName: ex.name, price, templateId: 'custom' },
      recommendedPrice,
      !!order.hot,
    )
    if (!ok) return
    const portfolio = portfolioUrl.trim()
    const fullText = portfolio ? `${text}\n\nПортфолио: ${portfolio}` : text
    try {
      await navigator.clipboard.writeText(fullText)
    } catch {
      // буфер недоступен — всё равно открываем цель
    }
    openExternal(contact?.url || order.url)
    onClose()
  }

  return (
    <Portal>
      <div className="sc-rm-overlay" onClick={onClose}>
        <div
          ref={dialogRef}
          className="sc-rm"
          role="dialog"
          aria-modal="true"
          aria-label="Отклик на заказ"
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
        >
          <header className="sc-rm__head">
            <div className="sc-rm__head-main">
              <SourceBadge name={ex.name} color={ex.color} />
              <h2 className="sc-rm__title">{order.title}</h2>
            </div>
            <IconButton size="sm" label="Закрыть" onClick={onClose}>
              ✕
            </IconButton>
          </header>

          <div className="sc-rm__body">
            {/* PRO: AI-отклик и разбор */}
            {canNeuro ? (
              <section className="sc-rm__ai">
                <div className="sc-rm__ai-styles">
                  <span className="sc-rm__label">Стиль{order.language === 'en' ? ' · EN' : ''}</span>
                  <div className="sc-rm__chips">
                    {STYLE_OPTIONS.map((s) => (
                      <FilterPill key={s.id} active={style === s.id} onClick={() => setStyle(s.id)}>
                        {s.label}
                      </FilterPill>
                    ))}
                  </div>
                </div>
                <div className="sc-rm__ai-actions">
                  <Button
                    variant="primary"
                    size="sm"
                    iconLeft={<IconSparkle width={15} height={15} />}
                    onClick={genResponse}
                    disabled={aiBusy || riskBusy}
                  >
                    {aiBusy ? 'Генерирую…' : 'AI-отклик'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    iconLeft={<IconShield width={15} height={15} />}
                    onClick={runRisk}
                    disabled={aiBusy || riskBusy}
                  >
                    {riskBusy ? 'Проверяю…' : 'Разбор заказа'}
                  </Button>
                </div>
                {aiError && <div className="sc-rm__error">{aiError}</div>}
                {risk && (
                  <div className={`sc-rm__risk sc-rm__risk--${risk.level}`}>
                    <span className="sc-rm__risk-badge">
                      {risk.level === 'high' ? 'Высокий риск' : risk.level === 'medium' ? 'Средний риск' : 'Низкий риск'}
                    </span>
                    {risk.note && <p className="sc-rm__risk-note">{risk.note}</p>}
                    <p className="sc-rm__risk-note">
                      {risk.portfolio ? 'Заказчик просит примеры работ / портфолио' : 'Примеры работ заказчик не просит'}
                    </p>
                    {risk.flags.length > 0 && (
                      <ul className="sc-rm__risk-list">
                        {risk.flags.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    )}
                    {risk.ask.length > 0 && (
                      <div className="sc-rm__risk-ask">
                        <b>Спроси заказчика:</b>
                        <ul className="sc-rm__risk-list">
                          {risk.ask.map((q, i) => (
                            <li key={i}>{q}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </section>
            ) : (
              <section className="sc-rm__teaser">
                <div className="sc-rm__teaser-icon">
                  <IconSparkle width={20} height={20} />
                </div>
                <b>AI-отклик и разбор заказа</b>
                <span>
                  Цепляющий отклик под этот заказ в твоём стиле + риск-скоринг (скам/демпинг) в один клик.
                </span>
                {proUrl ? (
                  <a
                    className="sc-btn sc-btn--primary sc-btn--sm"
                    href={proUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <IconSparkle width={15} height={15} />
                    <span>Открыть в PRO</span>
                  </a>
                ) : (
                  <span className="sc-rm__teaser-soon">Тариф PRO скоро появится</span>
                )}
              </section>
            )}

            {/* Текст отклика */}
            <label className="sc-rm__field">
              <span className="sc-rm__label">Текст отклика</span>
              <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} />
            </label>

            {/* Портфолио — добавится к скопированному тексту */}
            <label className="sc-rm__field">
              <span className="sc-rm__label">Портфолио (ссылка)</span>
              <Input
                type="url"
                inputMode="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://… (Behance, диск, t.me/канал с работами)"
              />
              <span className="sc-rm__hint">Добавится в конец отклика при копировании</span>
            </label>

            <div className="sc-rm__tpl-row">
              {myTemplate && (
                <Button variant="ghost" size="sm" onClick={insertTemplate}>
                  Вставить свой шаблон
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={saveTemplate}>
                {myTemplate ? 'Обновить мой шаблон' : 'Добавить свой шаблон'}
              </Button>
              {savedTip && <span className="sc-rm__tpl-tip">{savedTip}</span>}
            </div>
          </div>

          <footer className="sc-rm__foot">
            <a
              className="sc-btn sc-btn--ghost sc-btn--sm"
              href={contact?.url || order.url}
              onClick={handleExternalClick(contact?.url || order.url)}
              target="_blank"
              rel="noreferrer"
            >
              <IconExternal width={15} height={15} />
              <span>{contact ? `Чат с @${contact.username}` : `Открыть на ${ex.name}`}</span>
            </a>
            <div className="sc-rm__send">
              <span className="sc-rm__hint">
                {contact
                  ? `Текст скопирован — откроется чат с заказчиком @${contact.username}`
                  : 'Текст скопирован — откроется заказ, вставь и отправь'}
              </span>
              <Button variant="primary" iconLeft={<IconBolt width={16} height={16} />} onClick={submit}>
                {contact ? 'Написать заказчику' : 'Откликнуться'}
              </Button>
            </div>
          </footer>
        </div>
      </div>
    </Portal>
  )
}
