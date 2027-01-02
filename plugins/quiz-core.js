import { rapido, enviarBotones } from '../botones.js'

const sesiones = new Map()
const LETRAS = ['A', 'B', 'C', 'D']

function claveDe(categoria, from) {
  return `${categoria}|${from}`
}

function normalizarPregunta(raw, index) {
  const opciones = raw?.opciones && typeof raw.opciones === 'object' ? raw.opciones : {}
  return {
    n: Number.isInteger(Number(raw?.n)) ? Number(raw.n) : index + 1,
    pregunta: String(raw?.pregunta || raw?.question || '').trim(),
    opciones,
    clave: String(raw?.clave || raw?.respuesta || '').trim().toUpperCase()
  }
}

export function initQuizPlugin({ categoria, titulo, pie, datos, tamanoRonda }) {
  const banco = datos.map(normalizarPregunta).filter(item => item.pregunta && LETRAS.includes(item.clave) && LETRAS.some(letra => item.opciones[letra]))

  function elegir() {
    return [...banco].sort(() => Math.random() - 0.5).slice(0, Math.min(tamanoRonda, banco.length))
  }

  async function preguntaActual(sock, from, quoted) {
    const clave = claveDe(categoria, from)
    const sesion = sesiones.get(clave)
    if (!sesion) return
    const item = sesion.preguntas[sesion.indice]
    const opciones = LETRAS.filter(letra => item.opciones[letra]).map(letra => `${letra}) ${item.opciones[letra]}`).join('\n')
    await enviarBotones(sock, from, {
      texto: `*${titulo}*\n\nPregunta ${sesion.indice + 1} de ${sesion.preguntas.length}\n\n${item.pregunta}\n\n${opciones}`,
      pie,
      botones: LETRAS.filter(letra => item.opciones[letra]).map(letra => rapido(letra, `.${categoria} resp ${item.n} ${letra}`))
    }, quoted)
  }

  async function hacerPregunta(sock, from, quoted) {
    if (!banco.length) return sock.sendMessage(from, { text: 'El banco de preguntas no está disponible todavía.' }, { quoted })
    const clave = claveDe(categoria, from)
    let sesion = sesiones.get(clave)
    if (!sesion || sesion.indice >= sesion.preguntas.length) {
      sesion = { preguntas: elegir(), indice: 0, aciertos: 0 }
      sesiones.set(clave, sesion)
    }
    await preguntaActual(sock, from, quoted)
  }

  async function responder(sock, msg, from, args) {
    const sesion = sesiones.get(claveDe(categoria, from))
    if (!sesion) return
    const numero = Number(args[1])
    const letra = String(args[2] || args[1] || '').toUpperCase()
    const item = Number.isInteger(numero) ? sesion.preguntas.find(pregunta => pregunta.n === numero) : sesion.preguntas[sesion.indice]
    if (!item || item !== sesion.preguntas[sesion.indice] || !LETRAS.includes(letra)) return
    const correcta = letra === item.clave
    await sock.sendMessage(from, { react: { text: correcta ? '✅' : '❌', key: msg.key } }).catch(() => {})
    if (correcta) sesion.aciertos += 1
    sesion.indice += 1
    if (sesion.indice >= sesion.preguntas.length) {
      sesiones.delete(claveDe(categoria, from))
      return sock.sendMessage(from, { text: `Ronda terminada.\n\nAciertos: ${sesion.aciertos} de ${sesion.preguntas.length}` })
    }
    await preguntaActual(sock, from)
  }

  return { hacerPregunta, responder }
}
