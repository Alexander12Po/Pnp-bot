import { MongoClient } from 'mongodb'
import { BufferJSON, initAuthCreds, proto } from '@whiskeysockets/baileys'

let coleccionPromise
let avisoMemoria = false
const memoria = new Map()
const bases = new Map()

async function conectarMongo() {
  if (coleccionPromise) return coleccionPromise

  coleccionPromise = (async () => {
    const uri = process.env.MONGODB_URI
    if (!uri) {
      if (!avisoMemoria) {
        console.warn('MONGODB_URI no está configurada: la sesión solo vivirá mientras el proceso esté activo.')
        avisoMemoria = true
      }
      return null
    }

    const cliente = new MongoClient(uri, {
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 10,
      retryWrites: true
    })

    try {
      await cliente.connect()
      const base = cliente.db(process.env.MONGODB_DB || 'botpnp')
      await base.command({ ping: 1 })
      console.log('MongoDB conectado para las sesiones')
      return base.collection(process.env.MONGODB_COLLECTION || 'sesion')
    } catch (error) {
      await cliente.close().catch(() => {})
      throw new Error(`No se pudo conectar a MongoDB: ${error.message}`)
    }
  })().catch(error => {
    coleccionPromise = undefined
    throw error
  })

  return coleccionPromise
}

export async function obtenerBaseDatos(nombre = 'botpnp') {
  const existente = bases.get(nombre)
  if (existente) return existente

  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MONGODB_URI no está configurada')

  const cliente = new MongoClient(uri, {
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 10,
    retryWrites: true
  })
  await cliente.connect()
  const base = cliente.db(nombre)
  await base.command({ ping: 1 })
  bases.set(nombre, base)
  return base
}

function decodificar(data) {
  if (!data) return null
  return JSON.parse(data, BufferJSON.reviver)
}

async function leer(col, id) {
  if (!col) return decodificar(memoria.get(id)?.data)
  const doc = await col.findOne({ _id: id }, { projection: { data: 1 } })
  return decodificar(doc?.data)
}

async function guardar(col, id, valor) {
  if (valor === null || valor === undefined) {
    if (col) await col.deleteOne({ _id: id })
    else memoria.delete(id)
    return
  }

  const data = JSON.stringify(valor, BufferJSON.replacer)
  if (col) {
    await col.updateOne(
      { _id: id },
      { $set: { data, updatedAt: new Date() } },
      { upsert: true, writeConcern: { w: 'majority' } }
    )
  } else {
    memoria.set(id, { data })
  }
}

export async function useMongoAuthState() {
  const col = await conectarMongo()
  const creds = (await leer(col, 'creds')) || initAuthCreds()
  let guardadoCreds = Promise.resolve()

  const saveCreds = () => {
    guardadoCreds = guardadoCreds
      .then(() => guardar(col, 'creds', creds))
      .catch(error => console.error('No se pudieron guardar las credenciales:', error.message))
    return guardadoCreds
  }

  return {
    state: {
      creds,
      keys: {
        get: async (tipo, ids) => {
          const datos = {}
          await Promise.all(ids.map(async id => {
            let valor = await leer(col, `${tipo}-${id}`)
            if (tipo === 'app-state-sync-key' && valor) valor = proto.Message.AppStateSyncKeyData.fromObject(valor)
            datos[id] = valor
          }))
          return datos
        },
        set: async datos => {
          await Promise.all(Object.entries(datos).flatMap(([tipo, valores]) =>
            Object.entries(valores).map(([id, valor]) => guardar(col, `${tipo}-${id}`, valor))
          ))
        }
      }
    },
    saveCreds,
    borrarSesion: async () => {
      if (col) await col.deleteMany({})
      else memoria.clear()
    }
  }
}
