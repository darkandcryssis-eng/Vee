import type { Order } from '@/data/catalog'
import { fetchOrders } from '@/lib/api'

/** Живая лента заказов из Mini App backend (требует пройденной аутентификации). */
export async function parseLiveOrders(): Promise<Order[]> {
  return fetchOrders()
}
