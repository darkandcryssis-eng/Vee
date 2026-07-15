import type { Order } from '@/data/catalog'

export function orderDisplayAmount(order: Pick<Order, 'budget' | 'currency' | 'originalBudget'>) {
  if (order.budget <= 0) return 0
  if (order.currency === 'USD') return order.originalBudget && order.originalBudget > 0 ? order.originalBudget : Math.round(order.budget / 95)
  return order.originalBudget && order.originalBudget > 0 ? order.originalBudget : order.budget
}

export function formatOrderBudget(order: Pick<Order, 'budget' | 'currency' | 'originalBudget'>) {
  if (order.budget <= 0) return 'по договорённости'
  const amount = orderDisplayAmount(order)
  if (order.currency === 'USD') return `$${amount.toLocaleString('en-US')}`
  return `${amount.toLocaleString('ru')} ₽`
}

export function formatRub(amount: number) {
  return `${Math.max(0, Math.round(amount)).toLocaleString('ru')} ₽`
}
