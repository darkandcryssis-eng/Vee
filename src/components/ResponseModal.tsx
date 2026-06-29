import { useMemo, useState } from 'react'
import { type Order, analyzeMarketFloor, exchangeById } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import Portal from '@/components/Portal'
import { IconBolt, IconShield, IconSparkle, IconExternal } from '@/components/icons'
import { handleExternalClick, openExternal } from '@/lib/openExternal'
import { neuroRespond, neuroAnalyzeOrder, type OrderRisk } from '@/lib/api'
import { haptic } from '@/lib/telegram'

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
      setAiError(res.error === 'pro_required' ? 'Доступно в KantHUB PRO.' : 'Не удалось сгенерировать. Попробуй ещё раз.')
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
    else setAiError(res.error === 'pro_required' ? 'Доступно в KantHUB PRO.' : 'Не удалось проверить заказ.')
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
      <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-narrow" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <p className="kicker">ОТКЛИК · {ex.name}</p>
            <h2 className="modal-title">{order.title}</h2>
          </div>
          <button className="modal-x" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        <div className="modal-col">
          {/* PRO: AI-отклик и разбор */}
          <div className="ai-panel">
            {canNeuro ? (
              <>
                <div className="resp-style-row">
                  <span className="resp-style-label">Стиль{order.language === 'en' ? ' · EN' : ''}</span>
                  <div className="resp-style-chips">
                    {STYLE_OPTIONS.map((s) => (
                      <button
                        key={s.id}
                        className={`resp-style-chip ${style === s.id ? 'on' : ''}`}
                        onClick={() => setStyle(s.id)}
                        type="button"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="ai-panel-actions">
                  <button className="ai-btn" onClick={genResponse} disabled={aiBusy || riskBusy}>
                    <IconSparkle width={15} height={15} />
                    {aiBusy ? 'Генерирую…' : 'AI-отклик'}
                  </button>
                  <button className="ai-btn ghost" onClick={runRisk} disabled={aiBusy || riskBusy}>
                    <IconShield width={15} height={15} />
                    {riskBusy ? 'Проверяю…' : 'Разбор заказа'}
                  </button>
                </div>
                {aiError && <div className="ai-panel-err">{aiError}</div>}
                {risk && (
                  <div className={`risk-card risk-${risk.level}`}>
                    <div className="risk-head">
                      <span className="risk-badge">
                        {risk.level === 'high' ? 'Высокий риск' : risk.level === 'medium' ? 'Средний риск' : 'Низкий риск'}
                      </span>
                    </div>
                    {risk.note && <p className="risk-note">{risk.note}</p>}
                    <p className="risk-portfolio">
                      {risk.portfolio ? 'Заказчик просит примеры работ / портфолио' : 'Примеры работ заказчик не просит'}
                    </p>
                    {risk.flags.length > 0 && (
                      <ul className="risk-flags">
                        {risk.flags.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    )}
                    {risk.ask.length > 0 && (
                      <div className="risk-ask">
                        <b>Спроси заказчика:</b>
                        <ul>
                          {risk.ask.map((q, i) => (
                            <li key={i}>{q}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="ai-teaser">
                <div className="ai-teaser-preview" aria-hidden="true">
                  <span className="ai-teaser-line w90" />
                  <span className="ai-teaser-line w70" />
                  <span className="ai-teaser-line w80" />
                  <span className="ai-teaser-chip">
                    <IconShield width={12} height={12} /> Разбор заказа · риск
                  </span>
                </div>
                <div className="ai-teaser-lock">
                  <IconSparkle width={20} height={20} />
                  <b>AI-отклик и разбор заказа</b>
                  <span>Цепляющий отклик под этот заказ в твоём стиле + риск-скоринг (скам/демпинг) в один клик.</span>
                  {proUrl ? (
                    <a className="btn-primary ai-teaser-cta" href={proUrl} target="_blank" rel="noreferrer">
                      <IconSparkle width={15} height={15} />
                      Открыть в PRO
                    </a>
                  ) : (
                    <span className="ai-teaser-soon">Тариф PRO скоро появится</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Текст отклика */}
          <p className="modal-label">Текст отклика</p>
          <textarea className="resp-text" value={text} onChange={(e) => setText(e.target.value)} rows={9} />

          {/* Портфолио — добавится к скопированному тексту */}
          <label className="resp-portfolio">
            <span className="resp-portfolio-label">Портфолио (ссылка)</span>
            <input
              type="url"
              inputMode="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://… (Behance, диск, t.me/канал с работами)"
            />
            <span className="resp-portfolio-hint">Добавится в конец отклика при копировании</span>
          </label>

          <div className="resp-tpl-row">
            {myTemplate && (
              <button className="btn-ghost resp-tpl-btn" onClick={insertTemplate}>
                Вставить свой шаблон
              </button>
            )}
            <button className="btn-ghost resp-tpl-btn" onClick={saveTemplate}>
              {myTemplate ? 'Обновить мой шаблон' : 'Добавить свой шаблон'}
            </button>
            {savedTip && <span className="resp-tpl-tip">{savedTip}</span>}
          </div>
        </div>

        <div className="modal-foot">
          <a
            className="btn-ghost"
            href={contact?.url || order.url}
            onClick={handleExternalClick(contact?.url || order.url)}
            target="_blank"
            rel="noreferrer"
          >
            <IconExternal width={15} height={15} />
            {contact ? `Чат с @${contact.username}` : `Открыть на ${ex.name}`}
          </a>
          <div className="modal-foot-send">
            <span className="send-hint">
              {contact
                ? `Текст скопирован — откроется чат с заказчиком @${contact.username}`
                : 'Текст скопирован — откроется заказ, вставь и отправь'}
            </span>
            <button className="btn-primary" onClick={submit}>
              <IconBolt width={16} height={16} />
              {contact ? 'Написать заказчику' : 'Откликнуться'}
            </button>
          </div>
        </div>
      </div>
    </div>
    </Portal>
  )
}
