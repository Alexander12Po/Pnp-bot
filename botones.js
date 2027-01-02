// Sistema de botones interactivos de WhatsApp (Baileys oficial, sin fork).
// Basado en botones-core.js de SOSI-CODEX-wed.

// Botón de respuesta rápida: al tocarlo, el bot recibe el id como si fuera un comando
export const rapido = (texto, id) => ({
  name: 'quick_reply',
  buttonParamsJson: JSON.stringify({ display_text: texto, id })
})

// Botón que abre un enlace
export const enlace = (texto, url) => ({
  name: 'cta_url',
  buttonParamsJson: JSON.stringify({ display_text: texto, url, merchant_url: url })
})

// Menú desplegable (las "tres rayitas")
// filas = [{ title, description, id }]
export const lista = (titulo, filas, seccion = 'Comandos') => ({
  name: 'single_select',
  buttonParamsJson: JSON.stringify({ title: titulo, sections: [{ title: seccion, rows: filas }] })
})

// Deja solo el mensaje citado "plano" que Baileys sabe procesar
function citaSegura(quoted, normalizeMessageContent) {
  if (!quoted?.message || !quoted?.key) return undefined
  const m = normalizeMessageContent(quoted.message)
  const tipo = m ? Object.keys(m)[0] : null
  const simples = ['conversation', 'extendedTextMessage', 'imageMessage', 'videoMessage', 'audioMessage', 'documentMessage']
  return tipo && simples.includes(tipo) ? { ...quoted, message: m } : undefined
}

// Nodos extra que WhatsApp exige para mostrar los botones native flow
function nodosNativeFlow(jid) {
  const nodos = [{
    tag: 'biz', attrs: {},
    content: [{
      tag: 'interactive', attrs: { type: 'native_flow', v: '1' },
      content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
    }]
  }]
  if (!jid.endsWith('@g.us')) nodos.push({ tag: 'bot', attrs: { biz_bot: '1' } })
  return nodos
}

async function baseBaileys() {
  const B = await import('@whiskeysockets/baileys')
  return {
    generateWAMessageFromContent: B.generateWAMessageFromContent,
    prepareWAMessageMedia: B.prepareWAMessageMedia,
    proto: B.proto,
    normalizeMessageContent: B.normalizeMessageContent
  }
}

// --- Mensaje interactivo solo con botones (sin imagen) ---
export async function enviarBotones(sock, jid, { texto, pie = '', botones }, quoted) {
  const { generateWAMessageFromContent, proto, normalizeMessageContent } = await baseBaileys()
  const IM = proto.Message.InteractiveMessage

  const msg = generateWAMessageFromContent(jid, {
    viewOnceMessage: {
      message: {
        messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
        interactiveMessage: IM.create({
          body: IM.Body.create({ text: texto }),
          footer: IM.Footer.create({ text: pie }),
          nativeFlowMessage: IM.NativeFlowMessage.create({ buttons: botones })
        })
      }
    }
  }, { quoted: citaSegura(quoted, normalizeMessageContent), userJid: sock.user?.id })

  await sock.relayMessage(jid, msg.message, {
    messageId: msg.key.id,
    additionalNodes: nodosNativeFlow(jid)
  })
}

// --- Mensaje interactivo con foto arriba y botones debajo ---
export async function enviarImagenConBotones(sock, jid, { titulo, cuerpo, pie = '', botones, imagenBuffer }) {
  const { generateWAMessageFromContent, prepareWAMessageMedia, proto } = await baseBaileys()
  const IM = proto.Message.InteractiveMessage

  let media
  try {
    media = await prepareWAMessageMedia(
      { image: imagenBuffer },
      { upload: sock.waUploadToServer }
    )
  } catch (error) {
    console.error('[botones] No se pudo preparar la imagen:', error.message)
    return enviarBotones(sock, jid, { texto: `${titulo}\n\n${cuerpo}`, pie, botones })
  }

  const msg = generateWAMessageFromContent(jid, {
    viewOnceMessage: {
      message: {
        messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
        interactiveMessage: IM.create({
          header: IM.Header.create({ hasMediaAttachment: true, ...media }),
          body: IM.Body.create({ text: `${titulo}\n\n${cuerpo}` }),
          footer: IM.Footer.create({ text: pie }),
          nativeFlowMessage: IM.NativeFlowMessage.create({ buttons: botones })
        })
      }
    }
  }, { userJid: sock.user?.id })

  await sock.relayMessage(jid, msg.message, {
    messageId: msg.key.id,
    additionalNodes: nodosNativeFlow(jid)
  })
}

const normalizar = (message, normalizeMessageContent) => {
  if (!normalizeMessageContent) return message
  try { return normalizeMessageContent(message) } catch { return message }
}

// Lee el botón que tocó el usuario y devuelve su id (o null).
// Cubre quick_reply, single_select, cta_url y los formatos antiguos.
export function leerBoton(message, normalizeMessageContent) {
  const m = normalizar(message, normalizeMessageContent)
  const r = m?.interactiveResponseMessage
  const json = r?.nativeFlowResponseMessage?.paramsJson || r?.paramsJson
  if (json) {
    try {
      const p = JSON.parse(json)
      const id = p.id || p.single_select_reply?.id || p.single_select_reply?.selectedRowId ||
        p.single_select_reply?.selected_row_id || p.url_button_reply?.id || null
      if (id) return String(id)
    } catch { /* paramsJson inválido */ }
  }
  return m?.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m?.buttonsResponseMessage?.selectedButtonId ||
    m?.templateButtonReplyMessage?.selectedId || null
}
