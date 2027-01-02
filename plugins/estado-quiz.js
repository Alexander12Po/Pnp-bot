// Estado de las rondas de estudio, guardado en MongoDB (colección propia, aparte de la
// sesión de WhatsApp). Si Render se reinicia, la ronda sobrevive y continúa donde quedó.
// Si MongoDB falla, el log lo registra y la ronda sigue en memoria; nunca traba el chat.
import { MongoClient } from 'mongodb'

let coleccionCache = null
// Respaldo en memoria para cuando MongoDB no está disponible (p. ej. sin MONGODB_URI):
// el bot sigue funcionando hasta que se reinicie el proceso.
const memoria = new Map()
const respuestasVistas = new Set()

// Límite de espera por operación: si Mongo tarda más de 2 s, seguimos sin él (modo memoria)
const LIMITE_MS = 2_000

function conLimite(promesa) {
  return Promise.race([
    promesa,
    new Promise(resuelve => setTimeout(() => resuelve(null), LIMITE_MS))
  ])
}

async function coleccion() {
  if (coleccionCache) return coleccionCache
  const uri = process.env.MONGODB_URI
  if (!uri) return null
  try {
    const cliente = new MongoClient(uri, { serverSelectionTimeoutMS: LIMITE_MS })
    const promesa = cliente.connect()
    // Límite de espera: si Mongo tarda demasiado, seguimos sin él (modo memoria)
    const listo = await conLimite(promesa.then(() => true))
    if (!listo) {
      console.error('[quiz-estado] MongoDB tardó demasiado; funcionando sin persistencia.')
      promesa.catch(() => {})
      return null
    }
    coleccionCache = cliente.db('botpnp').collection('quiz_estado')
    return coleccionCache
  } catch (e) {
    console.error('[quiz-estado] No se pudo conectar a MongoDB:', e.message)
    return null
  }
}

// Guarda (crea o reemplaza) la sesión de un chat+comando
export async function guardarQuiz(clave, estado) {
  try {
    const col = await conLimite(coleccion())
    if (!col) {
      memoria.set(clave, JSON.stringify(estado))
      return
    }
    await conLimite(col.updateOne(
      { _id: clave },
      { $set: { estado: JSON.stringify(estado) } },
      { upsert: true }
    ))
  } catch (e) {
    console.error(`[quiz-estado] guardar "${clave}":`, e.message)
    memoria.set(clave, JSON.stringify(estado))
  }
}

// Devuelve la sesión guardada o null si no hay / está dañada
export async function cargarQuiz(clave) {
  try {
    const col = await conLimite(coleccion())
    if (!col) return JSON.parse(memoria.get(clave) || 'null')
    const doc = await conLimite(col.findOne({ _id: clave }))
    if (!doc?.estado) return JSON.parse(memoria.get(clave) || 'null')
    return JSON.parse(doc.estado)
  } catch (e) {
    console.error(`[quiz-estado] cargar "${clave}":`, e.message)
    return null
  }
}

// Reclamo atómico: marca una pregunta como respondida una sola vez, aunque lleguen
// dos toques casi juntos. Devuelve true solo para quien reclamó primero.
export async function reclamarPregunta(clave, idxPregunta, respuesta) {
  try {
    const col = await conLimite(coleccion())
    if (!col) return true // sin Mongo: se permite avanzar (modo memoria)
    const r = await conLimite(col.updateOne(
      { _id: clave, [`estado.ronda.${idxPregunta}.respondida`]: null },
      { $set: { [`estado.ronda.${idxPregunta}.respondida`]: respuesta } }
    ))
    if (r === null) return true // Mongo tardó demasiado: mejor avanzar que trabar
    return r.modifiedCount > 0
  } catch (e) {
    console.error(`[quiz-estado] reclamar "${clave}":`, e.message)
    return true // ante un fallo de Mongo, mejor avanzar que trabar
  }
}

// Reclamo atómico por persona: garantiza que la misma persona no cuente dos veces
// en la misma pregunta, aunque el bot se reinicie o lleguen toques casi juntos.
export async function reclamarRespuesta(clave, pregunta, quien) {
  const id = `resp:${clave}:legacy:${pregunta}:${quien}`
  return reclamarRespuestaDeRonda(clave, 'legacy', pregunta, quien, id)
}

async function reclamarRespuestaDeRonda(clave, rondaId, pregunta, quien, id) {
  try {
    const col = await conLimite(coleccion())
    if (!col) return respuestasVistas.has(id) ? false : (respuestasVistas.add(id), true)
    const r = await conLimite(col.updateOne(
      { _id: id },
      { $setOnInsert: { clave, pregunta, quien, fecha: new Date() } },
      { upsert: true }
    ))
    if (r === null) {
      respuestasVistas.add(id)
      return true
    }
    return r.upsertedCount === 1
  } catch (e) {
    console.error(`[quiz-estado] reclamarRespuesta "${clave}":`, e.message)
    return respuestasVistas.has(id) ? false : (respuestasVistas.add(id), true)
  }
}

export async function reclamarRespuestaRonda(clave, rondaId, pregunta, quien) {
  const id = `resp:${clave}:${rondaId}:${pregunta}:${quien}`
  return reclamarRespuestaDeRonda(clave, rondaId, pregunta, quien, id)
}

function idPregunta(clave, rondaId, n) {
  return `pregunta:${clave}:${rondaId}:${n}`
}

export async function guardarPreguntaPendiente({ clave, chat, rondaId, pregunta, mensajeId, comando, owner }) {
  const dato = {
    clave,
    chat,
    rondaId,
    pregunta,
    comando,
    owner: owner || [],
    creada: new Date()
  }
  try {
    const col = await conLimite(coleccion())
    if (!col) {
      memoria.set(idPregunta(clave, rondaId, pregunta.n), JSON.stringify(dato))
      if (mensajeId) memoria.set(`cita:${chat}:${mensajeId}`, JSON.stringify(dato))
      return
    }
    await conLimite(col.updateOne(
      { _id: idPregunta(clave, rondaId, pregunta.n) },
      { $setOnInsert: dato },
      { upsert: true }
    ))
    if (mensajeId) {
      await conLimite(col.updateOne(
        { _id: `cita:${chat}:${mensajeId}` },
        { $setOnInsert: dato },
        { upsert: true }
      ))
    }
  } catch (error) {
    console.error(`[quiz-estado] guardar pregunta pendiente "${clave}":`, error.message)
    memoria.set(idPregunta(clave, rondaId, pregunta.n), JSON.stringify(dato))
    if (mensajeId) memoria.set(`cita:${chat}:${mensajeId}`, JSON.stringify(dato))
  }
}

async function cargarRegistro(id) {
  try {
    const col = await conLimite(coleccion())
    if (!col) return JSON.parse(memoria.get(id) || 'null')
    const doc = await conLimite(col.findOne({ _id: id }))
    return doc?.clave ? doc : JSON.parse(memoria.get(id) || 'null')
  } catch (error) {
    console.error(`[quiz-estado] cargar registro "${id}":`, error.message)
    return JSON.parse(memoria.get(id) || 'null')
  }
}

export async function cargarPreguntaPendiente(clave, rondaId, n) {
  return cargarRegistro(idPregunta(clave, rondaId, n))
}

export async function buscarPreguntaCitada(chat, mensajeId) {
  if (!chat || !mensajeId) return null
  return cargarRegistro(`cita:${chat}:${mensajeId}`)
}

// Borra la sesión guardada de un chat+comando
export async function borrarQuiz(clave) {
  memoria.delete(clave)
  try {
    const col = await coleccion()
    if (!col) return
    await col.deleteOne({ _id: clave })
  } catch (e) {
    console.error(`[quiz-estado] borrar "${clave}":`, e.message)
  }
}
