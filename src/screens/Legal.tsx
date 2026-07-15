import { IconShield, IconCheck, IconBolt } from '@/components/icons'

const items = [
  {
    title: 'Пользовательское соглашение',
    text: 'Scout помогает искать заказы, готовить отклики, вести аналитику и общаться с поддержкой. Пользователь сам принимает решение, с кем работать и на каких условиях.',
  },
  {
    title: 'Подписка и Tribute',
    text: 'Оплата и автопродление проходят через Tribute. Заморозка в Scout сохраняет оплаченные дни внутри приложения, но автопродление нужно отключать в Tribute вручную.',
  },
  {
    title: 'Заказы и репорты',
    text: 'Репорт отправляет заказ на проверку поддержки. Метка риска появляется после модерации, чтобы честные заказы не помечались случайно.',
  },
  {
    title: 'Данные и медиа',
    text: 'Медиа в чате поддержки используются только для обработки обращения. Не отправляй документы и материалы, которые нельзя передавать третьим лицам.',
  },
]

export default function LegalScreen() {
  return (
    <div className="screen legal-screen">
      <section className="legal-hero">
        <div className="legal-hero-icon">
          <IconShield width={28} height={28} />
        </div>
        <p className="kicker">Scout</p>
        <h1>Правовая информация</h1>
        <p>
          Коротко и по-человечески: что делает приложение, как работают подписка, репорты,
          поддержка и данные внутри сервиса.
        </p>
      </section>

      <section className="legal-grid">
        {items.map((item) => (
          <article className="legal-card" key={item.title}>
            <IconCheck width={18} height={18} />
            <div>
              <h2>{item.title}</h2>
              <p>{item.text}</p>
            </div>
          </article>
        ))}
      </section>

      <section className="legal-note">
        <IconBolt width={18} height={18} />
        <p>
          Для спорных ситуаций пиши в поддержку внутри профиля. Если вопрос касается оплаты,
          приложи чек Tribute или скрин подписки.
        </p>
      </section>
    </div>
  )
}
