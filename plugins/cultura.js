import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['cultura'],
  async exec({ sock, msg, from, args }) {
    const quiz = initQuizPlugin({ categoria: 'cultura', titulo: 'CULTURA GENERAL', pie: 'PNP Bot · Cultura', datos: await cargarBanco('cultura'), tamanoRonda: 10 })
    if (args[0] === 'resp') return quiz.responder(sock, msg, from, args)
    await quiz.hacerPregunta(sock, from, msg)
  }
}
