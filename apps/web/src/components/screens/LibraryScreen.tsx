import { useEffect, useMemo, useState } from 'react';
import type { MutableRefObject } from 'react';
import { SPOTLIGHT_KEY } from '../../data/config.js';
import type { SpotlightController } from '../../hooks/useSpotlight.js';
import type { Completion, Game } from '../../types/index.js';
import { buildNavOrder } from '../../utils/navOrder.js';
import { reportError } from '../../utils/reportError.js';
import { Icon } from '../common/Icon.js';
import { SectionNav, type SectionId } from '../navigation/SectionNav.js';
import { restoreShelfScroll } from '../navigation/CoverFlowRow.js';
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
  /** Unfolded-Duo spotlight state (selection + in-place edit), from App. */
  spotlight: SpotlightController;
  onToggleCompletion: (id: string, key: keyof Completion) => void;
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
  spotlight,
  onToggleCompletion,
}: LibraryScreenProps) {
  const [query, setQuery] = useState('');
  const { isWide } = spotlight;
  const [spotlightOpen, setSpotlightOpen] = useState(loadSpotlightOpen);
  const spotlightSection = isWide && SPOTLIGHT_SECTIONS.has(section);
  // Panel mode: on the unfolded Duo with the spotlight not hidden, taps put
  // games in the panel instead of opening the full detail screen. Rumored
  // joins in, but only shows the panel once a game is tapped.
  const panelMode = isWide && spotlightOpen && (spotlightSection || section === 'rumored');
  const toggleSpotlight = (open: boolean): void => {
    setSpotlightOpen(open);
    saveSpotlightOpen(open);
  };
  const changeSection = (next: LibrarySection): void => {
    spotlight.pick(null);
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
          if (x != null) restoreShelfScroll(el, x);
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

  // Which game the panel shows: the one being edited; else the pick; else
  // (shelf / list sections) the section's first game, e.g. #1 in Top 50.
  // Rumored has no default, so its panel only opens on a tap.
  const editing = isWide && spotlight.edit != null;
  const spotlightGame = useMemo(() => {
    if (!isWide) return null;
    if (spotlight.edit) return games.find((g) => g.id === spotlight.edit?.id) ?? null;
    if (!panelMode) return null;
    const order = buildNavOrder(filtered, section);
    if (section === 'rumored') {
      return spotlight.id && order.includes(spotlight.id)
        ? (filtered.find((g) => g.id === spotlight.id) ?? null)
        : null;
    }
    const id = spotlight.id && order.includes(spotlight.id) ? spotlight.id : order[0];
    return filtered.find((g) => g.id === id) ?? null;
  }, [isWide, panelMode, games, filtered, section, spotlight.id, spotlight.edit]);
  const showSpotlight = editing || (panelMode && (spotlightSection || spotlightGame != null));
  const pendingGame = spotlight.pendingId
    ? (games.find((g) => g.id === spotlight.pendingId) ?? null)
    : null;

  // In panel mode, shelves feed the spotlight as you swipe, and a tap on any
  // card or row shows that game in it instead of leaving the library.
  const spotlightFocus = panelMode ? spotlight.focus : undefined;
  const pick = panelMode
    ? (g: Game): void => {
        spotlight.pick(g.id);
      }
    : onSelect;

  return (
    <div className={`screen-enter ${showSpotlight ? 'flex items-start' : ''}`}>
      <div className="pt-safe flex-1 min-w-0">
        {/* Top chrome stays clear of a side status column (folded Duo);
            the shelves below run to the screen edge. */}
        <div className="px-safe">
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
            <div className="glass-light rounded-full flex items-center gap-2 px-4 py-2.5 transition-shadow focus-within:ring-1 focus-within:ring-gold/40">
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
        </div>

        {section === 'top50' && (
          <Top50View
            games={filtered}
            onSelect={pick}
            onFocusChange={spotlightFocus}
            focusOnTap={panelMode}
          />
        )}
        {section === 'playing' && (
          <PlayingView
            games={filtered}
            onSelect={pick}
            selectedId={spotlightGame?.id ?? null}
            besideSpotlight={showSpotlight}
          />
        )}
        {section === 'upcoming' && (
          <UpcomingView
            games={filtered}
            onSelect={pick}
            onFocusChange={spotlightFocus}
            focusOnTap={panelMode}
          />
        )}
        {section === 'rumored' && (
          <RumoredView
            games={filtered}
            onSelect={pick}
            onReorder={onReorderRumored}
            selectedId={showSpotlight ? (spotlightGame?.id ?? null) : null}
          />
        )}
        {section === 'recommended' && (
          <RecommendedView
            games={filtered}
            onSelect={pick}
            addGame={addGame}
            applyPatchToGame={applyPatchToGame}
            onFocusChange={spotlightFocus}
            focusOnTap={panelMode}
          />
        )}
        {section === 'played' && (
          <PlayedView
            games={filtered}
            onSelect={pick}
            selectedId={spotlightGame?.id ?? null}
            besideSpotlight={showSpotlight}
          />
        )}
      </div>

      {showSpotlight && (
        <SpotlightPanel
          game={spotlightGame}
          edit={spotlight.edit}
          pendingSwitch={pendingGame}
          closeLabel={section === 'rumored' ? 'Close spotlight' : 'Hide spotlight'}
          onClose={() => {
            if (section === 'rumored') spotlight.pick(null);
            else toggleSpotlight(false);
          }}
          onToggleCompletion={onToggleCompletion}
          onStartEdit={spotlight.startEdit}
          onEditChange={spotlight.editChange}
          onSave={spotlight.save}
          onCancelEdit={spotlight.cancelEdit}
          onDelete={spotlight.remove}
          onConfirmSwitch={spotlight.confirmSwitch}
          onKeepEditing={spotlight.keepEditing}
        />
      )}
      {spotlightSection && !spotlightOpen && !editing && (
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
