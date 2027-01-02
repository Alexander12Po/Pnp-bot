import { mkdirSync, existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import path from 'node:path'

const ARCHIVOS = {
  antonimos: 'https://raw.githubusercontent.com/Alexander12Po/SOSI-CODEX-wed/main/antonimos.json',
  sinonimos: 'https://raw.githubusercontent.com/Alexander12Po/SOSI-CODEX-wed/main/sinonimos.json',
  series: 'https://raw.githubusercontent.com/Alexander12Po/SOSI-CODEX-wed/main/Series.json',
  cultura: 'https://raw.githubusercontent.com/Alexander12Po/SOSI-CODEX-wed/main/cultura.json',
  personalidad: 'https://raw.githubusercontent.com/Alexander12Po/SOSI-CODEX-wed/main/Personalidad.json'
}
const DIR = path.join(process.cwd(), 'datos')

export async function cargarBanco(categoria) {
  const nombre = String(categoria || '').toLowerCase()
  const archivo = path.join(DIR, `${nombre}.json`)
  if (existsSync(archivo)) {
    try { return JSON.parse(readFileSync(archivo, 'utf8')) } catch { unlinkSync(archivo) }
  }
  const url = ARCHIVOS[nombre]
  if (!url) return []
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const datos = await response.json()
    if (!Array.isArray(datos) || !datos.length) return []
    mkdirSync(DIR, { recursive: true })
    writeFileSync(archivo, JSON.stringify(datos))
    return datos
  } catch (error) {
    console.error(`No se pudo cargar el banco "${categoria}":`, error.message)
    return []
  }
}
