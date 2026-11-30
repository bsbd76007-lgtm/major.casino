// Tile bookkeeping for the Beaver Dam animation. The engine records each grid
// as row strings; the screen needs stable tiles so survivors visibly fall and
// new fruit drops in. This derives those tiles from the recorded boards —
// presentation only: every symbol still comes from the server's round.

export interface Tile {
  id: number;
  code: string;
  r: number;
  c: number;
  /** How many cells above its slot the tile starts when it first appears. */
  drop: number;
}

let nextId = 1;
const newId = () => nextId++;

/** A fresh grid, every tile falling in from above the board. */
export function tilesFromBoard(board: readonly string[]): Tile[] {
  const n = board.length;
  const out: Tile[] = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) out.push({ id: newId(), code: board[r][c], r, c, drop: n });
  }
  return out;
}

const key = (r: number, c: number) => r * 1000 + c;

/**
 * The grid after a cascade: in each reel the survivors keep their order and
 * settle at the bottom of the (possibly taller) reel, and new tiles fill the
 * top, starting as far above as there are new tiles. Columns added by a floor
 * break are all new. If the result disagrees with the recorded board anywhere
 * (it never should), the recorded board wins and the grid is redrawn fresh.
 */
export function cascade(
  prev: readonly Tile[],
  removed: ReadonlyArray<readonly [number, number]>,
  board: readonly string[]
): { tiles: Tile[]; consistent: boolean } {
  const n = board.length;
  const gone = new Set(removed.map(([r, c]) => key(r, c)));
  const byColumn = new Map<number, Tile[]>();
  for (const t of prev) {
    if (gone.has(key(t.r, t.c))) continue;
    const list = byColumn.get(t.c) ?? [];
    list.push(t);
    byColumn.set(t.c, list);
  }

  const out: Tile[] = [];
  let consistent = true;
  for (let c = 0; c < n; c += 1) {
    const survivors = (byColumn.get(c) ?? []).sort((a, b) => a.r - b.r);
    const fresh = n - survivors.length;
    for (let r = 0; r < fresh; r += 1) out.push({ id: newId(), code: board[r][c], r, c, drop: fresh });
    survivors.forEach((t, i) => {
      const r = fresh + i;
      if (board[r][c] !== t.code) consistent = false;
      out.push({ ...t, r, drop: 0 });
    });
  }
  return consistent ? { tiles: out, consistent } : { tiles: tilesFromBoard(board), consistent };
}

/** Which tile sits at a cell. */
export function tileAt(tiles: readonly Tile[], r: number, c: number): Tile | undefined {
  return tiles.find((t) => t.r === r && t.c === c);
}
