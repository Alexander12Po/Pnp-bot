// Rondas de SERIES numéricas (port de plugins/series.js de SOSI-CODEX-wed).
// Banco: datos/series.json (descargado de SOSI-CODEX-wed, ver bancos.js)
import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['series', 'serie'],
  async exec({ sock, msg, from, args }) {
    const datos = await cargarBanco('series')
    const quiz = initQuizPlugin({ categoria: 'series', titulo: 'SERIES NUMÉRICAS', pie: 'PNP Bot · Series', datos, tamanoRonda: 10 })
    if (args[0] === 'resp') {
      const n = parseInt(args[1], 10)
      // Letra escrita suelta (".series resp A") o botón (".series resp <n> <letra>")
      const letra = String((Number.isInteger(n) ? args[2] : args[1]) || '').trim().toUpperCase()
      await quiz.procesar({ sock, msg, from, n: Number.isInteger(n) ? n : null, letra })
      return
    }
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
