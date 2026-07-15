import { useEffect, useState } from 'react'
import Portal from '@/components/Portal'
import { Button, Skeleton } from '@/components/ui'
import { IconBack, IconExternal } from '@/components/icons'
import { fetchNewsDetail, type NewsDetail as NewsDetailData, type NewsItem } from '@/lib/api'
import { handleExternalClick } from '@/lib/openExternal'
import useDialogFocus from '@/hooks/useDialogFocus'

function formatDate(timestamp: number): string {
  return timestamp
    ? new Date(timestamp).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'Дата не указана'
}

export default function NewsDetail({ item, onClose }: { item: NewsItem; onClose: () => void }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [detail, setDetail] = useState<NewsDetailData | null>(null)
  const [imageVisible, setImageVisible] = useState(true)
  const dialogRef = useDialogFocus<HTMLDivElement>(true, onClose)

  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    setDetail(null)
    fetchNewsDetail(item.id).then((result) => {
      if (cancelled) return
      if (result.ok && result.detail) {
        setDetail(result.detail)
        setStatus('ready')
      } else {
        setStatus('error')
      }
    })
    return () => { cancelled = true }
  }, [item.id])

  useEffect(() => {
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
    }
  }, [])

  const current = detail?.item ?? item
  const title = current.titleRu || current.title
  const feedContent = current.originalContent?.trim()
  const hasExpandedFeedContent = !!feedContent && feedContent.length > current.originalSummary.length + 80

  return (
    <Portal>
      <div ref={dialogRef} className="sc-news-detail" role="dialog" aria-modal="true" aria-labelledby="sc-news-detail-title" tabIndex={-1}>
        <header className="sc-news-detail__bar">
          <button type="button" className="sc-round-btn" aria-label="Вернуться к новостям" onClick={onClose}>
            <IconBack width={18} height={18} />
          </button>
          <span>Новости</span>
          <a
            className="sc-round-btn"
            href={current.originalUrl}
            onClick={handleExternalClick(current.originalUrl)}
            target="_blank"
            rel="noreferrer"
            aria-label="Читать оригинал"
            data-tooltip="Читать оригинал"
          >
            <IconExternal width={17} height={17} />
          </a>
        </header>

        <main className="sc-news-detail__scroll">
          <article className="sc-news-detail__article">
            <div className="sc-news-detail__meta">
              <span>{current.sourceName}</span>
              <time dateTime={current.publishedAt ? new Date(current.publishedAt).toISOString() : undefined}>{formatDate(current.publishedAt)}</time>
              <span>{current.category}</span>
              {current.translated && <span className="is-translated">Переведено</span>}
            </div>
            <h1 id="sc-news-detail-title">{title}</h1>

            {current.imageUrl && imageVisible && (
              <img
                className="sc-news-detail__image"
                src={current.imageUrl}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImageVisible(false)}
              />
            )}

            {status === 'loading' && (
              <div className="sc-news-detail__loading" aria-label="Готовим пересказ">
                <Skeleton width="100%" height={17} />
                <Skeleton width="92%" height={17} />
                <Skeleton width="76%" height={17} />
                <span>Готовим краткий разбор на русском...</span>
              </div>
            )}

            {status === 'error' && (
              <section className="sc-news-detail__summary">
                <h2>Кратко</h2>
                <p>{current.summaryRu || current.originalSummary}</p>
              </section>
            )}

            {detail && (
              <>
                <section className="sc-news-detail__summary">
                  <h2>Кратко</h2>
                  <p>{detail.detailSummaryRu}</p>
                </section>

                <section className="sc-news-detail__points">
                  <h2>Ключевые пункты</h2>
                  <ul>
                    {detail.keyPoints.map((point) => <li key={point}>{point}</li>)}
                  </ul>
                </section>

                <section className="sc-news-detail__takeaway">
                  <span>Что это значит для монтажёра</span>
                  <p>{detail.editorTakeaway}</p>
                </section>
              </>
            )}

            {hasExpandedFeedContent && (
              <details className="sc-news-detail__feed">
                <summary>{current.originalLanguage === 'ru' ? 'Текст из RSS' : 'Текст из RSS (оригинал)'}</summary>
                <p>{feedContent}</p>
              </details>
            )}

            <Button
              variant="primary"
              full
              iconLeft={<IconExternal width={16} height={16} />}
              onClick={handleExternalClick(current.originalUrl)}
            >
              Читать оригинал
            </Button>
          </article>
        </main>
      </div>
    </Portal>
  )
}
