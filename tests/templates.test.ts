import { describe, it, expect } from 'vitest'
import { RESPONSE_TEMPLATES } from '../src/data/templates'

describe('шаблоны откликов', () => {
  it('не упоминают уровень ({tier})', () => {
    for (const t of RESPONSE_TEMPLATES) {
      expect(t.body.includes('{tier}'), `шаблон ${t.id} не должен содержать {tier}`).toBe(false)
    }
  })

  it('указывают опыт в годах ({years})', () => {
    for (const t of RESPONSE_TEMPLATES) {
      expect(t.body.includes('{years}')).toBe(true)
    }
  })
})
