import { Agent, ProxyAgent, setGlobalDispatcher } from 'undici'
import dns from 'node:dns'
import { OUTBOUND_PROXY } from './config'

// Диспетчер для исходящих fetch-запросов. Если задан прокси — направляем через него
// (нужно там, где api.telegram.org / t.me заблокированы провайдером).
const proxyDispatcher = OUTBOUND_PROXY ? new ProxyAgent(OUTBOUND_PROXY) : undefined

if (OUTBOUND_PROXY) {
  console.log(`[KantHUB] Исходящие запросы к Telegram идут через прокси: ${OUTBOUND_PROXY}`)
}

// ------------------------------------------------------------------
//  DNS-пиннинг t.me
//  У многих провайдеров (в т.ч. российских VPS) DNS для t.me отравлен —
//  публичные резолверы и DoH возвращают NXDOMAIN, хотя сам IP/TLS доступен.
//  Прибиваем t.me к известному IP фронтенда Telegram: тогда парсер лент
//  работает без прокси. IP переопределяется переменной TME_IP,
//  отключается TME_IP=0.
// ------------------------------------------------------------------
const TME_IP = process.env.TME_IP ?? '149.154.167.99'
const PINNED_HOSTS: Record<string, string> =
  TME_IP && TME_IP !== '0' ? { 't.me': TME_IP, 'telegram.me': TME_IP } : {}

type LookupCallback = (
  err: NodeJS.ErrnoException | null,
  address: string | dns.LookupAddress[],
  family?: number,
) => void

function pinnedLookup(
  hostname: string,
  options: dns.LookupOneOptions | dns.LookupAllOptions,
  callback: LookupCallback,
): void {
  const ip = PINNED_HOSTS[hostname]
  if (ip) {
    if ((options as dns.LookupAllOptions)?.all) {
      callback(null, [{ address: ip, family: 4 }])
    } else {
      callback(null, ip, 4)
    }
    return
  }
  // Всё остальное — обычным системным резолвером.
  dns.lookup(hostname, options as dns.LookupOneOptions, callback as (err: NodeJS.ErrnoException | null, address: string, family: number) => void)
}

// Если прокси нет, но есть пиннинг — ставим глобальный диспетчер с кастомным DNS.
// (Прокси-путь резолвит домены на своей стороне, пиннинг ему не нужен.)
if (!proxyDispatcher && Object.keys(PINNED_HOSTS).length) {
  setGlobalDispatcher(new Agent({ connect: { lookup: pinnedLookup } }))
  console.log(`[KantHUB] DNS-пиннинг t.me → ${TME_IP} (обход отравленного DNS)`)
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
