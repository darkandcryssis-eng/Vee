import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchBloggers, type Blogger, type BloggerContact } from '@/lib/api'
import { handleExternalClick } from '@/lib/openExternal'
import { haptic } from '@/lib/telegram'
import { useStore } from '@/store/useStore'
import { IconUsers, IconExternal, IconMail, IconRefresh, IconSparkle } from '@/components/icons'

function fmtSubs(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(n % 1_000 === 0 ? 0 : 1)}K`
  return String(n)
}

const CONTACT_LABEL: Record<BloggerContact['type'], string> = {
  email: 'Почта',
  telegram: 'Telegram',
  instagram: 'Instagram',
  vk: 'ВКонтакте',
}

/** Премиальный скелетон-плейсхолдер карточки на время сбора. */
function BloggerSkeleton() {
  return (
    <article className="blg-card blg-skel" aria-hidden="true">
      <div className="blg-top">
        <span className="skel skel-ava" />
        <div className="blg-id">
          <span className="skel skel-line skel-name" />
          <span className="skel skel-line skel-meta" />
        </div>
      </div>
      <span className="skel skel-line skel-desc" />
      <span className="skel skel-line skel-desc short" />
      <div className="blg-foot">
        <span className="skel skel-chip" />
        <span className="skel skel-chip" />
      </div>
    </article>
  )
}

function BloggerCard({ b, onCopyEmail }: { b: Blogger; onCopyEmail: (email: string) => void }) {
  const [imgOk, setImgOk] = useState(true)
  const initial = (b.name || 'B').charAt(0).toUpperCase()
  return (
    <article className="blg-card">
      <div className="blg-top">
        <div className="blg-ava">
          {b.avatarUrl && imgOk ? (
            <img
              src={b.avatarUrl}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgOk(false)}
            />
          ) : (
            <span>{initial}</span>
          )}
        </div>
        <div className="blg-id">
          <a
            className="blg-name"
            href={b.url}
            onClick={handleExternalClick(b.url)}
            target="_blank"
            rel="noreferrer"
          >
            {b.name}
          </a>
          <div className="blg-meta">
            <span className="blg-subs">
              <IconUsers width={12} height={12} />
              {fmtSubs(b.subscribers)}
            </span>
            <span className="blg-niche">{b.niche}</span>
          </div>
        </div>
      </div>

      {b.description && <p className="blg-desc">{b.description}</p>}

      <div className="blg-foot">
        {b.contacts.length > 0 ? (
          <div className="blg-contacts">
            {b.contacts.map((c) =>
              c.type === 'email' ? (
                <button
                  key={c.url}
                  className="blg-contact"
                  onClick={() => onCopyEmail(c.label)}
                  title="Скопировать почту"
                >
                  <IconMail width={12} height={12} />
                  Почта
                </button>
              ) : (
                <a
                  key={c.url}
                  className="blg-contact"
                  href={c.url}
                  onClick={handleExternalClick(c.url)}
                  target="_blank"
                  rel="noreferrer"
                  title={c.label}
                >
                  <IconExternal width={12} height={12} />
                  {CONTACT_LABEL[c.type]}
                </a>
              ),
            )}
          </div>
        ) : (
          <span className="blg-nocontact">Контакт — в «О канале»</span>
        )}
        <a
          className="blg-open"
          href={b.url}
          onClick={handleExternalClick(b.url)}
          target="_blank"
          rel="noreferrer"
        >
          Канал
          <IconExternal width={13} height={13} />
        </a>
      </div>
    </article>
  )
}

export default function BloggersScreen() {
  const notify = useStore((s) => s.notify)
  const [bloggers, setBloggers] = useState<Blogger[]>([])
  const [configured, setConfigured] = useState(true)
  const [building, setBuilding] = useState(false)
  const [loading, setLoading] = useState(true)
  const [niche, setNiche] = useState<string>('all')
  const pollRef = useRef<number | null>(null)

  const load = async () => {
    const res = await fetchBloggers()
    setConfigured(res.configured)
    setBuilding(res.building)
    if (res.bloggers.length) setBloggers(res.bloggers)
    setLoading(false)
    // Пока сервер собирает список — мягко опрашиваем дальше, без перезагрузки экрана.
    if (res.configured && res.building) {
      pollRef.current = window.setTimeout(load, 12000)
    }
  }

  const refresh = () => {
    haptic('light')
    setLoading(true)
    void load()
  }

  const copyEmail = async (email: string) => {
    haptic('light')
    try {
      await navigator.clipboard.writeText(email)
      notify(`Почта скопирована: ${email}`)
    } catch {
      notify('Не удалось скопировать почту')
    }
  }

  useEffect(() => {
    void load()
    return () => {
      if (pollRef.current) window.clearTimeout(pollRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const niches = useMemo(() => {
    const set = new Set(bloggers.map((b) => b.niche))
    return ['all', ...[...set].sort()]
  }, [bloggers])

  const shown = useMemo(
    () => (niche === 'all' ? bloggers : bloggers.filter((b) => b.niche === niche)),
    [bloggers, niche],
  )

  return (
    <div className="screen bloggers-screen">
      <div className="market-head glow-bg">
        <p className="kicker">KANT LEADS · ПОТЕНЦИАЛЬНЫЕ КЛИЕНТЫ</p>
        <h1 className="display-title">
          Блогеры<em>кому нужен монтаж</em>
        </h1>
        <p className="market-sub">
          Растущие YouTube-каналы от {fmtSubs(1000)} подписчиков — те, кому реально пригодится монтажёр. Открывай канал,
          бери контакт из «О канале» и предлагай свои услуги первым.
        </p>
      </div>

      {bloggers.length > 0 && niches.length > 2 && (
        <div className="blg-filters">
          {niches.map((n) => (
            <button
              key={n}
              className={`blg-chip ${niche === n ? 'on' : ''}`}
              onClick={() => {
                haptic('select')
                setNiche(n)
              }}
            >
              {n === 'all' ? 'Все' : n}
            </button>
          ))}
        </div>
      )}

      {(loading || building) && bloggers.length === 0 && configured ? (
        <>
          <div className="blg-loading">
            <span className="blg-loading-orb" />
            <span>Собираем блогеров со всех ниш — это занимает до минуты</span>
          </div>
          <div className="blg-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <BloggerSkeleton key={i} />
            ))}
          </div>
        </>
      ) : !configured ? (
        <div className="blg-info">
          <IconSparkle width={18} height={18} />
          <div>
            <b>Раздел скоро заработает</b>
            <span>Идёт подключение источника блогеров. Загляни позже.</span>
          </div>
        </div>
      ) : shown.length === 0 ? (
        <div className="blg-empty">
          <span>Пока никого не нашли по этому фильтру.</span>
          <button className="blg-refresh" onClick={refresh}>
            <IconRefresh width={14} height={14} />
            Обновить
          </button>
        </div>
      ) : (
        <>
          <div className="blg-grid">
            {shown.map((b) => (
              <BloggerCard key={b.id} b={b} onCopyEmail={copyEmail} />
            ))}
          </div>
          {building && (
            <p className="blg-building">
              <span className="blg-loading-orb sm" />
              Догружаем ещё блогеров…
            </p>
          )}
        </>
      )}

      {!loading && shown.length > 0 && (
        <p className="blg-disclaimer">
          Каналы из открытого поиска YouTube. Пиши вежливо и по делу — это потенциальные клиенты, а не подтверждённые
          заказы.
        </p>
      )}
    </div>
  )
}
