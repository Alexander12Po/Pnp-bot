import { leerBoton } from './botones.js'
import { botConfig } from './config.js'

const plugins = new Map()
const pluginFiles = ['menu.js', 'antonimos.js', 'sinonimos.js', 'series.js', 'cultura.js', 'reto.js', 'personalidad.js']

for (const file of pluginFiles) {
  try {
    const module = await import(`./plugins/${file}`)
    const plugin = module.default
    const comandos = Array.isArray(plugin.command) ? plugin.command : [plugin.command]
    for (const command of comandos) plugins.set(String(command).toLowerCase(), plugin)
  } catch (error) {
    console.error(`No se pudo cargar ${file}:`, error.message)
  }
}

function normalizarJid(jid) {
  const numero = String(jid || '').split('@')[0].split(':')[0]
  return `${numero}@s.whatsapp.net`
}

function textoMensaje(message) {
  const content = message?.message?.ephemeralMessage?.message || message?.message || {}
  const text = content.conversation || content.extendedTextMessage?.text || content.imageMessage?.caption || content.videoMessage?.caption || ''
  return { content, text }
}

const vistos = new Set()
export async function handler(sock, message) {
  if (!message?.message || message.key?.remoteJid === 'status@broadcast') return
  const id = `${message.key?.remoteJid || ''}:${message.key?.id || ''}`
  if (vistos.has(id)) return
  vistos.add(id)
  if (vistos.size > 2000) vistos.delete(vistos.values().next().value)

  const { content, text: originalText } = textoMensaje(message)
  const button = leerBoton(content)
  const text = button || originalText
  if (!text) return
  const normalized = text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const body = normalized.startsWith(botConfig.prefix) ? normalized : `${botConfig.prefix}${normalized}`
  const args = body.slice(botConfig.prefix.length).trim().split(/ +/).filter(Boolean)
  const command = args.shift()
  const plugin = plugins.get(command)
  if (!plugin) return

  const from = message.key.remoteJid
  // participantAlt primero: en grupos recientes WhatsApp puede traer el autor ahí
  const sender = normalizarJid(message.key.participantAlt || message.key.participant || message.key.remoteJid)
  try {
    await plugin.exec({ sock, msg: message, from, sender, args })
  } catch (error) {
    console.error(`Error en .${command}:`, error.message)
    await sock.sendMessage(from, { text: 'No pude completar ese comando. Intenta de nuevo.' }, { quoted: message })
  }
}
