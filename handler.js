// Handler del bot: recibe mensajes y pulsaciones de botones, los convierte en comandos
// y ejecuta el plugin correspondiente (mismo flujo que SOSI-CODEX-wed).
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { botConfig } from './config.js'
import { leerBoton } from './botones.js'
import { registrarPunto, obtenerPuntos, obtenerRanking } from './puntos.js'
import { categoriaDeLetra } from './plugins/quiz-core.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const pluginsPath = path.join(__dirname, 'plugins')

function normalizarJid(jid) {
  const numero = jid.split('@')[0].split(':')[0]
  return numero + '@s.whatsapp.net'
}

// Quita tildes para comparar comandos: "Sinónimos" == "sinonimos"
const quitarTildes = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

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

// Anti-duplicados: el mismo mensaje/pulsación no se procesa dos veces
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

export async function handler(sock, m) {
  const msg = m.messages ? m.messages[0] : m
  if (!msg?.message) return
  if (yaProcesado(sock, msg)) return
  const from = msg.key.remoteJid
  if (from === 'status@broadcast') return
  // Texto también en mensajes temporales y en grupos
  const c = msg.message.ephemeralMessage?.message || msg.message
  let body = c.conversation || c.extendedTextMessage?.text || c.imageMessage?.caption || c.videoMessage?.caption || ''

  // Botones: una pulsación (botón rápido o fila de lista) llega como interactiveResponseMessage,
  // no como texto. Se convierte en el comando que representa.
  const idBoton = leerBoton(c)
  if (idBoton) body = idBoton

  if (!body) return

  const senderRaw = msg.key.participantAlt || msg.key.participant || msg.key.remoteJidAlt || msg.key.remoteJid
  const sender = normalizarJid(senderRaw)

  // Los nombres de categoría funcionan sin punto y sin tildes: "cultura", "Sinónimos", etc.
  const sinPrefijo = quitarTildes(body.trim().toLowerCase())
  if (/^(menu|puntos|ranking|antonimos|sinonimos|series|cultura|personalidad)(\s+.*)?$/.test(sinPrefijo) && !sinPrefijo.startsWith(botConfig.prefix)) {
    body = botConfig.prefix + sinPrefijo
  }

  // Una letra sola (A-D) responde la pregunta vigente del ÚLTIMO comando que
  // envió una pregunta a este chat (cultura, sinonimos, antonimos o series)
  const letraSuelta = !idBoton && /^[abcd]$/.test(sinPrefijo)
  const categoriaLetra = letraSuelta ? categoriaDeLetra(from) : null
  if (letraSuelta && categoriaLetra) body = `${botConfig.prefix}${categoriaLetra} resp ${sinPrefijo}`
  if (letraSuelta && !categoriaLetra) {
    // Tras un reinicio, la categoría anterior ya no está en memoria. Se busca
    // la ronda guardada para que una respuesta sencilla siga funcionando.
    for (const categoria of ['cultura', 'sinonimos', 'antonimos', 'series']) {
      const plugin = plugins.get(categoria)
      if (!plugin) continue
      try {
        const atendido = await plugin.exec({
          sock,
          msg,
          from,
          args: ['resp', sinPrefijo],
          sender,
          body: `.${categoria} resp ${sinPrefijo}`
        })
        if (atendido === true) return
      } catch (err) {
        console.error(`Error recuperando respuesta de "${categoria}":`, err)
      }
    }
    return
  }

  let prefijoUsado = null
  for (const p of [botConfig.prefix, '/']) {
    if (body.startsWith(p)) { prefijoUsado = p; break }
  }
  if (!prefijoUsado) return

  const args = body.slice(prefijoUsado.length).trim().split(/ +/).filter(Boolean)
  const cmdName = quitarTildes((args.shift() || '').toLowerCase())
  const plugin = plugins.get(cmdName)
  if (!plugin) return

  try {
    await plugin.exec({ sock, msg, from, args, sender, body })
  } catch (err) {
    console.error(`Error ejecutando "${cmdName}":`, err)
    await sock.sendMessage(from, { text: 'Ocurrió un error al ejecutar el comando.' }, { quoted: msg })
  }
}

export { obtenerPuntos, obtenerRanking }
