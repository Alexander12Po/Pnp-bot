// Motor de preguntas: elige una al azar, arma los botones y corrige la respuesta.
// Compartido por los 4 plugins (antonimos, sinonimos, series, cultura).
// initQuizPlugin ahora acepta el banco ya cargado (array datos).
import { rapido, enviarBotones } from '../botones.js'
import { registrarPunto } from '../puntos.js'

// preguntas activas por chat: jid -> { pregunta, categoria }
const activas = new Map()

export function initQuizPlugin({ categoria, titulo, datos }) {
  const elegir = () => datos[Math.floor(Math.random() * datos.length)]

  async function hacerPregunta({ sock, from, quoted }) {
    if (!datos.length) {
      await sock.sendMessage(from, { text: 'El banco de preguntas no está disponible todavía. Intenta en un momento.' }, { quoted })
      return
    }
    const p = elegir()
    activas.set(from, { pregunta: p, categoria })
    const letras = ['A', 'B', 'C', 'D']
    const botones = letras
      .filter(l => p.opciones[l] !== undefined)
      .map(l => rapido(`${l}) ${p.opciones[l]}`, `.${categoria} resp ${l}`))
    botones.push(rapido('Otra pregunta', `.${categoria}`))

    await enviarBotones(sock, from, {
      texto: `*${titulo}*\n\n*${p.pregunta}*\n\nToca tu respuesta:`,
      pie: 'PNP Bot',
      botones
    }, quoted)
  }

  async function responder({ sock, msg, from, args }) {
    const estado = activas.get(from)
    const letra = (args[1] || '').toUpperCase()
    if (!estado) {
      await sock.sendMessage(from, { text: 'No hay pregunta activa. Toca "Otra pregunta" o escribe .' + categoria }, { quoted: msg })
      return
    }
    const p = estado.pregunta
    if (letra === p.clave) {
      activas.delete(from)
      await sock.sendMessage(from, { react: { text: '✅', key: msg.key } })
      await registrarPunto(msg.key.participant || msg.key.remoteJid || from, categoria)
      await sock.sendMessage(from, {
        text: `✅ *Correcto!* ${p.respuesta || p.opciones[p.clave]}\n\nEscribe .${categoria} o toca el botón para otra.`
      }, { quoted: msg })
    } else {
      activas.delete(from)
      await sock.sendMessage(from, { react: { text: '❌', key: msg.key } })
      await sock.sendMessage(from, {
        text: `❌ *Incorrecto.* La respuesta era: *${p.clave}) ${p.respuesta || p.opciones[p.clave]}*\n\nEscribe .${categoria} para otra.`
      }, { quoted: msg })
    }
  }

  return { hacerPregunta, responder, tieneActiva: (jid) => activas.has(jid) }
}
