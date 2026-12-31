// Preguntas de SINÓNIMOS (banco descargado de SOSI-CODEX-wed, ver bancos.js)
import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['sinonimos', 'sinonimo'],
  async exec({ sock, msg, from, args }) {
    const datos = await cargarBanco('sinonimos')
    const quiz = initQuizPlugin({ categoria: 'sinonimos', titulo: 'SINÓNIMOS', datos })
    if (args[0] === 'resp') return quiz.responder({ sock, msg, from, args })
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
