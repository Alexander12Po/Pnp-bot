// Puntos personales
import { obtenerPuntos } from '../puntos.js'
import { rapido, enviarBotones } from '../botones.js'

const CATEGORIAS = ['antonimos', 'sinonimos', 'series', 'cultura', 'personalidad']

export default {
  command: ['puntos', 'misPuntos', 'mispuntos'],
  async exec({ sock, msg, from, sender }) {
    const filas = await obtenerPuntos(sender)
    const porCategoria = new Map(filas.map(f => [f.categoria, f.puntos]))
    const total = filas.reduce((s, f) => s + f.puntos, 0)
    const lineas = CATEGORIAS.map(c => `• ${c.charAt(0).toUpperCase() + c.slice(1)}: *${porCategoria.get(c) || 0}*`)
    await enviarBotones(sock, from, {
      texto: `*TUS PUNTOS*\n\n${lineas.join('\n')}\n\n*Total: ${total}*`,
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
