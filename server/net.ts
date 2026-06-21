import { ProxyAgent } from 'undici'
import { OUTBOUND_PROXY } from './config'

// Диспетчер для исходящих fetch-запросов. Если задан прокси — направляем через него
// (нужно там, где api.telegram.org / t.me заблокированы провайдером).
const proxyDispatcher = OUTBOUND_PROXY ? new ProxyAgent(OUTBOUND_PROXY) : undefined

if (OUTBOUND_PROXY) {
  console.log(`[KantHUB] Исходящие запросы к Telegram идут через прокси: ${OUTBOUND_PROXY}`)
}

/**
 * Добавляет к параметрам fetch прокси-диспетчер (если настроен).
 * Node принимает поле `dispatcher` от undici, в типах RequestInit его нет — поэтому каст.
 */
export function withProxy(init: RequestInit): RequestInit {
  if (!proxyDispatcher) return init
  return { ...init, dispatcher: proxyDispatcher } as RequestInit
}

export const hasProxy = !!proxyDispatcher
