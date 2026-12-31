// Rondas de ANTÓNIMOS (port de plugins/palabras.js de SOSI-CODEX-wed, modo 'ant').
// Banco: datos/antonimos.json (descargado de SOSI-CODEX-wed, ver bancos.js)
import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['antonimos', 'antonimo'],
  async exec({ sock, msg, from, args }) {
    const datos = await cargarBanco('antonimos')
    const quiz = initQuizPlugin({ categoria: 'antonimos', titulo: 'ANTÓNIMOS', pie: 'PNP Bot · Antónimos', datos, tamanoRonda: 50 })
    if (args[0] === 'resp') {
      const n = parseInt(args[1], 10)
      // Letra escrita suelta (".antonimos resp A") o botón (".antonimos resp <n> <letra>")
      const letra = String((Number.isInteger(n) ? args[2] : args[1]) || '').trim().toUpperCase()
      await quiz.procesar({ sock, msg, from, n: Number.isInteger(n) ? n : null, letra })
      return
    }
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
