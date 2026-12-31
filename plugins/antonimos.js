// Preguntas de ANTÓNIMOS
import { readFileSync } from 'fs'
import { initQuizPlugin } from './quiz-core.js'

const ruta = new URL('../datos/antonimos.json', import.meta.url)
const datos = JSON.parse(readFileSync(ruta, 'utf8'))
const quiz = initQuizPlugin({ categoria: 'antonimos', titulo: 'ANTÓNIMOS', datos })

export default {
  command: ['antonimos', 'antonimo'],
  async exec({ sock, msg, from, args }) {
    if (args[0] === 'resp') return quiz.responder({ sock, msg, from, args })
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
