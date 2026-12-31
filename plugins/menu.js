// Menú principal con botones interactivos
import { rapido, enlace, enviarBotones } from '../botones.js'
import { botConfig } from '../config.js'

export default {
  command: ['menu', 'start', 'inicio'],
  async exec({ sock, from, msg }) {
    await enviarBotones(sock, from, {
      texto: `*${botConfig.botName}*\n\nElige una categoría para practicar. Cada acierto suma 1 punto.`,
      pie: botConfig.botName,
      botones: [
        rapido('ANTONIMOS', '.antonimos'),
        rapido('SINONIMOS', '.sinonimos'),
        rapido('SERIES', '.series'),
        rapido('CULTURA', '.cultura'),
        rapido('TEST DE PERSONALIDAD', '.personalidad'),
        rapido('MIS PUNTOS', '.puntos'),
        rapido('RANKING', '.ranking'),
        enlace('CANAL', 'https://github.com/Alexander12Po/Pnp-bot')
      ]
    }, msg)
  }
}
