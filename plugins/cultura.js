// Preguntas de CULTURA general (banco descargado de SOSI-CODEX-wed, ver bancos.js)
import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['cultura'],
  async exec({ sock, msg, from, args }) {
    const datos = await cargarBanco('cultura')
    const quiz = initQuizPlugin({ categoria: 'cultura', titulo: 'CULTURA', datos })
    if (args[0] === 'resp') return quiz.responder({ sock, msg, from, args })
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
