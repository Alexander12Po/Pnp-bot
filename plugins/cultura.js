// Rondas de CULTURA GENERAL (port de plugins/cultura.js de SOSI-CODEX-wed).
// Banco: datos/cultura.json (descargado de SOSI-CODEX-wed, ver bancos.js)
import { initQuizPlugin } from './quiz-core.js'
import { cargarBanco } from '../bancos.js'

export default {
  command: ['cultura'],
  async exec({ sock, msg, from, args }) {
    const datos = await cargarBanco('cultura')
    const quiz = initQuizPlugin({ categoria: 'cultura', titulo: 'CULTURA GENERAL', pie: '🛡️ PNP Bot · Cultura General', datos, tamanoRonda: 100 })
    if (args[0] === 'resp') {
      const n = parseInt(args[1], 10)
      const letra = String(args[2] || '').trim().toUpperCase()
      if (Number.isInteger(n)) await quiz.procesar({ sock, msg, from, n, letra })
      return
    }
    await quiz.hacerPregunta({ sock, from, quoted: msg })
  }
}
