// Estado de las rondas de estudio, guardado en MongoDB (colección propia, aparte de la
// sesión de WhatsApp). Si Render se reinicia, la ronda sobrevive y continúa donde quedó.
// Si MongoDB falla, el log lo registra y la ronda sigue en memoria; nunca traba el chat.
import { MongoClient } from 'mongodb'

let coleccionCache = null

async function coleccion() {
  if (coleccionCache) return coleccionCache
  const uri = process.env.MONGODB_URI
  if (!uri) return null
  try {
    const cliente = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
    const promesa = cliente.connect()
    // Límite de espera: si Mongo tarda más de 5 s, seguimos sin él (modo memoria)
    const listo = await Promise.race([
      promesa.then(() => true),
      new Promise(resuelve => setTimeout(() => resuelve(false), 5000))
    ])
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
    const col = await Promise.race([
      coleccion(),
      new Promise(resuelve => setTimeout(() => resuelve(null), 5000))
    ])
    if (!col) return
    await col.updateOne(
      { _id: clave },
      { $set: { estado: JSON.stringify(estado) } },
      { upsert: true }
    )
  } catch (e) {
    console.error(`[quiz-estado] guardar "${clave}":`, e.message)
  }
}

// Devuelve la sesión guardada o null si no hay / está dañada
export async function cargarQuiz(clave) {
  try {
    const col = await Promise.race([
      coleccion(),
      new Promise(resuelve => setTimeout(() => resuelve(null), 5000))
    ])
    if (!col) return null
    const doc = await Promise.race([
      col.findOne({ _id: clave }),
      new Promise(resuelve => setTimeout(() => resuelve(null), 5000))
    ])
    if (!doc?.estado) return null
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
    const col = await Promise.race([
      coleccion(),
      new Promise(resuelve => setTimeout(() => resuelve(null), 5000))
    ])
    if (!col) return true // sin Mongo: se permite avanzar (modo memoria)
    const r = await Promise.race([
      col.updateOne(
        { _id: clave, [`estado.ronda.${idxPregunta}.respondida`]: null },
        { $set: { [`estado.ronda.${idxPregunta}.respondida`]: respuesta } }
      ),
      new Promise(resuelve => setTimeout(() => resuelve(null), 5000))
    ])
    if (r === null) return true // Mongo tardó demasiado: mejor avanzar que trabar
    return r.modifiedCount > 0
  } catch (e) {
    console.error(`[quiz-estado] reclamar "${clave}":`, e.message)
    return true // ante un fallo de Mongo, mejor avanzar que trabar el chat
  }
}

// Borra la sesión guardada de un chat+comando
export async function borrarQuiz(clave) {
  try {
    const col = await coleccion()
    if (!col) return
    await col.deleteOne({ _id: clave })
  } catch (e) {
    console.error(`[quiz-estado] borrar "${clave}":`, e.message)
  }
}

// Quita las sesiones dañadas de las rondas de estudio (no toca la sesión de WhatsApp)
export async function limpiarSesionesQuiz() {
  try {
    const col = await coleccion()
    if (!col) return 0
    const r = await col.deleteMany({})
    console.log(`[quiz-estado] Sesiones de estudio reiniciadas: ${r.deletedCount}`)
    return r.deletedCount
  } catch (e) {
    console.error('[quiz-estado] limpiar:', e.message)
    return 0
  }
}
