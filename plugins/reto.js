import { enviarBotones, enviarImagenConBotones, rapido } from '../botones.js'
import {
  agruparHojas,
  cargarImagen,
  cargarPreguntas,
  cargarSesion,
  guardarRespuesta,
  guardarSesion,
  preguntasRespondidas,
  reclamarPregunta,
  testsDisponibles
} from './reto-estado.js'

const LETRAS = ['A', 'B', 'C', 'D', 'E']
const PIE = 'PNP Bot · Psicométrico'

function entero(valor) {
  const n = Number.parseInt(valor, 10)
  return Number.isInteger(n) ? n : null
}

function esGrupo(from) {
  return String(from || '').endsWith('@g.us')
}

function quienResponde(msg, from, sender) {
  if (!esGrupo(from)) return sender
  return msg.key.participantAlt || msg.key.participant || sender
}

function idValido(session, test, pregunta) {
  return session && session.test === test && session.pregunta === pregunta
}

async function primeraPendiente(chat, ciclo, test, preguntas) {
  const respondidas = await preguntasRespondidas(chat, ciclo, test)
  return preguntas.find(q => !respondidas.has(q.n)) || null
}

async function enviarPregunta(sock, from, session) {
  const preguntas = await cargarPreguntas(session.test)
  const pregunta = preguntas.find(q => q.n === session.pregunta)
  if (!pregunta) return sock.sendMessage(from, { text: 'No encontré la pregunta guardada en MongoDB.' })

  const hojas = agruparHojas(preguntas)
  if (!hojas.length) return sock.sendMessage(from, { text: 'No encontré hojas de preguntas en GridFS.' })
  const indice = ((Number(session.hojaIndex) || 0) % hojas.length + hojas.length) % hojas.length
  const hoja = hojas[indice]
  const botones = LETRAS.map(letra => rapido(letra, `.reto r ${session.test} ${session.pregunta} ${letra}`))
  if (hojas.length > 1) botones.push(rapido('Otra hoja', `.reto h ${session.test} ${session.pregunta} ${indice + 1}`))

  let imagen
  try {
    imagen = await cargarImagen(hoja.nombre)
  } catch (error) {
    return sock.sendMessage(from, { text: `No pude cargar ${hoja.nombre} desde MongoDB: ${error.message}` })
  }

  if (session.hojaIndex !== indice || session.hojaNombre !== hoja.nombre) {
    await guardarSesion(from, { hojaIndex: indice, hojaNombre: hoja.nombre })
  }

  return enviarImagenConBotones(sock, from, {
    titulo: `Test ${session.test} · Pregunta ${session.pregunta} · Hoja ${indice + 1}/${hojas.length}`,
    cuerpo: 'Toca tu respuesta:',
    pie: PIE,
    botones,
    imagenBuffer: imagen
  })
}

async function iniciarTest(sock, from, session, test, ciclo, completados = []) {
  const preguntas = await cargarPreguntas(test)
  if (!preguntas.length) return sock.sendMessage(from, { text: `No encontré preguntas para el test ${test} en estudio.preguntas.` })
  const pregunta = await primeraPendiente(from, ciclo, test, preguntas)
  if (!pregunta) return null
  const hojas = agruparHojas(preguntas)
  const indice = Math.max(0, hojas.findIndex(hoja => hoja.nombre === pregunta.imagen))
  const mismaSesion = session?.ciclo === ciclo && session.test === test
  await guardarSesion(from, {
    ciclo,
    test,
    pregunta: pregunta.n,
    hojaIndex: indice,
    hojaNombre: hojas[indice]?.nombre || '',
    modo: 'pregunta',
    completados,
    aciertos: mismaSesion ? session.aciertos || 0 : 0,
    fallos: mismaSesion ? session.fallos || 0 : 0,
    marcada: null,
    correcta: null,
    respondioPor: null
  })
  return enviarPregunta(sock, from, await cargarSesion(from))
}

async function enviarResultado(sock, from, session, pregunta) {
  const texto = session.correcta
    ? `Correcto\n\nMarcaste: *${session.marcada}*\nClave: *${pregunta.clave}*`
    : `Incorrecto\n\nMarcaste: *${session.marcada}*\nClave: *${pregunta.clave}*`
  const botones = [
    rapido('Siguiente', `.reto s ${session.test} ${session.pregunta}`),
    rapido('Solución', `.reto v ${session.test} ${session.pregunta}`),
    rapido('Salir', `.reto x ${session.test} ${session.pregunta}`)
  ]
  return enviarBotones(sock, from, { texto, pie: PIE, botones })
}

async function enviarResumenTest(sock, from, session, total) {
  const completados = session.completados || []
  const tests = await testsDisponibles()
  const quedan = tests.some(test => !completados.includes(test))
  const botones = quedan
    ? [rapido('Siguiente test', `.reto t ${session.test} ${session.pregunta}`), rapido('Salir', `.reto x ${session.test} ${session.pregunta}`)]
    : [rapido('Reiniciar todos', `.reto reiniciar ${session.test} ${session.pregunta}`)]
  const texto = `Test ${session.test} terminado\n\nAciertos: *${session.aciertos || 0}*\nFallos: *${session.fallos || 0}*\nPreguntas: *${total}*`
  return enviarBotones(sock, from, { texto, pie: PIE, botones })
}

async function enviarTodosTerminados(sock, from, session) {
  return enviarBotones(sock, from, {
    texto: 'Todos los tests disponibles fueron completados.\n\nPuedes iniciar un nuevo ciclo sin borrar tu historial.',
    pie: PIE,
    botones: [rapido('Reiniciar todos', `.reto reiniciar ${session.test || 0} ${session.pregunta || 0}`)]
  })
}

async function responder(sock, msg, from, sender, args) {
  const test = entero(args[1])
  const pregunta = entero(args[2])
  const marcada = String(args[3] || '').toUpperCase()
  if (!test || !pregunta || !LETRAS.includes(marcada)) return

  const session = await cargarSesion(from)
  // La pregunta se identifica por el id del botón (test + pregunta), no por "ser la
  // actual": funciona con botón y con la letra citando una pregunta anterior, aunque
  // hayan pasado días. Solo exigimos que sea del test en curso.
  if (!session || session.test !== test || session.modo === 'salido' || session.modo === 'test_fin') return
  const preguntas = await cargarPreguntas(test)
  const q = preguntas.find(item => item.n === pregunta)
  if (!q) return

  const quien = quienResponde(msg, from, sender)
  const correcta = marcada === q.clave
  const nueva = await guardarRespuesta({ chat: from, ciclo: session.ciclo, test, pregunta, quien, marcada, correcta })
  if (!nueva) return // esta persona ya respondió esta pregunta: no contar dos veces

  if (session.pregunta === pregunta && session.modo === 'pregunta') {
    const reclamada = await reclamarPregunta(from, session.ciclo, test, pregunta, { marcada, correcta, quien })
    if (!reclamada) return
    await guardarSesion(from, { marcada, correcta, respondioPor: quien, modo: 'resultado' })
  }

  await sock.sendMessage(from, { react: { text: correcta ? '✅' : '❌', key: msg.key } }).catch(() => {})
  if (session.pregunta === pregunta && session.modo === 'resultado') {
    return enviarResultado(sock, from, await cargarSesion(from), q)
  }
  // Respuesta a una pregunta anterior: reenviamos la pregunta pendiente actual
  return enviarPregunta(sock, from, await cargarSesion(from))
}

async function cambiarHoja(sock, from, args) {
  const test = entero(args[1])
  const pregunta = entero(args[2])
  const indiceSolicitado = entero(args[3])
  const session = await cargarSesion(from)
  if (!test || !pregunta || indiceSolicitado === null || !idValido(session, test, pregunta) || session.modo !== 'pregunta') return
  const hojas = agruparHojas(await cargarPreguntas(test))
  if (!hojas.length) return
  const indice = ((indiceSolicitado % hojas.length) + hojas.length) % hojas.length
  await guardarSesion(from, { hojaIndex: indice, hojaNombre: hojas[indice].nombre })
  return enviarPregunta(sock, from, await cargarSesion(from))
}

async function siguiente(sock, from, args) {
  const test = entero(args[1])
  const pregunta = entero(args[2])
  const session = await cargarSesion(from)
  if (!test || !pregunta || !idValido(session, test, pregunta) || !['resultado', 'solucion'].includes(session.modo)) return

  const preguntas = await cargarPreguntas(test)
  const siguientePregunta = await primeraPendiente(from, session.ciclo, test, preguntas)
  if (siguientePregunta) {
    const hojas = agruparHojas(preguntas)
    const indice = Math.max(0, hojas.findIndex(hoja => hoja.nombre === siguientePregunta.imagen))
    await guardarSesion(from, {
      modo: 'pregunta',
      pregunta: siguientePregunta.n,
      hojaIndex: indice,
      hojaNombre: hojas[indice]?.nombre || '',
      marcada: null,
      correcta: null,
      respondioPor: null
    })
    return enviarPregunta(sock, from, await cargarSesion(from))
  }

  const completados = [...new Set([...(session.completados || []), test])]
  await guardarSesion(from, { modo: 'test_fin', completados })
  const actualizado = await cargarSesion(from)
  return enviarResumenTest(sock, from, actualizado, preguntas.length)
}

async function solucion(sock, from, args) {
  const test = entero(args[1])
  const pregunta = entero(args[2])
  const session = await cargarSesion(from)
  if (!test || !pregunta || !idValido(session, test, pregunta) || !['resultado', 'solucion'].includes(session.modo)) return
  const q = (await cargarPreguntas(test)).find(item => item.n === pregunta)
  if (!q) return
  await guardarSesion(from, { modo: 'solucion' })
  return enviarBotones(sock, from, {
    texto: `Solución\n\nLa clave correcta de la pregunta ${pregunta} es: *${q.clave}*`,
    pie: PIE,
    botones: [rapido('Siguiente', `.reto s ${test} ${pregunta}`), rapido('Salir', `.reto x ${test} ${pregunta}`)]
  })
}

async function salir(sock, from, args) {
  const test = entero(args[1])
  const pregunta = entero(args[2])
  const session = await cargarSesion(from)
  if (!test || !pregunta || !idValido(session, test, pregunta)) return
  await guardarSesion(from, { modo: 'salido' })
  return sock.sendMessage(from, { text: 'Reto pausado. Escribe *.reto* cuando quieras continuar.' })
}

async function siguienteTest(sock, from, args) {
  const session = await cargarSesion(from)
  const testActual = entero(args[1])
  const preguntaActual = entero(args[2])
  if (!session || !idValido(session, testActual, preguntaActual) || session.modo !== 'test_fin') return
  const tests = await testsDisponibles()
  const test = tests.find(item => !(session.completados || []).includes(item))
  if (!test) return enviarTodosTerminados(sock, from, session)
  return iniciarTest(sock, from, session, test, session.ciclo, session.completados || [])
}

async function reiniciar(sock, from) {
  const session = await cargarSesion(from)
  const tests = await testsDisponibles()
  if (!tests.length) return sock.sendMessage(from, { text: 'No encontré tests en estudio.preguntas.' })
  const ciclo = (session?.ciclo || 0) + 1
  return iniciarTest(sock, from, session, tests[0], ciclo, [])
}

async function comenzar(sock, from, args) {
  const session = await cargarSesion(from)
  if (session?.modo === 'pregunta') return enviarPregunta(sock, from, session)
  if (session?.modo === 'resultado') {
    const q = (await cargarPreguntas(session.test)).find(item => item.n === session.pregunta)
    return q ? enviarResultado(sock, from, session, q) : null
  }
  if (session?.modo === 'solucion') {
    const q = (await cargarPreguntas(session.test)).find(item => item.n === session.pregunta)
    return q ? solucion(sock, from, ['v', String(session.test), String(session.pregunta)]) : null
  }
  if (session?.modo === 'test_fin') return enviarResumenTest(sock, from, session, (await cargarPreguntas(session.test)).length)

  const tests = await testsDisponibles()
  if (!tests.length) return sock.sendMessage(from, { text: 'No encontré tests en estudio.preguntas.' })
  const solicitado = entero(args[0])
  const completados = session?.completados || []
  const test = solicitado && tests.includes(solicitado) ? solicitado : tests.find(item => !completados.includes(item))
  if (!test) return enviarTodosTerminados(sock, from, session || {})
  const ciclo = session?.ciclo || 1
  return iniciarTest(sock, from, session, test, ciclo, completados)
}

export default {
  command: ['reto'],
  description: 'Tests psicométricos con hojas de MongoDB',
  async exec({ sock, msg, from, args, sender }) {
    const sub = String(args?.[0] || '').toLowerCase()
    if (sub === 'r') return responder(sock, msg, from, sender, args)
    if (sub === 'h') return cambiarHoja(sock, from, args)
    if (sub === 's') return siguiente(sock, from, args)
    if (sub === 'v') return solucion(sock, from, args)
    if (sub === 'x') return salir(sock, from, args)
    if (sub === 't') return siguienteTest(sock, from, args)
    if (sub === 'reiniciar') return reiniciar(sock, from)
    return comenzar(sock, from, args)
  }
}
