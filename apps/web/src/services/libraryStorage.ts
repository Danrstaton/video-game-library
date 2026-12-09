import { STORAGE_KEY } from '../data/config.js';
import type { Game } from '../types/index.js';
import { RANK_SENTINEL } from '../utils/gameHelpers.js';
import { reportError } from '../utils/reportError.js';

const TOP_LIST_FLOOR = 80;

// Returns the persisted library, or null when the user has never run the
// app before (or localStorage was cleared). Callers handle the null by
// dynamic-importing the seed via `loadSeedGames` — that import is ~50kB
// gzip we don't want shipping in the main bundle for the 99% of loads
// where storage already has the user's library.
export function loadGames(): Game[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Game[];
  } catch (e) {
    reportError('libraryStorage.load', e);
  }
  return null;
}

export async function loadSeedGames(): Promise<Game[]> {
  const mod = await import('../data/seed.js');
  return mod.SEED_GAMES;
}

export function saveGames(games: Game[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
  } catch (e) {
    reportError('libraryStorage.save', e);
  }
}

// The user typed a Top 50 rank for one game (edit or add): move it there,
// shifting the games in between up or down one place, as dragging it in a
// list would. Without this, two games end up sharing the typed rank and the
// tie goes to the one that already held it, so the edit appears ignored
// (e.g. changing #2 to 1 when both score 100). Score still orders the list
// first; ranks only decide the order among equal scores.
export function moveTop50Rank(games: Game[], moved: Game, previousRank: number | null): Game[] {
  const to = moved.topListRank;
  if (to == null || to === previousRank) return games;
  return games.map((g) => {
    if (g.id === moved.id || g.topListRank == null) return g;
    const r = g.topListRank;
    if (previousRank == null || to < previousRank) {
      // Moving up (or joining the list): make room at `to`.
      if (r >= to && (previousRank == null || r < previousRank))
        return { ...g, topListRank: r + 1 };
    } else if (r > previousRank && r <= to) {
      // Moving down: everything it passes steps up one.
      return { ...g, topListRank: r - 1 };
    }
    return g;
  });
}

// Re-rank the Top 50 after any change that could affect ordering.
// Games whose score drops below the floor lose their topListRank; the rest
// get sequential ranks 1, 2, 3, … sorted by score (ties broken by existing rank).
export function rerankTop50(games: Game[]): Game[] {
  const cleaned: Game[] = games.map((g) => {
    if (g.topListRank != null && (g.rating?.total ?? 0) < TOP_LIST_FLOOR) {
      const { topListRank: _drop, ...rest } = g;
      return rest;
    }
    return g;
  });
  const top50 = cleaned.filter((g) => g.topListRank != null);
  top50.sort((a, b) => {
    const scoreDiff = (b.rating?.total ?? 0) - (a.rating?.total ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    return (a.topListRank ?? RANK_SENTINEL) - (b.topListRank ?? RANK_SENTINEL);
  });
  const newRanks = new Map<string, number>();
  top50.forEach((g, i) => newRanks.set(g.id, i + 1));
  return cleaned.map((g) => {
    const rank = newRanks.get(g.id);
    return rank != null ? { ...g, topListRank: rank } : g;
  });
}
