// The fans' bus: a kind with a `split` (BUS_SPLIT) that, going down through `damageEnemy`, joins
// the pool's split queue (enemies.ts). Once a step's hits are over (and the bosses have noticed
// their falls, so no freed boss slot is reused first), `splitFallen` brings out each queued bus's
// group: its `count` of the split kind, evenly round where it fell, `spread` metres out, the first
// one toward Hagy, with the current row's health. They come whatever the cap (like a boss or The
// Choir's spat groups); a pool with no free slot drops the rest. No chance is drawn, so a seed
// replays the same. Nothing here allocates.

import { kindIndex, spawnEnemy } from './enemies.ts'
import type { Run } from './run.ts'
import { waveRow } from './waves.ts'

/** Brings out the groups of every splitter queued since the last call, then empties the queue. */
export function splitFallen(run: Run): void {
  const pool = run.enemies
  if (pool.fallCount === 0) return
  const { kinds, waves } = run.config.crowd
  const row = waveRow(waves, run.wave)
  const health = row.health > 0 ? row.health : 1
  for (let f = 0; f < pool.fallCount; f++) {
    const split = kinds[pool.fallKind[f]]?.split
    if (split === undefined || split.count <= 0) continue
    const kind = kindIndex(split.kind, kinds)
    const fx = pool.fallX[f]
    const fy = pool.fallY[f]
    // The first one stands toward Hagy (straight up the street if he's on the very spot).
    const dx = run.hagy.x - fx
    const dy = run.hagy.y - fy
    const start = dx === 0 && dy === 0 ? -Math.PI / 2 : Math.atan2(dy, dx)
    for (let n = 0; n < split.count; n++) {
      const angle = start + (n * 2 * Math.PI) / split.count
      const i = spawnEnemy(pool, kind, fx + Math.cos(angle) * split.spread, fy + Math.sin(angle) * split.spread, kinds)
      if (i < 0) break
      pool.health[i] *= health
    }
  }
  pool.fallCount = 0
}
