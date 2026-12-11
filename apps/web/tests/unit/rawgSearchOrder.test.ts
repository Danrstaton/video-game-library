import { describe, expect, it } from 'vitest';
import { orderSearchHits, type RawgSearchHit } from '../../src/services/rawgApi.js';

const hit = (id: number, name: string, released: string | null): RawgSearchHit => ({
  id,
  name,
  released,
});
const names = (hits: RawgSearchHit[]): string[] =>
  hits.map((h) => `${h.name} ${h.released?.slice(0, 4) ?? 'TBA'}`);

describe('orderSearchHits', () => {
  it('lists games sharing a title newest first', () => {
    const out = orderSearchHits([
      hit(1, 'God of War', '2005-03-22'),
      hit(2, 'God of War', '2018-04-20'),
    ]);
    expect(names(out)).toEqual(['God of War 2018', 'God of War 2005']);
  });

  it('treats a "(2018)" suffix, case and punctuation as the same title', () => {
    const out = orderSearchHits([
      hit(1, 'God of War', '2005-03-22'),
      hit(2, 'God Of War (2018)', '2018-04-20'),
    ]);
    expect(names(out)).toEqual(['God Of War (2018) 2018', 'God of War 2005']);
  });

  it("keeps RAWG's relevance order between different titles", () => {
    const out = orderSearchHits([
      hit(1, 'God of War', '2005-03-22'),
      hit(2, 'God of War: Ragnarök', '2022-11-09'),
      hit(3, 'God of War', '2018-04-20'),
      hit(4, 'God of War II', '2007-03-13'),
    ]);
    expect(names(out)).toEqual([
      'God of War 2018',
      'God of War 2005',
      'God of War: Ragnarök 2022',
      'God of War II 2007',
    ]);
  });

  it('puts an undated (unreleased) game first among the same title', () => {
    const out = orderSearchHits([hit(1, 'Fable', '2004-09-14'), hit(2, 'Fable', null)]);
    expect(names(out)).toEqual(['Fable TBA', 'Fable 2004']);
  });
});
