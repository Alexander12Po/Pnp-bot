// Test de PERSONALIDAD (port de plugins/personalidad.js de SOSI-CODEX-wed).
// 15 preguntas al azar por participante; solo su dueño puede responder. Compara el
// puntaje con la base y dice APTO o NO APTO (umbral 60%, igual que el original).
// Banco: datos/Personalidad.json (descargado de SOSI-CODEX-wed, ver bancos.js)
import { rapido, enviarBotones } from '../botones.js'
import { cargarBanco } from '../bancos.js'

const OPCIONES = [
  'Rara vez o nunca',
  'Pocas veces',
  'Algunas veces',
  'Muchas veces',
  'Muy frecuentemente'
]
const TOTAL_PREGUNTAS = 15
const UMBRAL_APTO = 60 // porcentaje mínimo para ser APTO, igual que el original

// sesiones activas: chat -> { banco, preguntas, idx, puntaje, owner, completada }
const sesiones = new Map()

function normalizarJid(jid) {
  const valor = String(jid || '').trim().toLowerCase()
  if (!valor.includes('@')) return ''
  const [usuario, dominio] = valor.split('@')
  const limpio = usuario.split(':')[0]
  return `${limpio}@s.whatsapp.net`
}

function identidadesParticipante(msg, from, sender) {
  const key = msg.key || {}
  const ids = [key.participantAlt, key.participant]
  if (!String(from).endsWith('@g.us')) ids.push(key.remoteJidAlt, key.remoteJid, sender)
  const normalizados = ids.map(normalizarJid).filter(Boolean)
  return [...new Set(normalizados.length ? normalizados : [normalizarJid(sender)])]
}

async function mandarPregunta(sock, from, sesion, q) {
  const botones = OPCIONES.map((opcion, indice) =>
    rapido(opcion, `.personalidad resp ${q.n} ${indice}`)
  )
  await enviarBotones(sock, from, {
    texto:
      `╭─────────────────\n` +
      `│ 🧩 *TEST DE PERSONALIDAD*\n` +
      `│ 📋 Pregunta *${sesion.idx + 1}* de *${sesion.preguntas.length}*\n` +
      `╰─────────────────\n\n` +
      `❓ *${q.pregunta}*\n\n` +
      `👇 _Toca tu respuesta_`,
    pie: 'PNP Bot · Práctica',
    botones
  })
}

async function responder(sock, msg, from, sender, n, opcion) {
  const sesion = sesiones.get(from)
  if (!sesion || sesion.completada) {
    sesiones.delete(from)
    return sock.sendMessage(from, { text: 'Escribe *personalidad* para iniciar tu test.' }, { quoted: msg })
  }

  const identidades = identidadesParticipante(msg, from, sender)
  if (!sesion.owner.some(id => identidades.includes(id))) {
    return sock.sendMessage(from, { text: 'Este test pertenece a otra persona. Escribe *personalidad* para iniciar el tuyo.' }, { quoted: msg })
  }

  if (!Number.isInteger(opcion) || opcion < 0 || opcion >= OPCIONES.length || sesion.preguntas[sesion.idx] !== n) return
  const q = sesion.banco.find(item => item.n === n)
  if (!q) return

  const puntajeRespuesta = q.inversa ? OPCIONES.length - 1 - opcion : opcion
  sesion.puntaje += puntajeRespuesta
  sesion.idx += 1

  await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {})

  if (sesion.idx < sesion.preguntas.length) {
    const siguienteN = sesion.preguntas[sesion.idx]
    await mandarPregunta(sock, from, sesion, sesion.banco.find(item => item.n === siguienteN))
    return
  }

  sesion.completada = true
  sesiones.delete(from)
  const porcentaje = sesion.puntaje / (TOTAL_PREGUNTAS * (OPCIONES.length - 1)) * 100
  const estado = porcentaje >= UMBRAL_APTO ? 'APTO' : 'NO APTO'
  await sock.sendMessage(from, {
    text:
      `╭─────────────────\n` +
      `│ 🏁 *TEST TERMINADO*\n` +
      `╰─────────────────\n\n` +
      `📊 Resultado: *${porcentaje.toFixed(1)}%*\n` +
      `🎯 *${estado}*\n\n` +
      `_Resultado de práctica; no es una evaluación ni diagnóstico profesional._`
  })
}

export default {
  command: 'personalidad',
  async exec({ sock, msg, from, args, sender }) {
    if (String(args?.[0] || '').toLowerCase() === 'resp') {
      const n = Number.parseInt(args[1], 10)
      const opcion = Number.parseInt(args[2], 10)
      if (Number.isInteger(n)) await responder(sock, msg, from, sender, n, opcion)
      return
    }

    const banco = await cargarBanco('Personalidad')
    if (banco.length < TOTAL_PREGUNTAS) {
      return sock.sendMessage(from, { text: '❌ El banco de personalidad no está disponible todavía. Intenta en un momento.' }, { quoted: msg })
    }

    const preguntas = [...banco]
      .sort(() => Math.random() - 0.5)
      .slice(0, TOTAL_PREGUNTAS)
    const sesion = {
      banco,
      preguntas: preguntas.map(q => q.n),
      idx: 0,
      puntaje: 0,
      owner: identidadesParticipante(msg, from, sender),
      completada: false
    }
    sesiones.set(from, sesion)
    await mandarPregunta(sock, from, sesion, preguntas[0])
  }
}
