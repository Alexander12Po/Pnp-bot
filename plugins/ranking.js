// Ranking global (top 10)
import { obtenerRanking } from '../puntos.js'
import { rapido, enviarBotones } from '../botones.js'

export default {
  command: ['ranking', 'top'],
  async exec({ sock, msg, from, args }) {
    const categoria = ['antonimos', 'sinonimos', 'series', 'cultura', 'personalidad'].includes((args[0] || '').toLowerCase())
      ? args[0].toLowerCase() : null
    const top = await obtenerRanking(categoria)
    if (!top.length) {
      return sock.sendMessage(from, { text: 'Todavía no hay puntos registrados.' }, { quoted: msg })
    }
    const medallas = ['🥇', '🥈', '🥉']
    const lineas = top.map((r, i) => `${medallas[i] || `${i + 1}.`} wa.me/${r.jugador}: *${r.puntos}* pts`)
    await enviarBotones(sock, from, {
      texto: `*RANKING${categoria ? ' — ' + categoria.toUpperCase() : ' GENERAL'}*\n\n${lineas.join('\n')}`,
      pie: 'PNP Bot',
      botones: [
        rapido('ANTONIMOS', '.antonimos'),
        rapido('SINONIMOS', '.sinonimos'),
        rapido('SERIES', '.series'),
        rapido('CULTURA', '.cultura')
      ]
    }, msg)
  }
}
