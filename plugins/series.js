// Preguntas de SERIES (numéricas) (banco descargado de SOSI-CODEX-wed, ver bancos.js)
import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['series', 'serie'],
  async exec({ sock, msg, from, args }) {
    const datos = await cargarBanco('series')
    const quiz = initQuizPlugin({ categoria: 'series', titulo: 'SERIES', datos })
    if (args[0] === 'resp') return quiz.responder({ sock, msg, from, args })
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
