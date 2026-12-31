// Preguntas de ANTÓNIMOS (archivo comprimido, ver datos/LEEME.txt)
import { readFileSync, writeFileSync } from 'fs'
import { gunzipSync } from 'zlib'
import { initQuizPlugin } from './quiz-core.js'

const ruta = new URL('../datos/antonimos.json.gz', import.meta.url)
const datos = JSON.parse(gunzipSync(readFileSync(ruta)).toString())
const quiz = initQuizPlugin({ categoria: 'antonimos', titulo: 'ANTÓNIMOS', datos })

export default {
  command: ['antonimos', 'antonimo'],
  async exec({ sock, msg, from, args }) {
    if (args[0] === 'resp') return quiz.responder({ sock, msg, from, args })
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
