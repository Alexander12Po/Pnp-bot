// Puntos de jugadores guardados en Supabase (Data API con la anon key).
// Si faltan SUPABASE_URL o SUPABASE_ANON_KEY, el bot arranca igual y solo
// avisa: los puntos no se guardan hasta configurar las variables.
import { createClient } from '@supabase/supabase-js'

let clienteCache = null
let avisoDado = false

function cliente() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    if (!avisoDado) {
      console.warn('Faltan SUPABASE_URL o SUPABASE_ANON_KEY: los puntos no se guardarán.')
      avisoDado = true
    }
    return null
  }
  if (!clienteCache) {
    clienteCache = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY)
  }
  return clienteCache
}

// Suma 1 punto a un jugador en una categoría (crea la fila si no existe)
export async function registrarPunto(jugador, categoria) {
  const supabase = cliente()
  if (!supabase) return
  const numero = String(jugador).split('@')[0].split(':')[0]
  const { data, error } = await supabase
    .from('pnp_puntos')
    .select('id, puntos')
    .eq('jugador', numero)
    .eq('categoria', categoria)
    .maybeSingle()
  if (error) { console.error('puntos select:', error.message); return }
  if (data) {
    const { error: upErr } = await supabase
      .from('pnp_puntos')
      .update({ puntos: data.puntos + 1, actualizado: new Date().toISOString() })
      .eq('id', data.id)
    if (upErr) console.error('puntos update:', upErr.message)
  } else {
    const { error: inErr } = await supabase
      .from('pnp_puntos')
      .insert({ jugador: numero, categoria, puntos: 1 })
    if (inErr) console.error('puntos insert:', inErr.message)
  }
}

// Puntos totales de un jugador (suma de todas sus categorías)
export async function obtenerPuntos(jugador) {
  const supabase = cliente()
  if (!supabase) return []
  const numero = String(jugador).split('@')[0].split(':')[0]
  const { data, error } = await supabase
    .from('pnp_puntos')
    .select('categoria, puntos')
    .eq('jugador', numero)
  if (error) { console.error('puntos:', error.message); return [] }
  return data || []
}

// Top 10 de una categoría (o de todas si no se pasa categoría)
export async function obtenerRanking(categoria) {
  const supabase = cliente()
  if (!supabase) return []
  let query = supabase
    .from('pnp_puntos')
    .select('jugador, categoria, puntos')
    .order('puntos', { ascending: false })
    .limit(200)
  if (categoria) query = query.eq('categoria', categoria)
  const { data, error } = await query
  if (error) { console.error('ranking:', error.message); return [] }

  if (!categoria) {
    // suma todos los puntos por jugador y ordena
    const porJugador = new Map()
    for (const r of data || []) {
      porJugador.set(r.jugador, (porJugador.get(r.jugador) || 0) + r.puntos)
    }
    return [...porJugador.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([jugador, puntos]) => ({ jugador, puntos }))
  }
  return (data || []).slice(0, 10).map(r => ({ jugador: r.jugador, puntos: r.puntos }))
}
