import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['sinonimos', 'sinonimo'],
  async exec({ sock, msg, from, args }) {
    const quiz = initQuizPlugin({ categoria: 'sinonimos', titulo: 'SINÓNIMOS', pie: 'PNP Bot · Sinónimos', datos: await cargarBanco('sinonimos'), tamanoRonda: 10 })
    if (args[0] === 'resp') return quiz.responder(sock, msg, from, args)
    await quiz.hacerPregunta(sock, from, msg)
  }
}
