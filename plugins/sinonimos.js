// Preguntas de SINÓNIMOS
import { readFileSync } from 'fs'
import { initQuizPlugin } from './quiz-core.js'

const ruta = new URL('../datos/sinonimos.json', import.meta.url)
const datos = JSON.parse(readFileSync(ruta, 'utf8'))
const quiz = initQuizPlugin({ categoria: 'sinonimos', titulo: 'SINÓNIMOS', datos })

export default {
  command: ['sinonimos', 'sinonimo'],
  async exec({ sock, msg, from, args }) {
    if (args[0] === 'resp') return quiz.responder({ sock, msg, from, args })
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
