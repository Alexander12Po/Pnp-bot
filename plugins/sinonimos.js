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
      // Letra escrita suelta (".sinonimos resp A") o botón (".sinonimos resp <n> <letra>")
      const letra = String((Number.isInteger(n) ? args[2] : args[1]) || '').trim().toUpperCase()
      await quiz.procesar({ sock, msg, from, n: Number.isInteger(n) ? n : null, letra })
      return
    }
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
