// Motor de rondas de preguntas (port de plugins/series.js y palabras.js de SOSI-CODEX-wed).
// Un quiz por chat. En privado solo su dueño avanza; en grupo el primer toque fija la
// respuesta y a los 15 s se muestra la correcta y avanza una sola vez.
import { rapido, enviarBotones } from '../botones.js'
import { registrarPunto } from '../puntos.js'

// quizzes activos por chat: jid -> { titulo, ronda, timer }
const activos = new Map()

const GRUPO = jid => String(jid || '').endsWith('@g.us')
const TIEMPO_GRUPO = 15_000
const LETRAS = ['A', 'B', 'C', 'D']

export function initQuizPlugin({ categoria, titulo, pie, datos, tamanoRonda = 10 }) {

  function elegirPreguntas() {
    const copia = [...datos]
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]]
    }
    return copia.slice(0, Math.min(tamanoRonda, copia.length)).map(q => ({ q, respondida: null, locked: false }))
  }

  function textoDe(q, idx, total) {
    const opciones = LETRAS
      .filter(l => q.opciones[l])
      .map(l => `*${l}.*  ${q.opciones[l]}`)
      .join('\n')
    const barra = total > 1 ? `${'▰'.repeat(idx + 1)}${'▱'.repeat(total - idx - 1)}  ${idx + 1}/${total}` : ''
    return (
      `╭─────────────────\n` +
      `│ 🧩 *${titulo}*\n` +
      `│ 📋 Pregunta *${idx + 1}* de *${total}*\n` +
      `│ ${barra}\n` +
      `╰─────────────────\n\n` +
      `❓ *${q.pregunta}*\n\n` +
      `${opciones}\n\n` +
      `👇 _Toca tu respuesta_`
    )
  }

  async function mandarPregunta({ sock, from, item, idx, total }) {
    const botones = LETRAS
      .filter(l => item.q.opciones[l])
      .map(l => rapido(`${l}) ${item.q.opciones[l]}`, `.${categoria} resp ${item.q.n} ${l}`))
    await enviarBotones(sock, from, {
      texto: textoDe(item.q, idx, total),
      pie,
      botones
    })
  }

  function limpiarTimer(estado) {
    if (estado?.timer) { clearTimeout(estado.timer); estado.timer = null }
  }

  function textoCorrecta(q) {
    return (
      `╭─────────────────\n` +
      `│ 📌 *RESPUESTA CORRECTA*\n` +
      `╰─────────────────\n\n` +
      `*${q.clave}.*  ${q.respuesta || q.opciones[q.clave] || ''}`
    )
  }

  async function avanzar({ sock, from, estado }) {
    const idx = estado.ronda.findIndex(it => !it.respondida)
    if (idx !== -1) {
      await mandarPregunta({ sock, from, item: estado.ronda[idx], idx, total: estado.ronda.length })
      return
    }
    activos.delete(from)
    const total = estado.ronda.length
    const aciertos = estado.ronda.filter(it => it.respondida === 'bien').length
    await sock.sendMessage(from, {
      text:
        `╭─────────────────\n` +
        `│ 🏁 *RONDA TERMINADA*\n` +
        `╰─────────────────\n\n` +
        `🧩 *${estado.titulo}*\n` +
        `✅ Aciertos: *${aciertos}*\n` +
        `❌ Fallos: *${total - aciertos}*\n` +
        `📚 Preguntas: *${total}*\n\n` +
        `📈 Rendimiento: *${total ? ((aciertos / total) * 100).toFixed(2) : 0} %*\n\n` +
        `_Escribe .${categoria} para una ronda nueva._`
    })
  }

  // En grupo: pasados los 15 s desde la primera respuesta, muestra la correcta y avanza
  async function revelarYAvanzar({ sock, from, estado, item }) {
    estado.timer = null
    await sock.sendMessage(from, { text: textoCorrecta(item.q) })
    await avanzar({ sock, from, estado })
  }

  // Corrige un toque. Devuelve true si había una ronda activa en este chat.
  async function procesar({ sock, msg, from, n, letra }) {
    const estado = activos.get(from)
    if (!estado) return false
    const item = estado.ronda.find(it => it.q.n === n && !it.respondida)
    if (!item) return true // pregunta de una ronda vieja: nada que hacer

    const bien = letra === item.q.clave
    await sock.sendMessage(from, { react: { text: bien ? '✅' : '❌', key: msg.key } }).catch(() => {})

    const quien = msg.key.participant || msg.key.remoteJid || from
    if (bien) await registrarPunto(quien, categoria)

    if (!GRUPO(from)) {
      // En privado la corrige y avanza de inmediato; solo su dueño tiene el chat
      item.respondida = bien ? 'bien' : 'mal'
      if (!bien) await sock.sendMessage(from, { text: textoCorrecta(item.q) })
      limpiarTimer(estado)
      await avanzar({ sock, from, estado })
      return true
    }

    // En grupo: el primer toque cuenta; los demás solo ven su ✅/❌.
    // A los 15 s se revela la correcta y se avanza una sola vez.
    if (item.locked) return true
    item.locked = true
    item.respondida = bien ? 'bien' : 'mal'
    estado.timer = setTimeout(() => {
      revelarYAvanzar({ sock, from, estado, item })
        .catch(e => console.error(`[${categoria}]`, e.message))
    }, TIEMPO_GRUPO)
    return true
  }

  async function hacerPregunta({ sock, from, quoted }) {
    if (!datos.length) {
      await sock.sendMessage(from, { text: 'El banco de preguntas no está disponible todavía. Intenta en un momento.' }, { quoted })
      return
    }
    limpiarTimer(activos.get(from))
    const ronda = elegirPreguntas()
    activos.set(from, { titulo, ronda, timer: null })
    await mandarPregunta({ sock, from, item: ronda[0], idx: 0, total: ronda.length })
  }

  function sinActiva(sock, from, quoted) {
    return sock.sendMessage(from, { text: `No hay ronda activa. Escribe .${categoria} para empezar una.` }, { quoted })
  }

  return { hacerPregunta, procesar, sinActiva, tieneActiva: jid => activos.has(jid) }
}
