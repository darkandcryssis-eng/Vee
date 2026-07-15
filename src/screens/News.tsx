import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { IconExternal, IconRefresh } from '@/components/icons'
import { Button, Card, FilterPill, IconButton, PageHeader, Skeleton } from '@/components/ui'
import { fetchNews, type NewsCategory, type NewsItem } from '@/lib/api'
import { handleExternalClick } from '@/lib/openExternal'
import HorizontalScroller from '@/components/HorizontalScroller'

const CATEGORIES: Array<'Все' | NewsCategory> = [
  'Все',
  'Монтаж',
  'AI',
  'Premiere Pro',
  'After Effects',
  'DaVinci',
  'CapCut',
  'YouTube',
  'Reels/Shorts',
  'Motion Design',
  'Creator',
  'Plugins',
  'Workflow',
]

const PAGE_SIZE = 30
const NewsDetail = lazy(() => import('@/components/NewsDetail'))

function timeAgo(timestamp: number): string {
  if (!timestamp) return 'без даты'
  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60_000))
  if (minutes < 1) return 'только что'
  if (minutes < 60) return `${minutes} мин`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} ч`
  const days = Math.round(hours / 24)
  return `${days} д`
}

/** Карточка мемоизирована: лента может держать 50-80 записей. */
const NewsCard = memo(function NewsCard({ item, onOpen }: { item: NewsItem; onOpen: (item: NewsItem) => void }) {
  const title = item.titleRu || item.title
  const summary = item.summaryRu || item.summary
  return (
    <article
      className="sc-news-card"
      role="button"
      tabIndex={0}
      onClick={() => onOpen(item)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpen(item)
        }
      }}
      aria-label={`Открыть новость: ${title}`}
    >
      <header className="sc-news-card__meta">
        <span className="sc-news-card__source">{item.sourceName || item.source}</span>
        <time dateTime={item.publishedAt ? new Date(item.publishedAt).toISOString() : undefined}>
          {timeAgo(item.publishedAt)}
        </time>
      </header>
      <h2>{title}</h2>
      {summary && <p>{summary}</p>}
      <footer>
        <span className="sc-news-card__badges">
          <span className="sc-news-card__tag">{item.category}</span>
          {item.translated && <span className="sc-news-card__tag sc-news-card__tag--translated">Переведено</span>}
        </span>
        <a
          href={item.originalUrl || item.url}
          target="_blank"
          rel="noreferrer"
          onClick={handleExternalClick(item.originalUrl || item.url)}
          onMouseDown={(event) => event.stopPropagation()}
          aria-label={`Открыть оригинал: ${item.originalTitle || title}`}
        >
          {item.translated ? 'Оригинал' : 'Открыть'}
          <IconExternal width={15} height={15} />
        </a>
      </footer>
    </article>
  )
})

export default function NewsScreen() {
  const [items, setItems] = useState<NewsItem[]>([])
  const [category, setCategory] = useState<'Все' | NewsCategory>('Все')
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState<NewsItem | null>(null)

  const load = useCallback(async () => {
    setStatus('loading')
    const result = await fetchNews()
    if (!result.ok) {
      setStatus('error')
      return
    }
    setItems(result.items)
    setStatus('ready')
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Показываем только категории, по которым реально есть новости (+ фикс. порядок).
  const availableCategories = useMemo(() => {
    const present = new Set(items.flatMap((item) => [item.category, ...item.tags]))
    return CATEGORIES.filter((c) => c === 'Все' || present.has(c))
  }, [items])

  const filtered = useMemo(
    () =>
      category === 'Все'
        ? items
        : items.filter((item) => item.category === category || item.tags.includes(category)),
    [category, items],
  )

  const visible = filtered.slice(0, visibleCount)
  const hasMore = filtered.length > visibleCount

  const selectCategory = (next: 'Все' | NewsCategory) => {
    setCategory(next)
    setVisibleCount(PAGE_SIZE)
  }

  return (
    <section className="screen sc-news">
      <PageHeader
        eyebrow="SCOUT · НОВОСТИ"
        title="Новости"
        subtitle="Главное про монтаж, видео и AI-инструменты — на русском"
        actions={
          <IconButton size="sm" label="Обновить новости" onClick={() => void load()} disabled={status === 'loading'}>
            <IconRefresh width={16} height={16} />
          </IconButton>
        }
      />

      <HorizontalScroller className="sc-news__filters">
        <div role="tablist" aria-label="Категории новостей">
          {availableCategories.map((item) => (
            <FilterPill key={item} active={category === item} aria-pressed={category === item} onClick={() => selectCategory(item)}>
              {item}
            </FilterPill>
          ))}
        </div>
      </HorizontalScroller>

      {status === 'loading' && !items.length && (
        <div
          className="sc-news__list"
          role="status"
          aria-live="polite"
          aria-busy="true"
          aria-label="Новости загружаются"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <Card key={index} className="sc-news-card sc-news-card--skeleton" pad="md" aria-hidden="true">
              <Skeleton width="36%" height={11} round />
              <Skeleton width="82%" height={24} />
              <Skeleton width="100%" height={14} />
              <Skeleton width="72%" height={14} />
            </Card>
          ))}
        </div>
      )}

      {status === 'error' && !items.length && (
        <Card className="sc-news__state" pad="lg">
          <b>Не удалось обновить новости</b>
          <span>Источник временно недоступен. Попробуй ещё раз чуть позже.</span>
          <Button variant="secondary" size="sm" onClick={() => void load()} iconLeft={<IconRefresh width={15} height={15} />}>
            Повторить
          </Button>
        </Card>
      )}

      {status === 'ready' && !filtered.length && (
        <Card className="sc-news__state" pad="lg">
          <b>Пока пусто</b>
          <span>Для этой категории пока нет подходящих публикаций.</span>
        </Card>
      )}

      {!!visible.length && (
        <div className="sc-news__list">
          {visible.map((item) => (
            <NewsCard key={item.id} item={item} onOpen={setSelected} />
          ))}
        </div>
      )}

      {hasMore && (
        <div className="sc-news__more">
          <Button variant="secondary" size="sm" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>
            Загрузить ещё ({filtered.length - visibleCount})
          </Button>
        </div>
      )}
      {selected && (
        <Suspense fallback={null}>
          <NewsDetail item={selected} onClose={() => setSelected(null)} />
        </Suspense>
      )}
    </section>
  )
}
