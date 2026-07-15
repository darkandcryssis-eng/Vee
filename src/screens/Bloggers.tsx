import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchBloggers, type Blogger, type BloggerContact } from '@/lib/api'
import { handleExternalClick, openExternal } from '@/lib/openExternal'
import { haptic } from '@/lib/telegram'
import { useStore } from '@/store/useStore'
import { IconUsers, IconExternal, IconMail, IconRefresh, IconSearch, IconSparkle } from '@/components/icons'
import { Button, FilterPill, PageHeader, Skeleton } from '@/components/ui'
import HorizontalScroller from '@/components/HorizontalScroller'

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

function BloggerSkeleton() {
  return (
    <div className="sc-lead-card sc-skel--card-bloggers" aria-hidden="true">
      <div className="sc-lead-card__head">
        <Skeleton width={44} height={44} round />
        <div style={{ flex: 1 }}>
          <Skeleton size="lg" style={{ width: '55%' }} />
          <div style={{ height: 6 }} />
          <Skeleton style={{ width: '35%' }} />
        </div>
      </div>
      <Skeleton style={{ width: '95%' }} />
      <Skeleton style={{ width: '70%' }} />
      <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
        <Skeleton style={{ width: 80, height: 26 }} round />
        <Skeleton style={{ width: 60, height: 26 }} round />
      </div>
    </div>
  )
}

function BloggerCard({ b, onCopyEmail }: { b: Blogger; onCopyEmail: (email: string) => void }) {
  const [imgOk, setImgOk] = useState(true)
  const initial = (b.name || 'B').charAt(0).toUpperCase()
  return (
    <article className="sc-lead-card">
      <div className="sc-lead-card__head">
        <div className="sc-lead-avatar">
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
        <div className="sc-lead-card__id">
          <a
            className="sc-lead-card__name"
            href={b.url}
            onClick={handleExternalClick(b.url)}
            target="_blank"
            rel="noreferrer"
          >
            {b.name}
          </a>
          <span className="sc-lead-card__meta">
            <IconUsers width={12} height={12} />
            {fmtSubs(b.subscribers)} подписчиков
          </span>
        </div>
      </div>

      <div className="sc-lead-badges">
        <span className="sc-lead-badge sc-lead-badge--platform">YouTube</span>
        <span className="sc-lead-badge">{b.niche}</span>
      </div>

      {b.description && <p className="sc-lead-card__desc">{b.description}</p>}

      <div className="sc-lead-actions">
        {b.contacts.length > 0 ? (
          b.contacts.map((c) =>
            c.type === 'email' ? (
              <button
                key={c.url}
                type="button"
                className="sc-lead-actions__btn"
                onClick={() => onCopyEmail(c.label)}
                title="Скопировать почту"
              >
                <IconMail width={12} height={12} />
                Почта
              </button>
            ) : (
              <a
                key={c.url}
                className="sc-lead-actions__btn"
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
          )
        ) : (
          <span className="sc-lead-actions__none">Контакт — в «О канале»</span>
        )}
        <a
          className="sc-lead-actions__btn sc-lead-actions__btn--primary"
          href={b.url}
          onClick={handleExternalClick(b.url)}
          target="_blank"
          rel="noreferrer"
        >
          Канал
          <IconExternal width={12} height={12} />
        </a>
      </div>
    </article>
  )
}

export default function BloggersScreen({ pro, proUrl }: { pro: boolean; proUrl: string }) {
  const notify = useStore((s) => s.notify)
  const [bloggers, setBloggers] = useState<Blogger[]>([])
  const [configured, setConfigured] = useState(true)
  const [building, setBuilding] = useState(false)
  const [loading, setLoading] = useState(true)
  const [niche, setNiche] = useState<string>('all')
  const [query, setQuery] = useState('')
  // Мобильная производительность: не рендерим сотни карточек с внешними
  // аватарами разом (это лагало и роняло мини-апп). Показываем порциями.
  const PAGE = 18
  const [visibleCount, setVisibleCount] = useState(PAGE)
  const pollRef = useRef<number | null>(null)

  const load = async () => {
    const res = await fetchBloggers()
    setConfigured(res.configured)
    setBuilding(res.building)
    if (res.bloggers.length) setBloggers(res.bloggers)
    setLoading(false)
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
    if (!pro) {
      setLoading(false)
      return
    }
    void load()
    return () => {
      if (pollRef.current) window.clearTimeout(pollRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pro])

  const niches = useMemo(() => {
    const set = new Set(bloggers.map((b) => b.niche))
    return ['all', ...[...set].sort()]
  }, [bloggers])

  const shown = useMemo(() => {
    let list = niche === 'all' ? bloggers : bloggers.filter((b) => b.niche === niche)
    const q = query.trim().toLowerCase()
    if (q) {
      list = list.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.niche.toLowerCase().includes(q) ||
          (b.description ?? '').toLowerCase().includes(q),
      )
    }
    return list
  }, [bloggers, niche, query])

  useEffect(() => { setVisibleCount(PAGE) }, [niche, query])
  const visible = shown.slice(0, visibleCount)

  const resetFilters = () => {
    haptic('select')
    setNiche('all')
    setQuery('')
  }

  // PRO upsell
  if (!pro) {
    return (
      <div className="screen sc-screen sc-screen--narrow">
        <div className="sc-pro-upsell">
          <div className="sc-pro-upsell__icon">
            <IconUsers width={26} height={26} />
          </div>
          <h1 className="sc-h1" style={{ fontSize: 'clamp(24px, 5vw, 32px)', marginTop: 8 }}>
            Блогеры в <span style={{ color: 'var(--sc-accent-2)' }}>PRO</span>
          </h1>
          <p className="sc-text-lead" style={{ maxWidth: 480, marginTop: 8 }}>
            База растущих YouTube-каналов с контактами. Тёплые клиенты, которым нужен монтажёр. Доступно на тарифе Scout PRO.
          </p>
          <ul className="sc-pro-upsell__list">
            <li>
              <span className="sc-app-icon"><IconUsers width={16} height={16} /></span>
              Каналы с контактами для прямых продаж — пиши первым
            </li>
            <li>
              <span className="sc-app-icon"><IconSparkle width={16} height={16} /></span>
              Тёплые лиды: меньше конкуренции, чем в общей ленте
            </li>
          </ul>
          {proUrl ? (
            <Button
              variant="primary"
              size="lg"
              iconLeft={<IconSparkle width={16} height={16} />}
              onClick={() => { haptic('light'); openExternal(proUrl) }}
            >
              Перейти на PRO
            </Button>
          ) : (
            <p className="sc-text-mute">Тариф PRO скоро появится — следи за обновлениями.</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="screen sc-screen sc-bloggers">
      <PageHeader
        eyebrow="Scout Leads · потенциальные клиенты"
        title="Блогеры"
        subtitle="Находи авторов и каналы, которым может понадобиться монтаж. Открывай канал, бери контакт и предлагай свои услуги первым."
        actions={
          <Button
            variant="ghost"
            size="sm"
            iconLeft={<IconRefresh width={14} height={14} />}
            onClick={refresh}
          >
            Обновить
          </Button>
        }
      />

      <div
        className="sc-bloggers-search"
        onClick={(event) => {
          if (!(event.target as Element).closest('button')) event.currentTarget.querySelector('input')?.focus()
        }}
      >
        <IconSearch width={16} height={16} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Поиск блогеров, каналов или ниш"
          aria-label="Поиск блогеров"
        />
        {query && (
          <button type="button" aria-label="Очистить поиск" onClick={() => setQuery('')}>
            ✕
          </button>
        )}
      </div>

      {bloggers.length > 0 && niches.length > 2 && (
        <HorizontalScroller className="sc-bloggers-filters">
          {niches.map((n) => (
            <FilterPill key={n} active={niche === n} onClick={() => setNiche(n)}>
              {n === 'all' ? 'Все' : n}
            </FilterPill>
          ))}
        </HorizontalScroller>
      )}

      {(loading || building) && bloggers.length === 0 && configured ? (
        <>
          <div className="sc-loading-strip">
            <span className="sc-loading-orb" />
            <span>Собираем блогеров со всех ниш — это занимает до минуты</span>
          </div>
          <div className="sc-bloggers-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <BloggerSkeleton key={i} />
            ))}
          </div>
        </>
      ) : !configured ? (
        <div className="sc-bloggers-empty">
          <span className="sc-bloggers-empty__icon">
            <IconSparkle width={22} height={22} />
          </span>
          <b>Раздел скоро заработает</b>
          <span>Идёт подключение источника блогеров. Загляни позже.</span>
        </div>
      ) : shown.length === 0 ? (
        <div className="sc-bloggers-empty">
          <span className="sc-bloggers-empty__icon">
            <IconSearch width={22} height={22} />
          </span>
          <b>Лиды не найдены</b>
          <span>Попробуй изменить фильтры или поискать другую нишу.</span>
          <Button variant="secondary" size="sm" onClick={resetFilters}>
            Сбросить фильтры
          </Button>
        </div>
      ) : (
        <>
          <div className="sc-bloggers-grid">
            {visible.map((b) => (
              <BloggerCard key={b.id} b={b} onCopyEmail={copyEmail} />
            ))}
          </div>
          {shown.length > visibleCount && (
            <button
              type="button"
              className="sc-bloggers-more"
              onClick={() => { haptic('select'); setVisibleCount((c) => c + PAGE) }}
            >
              Показать ещё ({shown.length - visibleCount})
            </button>
          )}
          {building && (
            <div className="sc-loading-strip">
              <span className="sc-loading-orb" />
              Догружаем ещё блогеров…
            </div>
          )}
          <p className="sc-bloggers-note">
            Каналы из открытого поиска YouTube. Пиши вежливо и по делу — это потенциальные клиенты, а не
            подтверждённые заказы.
          </p>
        </>
      )}
    </div>
  )
}
