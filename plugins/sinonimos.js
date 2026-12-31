// Preguntas de SINÓNIMOS (archivo comprimido, ver datos/LEEME.txt)
import { readFileSync } from 'fs'
import { gunzipSync } from 'zlib'
import { initQuizPlugin } from './quiz-core.js'

const ruta = new URL('../datos/sinonimos.json.gz', import.meta.url)
const datos = JSON.parse(gunzipSync(readFileSync(ruta)).toString())
const quiz = initQuizPlugin({ categoria: 'sinonimos', titulo: 'SINÓNIMOS', datos })

export default {
  command: ['sinonimos', 'sinonimo'],
  async exec({ sock, msg, from, args }) {
    if (args[0] === 'resp') return quiz.responder({ sock, msg, from, args })
    await quiz.hacerPregunta({ sock, msg, from, args, quoted: msg }.quoted)
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
