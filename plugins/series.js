// Preguntas de SERIES (numéricas) (archivo comprimido, ver datos/LEEME.txt)
import { readFileSync } from 'fs'
import { gunzipSync } from 'zlib'
import { initQuizPlugin } from './quiz-core.js'

const ruta = new URL('../datos/series.json.gz', import.meta.url)
const datos = JSON.parse(gunzipSync(readFileSync(ruta)).toString())
const quiz = initQuizPlugin({ categoria: 'series', titulo: 'SERIES', datos })

export default {
  command: ['series', 'serie'],
  async exec({ sock, msg, from, args }) {
    if (args[0] === 'resp') return quiz.responder({ sock, msg, from, args })
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
