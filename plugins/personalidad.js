// Test de PERSONALIDAD (port de plugins/personalidad.js de SOSI-CODEX-wed).
// 15 preguntas al azar por participante; solo su dueño puede responder. Compara el
// puntaje con la base y dice APTO o NO APTO (umbral 60%, igual que el original).
// El test vive en MongoDB: sobrevive a reinicios de Render y las preguntas no
// vencen; puedes contestar por botón o con la opción citando la pregunta.
// Banco: datos/Personalidad.json (descargado de SOSI-CODEX-wed, ver bancos.js)
import { rapido, enviarBotones } from '../botones.js'
import { cargarBanco } from '../bancos.js'
import { cargarQuiz, guardarQuiz, borrarQuiz, reclamarRespuesta } from './estado-quiz.js'

const OPCIONES = [
  'Rara vez o nunca',
  'Pocas veces',
  'Algunas veces',
  'Muchas veces',
  'Muy frecuentemente'
]
const TOTAL_PREGUNTAS = 15
const UMBRAL_APTO = 60 // porcentaje mínimo para ser APTO, igual que el original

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

async function mandarPregunta(sock, from, sesion, q, quoted) {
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
  }, quoted)
}

async function terminar(sock, from, sesion, clave) {
  await borrarQuiz(clave)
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

async function responder(sock, msg, from, sender, n, opcion) {
  const clave = `personalidad|${from}`
  const sesion = await cargarQuiz(clave)
  if (!sesion || sesion.completada) {
    return sock.sendMessage(from, { text: 'Escribe *personalidad* para iniciar tu test.' }, { quoted: msg })
  }

  const identidades = identidadesParticipante(msg, from, sender)
  if (!sesion.owner.some(id => identidades.includes(id))) {
    return sock.sendMessage(from, { text: 'Este test pertenece a otra persona. Escribe *personalidad* para iniciar el tuyo.' }, { quoted: msg })
  }

  if (!Number.isInteger(opcion) || opcion < 0 || opcion >= OPCIONES.length) return
  // La pregunta se identifica por el número que viaja en el botón o en la cita,
  // no por "ser la última enviada": puedes responder aunque hayan pasado días.
  const q = sesion.banco.find(item => item.n === n)
  const idx = sesion.preguntas.indexOf(n)
  if (!q || idx === -1) return

  const quien = identidades[0]
  const primeraVez = await reclamarRespuesta(clave, n, quien)
  if (!primeraVez) return // esta persona ya respondió esta pregunta: no contar dos veces

  const puntajeRespuesta = q.inversa ? OPCIONES.length - 1 - opcion : opcion
  sesion.puntaje += puntajeRespuesta
  if (idx >= sesion.idx) sesion.idx = idx + 1

  await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {})
  await guardarQuiz(clave, sesion)

  if (sesion.idx < sesion.preguntas.length) {
    const siguienteN = sesion.preguntas[sesion.idx]
    await mandarPregunta(sock, from, sesion, sesion.banco.find(item => item.n === siguienteN))
    return
  }
  await terminar(sock, from, sesion, clave)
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

    const clave = `personalidad|${from}`
    const existente = await cargarQuiz(clave)
    if (existente && existente.idx < existente.preguntas.length) {
      const q = existente.banco.find(item => item.n === existente.preguntas[existente.idx])
      return mandarPregunta(sock, from, existente, q, msg)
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
    await guardarQuiz(clave, sesion)
    await mandarPregunta(sock, from, sesion, preguntas[0], msg)
  }
}
