// Motor de rondas de preguntas (port de plugins/series.js y palabras.js de SOSI-CODEX-wed).
// Cada comando (cultura, sinonimos, antonimos, series) tiene SU PROPIA sesión por chat:
// la clave es "categoria|chat", así nunca se mezclan bancos ni rondas.
// La sesión se guarda en MongoDB y sobrevive a reinicios de Render. En grupo se espera
// 5 s desde la primera respuesta y se avanza UNA sola vez; en privado se avanza al instante.
import { rapido, enviarBotones } from '../botones.js'
import { registrarPunto } from '../puntos.js'
import { cargarQuiz, guardarQuiz, reclamarPregunta, borrarQuiz } from './estado-quiz.js'

// quizzes activos en memoria: "categoria|jid" -> estado
const activos = new Map()

const GRUPO = jid => String(jid || '').endsWith('@g.us')
const TIEMPO_GRUPO = 5_000
const LETRAS = ['A', 'B', 'C', 'D']

function normalizarJid(jid) {
  const numero = String(jid || '').split('@')[0].split(':')[0]
  return numero + '@s.whatsapp.net'
}

// Último comando que envió una pregunta a cada chat: una letra escrita (A-D)
// cuenta para ese comando, no siempre para cultura.
const ultimoComando = new Map()
export function categoriaDeLetra(from) {
  return ultimoComando.get(from) || null
}

export function initQuizPlugin({ categoria, titulo, pie, datos, tamanoRonda = 10 }) {

  const claveDe = from => `${categoria}|${from}`

  function elegirPreguntas() {
    const copia = [...datos]
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]]
    }
    return copia.slice(0, Math.min(tamanoRonda, copia.length)).map(q => ({
      q, respondida: null, locked: false, quienes: new Map()
    }))
  }

  // MongoDB guarda JSON plano: el Map de participantes se convierte a array
  function plano(estado) {
    return {
      titulo: estado.titulo,
      ronda: estado.ronda.map(it => ({
        q: it.q,
        respondida: it.respondida,
        locked: it.locked,
        quienes: [...it.quienes]
      }))
    }
  }

  function revivir(estado) {
    for (const it of estado.ronda || []) it.quienes = new Map(it.quienes || [])
    estado.timer = null
    estado.avanzando = false
    estado.enviada = null
    estado.cerrada = false
    return estado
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
    ultimoComando.set(from, categoria)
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

  // Pasa a la siguiente pregunta pendiente o cierra la ronda con el resumen
  async function avanzar({ sock, from, estado }) {
    const idx = estado.ronda.findIndex(it => !it.respondida)
    if (idx !== -1) {
      // Anti-duplicado: si varios toques casi simultáneos disparan el avance,
      // solo el primero envía la siguiente pregunta. Los demás la encuentran
      // ya marcada como enviada y no la reenvían.
      if (estado.enviada === idx) return
      estado.enviada = idx
      await guardarQuiz(claveDe(from), plano(estado))
      await mandarPregunta({ sock, from, item: estado.ronda[idx], idx, total: estado.ronda.length })
      return
    }
    // Anti-duplicado también al cerrar: el resumen final se manda una sola vez.
    if (estado.cerrada) return
    estado.cerrada = true
    const clave = claveDe(from)
    activos.delete(clave)
    await borrarQuiz(clave)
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

  async function avanzarSinTrabar({ sock, from, estado }) {
    estado.avanzando = true
    try { await avanzar({ sock, from, estado }) }
    catch (e) { console.error(`[${categoria}] avanzar:`, e.message) }
    finally { estado.avanzando = false }
  }

  // Corrige un toque. n = número de pregunta (null/NaN para "la pregunta vigente",
  // que es como llega una letra escrita). Devuelve true si había sesión en este chat.
  async function procesar({ sock, msg, from, n, letra }) {
    const clave = claveDe(from)
    let estado = activos.get(clave)
    if (!estado) {
      // Tras un reinicio la sesión se recupera de MongoDB y continúa donde quedó
      const guardado = await cargarQuiz(clave)
      if (!guardado) return false
      estado = revivir(guardado)
      activos.set(clave, estado)
    }
    if (estado.avanzando) return true

    const idxPendiente = estado.ronda.findIndex(it => !it.respondida)
    const item = Number.isInteger(n)
      ? estado.ronda.find(it => it.q.n === n)
      : (idxPendiente !== -1 ? estado.ronda[idxPendiente] : null)
    if (!item) return true // pregunta que no es de esta ronda: nada que hacer
    const idxItem = estado.ronda.indexOf(item)

    const bien = letra === item.q.clave
    await sock.sendMessage(from, { react: { text: bien ? '✅' : '❌', key: msg.key } }).catch(() => {})

    const quien = normalizarJid(msg.key.participant || msg.key.remoteJid || from)
    const yaEstaba = item.respondida !== null

    if (!GRUPO(from)) {
      // En privado se corrige y avanza al instante; solo su dueño tiene el chat
      if (yaEstaba) return true
      const reclamo = await reclamarPregunta(clave, idxItem, bien ? 'bien' : 'mal')
      if (!reclamo) return true
      item.respondida = bien ? 'bien' : 'mal'
      if (bien) registrarPunto(quien, categoria).catch(() => {})
      limpiarTimer(estado)
      await avanzarSinTrabar({ sock, from, estado })
      return true
    }

    // En grupo: cada persona recibe su ✅/❌ una sola vez por pregunta; los toques
    // repetidos no vuelven a contar. El primer toque fija la respuesta de forma
    // atómica en MongoDB y programa el avance; nadie puede avanzar dos veces.
    const primeraVezDeEste = !item.quienes.has(quien)
    if (primeraVezDeEste) item.quienes.set(quien, bien)
    if (primeraVezDeEste && bien) registrarPunto(quien, categoria).catch(() => {})

    if (yaEstaba) {
      // Ya se respondió: si el temporizador se perdió por un reinicio, este toque hace avanzar.
      // Si el avance normal ya envió la siguiente pregunta, el control anti-duplicado
      // de "avanzar" evita que se reenvíe.
      if (!estado.timer) await avanzarSinTrabar({ sock, from, estado })
      return true
    }

    const reclamo = await reclamarPregunta(clave, idxItem, bien ? 'bien' : 'mal')
    if (!reclamo) return true // otro toque casi simultáneo ya fijó la respuesta y ya programó el avance
    item.respondida = bien ? 'bien' : 'mal'
    item.locked = true

    // Un solo temporizador aunque dos toques pasen el reclamo a la vez (p. ej. sin Mongo):
    // así el avance solo se programa una vez.
    if (!estado.timer) {
      estado.timer = setTimeout(() => {
        estado.timer = null
        avanzarSinTrabar({ sock, from, estado })
      }, TIEMPO_GRUPO)
    }
    return true
  }

  async function hacerPregunta({ sock, from, quoted }) {
    if (!datos.length) {
      await sock.sendMessage(from, { text: 'El banco de preguntas no está disponible todavía. Intenta en un momento.' }, { quoted })
      return
    }
    const clave = claveDe(from)
    let estado = activos.get(clave)
    if (!estado) {
      const guardado = await cargarQuiz(clave)
      if (guardado) estado = revivir(guardado)
    }

    // Si hay una ronda a medias en este chat, continúa donde quedó
    if (estado) {
      const idx = estado.ronda.findIndex(it => !it.respondida)
      if (idx !== -1) {
        activos.set(clave, estado)
        ultimoComando.set(from, categoria)
        await mandarPregunta({ sock, from, item: estado.ronda[idx], idx, total: estado.ronda.length })
        return
      }
    }
    limpiarTimer(estado)
    const ronda = elegirPreguntas()
    const nuevo = { titulo, ronda, timer: null, avanzando: false, enviada: null, cerrada: false }
    activos.set(clave, nuevo)
    await guardarQuiz(clave, plano(nuevo))
    await mandarPregunta({ sock, from, item: ronda[0], idx: 0, total: ronda.length })
  }

  return { hacerPregunta, procesar }
}
