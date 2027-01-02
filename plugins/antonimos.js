import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['antonimos', 'antonimo'],
  async exec({ sock, msg, from, args }) {
    const quiz = initQuizPlugin({ categoria: 'antonimos', titulo: 'ANTÓNIMOS', pie: 'PNP Bot · Antónimos', datos: await cargarBanco('antonimos'), tamanoRonda: 10 })
    if (args[0] === 'resp') return quiz.responder(sock, msg, from, args)
    await quiz.hacerPregunta(sock, from, msg)
  }
}
