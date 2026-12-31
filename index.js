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

// ---------- VINCULACIÓN ----------
async function conectar() {
  // Sesión guardada en MongoDB: sobrevive a los deploys y reinicios de Render.
  const { state, saveCreds, borrarSesion } = await useMongoAuthState()
  const { version } = await fetchLatestBaileysVersion()
  const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }) })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) qrActual = qr
    if (connection === 'open') {
      conectado = true
      qrActual = null
      console.log('Bot conectado')
    }
    if (connection === 'close') {
      conectado = false
      qrActual = null
      const codigo = lastDisconnect?.error?.output?.statusCode
      console.log('Conexión cerrada:', codigo)
      // Si cerraste la sesión desde el celular, se borra de Mongo para pedir QR nuevo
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
  conectar().catch(e => {
    console.error(e)
    setTimeout(iniciar, 5000)
  })
}

// ---------- PÁGINA DEL QR ----------
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname !== '/qr') return res.end('Bot activo')

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  if (!CLAVE || url.searchParams.get('clave') !== CLAVE) {
    res.statusCode = 403
    return res.end('Clave incorrecta')
  }

  let cuerpo = '<h2>Generando QR...</h2>'
  if (conectado) cuerpo = '<h2>✅ Bot conectado</h2>'
  else if (qrActual) {
    const imagen = await QRCode.toDataURL(qrActual, { width: 300 })
    cuerpo = `<h2>Escanea con WhatsApp</h2><img src="${imagen}">`
  }
  res.end(`<meta name="viewport" content="width=device-width">
<meta http-equiv="refresh" content="5">
<body style="text-align:center;font-family:sans-serif">${cuerpo}</body>`)
}).listen(PORT, () => console.log('Web en puerto ' + PORT))

iniciar()
