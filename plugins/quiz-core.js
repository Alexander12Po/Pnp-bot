// Motor de rondas de preguntas (port de plugins/series.js y palabras.js de SOSI-CODEX-wed).
// Un quiz por chat. En privado solo su dueño avanza; en grupo cada participante recibe su
// ✅/❌ una vez por pregunta, y a los 15 s de la primera respuesta se avanza una sola vez.
import { rapido, enviarBotones } from '../botones.js'
import { registrarPunto } from '../puntos.js'

// quizzes activos por chat: jid -> { titulo, ronda, timer }
const activos = new Map()

const GRUPO = jid => String(jid || '').endsWith('@g.us')
const TIEMPO_GRUPO = 15_000
const LETRAS = ['A', 'B', 'C', 'D']

function normalizarJid(jid) {
  const numero = String(jid || '').split('@')[0].split(':')[0]
  return numero + '@s.whatsapp.net'
}

export function initQuizPlugin({ categoria, titulo, pie, datos, tamanoRonda = 10 }) {

  function elegirPreguntas() {
    const copia = [...datos]
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]]
    }
    return copia.slice(0, Math.min(tamanoRonda, copia.length)).map(q => ({ q, respondida: null, locked: false, quienes: new Map() }))
  }

  function barra(idx, total) {
    if (total <= 1) return ''
    const llenos = Math.ceil(((idx + 1) / total) * 10)
    return '▰'.repeat(llenos) + '▱'.repeat(10 - llenos)
  }

  function textoDe(q, idx, total) {
    const opciones = LETRAS
      .filter(l => q.opciones[l])
      .map(l => `*${l}.*  ${q.opciones[l]}`)
      .join('\n')
    return (
      `╭─────────────────\n` +
      `│ 🧩 *${titulo}*\n` +
      `│ 📋 Pregunta *${idx + 1}* de *${total}*\n` +
      `│ ${barra(idx, total)}\n` +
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

  // Corrige un toque. Devuelve true si había una ronda activa en este chat.
  async function procesar({ sock, msg, from, n, letra }) {
    const estado = activos.get(from)
    if (!estado) return false
    // Se busca aunque ya se haya pasado a la siguiente: los rezagados
    // igual reciben su ✅/❌, sin avanzar otra vez.
    const item = estado.ronda.find(it => it.q.n === n)
    if (!item) return true // pregunta que no es de esta ronda: nada que hacer

    const bien = letra === item.q.clave
    await sock.sendMessage(from, { react: { text: bien ? '✅' : '❌', key: msg.key } }).catch(() => {})

    if (!GRUPO(from)) {
      // En privado la corrige y avanza de inmediato; solo su dueño tiene el chat
      item.respondida = bien ? 'bien' : 'mal'
      if (bien) await registrarPunto(msg.key.participant || msg.key.remoteJid || from, categoria)
      limpiarTimer(estado)
      await avanzar({ sock, from, estado })
      return true
    }

    // En grupo: cada persona recibe su ✅/❌ (ya contado con la reacción de arriba)
    // una sola vez por pregunta; los toques repetidos no suman puntos.
    const quien = normalizarJid(msg.key.participant || msg.key.remoteJid || from)
    if (!item.quienes.has(quien)) {
      item.quienes.set(quien, bien)
      if (bien) await registrarPunto(quien, categoria)
    }

    if (!item.locked) {
      item.locked = true
      estado.timer = setTimeout(() => {
        avanzar({ sock, from, estado })
          .catch(e => console.error(`[${categoria}]`, e.message))
      }, TIEMPO_GRUPO)
    }
    return true
  }

  async function hacerPregunta({ sock, from, quoted }) {
    if (!datos.length) {
      await sock.sendMessage(from, { text: 'El banco de preguntas no está disponible todavía. Intenta en un momento.' }, { quoted })
      return
    }
    // Si hay una ronda a medias en este chat, continúa donde quedó
    const enCurso = activos.get(from)
    if (enCurso) {
      const idx = enCurso.ronda.findIndex(it => !it.respondida)
      if (idx !== -1) {
        await mandarPregunta({ sock, from, item: enCurso.ronda[idx], idx, total: enCurso.ronda.length })
        return
      }
    }
    limpiarTimer(enCurso)
    const ronda = elegirPreguntas()
    activos.set(from, { titulo, ronda, timer: null })
    await mandarPregunta({ sock, from, item: ronda[0], idx: 0, total: ronda.length })
  }

  function sinActiva(sock, from, quoted) {
    return sock.sendMessage(from, { text: `No hay ronda activa. Escribe .${categoria} para empezar una.` }, { quoted })
  }

  return { hacerPregunta, procesar, sinActiva, tieneActiva: jid => activos.has(jid) }
}
