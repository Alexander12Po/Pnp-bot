// Núcleo de los juegos de preguntas (antónimos, sinónimos, series, cultura).
// Cada ronda se guarda en MongoDB, así que sobrevive a reinicios de Render y a que
// Render se duerma. La respuesta se identifica por el número de pregunta que viaja
// en el botón (o en el mensaje citado), no por "ser la última enviada", y las
// preguntas nunca vencen: puedes contestar incluso días después.
import { rapido, enviarBotones } from '../botones.js'
import { cargarQuiz, guardarQuiz, reclamarPregunta, reclamarRespuesta, borrarQuiz } from './estado-quiz.js'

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

  async function preguntaActual(sock, from, quoted, sesion) {
    const item = sesion.ronda[sesion.indice]
    const letras = LETRAS.filter(letra => item.opciones[letra])
    const opciones = letras.map(letra => `${letra}) ${item.opciones[letra]}`).join('\n')
    await enviarBotones(sock, from, {
      texto: `*${titulo}*\n\nPregunta ${sesion.indice + 1} de ${sesion.ronda.length}\n\n${item.pregunta}\n\n${opciones}`,
      pie,
      botones: letras.map(letra => rapido(letra, `.${categoria} resp ${item.n} ${letra}`))
    }, quoted)
  }

  async function hacerPregunta(sock, from, quoted) {
    if (!banco.length) return sock.sendMessage(from, { text: 'El banco de preguntas no está disponible todavía.' }, { quoted })
    const clave = claveDe(categoria, from)
    let sesion = await cargarQuiz(clave)
    if (!sesion || sesion.indice >= sesion.ronda.length) {
      sesion = { ronda: elegir(), indice: 0, aciertos: 0, respondieron: [] }
      await guardarQuiz(clave, sesion)
    }
    await preguntaActual(sock, from, quoted, sesion)
  }

  async function responder(sock, msg, from, args, sender) {
    const clave = claveDe(categoria, from)
    const sesion = await cargarQuiz(clave)
    if (!sesion) return
    const numero = Number(args[1])
    const letra = String(args[2] || args[1] || '').toUpperCase()
    // La pregunta se identifica por el id del botón, no por "la última enviada":
    // funciona con botón y con la letra citando la pregunta, aunque hayan pasado días.
    const item = Number.isInteger(numero) ? sesion.ronda.find(pregunta => pregunta.n === numero) : sesion.ronda[sesion.indice]
    if (!item || !LETRAS.includes(letra)) return
    const idx = sesion.ronda.indexOf(item)

    const quien = String(sender || from)
    const primeraVez = await reclamarRespuesta(clave, item.n, quien)
    if (!primeraVez) return // esta persona ya respondió esta pregunta: no contar dos veces

    const correcta = letra === item.clave
    await sock.sendMessage(from, { react: { text: correcta ? '✅' : '❌', key: msg.key } }).catch(() => {})

    // Si la pregunta respondida no era la actual, avanzamos hasta la siguiente sin responder
    if (idx >= sesion.indice) {
      sesion.indice = idx + 1
      if (correcta) sesion.aciertos += 1
      if (sesion.indice >= sesion.ronda.length) {
        await borrarQuiz(clave)
        return sock.sendMessage(from, { text: `Ronda terminada.\n\nAciertos: ${sesion.aciertos} de ${sesion.ronda.length}` })
      }
    } else if (correcta) {
      sesion.aciertos += 1
    }
    await guardarQuiz(clave, sesion)
    await preguntaActual(sock, from, null, sesion)
  }

  return { hacerPregunta, responder }
}
