import { rapido, enviarBotones } from '../botones.js'
import { botConfig } from '../config.js'

export default {
  command: ['menu', 'start', 'inicio'],
  async exec({ sock, from, msg }) {
    await enviarBotones(sock, from, {
      texto: `*${botConfig.botName}*\n\nElige una categoría para practicar.`,
      pie: botConfig.botName,
      botones: [
        rapido('ANTÓNIMOS', '.antonimos'),
        rapido('SINÓNIMOS', '.sinonimos'),
        rapido('SERIES', '.series'),
        rapido('CULTURA', '.cultura')
      ]
    }, msg)
  }
}
