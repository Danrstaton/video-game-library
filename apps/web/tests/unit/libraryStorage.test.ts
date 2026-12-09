import { describe, expect, it } from 'vitest';
import { moveTop50Rank, rerankTop50 } from '../../src/services/libraryStorage.js';
import type { Game } from '../../src/types/index.js';

const ratedGame = (id: string, score: number, rank?: number): Game => ({
  id,
  title: id,
  state: 'played',
  rating: {
    total: score,
    narrative: 0,
    worldLevel: 0,
    gameplay: 0,
    art: 0,
    scoreAudio: 0,
    difficulty: 0,
    impact: 0,
    playTime: 0,
    emotional: 0,
    value: 0,
  },
  ...(rank != null ? { topListRank: rank } : {}),
});

describe('rerankTop50', () => {
  it('drops topListRank for games below the score floor', () => {
    const out = rerankTop50([ratedGame('a', 78, 1)]);
    expect(out[0]?.topListRank).toBeUndefined();
  });

  it('keeps games at or above the floor and re-ranks them by score', () => {
    const out = rerankTop50([ratedGame('a', 82, 3), ratedGame('b', 95, 1), ratedGame('c', 88, 2)]);
    const ranks = Object.fromEntries(out.map((g) => [g.id, g.topListRank]));
    expect(ranks).toEqual({ b: 1, c: 2, a: 3 });
  });

  it('breaks score ties by existing rank ascending', () => {
    const out = rerankTop50([ratedGame('a', 90, 2), ratedGame('b', 90, 1)]);
    expect(out.find((g) => g.id === 'b')?.topListRank).toBe(1);
    expect(out.find((g) => g.id === 'a')?.topListRank).toBe(2);
  });

  it('leaves non-Top-50 games untouched', () => {
    const out = rerankTop50([ratedGame('a', 92, 1), ratedGame('b', 70)]);
    expect(out.find((g) => g.id === 'b')?.topListRank).toBeUndefined();
  });

  it('compacts gaps when a game drops below the floor', () => {
    const out = rerankTop50([
      ratedGame('keep1', 95, 1),
      ratedGame('drop', 75, 2),
      ratedGame('keep2', 88, 3),
    ]);
    expect(out.find((g) => g.id === 'keep1')?.topListRank).toBe(1);
    expect(out.find((g) => g.id === 'keep2')?.topListRank).toBe(2);
    expect(out.find((g) => g.id === 'drop')?.topListRank).toBeUndefined();
  });
});

// What useGames.updateGame does when the user types a rank.
const edit = (games: Game[], id: string, rank: number): Game[] => {
  const before = games.find((g) => g.id === id)?.topListRank ?? null;
  const prev = games.find((g) => g.id === id);
  if (!prev) throw new Error(id);
  const moved = { ...prev, topListRank: rank };
  return rerankTop50(
    moveTop50Rank(
      games.map((g) => (g.id === id ? moved : g)),
      moved,
      before,
    ),
  );
};
const order = (games: Game[]): string[] =>
  games
    .filter((g) => g.topListRank != null)
    .sort((a, b) => (a.topListRank ?? 0) - (b.topListRank ?? 0))
    .map((g) => g.id);

describe('typing a Top 50 rank', () => {
  const tied = [
    ratedGame('a', 100, 1),
    ratedGame('b', 100, 2),
    ratedGame('c', 100, 3),
    ratedGame('d', 95, 4),
  ];

  it('swaps #1 and #2 when #2 is set to 1', () => {
    expect(order(edit(tied, 'b', 1))).toEqual(['b', 'a', 'c', 'd']);
  });

  it('swaps #1 and #2 when #1 is set to 2', () => {
    expect(order(edit(tied, 'a', 2))).toEqual(['b', 'a', 'c', 'd']);
  });

  it('moves a game down past several tied games', () => {
    expect(order(edit(tied, 'a', 3))).toEqual(['b', 'c', 'a', 'd']);
  });

  it('moves a game up past several tied games', () => {
    expect(order(edit(tied, 'c', 1))).toEqual(['c', 'a', 'b', 'd']);
  });

  it('keeps ranks sequential with no duplicates', () => {
    const ranks = edit(tied, 'c', 1).map((g) => g.topListRank);
    expect(ranks.sort()).toEqual([1, 2, 3, 4]);
  });

  it("can't put a lower score above a higher one: score orders first", () => {
    expect(order(edit(tied, 'd', 1))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('a game joining the list at a rank takes that place among ties', () => {
    const joining = ratedGame('e', 100, 2);
    const out = rerankTop50(moveTop50Rank([...tied, joining], joining, null));
    expect(order(out)).toEqual(['a', 'e', 'b', 'c', 'd']);
  });
});
