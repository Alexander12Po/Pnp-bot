import { GridFSBucket } from 'mongodb'
import { obtenerBaseDatos } from '../mongoAuth.js'

let dbCache = null
let respuestasCache = null
let sesionesCache = null
let bucketCache = null

async function dbEstudio() {
  if (dbCache) return dbCache
  dbCache = await obtenerBaseDatos('estudio')
  respuestasCache = dbCache.collection('reto_respuestas')
  sesionesCache = dbCache.collection('reto_sesiones')
  bucketCache = new GridFSBucket(dbCache, { bucketName: 'paginas' })
  return dbCache
}

function numero(valor) {
  const directo = Number(valor)
  if (Number.isInteger(directo)) return directo
  const encontrado = String(valor || '').match(/\d+/)
  return encontrado ? Number(encontrado[0]) : NaN
}

export function nombreArchivo(valor) {
  const partes = String(valor || '').split(/[\\/]/)
  return (partes[partes.length - 1] || '').split('?')[0]
}

function nombreDesdePagina(pagina) {
  const impresa = numero(pagina)
  if (!Number.isInteger(impresa) || impresa <= 0) return ''
  return `p-${String(impresa).padStart(3, '0')}.jpg`
}

function normalizarPregunta(raw) {
  const test = numero(raw.test)
  const n = numero(raw.n)
  const clave = String(raw.clave || '').trim().toUpperCase()
  const pagina = numero(raw.pagina)
  const imagen = nombreArchivo(raw.img) || nombreDesdePagina(pagina)
  if (!Number.isInteger(test) || !Number.isInteger(n) || !/^[ABCDE]$/.test(clave) || raw.ok === false || raw.ok === 'false') return null
  return { test, n, clave, pagina, imagen }
}

export async function cargarPreguntas(test) {
  const db = await dbEstudio()
  const filtro = {
    clave: { $exists: true, $nin: [null, ''] },
    ...(test === undefined ? {} : { test: { $in: [test, String(test)] } })
  }
  const docs = await db.collection('preguntas').find(filtro).sort({ test: 1, n: 1 }).toArray()
  return docs.map(normalizarPregunta).filter(Boolean)
}

export async function testsDisponibles() {
  const preguntas = await cargarPreguntas()
  return [...new Set(preguntas.map(q => q.test))].sort((a, b) => a - b)
}

export function agruparHojas(preguntas) {
  const unicas = new Map()
  for (const pregunta of preguntas) {
    if (!pregunta.imagen) continue
    if (!unicas.has(pregunta.imagen)) {
      unicas.set(pregunta.imagen, {
        nombre: pregunta.imagen,
        pagina: Number.isInteger(pregunta.pagina) ? pregunta.pagina : Number.MAX_SAFE_INTEGER
      })
    }
  }
  return [...unicas.values()].sort((a, b) => a.pagina - b.pagina || a.nombre.localeCompare(b.nombre))
}

export async function cargarImagen(nombre) {
  await dbEstudio()
  const partes = []
  for await (const parte of bucketCache.openDownloadStreamByName(nombre)) partes.push(parte)
  if (!partes.length) throw new Error(`No encontré la hoja ${nombre} en GridFS.`)
  return Buffer.concat(partes)
}

export async function listarImagenes() {
  const db = await dbEstudio()
  const files = await db.collection('paginas.files')
    .find({}, { projection: { filename: 1 } })
    .toArray()
  return files.map(file => nombreArchivo(file.filename)).filter(Boolean)
}

export async function cargarSesion(chat) {
  await dbEstudio()
  return sesionesCache.findOne({ _id: chat })
}

export async function guardarSesion(chat, cambios) {
  await dbEstudio()
  await sesionesCache.updateOne(
    { _id: chat },
    { $set: { ...cambios, updatedAt: new Date() } },
    { upsert: true }
  )
}

function claveRespuesta(chat, ciclo, test, pregunta, quien) {
  return `${chat}|${ciclo}|${test}|${pregunta}|${quien}`
}

export async function guardarRespuesta({ chat, ciclo, test, pregunta, quien, marcada, correcta }) {
  await dbEstudio()
  const resultado = await respuestasCache.updateOne(
    { _id: claveRespuesta(chat, ciclo, test, pregunta, quien) },
    {
      $setOnInsert: {
        chat,
        ciclo,
        test,
        pregunta,
        quien,
        marcada,
        correcta,
        fecha: new Date()
      }
    },
    { upsert: true }
  )
  return resultado.upsertedCount === 1
}

export async function preguntasRespondidas(chat, ciclo, test) {
  await dbEstudio()
  const docs = await respuestasCache.find(
    { chat, ciclo, test },
    { projection: { pregunta: 1 } }
  ).toArray()
  return new Set(docs.map(doc => Number(doc.pregunta)))
}

export async function reclamarPregunta(chat, ciclo, test, pregunta, datos) {
  await dbEstudio()
  const resultado = await sesionesCache.updateOne(
    { _id: chat, ciclo, test, pregunta, modo: 'pregunta' },
    {
      $set: {
        modo: 'resultado',
        marcada: datos.marcada,
        correcta: datos.correcta,
        respondioPor: datos.quien,
        resultadoAt: new Date(),
        updatedAt: new Date()
      },
      $inc: { aciertos: datos.correcta ? 1 : 0, fallos: datos.correcta ? 0 : 1 }
    }
  )
  return resultado.modifiedCount === 1
}
