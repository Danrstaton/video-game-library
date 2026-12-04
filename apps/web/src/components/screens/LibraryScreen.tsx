import { useEffect, useMemo, useState } from 'react';
import type { MutableRefObject } from 'react';
import { SPOTLIGHT_KEY } from '../../data/config.js';
import { WIDE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery.js';
import type { Game } from '../../types/index.js';
import { buildNavOrder } from '../../utils/navOrder.js';
import { reportError } from '../../utils/reportError.js';
import { Icon } from '../common/Icon.js';
import { SectionNav, type SectionId } from '../navigation/SectionNav.js';
import { SpotlightPanel } from '../spotlight/SpotlightPanel.js';
import { TitleNav, type TopTab } from '../navigation/TitleNav.js';
import { PlayedView } from '../views/PlayedView.js';
import { PlayingView } from '../views/PlayingView.js';
import { RecommendedView } from '../views/RecommendedView.js';
import { RumoredView } from '../views/RumoredView.js';
import { Top50View } from '../views/Top50View.js';
import { UpcomingView } from '../views/UpcomingView.js';

export type LibrarySection = SectionId;

// Sections that get the spotlight panel on the unfolded Duo. Rumored is a
// reorderable list of titles + notes: too little for a spotlight to show.
const SPOTLIGHT_SECTIONS: ReadonlySet<SectionId> = new Set([
  'top50',
  'playing',
  'upcoming',
  'played',
  'recommended',
]);

function loadSpotlightOpen(): boolean {
  try {
    return localStorage.getItem(SPOTLIGHT_KEY) !== 'closed';
  } catch (e) {
    reportError('spotlight.loadPref', e);
    return true;
  }
}

function saveSpotlightOpen(open: boolean): void {
  try {
    localStorage.setItem(SPOTLIGHT_KEY, open ? 'open' : 'closed');
  } catch (e) {
    reportError('spotlight.savePref', e);
  }
}
export type LibraryTab = TopTab;

export interface SavedScrolls {
  y: number;
  rows: Record<string, number>;
}

export interface EnrichStatus {
  active: boolean;
  done: number;
  total: number;
}

interface LibraryScreenProps {
  games: Game[];
  onSelect: (game: Game) => void;
  section: LibrarySection;
  setSection: (section: LibrarySection) => void;
  enrichStatus?: EnrichStatus;
  onAdd: () => void;
  onOpenBackup: () => void;
  onReorderRumored: (id: string, delta: number) => void;
  savedScrollsRef?: MutableRefObject<SavedScrolls | null>;
  tab: LibraryTab;
  onTabChange: (tab: LibraryTab) => void;
  addGame: (game: Game) => void;
  applyPatchToGame: (id: string, patch: Partial<Game>) => void;
  /** Game shown in the unfolded-Duo spotlight; null = section's first game. */
  spotlightId: string | null;
  onSpotlightChange: (id: string | null) => void;
}

export function LibraryScreen({
  games,
  onSelect,
  section,
  setSection,
  enrichStatus,
  onAdd,
  onOpenBackup,
  onReorderRumored,
  savedScrollsRef,
  tab,
  onTabChange,
  addGame,
  applyPatchToGame,
  spotlightId,
  onSpotlightChange,
}: LibraryScreenProps) {
  const [query, setQuery] = useState('');
  const isWide = useMediaQuery(WIDE_QUERY);
  const [spotlightOpen, setSpotlightOpen] = useState(loadSpotlightOpen);
  const spotlightSection = isWide && SPOTLIGHT_SECTIONS.has(section);
  const showSpotlight = spotlightSection && spotlightOpen;
  const toggleSpotlight = (open: boolean): void => {
    setSpotlightOpen(open);
    saveSpotlightOpen(open);
  };
  const changeSection = (next: LibrarySection): void => {
    onSpotlightChange(null);
    setSection(next);
  };

  useEffect(() => {
    if (!savedScrollsRef?.current) return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const s = savedScrollsRef.current;
        if (!s) return;
        window.scrollTo(0, s.y);
        document.querySelectorAll<HTMLElement>('[data-flowkey]').forEach((el) => {
          const key = el.dataset.flowkey;
          if (!key) return;
          const x = s.rows[key];
          if (x != null) el.scrollLeft = x;
        });
        savedScrollsRef.current = null;
      });
    });
  }, []);

  const counts = useMemo(
    () => ({
      top50: games.filter((g) => g.topListRank != null).length,
      playing: games.filter((g) => g.state === 'playing').length,
      upcoming: games.filter((g) => g.state === 'upcoming').length,
      rumored: games.filter((g) => g.state === 'rumored').length,
      recommended: games.filter((g) => g.state === 'recommended').length,
      played: games.filter((g) => g.state === 'played').length,
    }),
    [games],
  );

  const filtered = useMemo(() => {
    if (!query) return games;
    const q = query.toLowerCase();
    return games.filter((g) => g.title.toLowerCase().includes(q));
  }, [games, query]);

  // Spotlight falls back to the section's first game (e.g. #1 in Top 50)
  // when nothing is picked yet or the pick was filtered out by search.
  const spotlightGame = useMemo(() => {
    if (!showSpotlight) return null;
    const order = buildNavOrder(filtered, section);
    const id = spotlightId && order.includes(spotlightId) ? spotlightId : order[0];
    return filtered.find((g) => g.id === id) ?? null;
  }, [showSpotlight, filtered, section, spotlightId]);

  // With the spotlight open, shelves feed it as you swipe, and lists /
  // grids put a tapped game in it rather than leaving the library.
  const spotlightFocus = showSpotlight
    ? (g: Game): void => {
        onSpotlightChange(g.id);
      }
    : undefined;
  const pickInList = spotlightFocus ?? onSelect;

  return (
    <div className={`screen-enter ${showSpotlight ? 'flex items-start' : ''}`}>
      <div className="pt-safe flex-1 min-w-0">
        <div className="px-4 pt-5 pb-1 flex items-end justify-between">
          <TitleNav active={tab} onChange={onTabChange} />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenBackup}
              className="glass-light rounded-full p-2"
              aria-label="Backup & data"
            >
              <Icon name="settings" className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onAdd}
              className="glass-light rounded-full p-2"
              aria-label="Add game"
            >
              <Icon name="plus" className="w-4 h-4" />
            </button>
          </div>
        </div>

        {enrichStatus?.active && (
          <div className="px-4 mt-1 text-[11px] text-zinc-500 flex items-center gap-1.5">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-gold animate-pulse" />
            Fetching covers · {enrichStatus.done} of {enrichStatus.total}
          </div>
        )}

        <div className="px-4 pt-4">
          <div className="glass-light rounded-2xl flex items-center gap-2 px-3.5 py-2.5">
            <Icon name="search" className="w-4 h-4 text-zinc-400" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
              }}
              placeholder="Search your library"
              className="bg-transparent flex-1 outline-none text-[15px] placeholder-zinc-500"
            />
          </div>
        </div>

        <SectionNav active={section} onChange={changeSection} counts={counts} />

        {section === 'top50' && (
          <Top50View games={filtered} onSelect={onSelect} onFocusChange={spotlightFocus} />
        )}
        {section === 'playing' && (
          <PlayingView
            games={filtered}
            onSelect={pickInList}
            selectedId={spotlightGame?.id ?? null}
            besideSpotlight={showSpotlight}
          />
        )}
        {section === 'upcoming' && (
          <UpcomingView games={filtered} onSelect={onSelect} onFocusChange={spotlightFocus} />
        )}
        {section === 'rumored' && (
          <RumoredView games={filtered} onSelect={onSelect} onReorder={onReorderRumored} />
        )}
        {section === 'recommended' && (
          <RecommendedView
            games={filtered}
            onSelect={onSelect}
            addGame={addGame}
            applyPatchToGame={applyPatchToGame}
            onFocusChange={spotlightFocus}
          />
        )}
        {section === 'played' && (
          <PlayedView
            games={filtered}
            onSelect={pickInList}
            selectedId={spotlightGame?.id ?? null}
            besideSpotlight={showSpotlight}
          />
        )}
      </div>

      {showSpotlight && (
        <SpotlightPanel
          game={spotlightGame}
          onOpen={onSelect}
          onCollapse={() => {
            toggleSpotlight(false);
          }}
        />
      )}
      {spotlightSection && !spotlightOpen && (
        <button
          type="button"
          onClick={() => {
            toggleSpotlight(true);
          }}
          className="fixed right-0 top-1/2 -translate-y-1/2 z-30 glass rounded-l-2xl pl-2 pr-1.5 py-3"
          aria-label="Show spotlight"
        >
          <Icon name="chevron" className="w-4 h-4" style={{ transform: 'rotate(90deg)' }} />
        </button>
      )}
    </div>
  );
}
