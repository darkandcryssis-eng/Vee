import { useMemo, useState } from 'react'
import { type Order, analyzeMarketFloor, exchangeById, tierMeta } from '@/data/catalog'
import { useStore } from '@/store/useStore'
import { IconBolt, IconShield, IconSparkle, IconExternal } from '@/components/icons'
import { handleExternalClick, openExternal } from '@/lib/openExternal'
import { neuroRespond, neuroAnalyzeOrder, type OrderRisk } from '@/lib/api'
import { haptic } from '@/lib/telegram'

function fillTemplate(body: string, vars: Record<string, string | number>) {
  return body.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`))
}

/** Правильное склонение слова «год» по числу лет. */
function yearsWord(n: number) {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return 'год'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'года'
  return 'лет'
}

/** Ищет прямой контакт заказчика: t.me-ссылку или @username в тексте (не канал-источник, не бот). */
function extractCustomerContact(text: string, excludeSlug?: string): { username: string; url: string } | null {
  const exclude = (excludeSlug ?? '').toLowerCase()
  const SERVICE = new Set(['joinchat', 'share', 'addstickers', 'addlist', 'proxy', 'socks', 's', 'iv'])
  const isBad = (u: string) => {
    const low = u.toLowerCase()
    return !low || low === exclude || low.endsWith('bot') || SERVICE.has(low)
  }
  // 1) Явные ссылки t.me/username (приватные ссылки t.me/+… и /joinchat пропускаем).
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

export default function ResponseModal({ order, onClose, canNeuro = false, proUrl = '' }: { order: Order; onClose: () => void; canNeuro?: boolean; proUrl?: string }) {
  const profile = useStore((s) => s.profile)
  const sendResponse = useStore((s) => s.sendResponse)
  const discoveredOrders = useStore((s) => s.discoveredOrders)
  const responseTemplates = useStore((s) => s.responseTemplates)

  const ex = exchangeById(order.exchangeId)
  const orderTier = tierMeta(order.tier)
  const isTelegramSource = ex.type === 'telegram'
  const contact = useMemo(
    () => (isTelegramSource ? extractCustomerContact(`${order.title}\n${order.description}`, ex.parserSlug) : null),
    [isTelegramSource, order.title, order.description, ex.parserSlug],
  )

  const priceAnalysis = useMemo(
    () => analyzeMarketFloor(order, discoveredOrders ?? []),
    [order, discoveredOrders],
  )
  const recommendedPrice = Math.round(Math.max(priceAnalysis.suggested, order.marketFloor ?? 0, order.budget * 0.75) / 100) * 100

  const [templateId, setTemplateId] = useState(responseTemplates[0]?.id ?? 't1')
  const [price, setPrice] = useState<number>(Math.max(order.budget, recommendedPrice))
  const [draftTitle, setDraftTitle] = useState(order.title)
  const [draftDeadline, setDraftDeadline] = useState(order.deadlineDays)
  const [draftNiche, setDraftNiche] = useState(order.niche)

  const tierName = useMemo(() => tierMeta(profile.tier).name, [profile.tier])
  const vars = {
    title: draftTitle,
    years: profile.years,
    yearsWord: yearsWord(profile.years),
    tier: tierName,
    price,
    deadline: draftDeadline,
    niche: draftNiche,
  }
  const renderTemplate = (id = templateId, nextVars = vars) => {
    const nextTemplate = responseTemplates.find((t) => t.id === id) ?? responseTemplates[0]
    return fillTemplate(nextTemplate?.body ?? '', nextVars)
  }
  const [text, setText] = useState(() => renderTemplate())

  const applyTemplate = (id: string) => {
    setTemplateId(id)
    setText(renderTemplate(id))
  }

  const onPriceChange = (val: number) => {
    setPrice(val)
    setText((prev) => prev.replace(/\d[\d\s]*\s*₽/g, `${val} ₽`))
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
      { title: order.title, description: order.description, budget: order.budget, niche: order.niche, recommended: recommendedPrice },
      { years: profile.years, tier: profile.tier, name: profile.name },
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

  const isInvalidPrice = price <= 0
  const isBelowRecommendation = !isInvalidPrice && price < recommendedPrice

  const submit = async () => {
    const ok = sendResponse(
      { orderId: order.id, orderTitle: draftTitle, sourceId: order.exchangeId, sourceName: ex.name, price, templateId },
      recommendedPrice,
      !!order.hot,
    )
    if (!ok) return // стор покажет тост-предупреждение, модалка остаётся
    // Текст всегда копируем в буфер — его нужно вставить в чат/форму отклика.
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // буфер недоступен — всё равно открываем цель
    }
    // Если в заказе есть контакт заказчика (@username / t.me-ссылка) — открываем ЧАТ с ним напрямую.
    // Иначе открываем сам пост/страницу заказа.
    openExternal(contact?.url || order.url)
    onClose()
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <p className="kicker">ОТКЛИК · {ex.name}</p>
            <h2 className="modal-title">{order.title}</h2>
          </div>
          <button className="modal-x" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-grid">
          <div className="modal-left">
            <div className="ai-panel">
              {canNeuro ? (
                <>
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
                        {risk.note && <span className="risk-note">{risk.note}</span>}
                      </div>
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
                <div className="ai-pro-lock">
                  <IconSparkle width={16} height={16} />
                  <span>AI-отклик и разбор заказа — в KantHUB PRO</span>
                  {proUrl && (
                    <a className="ai-pro-link" href={proUrl} target="_blank" rel="noreferrer">
                      Открыть PRO
                    </a>
                  )}
                </div>
              )}
            </div>

            <p className="modal-label">Шаблон отклика</p>
            <div className="tpl-list">
              {responseTemplates.map((t) => (
                <button
                  key={t.id}
                  className={`tpl ${templateId === t.id ? 'sel' : ''}`}
                  onClick={() => applyTemplate(t.id)}
                >
                  <span className="tpl-emoji">{t.emoji}</span>
                  {t.name}
                </button>
              ))}
            </div>

            <p className="modal-label">
              Цена для отклика
              <span className="modal-floor">
                рекомендация {recommendedPrice.toLocaleString('ru')} ₽ · {priceAnalysis.label}
              </span>
            </p>
            <div className={`price-box ${isInvalidPrice ? 'bad' : 'ok'}`}>
              <input
                type="number"
                value={price}
                onChange={(e) => onPriceChange(Number(e.target.value))}
                className="price-input"
              />
              <span className="price-cur">₽</span>
            </div>

            {isInvalidPrice ? (
              <div className="damp-warn">
                <IconShield width={15} height={15} />
                <span>Укажи цену больше 0 ₽, чтобы отправить отклик.</span>
              </div>
            ) : isBelowRecommendation ? (
              <div className="damp-warn">
                <IconShield width={15} height={15} />
                <span>
                  Цена ниже рекомендации для ниши «{draftNiche}». Отклик всё равно можно отправить: рекомендация
                  нужна как ориентир, а не как запрет.
                </span>
              </div>
            ) : (
              <div className="damp-ok">
                <IconShield width={15} height={15} />
              <span>
                Цена в рынке. Рекомендация рассчитана по похожим заказам: ниша «{draftNiche}», уровень «{orderTier.name}».
              </span>
            </div>
            )}

            <div className="ai-hint">
              <IconSparkle width={14} height={14} />
              <span>AI-совет: для «{orderTier.name}»-заказов выше отклик с конкретикой и ссылкой на шоурил.</span>
            </div>

            <div className="source-link-box">
              <span>Ссылка на заказ</span>
              <a href={order.url} onClick={handleExternalClick(order.url)} target="_blank" rel="noreferrer">
                {order.url}
              </a>
            </div>
          </div>

          <div className="modal-right">
            <p className="modal-label">Поля заказа для отклика</p>
            <div className="resp-vars-panel">
              <label>
                <span>Title</span>
                <input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} />
              </label>
              <label>
                <span>Price</span>
                <input type="number" value={price} onChange={(e) => onPriceChange(Number(e.target.value))} />
              </label>
              <label>
                <span>Deadline</span>
                <input type="number" value={draftDeadline} onChange={(e) => setDraftDeadline(Number(e.target.value))} />
              </label>
              <label>
                <span>Niche</span>
                <input value={draftNiche} onChange={(e) => setDraftNiche(e.target.value)} />
              </label>
              <button className="btn-ghost resp-refresh" onClick={() => setText(renderTemplate())}>
                Обновить текст
              </button>
            </div>
            <p className="modal-label">Текст отклика</p>
            <textarea className="resp-text" value={text} onChange={(e) => setText(e.target.value)} rows={12} />
            <div className="resp-vars">
              Переменные: <code>{'{title}'}</code> <code>{'{years}'}</code> <code>{'{yearsWord}'}</code>{' '}
              <code>{'{price}'}</code> <code>{'{deadline}'}</code> <code>{'{niche}'}</code>
            </div>
          </div>
        </div>

        <div className="modal-foot">
          {contact ? (
            <a
              className="btn-ghost"
              href={contact.url}
              onClick={handleExternalClick(contact.url)}
              target="_blank"
              rel="noreferrer"
            >
              <IconExternal width={15} height={15} />
              Чат с @{contact.username}
            </a>
          ) : (
            <a
              className="btn-ghost"
              href={order.url}
              onClick={handleExternalClick(order.url)}
              target="_blank"
              rel="noreferrer"
            >
              <IconExternal width={15} height={15} />
              Открыть на {ex.name}
            </a>
          )}
          <div className="modal-foot-send">
            <span className="send-hint">
              {contact
                ? `Текст скопирован — откроется чат с заказчиком @${contact.username}, вставь и отправь`
                : 'Текст скопирован — откроется заказ, вставь и отправь'}
            </span>
            <button className="btn-primary" onClick={submit} disabled={isInvalidPrice}>
              <IconBolt width={16} height={16} />
              {contact ? 'Написать заказчику' : 'Откликнуться'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
