// Bot PNP — WhatsApp bot con preguntas de Antónimos, Sinónimos, Series y Cultura
import http from 'node:http'
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion
} from '@whiskeysockets/baileys'
import pino from 'pino'
import QRCode from 'qrcode'
import { handler } from './handler.js'
import { useMongoAuthState } from './mongoAuth.js'

const PORT = process.env.PORT || 3000
const CLAVE = process.env.QR_KEY

let qrActual = null
let conectado = false
let errorConexion = null

async function conectar() {
  const { state, saveCreds, borrarSesion } = await useMongoAuthState()
  const { version } = await fetchLatestBaileysVersion()
  const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }) })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      qrActual = qr
      errorConexion = null
    }
    if (connection === 'open') {
      conectado = true
      qrActual = null
      errorConexion = null
      console.log('Bot conectado')
    }
    if (connection === 'close') {
      conectado = false
      qrActual = null
      const codigo = lastDisconnect?.error?.output?.statusCode
      console.log('Conexión cerrada:', codigo)
      if (codigo === DisconnectReason.loggedOut) {
        await borrarSesion()
      }
      setTimeout(iniciar, 3000)
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const m of messages) {
      try { await handler(sock, m) } catch (e) { console.error(e) }
    }
  })
}

function iniciar() {
  errorConexion = null
  conectar().catch(e => {
    errorConexion = e.message
    console.error(e)
    setTimeout(iniciar, 5000)
  })
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname.toLowerCase() !== '/qr') return res.end('Bot activo')

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  const claveRecibida = url.searchParams.get('clave') || url.searchParams.get('key')
  if (!CLAVE || claveRecibida !== CLAVE) {
    res.statusCode = 403
    return res.end('<meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;text-align:center"><h2>Acceso protegido</h2><p>Abre esta página con la clave QR configurada en Render.</p></body>')
  }

  let cuerpo = '<h2>Esperando el QR...</h2><p>El bot está conectando. Actualiza en unos segundos.</p>'
  if (conectado) cuerpo = '<h2>Bot conectado</h2><p>Ya no necesitas escanear un QR.</p>'
  else if (qrActual) {
    const imagen = await QRCode.toDataURL(qrActual, { width: 300, margin: 2 })
    cuerpo = '<h2>Escanea con WhatsApp</h2><img alt="Código QR de WhatsApp" src="' + imagen + '"><p>WhatsApp → Dispositivos vinculados → Vincular dispositivo</p>'
  } else if (errorConexion) {
    cuerpo = '<h2>No se pudo conectar todavía</h2><p>Revisa la configuración de MongoDB en Render y actualiza esta página.</p>'
  }

  res.end('<meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="5"><body style="text-align:center;font-family:sans-serif;padding:24px">' + cuerpo + '</body>')
}).listen(PORT, () => console.log('Web en puerto ' + PORT))

iniciar()
