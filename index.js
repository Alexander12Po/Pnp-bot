import http from 'node:http'
import makeWASocket, { DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys'
import pino from 'pino'
import QRCode from 'qrcode'
import { handler } from './handler.js'
import { useMongoAuthState } from './mongoAuth.js'

const PORT = Number(process.env.PORT || 3000)
const QR_KEY = process.env.QR_KEY || ''
let qrActual = null
let conectado = false
let conectando = false
let reconexionProgramada = false

function respuestaTexto(res, statusCode, body) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(body)
}

function iniciarServidor() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost')
    if (req.method !== 'GET' && req.method !== 'HEAD') return respuestaTexto(res, 405, 'Method Not Allowed')

    if (url.pathname === '/' || url.pathname === '/health') {
      return respuestaTexto(res, 200, conectado ? 'OK' : 'STARTING')
    }

    if (url.pathname !== '/qr') return respuestaTexto(res, 404, 'Not Found')
    if (!QR_KEY || url.searchParams.get('clave') !== QR_KEY) return respuestaTexto(res, 403, 'Clave incorrecta')
    if (req.method === 'HEAD') return respuestaTexto(res, 200, 'QR')

    res.statusCode = 200
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    let cuerpo = '<h2>Generando QR...</h2>'
    if (conectado) cuerpo = '<h2>Bot conectado</h2>'
    else if (qrActual) {
      const imagen = await QRCode.toDataURL(qrActual, { width: 300 })
      cuerpo = `<h2>Escanea con WhatsApp</h2><img alt="Código QR" src="${imagen}">`
    }
    res.end(`<!doctype html><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="5"><body style="text-align:center;font-family:sans-serif">${cuerpo}</body>`)
  }).listen(PORT, () => console.log(`Web en puerto ${PORT}`))
}

function programarReconexión() {
  if (reconexionProgramada) return
  reconexionProgramada = true
  setTimeout(() => {
    reconexionProgramada = false
    conectar().catch(error => console.error('Error al reconectar:', error.message))
  }, 3000)
}

async function conectar() {
  if (conectando) return
  conectando = true
  try {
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
        console.log('Conexión cerrada:', codigo || 'desconocida')
        if (codigo === DisconnectReason.loggedOut) await borrarSesion()
        programarReconexión()
      }
    })
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return
      for (const message of messages) {
        try { await handler(sock, message) } catch (error) { console.error('Error procesando mensaje:', error.message) }
      }
    })
  } finally {
    conectando = false
  }
}

iniciarServidor()
conectar().catch(error => {
  console.error('No se pudo iniciar WhatsApp:', error.message)
  programarReconexión()
})
