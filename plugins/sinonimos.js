// Rondas de SINÓNIMOS (port de plugins/palabras.js de SOSI-CODEX-wed, modo 'sin').
// Banco: datos/sinonimos.json (descargado de SOSI-CODEX-wed, ver bancos.js)
import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['sinonimos', 'sinonimo'],
  async exec({ sock, msg, from, args }) {
    const datos = await cargarBanco('sinonimos')
    const quiz = initQuizPlugin({ categoria: 'sinonimos', titulo: 'SINÓNIMOS', pie: 'PNP Bot · Sinónimos', datos, tamanoRonda: 50 })
    if (args[0] === 'resp') {
      const n = parseInt(args[1], 10)
      const letra = String(args[2] || '').trim().toUpperCase()
      if (Number.isInteger(n)) await quiz.procesar({ sock, msg, from, n, letra })
      return
    }
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
