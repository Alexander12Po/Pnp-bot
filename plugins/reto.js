import { obtenerBaseDatos } from '../mongoAuth.js'
import { enviarImagenConBotones, rapido } from '../botones.js';
import { cargarImagen, cargarPreguntas, listarImagenes, nombreArchivo } from './reto-estado.js'

// Números de imagen [desde, hasta]. Aquí se agregan los demás tests.
const TESTS = {
  1: { teoria: [5, 12], test: [13, 16] },
  2: { teoria: [22, 26], test: [27, 30] },
  3: { teoria: [39, 44], test: [45, 48] },
  4: { teoria: [56, 66], test: [67, 69] },
  5: { teoria: [73, 76], test: [77, 79] },
  6: { teoria: [90, 93], test: [94, 98] },
  7: { teoria: [107, 114], test: [115, 117] },
  8: { teoria: [124, 130], test: [131, 133] },
  9: { teoria: [141, 145], test: [146, 150] },
  10: { teoria: [158, 165], test: [166, 169] },
  11: { teoria: [175, 179], test: [180, 182] },
  12: { teoria: [192, 195], test: [196, 200] },
  13: { teoria: [209, 212], test: [213, 217] },
  14: { teoria: [226, 235], test: [236, 239] },
  15: { teoria: [243, 252], test: [253, 255] },
  16: { teoria: [260, 263], test: [264, 269] },
  17: { teoria: [277, 280], test: [281, 285] },
  18: { teoria: [294, 296], test: [297, 301] },
  19: { teoria: [311, 312], test: [313, 320] },
  20: { teoria: [328, 333], test: [334, 337] },
  21: { teoria: [345, 353], test: [354, 357] }
};

let database
const col = n => {
  if (!database) throw new Error('La base de datos del reto no está conectada.')
  return database.collection(`practica_${n}`)
}
const dia = (atras = 0) => new Date(Date.now() - atras * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
const azar = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const rango = ([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const siguiente = leidos => Object.keys(TESTS).map(Number).find(t => !leidos.includes(t));

async function foto(n) {
  const nombre = nombreArchivo(String(n).match(/\.[a-z0-9]+$/i) ? n : `p-${String(n).padStart(3, '0')}.jpg`)
  return cargarImagen(nombre)
}

async function revisarMaterial(sock, from, msg) {
  const preguntas = await cargarPreguntas()
  const imagenes = new Set(await listarImagenes())
  const porTest = new Map()
  for (const pregunta of preguntas) {
    const lista = porTest.get(pregunta.test) || []
    lista.push(pregunta)
    porTest.set(pregunta.test, lista)
  }

  const tests = [...new Set([...Object.keys(TESTS).map(Number), ...porTest.keys()])].sort((a, b) => a - b)
  const lineas = tests.map(test => {
    const qs = porTest.get(test) || []
    const paginas = new Set(qs.map(q => q.imagen).filter(Boolean))
    const sinReferencia = qs.filter(q => !q.imagen).length
    for (const n of Object.values(TESTS[test] || {}).flatMap(rango)) {
      paginas.add(`p-${String(n).padStart(3, '0')}.jpg`)
    }
    const faltan = [...paginas].filter(nombre => !imagenes.has(nombre))
    const detalle = faltan.length
      ? `faltan ${faltan.slice(0, 8).join(', ')}${faltan.length > 8 ? ` y ${faltan.length - 8} más` : ''}`
      : 'hojas OK'
    const advertencia = sinReferencia ? `; ${sinReferencia} pregunta(s) sin img ni pagina` : ''
    return `Test ${test}: ${qs.length} preguntas válidas, ${detalle}${advertencia}`
  })
  return sock.sendMessage(from, {
    text: `🔎 Material en estudio\nPreguntas válidas: ${preguntas.length}\nImágenes en GridFS "paginas": ${imagenes.size}\n\n${lineas.join('\n') || 'No hay preguntas válidas.'}`
  }, { quoted: msg })
}

async function teoria(sock, from, t) {
  try {
    const hojas = rango(TESTS[t].teoria);
    const ultima = hojas.pop();
    for (const n of hojas) await sock.sendMessage(from, { image: await foto(n) });
    return await enviarImagenConBotones(sock, from, {
      titulo: `📘 Teoría del test ${t}`,
      cuerpo: 'Lee todas las hojas.',
      pie: 'SOSI CODEX',
      botones: [rapido('✅ Ya terminé de leer', `.reto leido ${t}`)],
      imagenBuffer: await foto(ultima)
    });
  } catch (e) {
    return sock.sendMessage(from, { text: `⚠️ ${e.message} Usa *.reto check* para ver qué falta.` });
  }
}

async function preguntar(sock, from, clave, hoja) {
  const [t, n] = clave.split('-').map(Number);
  const preguntas = await cargarPreguntas(t)
  const pregunta = preguntas.find(item => item.n === n)
  if (!pregunta) return sock.sendMessage(from, { text: `No encontré la pregunta ${n} del test ${t} en estudio.preguntas.` })
  const hojas = [...new Set(preguntas.map(item => item.imagen).filter(Boolean))]
  const indicePregunta = Math.max(0, hojas.indexOf(pregunta.imagen))
  const i = Number.isInteger(hoja) && hojas.length
    ? ((hoja % hojas.length) + hojas.length) % hojas.length
    : indicePregunta
  const imagenPregunta = hojas[i] || pregunta.imagen
  if (!imagenPregunta) return sock.sendMessage(from, { text: `La pregunta ${n} del test ${t} no tiene img ni pagina en estudio.preguntas.` })
  let imagen;
  try {
    imagen = await foto(imagenPregunta);
  } catch (e) {
    return sock.sendMessage(from, { text: `⚠️ ${e.message} Usa *.reto check* para ver qué falta.` });
  }
  const botones = ['A', 'B', 'C', 'D', 'E'].map(l => rapido(l, `.reto r ${clave} ${l}`));
  if (hojas.length > 1) botones.push(rapido('📄 Otra hoja', `.reto hoja ${(i + 1) % hojas.length}`));
  return enviarImagenConBotones(sock, from, {
    titulo: `Test ${t} · Pregunta ${n}`,
    cuerpo: `Hoja ${i + 1}/${Math.max(hojas.length, 1)}. Toca tu respuesta:`,
    pie: 'SOSI CODEX',
    botones,
    imagenBuffer: imagen
  });
}

export default {
  command: ['reto'],
  description: 'Teoría, test y reto diario',
  exec: async ({ sock, msg, from, args, sender }) => {
    const [sub, a, b] = (args || []).map(x => String(x).toLowerCase())
    if (sub === 'check') return revisarMaterial(sock, from, msg)

    database = await obtenerBaseDatos('SOSI-CODEX')
    // En grupo el avance es del grupo: cualquiera puede responder
    const quien = String(from).endsWith('@g.us') ? from : sender;
    const id = String(quien).split('@')[0].split(':')[0];
    const say = text => sock.sendMessage(from, { text }, { quoted: msg });
    const usuarios = col('usuarios');

    await usuarios.updateOne({ _id: id }, { $setOnInsert: { leidos: [], bien: [], cola: [], racha: 0 } }, { upsert: true });
    let u = await usuarios.findOne({ _id: id });
    // Usuarios antiguos pueden no tener estas listas
    u.leidos = u.leidos || [];
    u.bien = u.bien || [];
    u.cola = u.cola || [];

    // .reto 1 -> teoría
    if (TESTS[sub]) return teoria(sock, from, Number(sub));

    // .reto sig -> teoría del siguiente test sin leer
    if (sub === 'sig') {
      const t = siguiente(u.leidos);
      return t ? teoria(sock, from, t) : say('🎉 Ya leíste todos los tests cargados.');
    }

    if (sub === 'leido' && TESTS[a]) {
      // Si ya está en ese test, continúa; si no, empieza el que se pidió
      if (u.cola[0]?.startsWith(`${a}-`)) return preguntar(sock, from, u.cola[0]);
      const qs = await cargarPreguntas(Number(a))
      const cola = qs.map(q => `${q.test}-${q.n}`);
      if (!cola.length) return say(`❌ No encontré preguntas válidas para el test ${a} en estudio.preguntas.`);
      const colaActualizada = [...new Set([...u.cola, ...cola])];
      await usuarios.updateOne({ _id: id }, { $addToSet: { leidos: Number(a) }, $set: { cola: colaActualizada } });
      return preguntar(sock, from, u.cola[0] || cola[0]);
    }

    if (sub === 'hoja') return u.cola.length ? preguntar(sock, from, u.cola[0], Number(a)) : null;

    if (sub === 'r' && a) {
      const [t, n] = a.split('-').map(Number);
      const q = (await cargarPreguntas(t)).find(item => item.n === n)
      if (!q?.clave) return say('❌ No encontré la clave de esa pregunta en Mongo.');
      const ok = b === q.clave.toLowerCase();
      const enGrupo = String(from).endsWith('@g.us');
      // En grupo, todo el que responde recibe ✅ o ❌
      if (enGrupo) await sock.sendMessage(from, { react: { text: ok ? '✅' : '❌', key: msg.key } });
      // La pregunta queda válida hasta que se responde, aunque ya se hayan enviado otras.
      const r = await usuarios.updateOne({ _id: id, cola: a }, { $pull: { cola: a } });
      if (!r.modifiedCount) return;
      await usuarios.updateOne({ _id: id }, ok ? { $addToSet: { bien: a } } : { $set: { falto: true } });
      const aviso = t > 4 ? '\n⚠️ Clave sin revisar: compárala con el libro.' : '';
      const resultado = (ok ? '✅ ¡Correcto!' : `❌ Era la *${q.clave}*.`) + aviso;
      if (!enGrupo) await say(resultado);
      u = await usuarios.findOne({ _id: id });
      u.cola = u.cola || [];
      if (u.cola.length) return preguntar(sock, from, u.cola[0]);
      if (u.ultimo !== dia()) {
        u.racha = u.ultimo === dia(1) ? u.racha + 1 : 1;
        await usuarios.updateOne({ _id: id }, { $set: { racha: u.racha, ultimo: dia() } });
      }
      await say(`🏁 Terminado. 🔥 Racha: ${u.racha} día(s).`);
      const prox = siguiente(u.leidos || []);
      return prox ? teoria(sock, from, prox) : null;
    }

    // .reto -> reto diario
    if (u.cola.length && !u.dia) return preguntar(sock, from, u.cola[0]);
    if (!u.leidos.length) return teoria(sock, from, siguiente([]));
    if (u.dia === dia()) {
      return u.cola.length ? preguntar(sock, from, u.cola[0]) : say(`Ya cumpliste hoy. 🔥 Racha: ${u.racha}\nPara avanzar: *.reto sig*`);
    }
    const castigo = u.dia && (u.falto || u.cola.length) ? azar(2, 5) : 0;
    const libres = (await cargarPreguntas())
      .filter(q => u.leidos.includes(q.test))
      .map(q => `${q.test}-${q.n}`)
      .filter(k => !u.bien.includes(k));
    if (!libres.length) return say('🎉 Ya resolviste todo. Usa *.reto sig*');
    const nuevas = libres.filter(k => !u.cola.includes(k)).sort(() => Math.random() - 0.5).slice(0, azar(1, 10) + castigo);
    const cola = [...new Set([...u.cola, ...nuevas])];
    await usuarios.updateOne({ _id: id }, { $set: { cola, dia: dia(), falto: false } });
    await say(`📚 Reto de hoy: ${cola.length} preguntas`);
    return preguntar(sock, from, cola[0]);
  }
};
