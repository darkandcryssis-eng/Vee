// Запуск KantHUB Mini App «в один клик»:
// 1) поднимает Cloudflare-туннель к локальному серверу (бесплатный trycloudflare),
// 2) забирает публичный HTTPS-адрес и пишет его в .env.local (PUBLIC_URL),
// 3) запускает сервер, который раздаёт Mini App и сам выставит боту кнопку-меню.
//
// Использование:  npm run miniapp
// Нужен установленный cloudflared:  winget install --id Cloudflare.cloudflared
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const ENV_FILE = path.join(ROOT, '.env.local')

function readEnvValue(key) {
  if (!fs.existsSync(ENV_FILE)) return ''
  const m = fs.readFileSync(ENV_FILE, 'utf8').match(new RegExp(`^${key}\\s*=\\s*(.+)$`, 'm'))
  return m ? m[1].trim() : ''
}

function writeEnvValue(key, value) {
  let content = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : ''
  const line = `${key}=${value}`
  if (new RegExp(`^${key}\\s*=.*$`, 'm').test(content)) {
    content = content.replace(new RegExp(`^${key}\\s*=.*$`, 'm'), line)
  } else {
    content = content.replace(/\s*$/, '') + `\n${line}\n`
  }
  fs.writeFileSync(ENV_FILE, content, 'utf8')
}

const PORT = readEnvValue('PORT') || '8787'
const URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i

console.log(`[miniapp] Поднимаю Cloudflare-туннель к http://localhost:${PORT} …`)

// Транспорт cloudflared: http2 (TCP 7844) или quic (UDP 7844). Настраивается в .env.local
// (TUNNEL_PROTOCOL). Без VPN обычно работает http2; под VPN часто только quic.
const PROTOCOL = readEnvValue('TUNNEL_PROTOCOL') || process.env.TUNNEL_PROTOCOL || 'http2'
console.log(`[miniapp] Протокол туннеля: ${PROTOCOL}`)
const cf = spawn('cloudflared', ['tunnel', '--protocol', PROTOCOL, '--url', `http://localhost:${PORT}`], {
  shell: true,
  cwd: ROOT,
})

let serverProc = null
let publicUrl = ''

function startServer() {
  console.log(`[miniapp] PUBLIC_URL=${publicUrl}`)
  console.log('[miniapp] Запускаю сервер KantHUB …')
  serverProc = spawn('npx', ['tsx', 'server/index.ts'], {
    shell: true,
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production', PUBLIC_URL: publicUrl },
  })
  serverProc.on('exit', (code) => {
    cleanup()
    process.exit(code ?? 0)
  })
}

function onCloudflaredData(buf) {
  const text = buf.toString()
  process.stdout.write(text)
  if (!publicUrl) {
    const found = text.match(URL_RE)
    if (found) {
      publicUrl = found[0]
      writeEnvValue('PUBLIC_URL', publicUrl)
      console.log(`\n[miniapp] Публичный адрес получен: ${publicUrl}`)
      console.log('[miniapp] Записал PUBLIC_URL в .env.local.')
      startServer()
    }
  }
}

cf.stdout.on('data', onCloudflaredData)
cf.stderr.on('data', onCloudflaredData)

cf.on('error', (err) => {
  if (err.code === 'ENOENT') {
    console.error('\n[miniapp] cloudflared не найден. Установи его и повтори:')
    console.error('    winget install --id Cloudflare.cloudflared')
    console.error('  или скачай: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/')
  } else {
    console.error('[miniapp] Ошибка cloudflared:', err.message)
  }
  process.exit(1)
})

cf.on('exit', (code) => {
  if (!publicUrl) {
    console.error(`\n[miniapp] Туннель завершился (код ${code}) до получения адреса.`)
    console.error('Убедись, что cloudflared установлен и есть интернет:')
    console.error('    winget install --id Cloudflare.cloudflared')
    cleanup()
    process.exit(1)
  }
})

function cleanup() {
  try { cf.kill() } catch {}
  try { serverProc?.kill() } catch {}
}

process.on('SIGINT', () => {
  console.log('\n[miniapp] Останавливаю …')
  cleanup()
  process.exit(0)
})
process.on('SIGTERM', () => {
  cleanup()
  process.exit(0)
})
