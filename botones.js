async function baseBaileys() {
  const baileys = await import('@whiskeysockets/baileys')
  return {
    generateWAMessageFromContent: baileys.generateWAMessageFromContent,
    prepareWAMessageMedia: baileys.prepareWAMessageMedia,
    proto: baileys.proto,
    normalizeMessageContent: baileys.normalizeMessageContent
  }
}

export const rapido = (texto, id) => ({
  name: 'quick_reply',
  buttonParamsJson: JSON.stringify({ display_text: texto, id })
})

function citaSegura(quoted, normalizeMessageContent) {
  if (!quoted?.message || !quoted?.key) return undefined
  const message = normalizeMessageContent(quoted.message)
  const tipo = message ? Object.keys(message)[0] : null
  const simples = ['conversation', 'extendedTextMessage', 'imageMessage', 'videoMessage', 'audioMessage', 'documentMessage']
  return tipo && simples.includes(tipo) ? { ...quoted, message } : undefined
}

function nodosNativeFlow(jid) {
  const nodos = [{ tag: 'biz', attrs: {}, content: [{ tag: 'interactive', attrs: { type: 'native_flow', v: '1' }, content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] }] }]
  if (!jid.endsWith('@g.us')) nodos.push({ tag: 'bot', attrs: { biz_bot: '1' } })
  return nodos
}

export async function enviarBotones(sock, jid, { texto, pie = '', botones }, quoted) {
  const { generateWAMessageFromContent, proto, normalizeMessageContent } = await baseBaileys()
  const interactive = proto.Message.InteractiveMessage
  const msg = generateWAMessageFromContent(jid, {
    viewOnceMessage: { message: { messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 }, interactiveMessage: interactive.create({
      body: interactive.Body.create({ text: texto }),
      footer: interactive.Footer.create({ text: pie }),
      nativeFlowMessage: interactive.NativeFlowMessage.create({ buttons: botones })
    }) } }
  }, { quoted: citaSegura(quoted, normalizeMessageContent), userJid: sock.user?.id })
  await sock.relayMessage(jid, msg.message, { messageId: msg.key.id, additionalNodes: nodosNativeFlow(jid) })
  return msg.key
}

export async function enviarImagenConBotones(sock, jid, { titulo, cuerpo, pie = '', botones, imagenBuffer }, quoted) {
  const { generateWAMessageFromContent, prepareWAMessageMedia, proto, normalizeMessageContent } = await baseBaileys()
  const imagen = await prepareWAMessageMedia({ image: imagenBuffer }, { upload: sock.waUploadToServer })
  const interactive = proto.Message.InteractiveMessage
  const msg = generateWAMessageFromContent(jid, {
    viewOnceMessage: { message: { messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 }, interactiveMessage: interactive.create({
      header: interactive.Header.create({ title: titulo, hasMediaAttachment: true, imageMessage: imagen.imageMessage }),
      body: interactive.Body.create({ text: cuerpo }),
      footer: interactive.Footer.create({ text: pie }),
      nativeFlowMessage: interactive.NativeFlowMessage.create({ buttons: botones })
    }) } }
  }, { quoted: citaSegura(quoted, normalizeMessageContent), userJid: sock.user?.id })
  await sock.relayMessage(jid, msg.message, { messageId: msg.key.id, additionalNodes: nodosNativeFlow(jid) })
  return msg.key
}

export function leerBoton(message, normalizeMessageContent) {
  let current = message
  if (normalizeMessageContent) {
    try { current = normalizeMessageContent(message) } catch {}
  }
  const response = current?.interactiveResponseMessage
  const json = response?.nativeFlowResponseMessage?.paramsJson || response?.paramsJson
  if (json) {
    try {
      const parsed = JSON.parse(json)
      const id = parsed.id || parsed.single_select_reply?.id || parsed.single_select_reply?.selectedRowId || parsed.single_select_reply?.selected_row_id
      if (id) return String(id)
    } catch {}
  }
  return current?.listResponseMessage?.singleSelectReply?.selectedRowId || current?.buttonsResponseMessage?.selectedButtonId || current?.templateButtonReplyMessage?.selectedId || null
}
