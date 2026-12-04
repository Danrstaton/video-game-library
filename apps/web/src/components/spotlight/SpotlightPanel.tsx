import { STATE_META } from '../../data/constants.js';
import type { Completion, Game } from '../../types/index.js';
import { parseExpected } from '../../utils/dateUtils.js';
import {
  TIER,
  effectiveCover,
  gradientFor,
  primaryPlatform,
  primaryYear,
} from '../../utils/gameHelpers.js';
import { SpiderChart } from '../charts/SpiderChart.js';
import { Icon } from '../common/Icon.js';

const COMPLETION_BADGES: {
  key: keyof Completion;
  label: string;
  icon: 'check' | 'trophy' | 'replay';
}[] = [
  { key: 'story', label: 'Story', icon: 'check' },
  { key: 'platinum', label: 'Platinum', icon: 'trophy' },
  { key: 'replayed', label: 'Replayed', icon: 'replay' },
];

interface SpotlightPanelProps {
  game: Game | null;
  onOpen: (game: Game) => void;
  onCollapse: () => void;
}

// Inspector-style side panel for the unfolded iPhone Duo: a read-only
// close-up of whichever game the shelf (or list) on the left has in front.
// Sticky to the viewport so it stays put while the shelves scroll.
export function SpotlightPanel({ game, onOpen, onCollapse }: SpotlightPanelProps) {
  return (
    <aside
      aria-label="Spotlight"
      className="sticky top-0 h-[100dvh] w-[38%] max-w-[380px] shrink-0 border-l border-white/5 bg-ink-900/40 flex flex-col"
    >
      <div className="pt-safe shrink-0">
        <div className="flex items-center justify-between pl-4 pr-3 pt-5 pb-2">
          <div className="text-[11px] uppercase tracking-[0.2em] text-zinc-500 font-medium">
            Spotlight
          </div>
          <button
            type="button"
            onClick={onCollapse}
            className="glass-light rounded-full p-2"
            aria-label="Hide spotlight"
          >
            <Icon name="chevron" className="w-4 h-4" style={{ transform: 'rotate(-90deg)' }} />
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar px-4 pb-32">
        {game ? (
          <SpotlightBody key={game.id} game={game} onOpen={onOpen} />
        ) : (
          <div className="pt-10 text-center text-[13px] text-zinc-500">
            Swipe a shelf or pick a game to see it here.
          </div>
        )}
      </div>
    </aside>
  );
}

function SpotlightBody({ game, onOpen }: { game: Game; onOpen: (game: Game) => void }) {
  const tier = game.rating ? TIER(game.rating.total) : null;
  const color = tier?.color ?? '#d4a574';
  const cover = effectiveCover(game);
  const meta = [STATE_META[game.state].label, primaryYear(game), primaryPlatform(game)]
    .filter(Boolean)
    .join(' · ');
  const badges = COMPLETION_BADGES.filter((b) => game.completion?.[b.key]);

  return (
    <div className="screen-enter">
      <button
        type="button"
        onClick={() => {
          onOpen(game);
        }}
        className="relative block w-full aspect-[3/4] max-h-[34dvh] rounded-3xl overflow-hidden grain"
        style={cover ? { background: '#0a0a0c' } : { background: gradientFor(game) }}
        aria-label={`Open ${game.title}`}
      >
        {cover && (
          <img src={cover} alt="" className="absolute inset-0 w-full h-full object-cover" />
        )}
        {game.topListRank != null && (
          <div
            className="absolute top-3 left-3 glass rounded-full px-2.5 py-1 flex items-center gap-1 text-[11px] font-semibold"
            style={{ color }}
          >
            <Icon name="star" filled className="w-3 h-3" />#{game.topListRank}
          </div>
        )}
      </button>

      <div className="mt-4 text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-medium">
        {meta}
      </div>
      <h2 className="serif text-[24px] leading-tight text-white mt-1">{game.title}</h2>

      {game.rating && tier ? (
        <>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="serif text-[44px] leading-none" style={{ color }}>
              {game.rating.total}
            </span>
            <span className="text-zinc-500 text-sm">/ 100</span>
            <span
              className="ml-auto text-[11px] font-medium uppercase tracking-wider"
              style={{ color }}
            >
              {tier.label}
            </span>
          </div>
          <div className="mt-2 -mx-3">
            <SpiderChart rating={game.rating} color={color} />
          </div>
        </>
      ) : (
        game.expectedDate && (
          <div className="mt-3">
            <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-medium">
              Expected
            </div>
            <div className="serif text-[20px] mt-0.5" style={{ color: '#d4a574' }}>
              {parseExpected(game.expectedDate).label}
            </div>
          </div>
        )
      )}

      {badges.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {badges.map((b) => (
            <div
              key={b.key}
              className="glass-light rounded-full px-2.5 py-1 flex items-center gap-1 text-[11px] text-zinc-200"
            >
              <Icon name={b.icon} className="w-3 h-3" style={{ color }} />
              {b.label}
            </div>
          ))}
        </div>
      )}

      {game.notes && (
        <p className="mt-3 text-[13px] leading-relaxed text-zinc-400 line-clamp-4">{game.notes}</p>
      )}

      <button
        type="button"
        onClick={() => {
          onOpen(game);
        }}
        className="mt-5 w-full glass-light rounded-2xl py-3 text-[14px] font-medium text-white"
      >
        Open details
      </button>
    </div>
  );
}
