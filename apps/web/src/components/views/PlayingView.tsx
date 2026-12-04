import { useMemo } from 'react';
import type { Game } from '../../types/index.js';
import { GameCard } from '../cards/GameCard.js';
import { EmptyState } from '../common/EmptyState.js';

interface PlayingViewProps {
  games: Game[];
  onSelect: (game: Game) => void;
  /** Game currently in the spotlight, outlined in the grid. */
  selectedId?: string | null;
  /** Sharing the screen with the spotlight: keep the phone's 2 columns. */
  besideSpotlight?: boolean;
}

export function PlayingView({ games, onSelect, selectedId, besideSpotlight }: PlayingViewProps) {
  const list = useMemo(() => games.filter((g) => g.state === 'playing'), [games]);
  if (list.length === 0) {
    return (
      <EmptyState
        title="Not playing anything"
        subtitle="Move a game from Upcoming or Recommended to Playing."
      />
    );
  }
  return (
    <div
      className={`px-4 pb-32 grid gap-3 ${besideSpotlight ? 'grid-cols-2' : 'grid-cols-2 wide:grid-cols-3'}`}
    >
      {list.map((g) => (
        <div
          key={g.id}
          // flex: no inline-baseline gap under the card, so the outline
          // hugs it. Same radius as GameCard (rounded-2xl), drawn just
          // outside with a gap so the corners stay concentric.
          className={`flex rounded-2xl ${
            besideSpotlight && g.id === selectedId
              ? 'ring-2 ring-gold/80 ring-offset-2 ring-offset-ink-950'
              : ''
          }`}
        >
          <GameCard
            game={g}
            onClick={() => {
              onSelect(g);
            }}
          />
        </div>
      ))}
    </div>
  );
}
