// HANDLER NUEVO - BOT PNP
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { normalizeMessageContent } from '@whiskeysockets/baileys'
import { botConfig } from './config.js'
import { leerBoton } from './botones.js'
import { registrarPunto, obtenerPuntos, obtenerRanking } from './puntos.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const pluginsPath = path.join(__dirname, 'plugins')

function normalizarJid(jid) {
  const numero = jid.split('@')[0].split(':')[0]
  return numero + '@s.whatsapp.net'
}

export const plugins = new Map()

async function loadPlugins() {
  const files = fs.readdirSync(pluginsPath).filter(f => f.endsWith('.js'))
  for (const file of files) {
    try {
      const module = await import(`./plugins/${file}`)
      const plugin = module.default
      if (!plugin || typeof plugin.exec !== 'function') continue
      let comandos = plugin.command
      if (typeof comandos === 'string') comandos = [comandos]
      if (!Array.isArray(comandos)) continue
      for (const cmd of comandos) {
        plugins.set(String(cmd).toLowerCase(), plugin)
      }
    } catch (err) {
      console.log(`Error cargando "${file}":`, err.message)
    }
  }
}

await loadPlugins()

const vistos = new Map()
function yaProcesado(sock, msg) {
  const id = msg.key?.id
  if (!id) return false
  const k = `${sock.user?.id || ''}|${msg.key.remoteJid}|${id}`
  const ahora = Date.now()
  if (vistos.has(k)) return true
  vistos.set(k, ahora)
  if (vistos.size > 1000) for (const [kk, t] of vistos) { if (ahora - t > 120000) vistos.delete(kk); else break }
  return false
}

export async function handler(sock, msg) {
  if (!msg?.message) return
  if (yaProcesado(sock, msg)) return
  const from = msg.key.remoteJid
  if (from === 'status@broadcast') return
  const contenido = normalizeMessageContent(msg.message)
  if (!contenido) return

  let body =
    contenido.conversation ||
    contenido.extendedTextMessage?.text ||
    contenido.imageMessage?.caption ||
    contenido.videoMessage?.caption ||
    ''

  const idBoton = leerBoton(contenido)
  if (idBoton) body = idBoton
  if (!body) return

  const sinPrefijo = body.trim().toLowerCase()
  if (/^(menu|puntos|ranking|antonimos|sinonimos|series|cultura)(\s+.*)?$/.test(sinPrefijo) && !sinPrefijo.startsWith(botConfig.prefix)) {
    body = botConfig.prefix + sinPrefijo
  }

  let prefijoUsado = null
  for (const p of [botConfig.prefix, '/']) {
    if (body.startsWith(p)) { prefijoUsado = p; break }
  }
  if (!prefijoUsado) return

  const args = body.slice(prefijoUsado.length).trim().split(/ +/).filter(Boolean)
  const cmdName = (args.shift() || '').toLowerCase()
  const plugin = plugins.get(cmdName)
  if (!plugin) return

  const senderRaw = msg.key.participantAlt || msg.key.participant || msg.key.remoteJidAlt || msg.key.remoteJid
  const sender = normalizarJid(senderRaw)

  sock.sendMessage(from, { react: { text: '📩', key: msg.key } }).catch(() => {})

  try {
    await plugin.exec({ sock, msg, from, args, sender, body })
  } catch (err) {
    console.error(`Error ejecutando "${cmdName}":`, err)
    await sock.sendMessage(from, { text: 'Ocurrió un error al ejecutar el comando.' }, { quoted: msg })
  }
}

export { obtenerPuntos, obtenerRanking }
