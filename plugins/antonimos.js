// Preguntas de ANTÓNIMOS (banco descargado de SOSI-CODEX-wed, ver bancos.js)
import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['antonimos', 'antonimo'],
  async exec({ sock, msg, from, args }) {
    const datos = await cargarBanco('antonimos')
    const quiz = initQuizPlugin({ categoria: 'antonimos', titulo: 'ANTÓNIMOS', datos })
    if (args[0] === 'resp') return quiz.responder({ sock, msg, from, args })
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
