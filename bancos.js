// Descarga los bancos de preguntas desde el repo SOSI-CODEX-wed y los cachea en ./datos.
import { mkdirSync, existsSync, readFileSync, writeFileSync, unlinkSync } from 'fs'
import path from 'path'

const ARCHIVOS = {
  antonimos: 'https://raw.githubusercontent.com/Alexander12Po/SOSI-CODEX-wed/main/antonimos.json',
  sinonimos: 'https://raw.githubusercontent.com/Alexander12Po/SOSI-CODEX-wed/main/sinonimos.json',
  series: 'https://raw.githubusercontent.com/Alexander12Po/SOSI-CODEX-wed/main/Series.json',
  cultura: 'https://raw.githubusercontent.com/Alexander12Po/SOSI-CODEX-wed/main/cultura.json',
  Personalidad: 'https://raw.githubusercontent.com/Alexander12Po/SOSI-CODEX-wed/main/Personalidad.json'
}

const DIR = path.join(process.cwd(), 'datos')

function descargar(url) {
  return new Promise((resolver, rechazar) => {
    fetch(url)
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.text()
      })
      .then(resolver)
      .catch(rechazar)
  })
}

// Carga (y cachea) un banco. Devuelve el array de preguntas o [] si falla.
export async function cargarBanco(categoria) {
  const archivo = path.join(DIR, `${categoria}.json`)
  if (existsSync(archivo)) {
    try { return JSON.parse(readFileSync(archivo, 'utf8')) } catch { unlinkSync(archivo) }
  }
  const url = ARCHIVOS[categoria]
  if (!url) return []
  try {
    const texto = await descargar(url)
    const datos = JSON.parse(texto)
    if (!Array.isArray(datos) || datos.length === 0) return []
    mkdirSync(DIR, { recursive: true })
    writeFileSync(archivo, JSON.stringify(datos))
    return datos
  } catch (e) {
    console.error(`No se pudo cargar el banco "${categoria}":`, e.message)
    return []
  }
}
