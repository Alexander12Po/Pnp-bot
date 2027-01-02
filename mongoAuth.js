import { MongoClient } from 'mongodb'
import { initAuthCreds, BufferJSON, proto } from '@whiskeysockets/baileys'

let coleccion
let clienteMongo

async function conectarMongo() {
  if (coleccion) return coleccion
  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('Falta MONGODB_URI en Render')

  clienteMongo = new MongoClient(uri)
  await clienteMongo.connect()
  coleccion = clienteMongo.db('botpnp').collection('sesion')
  console.log('MongoDB conectado para las sesiones')
  return coleccion
}

export async function obtenerBaseDatos(nombre) {
  await conectarMongo()
  return clienteMongo.db(nombre)
}

export async function useMongoAuthState() {
  const col = await conectarMongo()

  const leer = async (id) => {
    const doc = await col.findOne({ _id: id })
    return doc ? JSON.parse(doc.data, BufferJSON.reviver) : null
  }

  const guardar = async (id, valor) => {
    await col.updateOne(
      { _id: id },
      { $set: { data: JSON.stringify(valor, BufferJSON.replacer) } },
      { upsert: true }
    )
  }

  const creds = (await leer('creds')) || initAuthCreds()

  return {
    state: {
      creds,
      keys: {
        get: async (tipo, ids) => {
          const datos = {}
          await Promise.all(ids.map(async (id) => {
            let valor = await leer(`${tipo}-${id}`)
            if (tipo === 'app-state-sync-key' && valor) {
              valor = proto.Message.AppStateSyncKeyData.fromObject(valor)
            }
            datos[id] = valor
          }))
          return datos
        },
        set: async (datos) => {
          const tareas = []
          for (const tipo in datos) {
            for (const id in datos[tipo]) {
              const valor = datos[tipo][id]
              const clave = `${tipo}-${id}`
              tareas.push(valor ? guardar(clave, valor) : col.deleteOne({ _id: clave }))
            }
          }
          await Promise.all(tareas)
        }
      }
    },
    saveCreds: () => guardar('creds', creds),
    borrarSesion: () => col.deleteMany({})
  }
}
