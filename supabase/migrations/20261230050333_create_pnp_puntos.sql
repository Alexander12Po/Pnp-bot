/*
# Create pnp_puntos table (single-tenant, no auth)

1. Plain-English explanation
   This table stores the quiz scores for the PNP WhatsApp bot. Each row tracks
   how many correct answers one player (identified by their WhatsApp number)
   has in each category: antonimos, sinonimos, series, cultura.

2. New Tables
   - `pnp_puntos`
     - `id` (uuid, primary key)
     - `jugador` (text, not null — WhatsApp number, e.g. 519xxxxxxxxx)
     - `categoria` (text, not null — one of: antonimos, sinonimos, series, cultura)
     - `puntos` (integer, not null, default 0)
     - `actualizado` (timestamptz, default now)
     - UNIQUE constraint on (jugador, categoria) so scores upsert cleanly.

3. Modified Tables
   - None.

4. Security
   - Enable RLS on `pnp_puntos`.
   - Grant SELECT, INSERT, UPDATE, DELETE to anon + authenticated because the bot
     process (running outside Supabase auth) talks to the Data API with the anon key
     and this data is intentionally shared between the bot and any web viewer.
   - Four separate policies (SELECT / INSERT / UPDATE / DELETE) scoped to
     anon + authenticated with USING(true) / WITH CHECK(true), documented as
     intentionally public because the bot has no sign-in flow.

5. Important notes
   - The bot server uses the anon key; all writes happen through upserts keyed
     on (jugador, categoria).
*/

CREATE TABLE IF NOT EXISTS pnp_puntos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jugador text NOT NULL,
  categoria text NOT NULL,
  puntos integer NOT NULL DEFAULT 0,
  actualizado timestamptz NOT NULL DEFAULT now(),
  UNIQUE (jugador, categoria)
);

CREATE INDEX IF NOT EXISTS idx_pnp_puntos_jugador ON pnp_puntos(jugador);
CREATE INDEX IF NOT EXISTS idx_pnp_puntos_categoria_puntos ON pnp_puntos(categoria, puntos DESC);

ALTER TABLE pnp_puntos ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON pnp_puntos TO anon, authenticated;

DROP POLICY IF EXISTS "pnp_puntos_select" ON pnp_puntos;
CREATE POLICY "pnp_puntos_select" ON pnp_puntos
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "pnp_puntos_insert" ON pnp_puntos;
CREATE POLICY "pnp_puntos_insert" ON pnp_puntos
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "pnp_puntos_update" ON pnp_puntos;
CREATE POLICY "pnp_puntos_update" ON pnp_puntos
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "pnp_puntos_delete" ON pnp_puntos;
CREATE POLICY "pnp_puntos_delete" ON pnp_puntos
FOR DELETE TO anon, authenticated USING (true);
