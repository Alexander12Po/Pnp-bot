import { leerBoton } from './botones.js'
import { botConfig } from './config.js'
import { normalizeMessageContent } from '@whiskeysockets/baileys'
import { buscarPreguntaCitada, cargarQuiz } from './plugins/estado-quiz.js'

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
  const content = normalizeMessageContent(message?.message) || message?.message || {}
  const text = content.conversation || content.extendedTextMessage?.text || content.imageMessage?.caption || content.videoMessage?.caption || ''
  return { content, text }
}

function categoriaCitata(message) {
  const context = message?.message?.extendedTextMessage?.contextInfo
  const quoted = context?.quotedMessage ? normalizeMessageContent(context.quotedMessage) : null
  const footer = quoted?.interactiveMessage?.footer?.text || ''
  const title = quoted?.interactiveMessage?.header?.title || ''
  if (/Test\s+\d+\s*·\s*Pregunta\s+\d+/i.test(String(title))) return { categoria: 'reto', quoted, context }
  const coincidencia = String(footer).match(/PNP Bot\s*[·|]\s*(Antónimos|Sinónimos|Series|Cultura|Personalidad|Práctica|Psicométrico)/i)
  if (!coincidencia) return null
  const nombres = {
    antónimos: 'antonimos',
    sinónimos: 'sinonimos',
    series: 'series',
    cultura: 'cultura',
    personalidad: 'personalidad',
    práctica: 'personalidad',
    psicométrico: 'reto'
  }
  return { categoria: nombres[coincidencia[1].toLowerCase()], quoted, context }
}

function normalizarComparacion(texto) {
  return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
}

function letraElegida(texto, opciones) {
  const directo = String(texto || '').trim().match(/^([A-E])[\s.)!?]*$/i)
  if (directo) return directo[1].toUpperCase()
  const respuesta = normalizarComparacion(texto)
  return Object.entries(opciones || {}).find(([, opcion]) => normalizarComparacion(opcion) === respuesta)?.[0] || null
}

async function comandoDeRespuestaCitada(message, from, texto) {
  const respuesta = String(texto || '').trim()
  if (!respuesta) return null
  const cita = categoriaCitata(message)
  const context = message?.message?.extendedTextMessage?.contextInfo
  const archivada = await buscarPreguntaCitada(from, context?.stanzaId)
  if (archivada?.comando === 'personalidad') {
    const opciones = ['Rara vez o nunca', 'Pocas veces', 'Algunas veces', 'Muchas veces', 'Muy frecuentemente']
    const indiceLetra = respuesta.toUpperCase().match(/^([A-E])[\s.)!?]*$/)
    const opcion = indiceLetra ? indiceLetra[1].charCodeAt(0) - 65 : opciones.findIndex(item => normalizarComparacion(item) === normalizarComparacion(respuesta))
    return opcion >= 0 ? `.personalidad resp ${archivada.rondaId} ${archivada.pregunta.n} ${opcion}` : null
  }
  const tituloReto = cita?.quoted?.interactiveMessage?.header?.title || ''
  const preguntaReto = String(tituloReto).match(/Test\s+(\d+)\s*·\s*Pregunta\s+(\d+)/i)
  const respuestaReto = letraElegida(respuesta)
  if (preguntaReto && respuestaReto) return `.reto r ${preguntaReto[1]}-${preguntaReto[2]} ${respuestaReto}`
  if (!cita) return null
  const categoria = cita.categoria

  if (categoria === 'reto') return null

  const sesion = await cargarQuiz(`${categoria}|${from}`)
  if (categoria === 'personalidad') {
    if (!sesion || sesion.completada || !Array.isArray(sesion.preguntas) || sesion.idx >= sesion.preguntas.length) return null
    const numero = sesion.preguntas[sesion.idx]
    const pregunta = sesion.banco?.find(item => item.n === numero)
    const citado = normalizarComparacion(cita.quoted?.interactiveMessage?.body?.text)
    const textoPregunta = normalizarComparacion(pregunta?.pregunta)
    if (!pregunta || !textoPregunta || !citado.includes(textoPregunta)) return null
    const opciones = ['Rara vez o nunca', 'Pocas veces', 'Algunas veces', 'Muchas veces', 'Muy frecuentemente']
    const indiceLetra = respuesta.toUpperCase().match(/^([A-E])[\s.)!?]*$/)
    const opcion = indiceLetra ? indiceLetra[1].charCodeAt(0) - 65 : opciones.findIndex(item => normalizarComparacion(item) === normalizarComparacion(respuesta))
    return opcion >= 0 ? `.personalidad resp ${pregunta.n} ${opcion}` : null
  }
  if (!sesion || !Array.isArray(sesion.ronda) || sesion.indice >= sesion.ronda.length) return null
  const pregunta = sesion.ronda[sesion.indice]
  const citado = normalizarComparacion(cita.quoted?.interactiveMessage?.body?.text)
  const textoPregunta = normalizarComparacion(pregunta?.pregunta)
  if (!pregunta || !textoPregunta || !citado.includes(textoPregunta)) return null

  const letra = letraElegida(respuesta, pregunta.opciones)
  return letra ? `.${categoria} resp ${pregunta.n} ${letra}` : null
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
  const citedAnswer = !button && originalText ? await comandoDeRespuestaCitada(message, message.key.remoteJid, originalText) : null
  const text = button || citedAnswer || originalText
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
