import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['series', 'serie'],
  async exec({ sock, msg, from, args }) {
    const quiz = initQuizPlugin({ categoria: 'series', titulo: 'SERIES NUMÉRICAS', pie: 'PNP Bot · Series', datos: await cargarBanco('series'), tamanoRonda: 10 })
    if (args[0] === 'resp') return quiz.responder(sock, msg, from, args)
    await quiz.hacerPregunta(sock, from, msg)
  }
}
