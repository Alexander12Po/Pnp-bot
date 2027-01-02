// 15 preguntas al azar por participante; solo su dueño puede responder.
import { rapido, enviarBotones } from '../botones.js'
import { cargarBanco } from '../bancos.js'
import {
  cargarPreguntaPendiente,
  cargarQuiz,
  guardarPreguntaPendiente,
  guardarQuiz,
  reclamarRespuestaRonda
} from './estado-quiz.js'
import { randomUUID } from 'node:crypto'

const OPCIONES = [
  'Rara vez o nunca',
  'Pocas veces',
  'Algunas veces',
  'Muchas veces',
  'Muy frecuentemente'
]
const TOTAL_PREGUNTAS = 15
const UMBRAL_APTO = 60 // porcentaje mínimo para ser APTO, igual que el original

function mezclar(lista) {
  const resultado = [...lista]
  for (let i = resultado.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[resultado[i], resultado[j]] = [resultado[j], resultado[i]]
  }
  return resultado
}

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
    rapido(opcion, `.personalidad resp ${sesion.rondaId} ${q.n} ${indice}`)
  )
  const key = await enviarBotones(sock, from, {
    texto:
      `╭─────────────────\n` +
      `│ 🧩 *TEST DE PERSONALIDAD*\n` +
      `│ 📋 Pregunta *${sesion.idx + 1}* de *${sesion.preguntas.length}*\n` +
      `╰─────────────────\n\n` +
      `❓ *${q.pregunta}*\n\n` +
      `👇 _Toca tu respuesta_`,
    pie: 'PNP Bot · Personalidad',
    botones
  }, quoted)
  await guardarPreguntaPendiente({
    clave: `personalidad|${from}`,
    chat: from,
    rondaId: sesion.rondaId,
    pregunta: q,
    mensajeId: key?.id,
    comando: 'personalidad',
    owner: sesion.owner
  })
}

async function terminar(sock, from, sesion, clave) {
  sesion.completada = true
  await guardarQuiz(clave, sesion)
  const porcentaje = sesion.puntaje / (TOTAL_PREGUNTAS * (OPCIONES.length - 1)) * 100
  const estado = porcentaje >= UMBRAL_APTO ? 'APTO' : 'INAPTO'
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

async function responder(sock, msg, from, sender, rondaId, n, opcion) {
  const clave = `personalidad|${from}`
  let sesion = await cargarQuiz(clave)
  if (!rondaId && sesion && !sesion.rondaId) {
    sesion.rondaId = 'legacy-personalidad'
    await guardarQuiz(clave, sesion)
    rondaId = sesion.rondaId
  }
  const archivada = await cargarPreguntaPendiente(clave, rondaId, n)
  const sesionActiva = sesion?.rondaId === rondaId && !sesion.completada
  const qActiva = sesionActiva ? sesion.banco?.find(item => item.n === n) : null
  const preguntaArchivada = archivada?.pregunta || qActiva
  const owner = sesionActiva ? sesion.owner : archivada?.owner
  if (!preguntaArchivada || (archivada && archivada.chat !== from)) return

  const identidades = identidadesParticipante(msg, from, sender)
  if (!owner?.some(id => identidades.includes(id))) {
    return sock.sendMessage(from, { text: 'Este test pertenece a otra persona. Escribe *personalidad* para iniciar el tuyo.' }, { quoted: msg })
  }

  if (!Number.isInteger(opcion) || opcion < 0 || opcion >= OPCIONES.length) return
  // La pregunta se identifica por el número que viaja en el botón o en la cita,
  // no por "ser la última enviada": puedes responder aunque hayan pasado días.
  const q = preguntaArchivada
  const idx = sesionActiva ? sesion.preguntas.indexOf(n) : -1
  if (!q || (sesionActiva && idx === -1)) return

  const quien = identidades[0]
  const primeraVez = await reclamarRespuestaRonda(clave, rondaId, n, quien)
  if (!primeraVez) return // esta persona ya respondió esta pregunta: no contar dos veces

  await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {})
  if (!sesionActiva) {
    return sock.sendMessage(from, { text: '✅ Respuesta registrada. Este test ya no está activo.' }, { quoted: msg })
  }

  const puntajeRespuesta = q.inversa ? OPCIONES.length - 1 - opcion : opcion
  sesion.puntaje += puntajeRespuesta
  if (idx >= sesion.idx) sesion.idx = idx + 1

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
      const sesion = await cargarQuiz(`personalidad|${from}`)
      let rondaId = args.length >= 4 ? String(args[1]) : sesion?.rondaId
      if (!rondaId && sesion) {
        rondaId = 'legacy-personalidad'
        sesion.rondaId = rondaId
        await guardarQuiz(`personalidad|${from}`, sesion)
      }
      const n = Number.parseInt(args.length >= 4 ? args[2] : args[1], 10)
      const opcion = Number.parseInt(args.length >= 4 ? args[3] : args[2], 10)
      if (rondaId && Number.isInteger(n)) await responder(sock, msg, from, sender, rondaId, n, opcion)
      return
    }

    const clave = `personalidad|${from}`
    const existente = await cargarQuiz(clave)
    if (existente && !existente.completada && existente.idx < existente.preguntas.length) {
      const q = existente.banco.find(item => item.n === existente.preguntas[existente.idx])
      return mandarPregunta(sock, from, existente, q, msg)
    }

    const banco = await cargarBanco('Personalidad')
    if (banco.length < TOTAL_PREGUNTAS) {
      return sock.sendMessage(from, { text: '❌ El banco de personalidad no está disponible todavía. Intenta en un momento.' }, { quoted: msg })
    }

    const preguntas = mezclar(banco).slice(0, TOTAL_PREGUNTAS)
    const sesion = {
      banco,
      preguntas: preguntas.map(q => q.n),
      rondaId: randomUUID(),
      idx: 0,
      puntaje: 0,
      owner: identidadesParticipante(msg, from, sender),
      completada: false
    }
    await guardarQuiz(clave, sesion)
    await mandarPregunta(sock, from, sesion, preguntas[0], msg)
  }
}
