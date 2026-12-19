import { useState, type Dispatch, type SetStateAction } from 'react';
import { STATE_META } from '../../data/constants.js';
import type { Completion, Game, Rating } from '../../types/index.js';
import { parseExpected } from '../../utils/dateUtils.js';
import {
  TIER,
  effectiveCover,
  gradientFor,
  primaryPlatform,
  primaryYear,
} from '../../utils/gameHelpers.js';
import { RatingBreakdown } from '../charts/RatingBreakdown.js';
import { SpiderChart } from '../charts/SpiderChart.js';
import { ConfirmPanel } from '../common/ConfirmPanel.js';
import { Icon } from '../common/Icon.js';
import { GameForm } from '../forms/GameForm.js';
import { ratingTotal, type GameFormState } from '../forms/gameFormState.js';
import type { SpotlightEdit } from './spotlightEdit.js';

type CompletionKey = keyof Completion;

const COMPLETION_TOGGLES: {
  key: CompletionKey;
  label: string;
  icon: 'check' | 'trophy' | 'replay';
}[] = [
  { key: 'story', label: 'Story', icon: 'check' },
  { key: 'platinum', label: 'Platinum', icon: 'trophy' },
  { key: 'replayed', label: 'Replayed', icon: 'replay' },
];

const LABEL = 'text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-medium';

interface SpotlightPanelProps {
  game: Game | null;
  /** Edit in progress for `game`, or null when viewing. */
  edit: SpotlightEdit | null;
  /** A different game the user picked while `edit` had unsaved changes. */
  pendingSwitch: Game | null;
  /** Label for the top-right button: hides the panel, or closes it (Rumored). */
  closeLabel: 'Hide spotlight' | 'Close spotlight';
  onClose: () => void;
  onToggleCompletion: (id: string, key: CompletionKey) => void;
  onStartEdit: (game: Game) => void;
  onEditChange: Dispatch<SetStateAction<GameFormState>>;
  onSave: () => void;
  onCancelEdit: () => void;
  onDelete: (id: string) => void;
  onConfirmSwitch: () => void;
  onKeepEditing: () => void;
}

// Inspector-style side panel for the unfolded iPhone Duo. It's the detail
// view on wide screens: the game the shelf (or list) on the left has in
// front, with an in-place editor ("Edit") whose score + radar update live
// as sliders move. Sticky to the viewport so it stays put while the
// shelves scroll.
export function SpotlightPanel(props: SpotlightPanelProps) {
  const { game, edit, pendingSwitch } = props;
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const editing = edit != null && edit.id === game?.id;

  let header;
  let body;
  if (editing && pendingSwitch) {
    header = <PanelHeader label="Unsaved changes" />;
    body = (
      <ConfirmPanel
        title={`Discard changes to "${game.title}"?`}
        body={`Your edits haven't been saved. Discard them and show "${pendingSwitch.title}"?`}
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={props.onConfirmSwitch}
        onCancel={props.onKeepEditing}
      />
    );
  } else if (editing && confirmingDelete) {
    header = <PanelHeader label="Delete game" />;
    body = (
      <ConfirmPanel
        title={`Delete "${game.title}"?`}
        body="This removes the game from your library. The action cannot be undone, though a connected Gist backup keeps a copy you can restore from."
        confirmLabel="Delete"
        onConfirm={() => {
          setConfirmingDelete(false);
          props.onDelete(game.id);
        }}
        onCancel={() => {
          setConfirmingDelete(false);
        }}
      />
    );
  } else if (editing) {
    header = (
      <div className="flex items-center justify-between pl-4 pr-3 pt-5 pb-2">
        <button type="button" onClick={props.onCancelEdit} className="text-zinc-400 text-[14px]">
          Cancel
        </button>
        <div className={LABEL}>Editing</div>
        <button
          type="button"
          onClick={props.onSave}
          disabled={!edit.form.title.trim()}
          className="text-[14px] font-semibold disabled:opacity-40 pr-1"
          style={{ color: '#d4a574' }}
        >
          Save
        </button>
      </div>
    );
    body = (
      <>
        <LivePreview form={edit.form} />
        <div className="-mx-4">
          <GameForm
            form={edit.form}
            setForm={props.onEditChange}
            hideHero
            onDelete={() => {
              setConfirmingDelete(true);
            }}
          />
        </div>
      </>
    );
  } else {
    header = (
      <PanelHeader label="Spotlight">
        <button
          type="button"
          onClick={props.onClose}
          className="glass-light rounded-full p-2"
          aria-label={props.closeLabel}
        >
          {props.closeLabel === 'Close spotlight' ? (
            <Icon name="close" className="w-4 h-4" />
          ) : (
            <Icon name="chevron" className="w-4 h-4" style={{ transform: 'rotate(-90deg)' }} />
          )}
        </button>
      </PanelHeader>
    );
    body = game ? (
      <SpotlightView
        key={game.id}
        game={game}
        onEdit={props.onStartEdit}
        onToggleCompletion={props.onToggleCompletion}
      />
    ) : (
      <div className="pt-10 text-center text-[13px] text-zinc-500">
        Swipe a shelf or pick a game to see it here.
      </div>
    );
  }

  return (
    <aside
      aria-label="Spotlight"
      className="sticky top-0 h-[100dvh] w-[38%] max-w-[380px] shrink-0 px-safe glass-strong !border-t-0 border-l border-white/10 flex flex-col"
    >
      <div className="pt-safe shrink-0">{header}</div>
      <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar px-4 pb-32">
        {body}
      </div>
    </aside>
  );
}

function PanelHeader({ label, children }: { label: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between pl-4 pr-3 pt-5 pb-2 min-h-[56px]">
      <div className={LABEL}>{label}</div>
      {children}
    </div>
  );
}

// Pinned above the editor: the score, tier and radar recompute as the
// rating sliders move, so you see what a change does while you make it.
function LivePreview({ form }: { form: GameFormState }) {
  const total = form.rating ? ratingTotal(form.rating) : 0;
  const rated = form.state === 'played' && form.rating != null && total > 0;
  const tier = rated ? TIER(total) : null;
  const color = tier?.color ?? '#d4a574';
  const liveRating: Rating | null = rated && form.rating ? { ...form.rating, total } : null;

  return (
    <div className="sticky top-0 z-10 -mx-4 px-4 pb-2 bg-ink-950/55 backdrop-blur-xl border-b border-white/10">
      <div className="serif text-[20px] leading-tight text-white truncate">
        {form.title || 'Untitled'}
      </div>
      {liveRating && tier ? (
        <>
          <div className="flex items-baseline gap-2 mt-1">
            <span
              className="serif text-[34px] leading-none tabular-nums"
              style={{ color }}
              aria-label="Live score"
            >
              {total}
            </span>
            <span className="text-zinc-500 text-[13px]">/ 100</span>
            <span
              className="ml-auto text-[11px] font-medium uppercase tracking-wider"
              style={{ color }}
            >
              {tier.label}
            </span>
          </div>
          <div className="h-[20dvh] flex justify-center [&>svg]:h-full [&>svg]:w-auto">
            <SpiderChart rating={liveRating} color={color} />
          </div>
        </>
      ) : (
        <div className="text-[12px] text-zinc-500 mt-1">{STATE_META[form.state].label}</div>
      )}
    </div>
  );
}

function SpotlightView({
  game,
  onEdit,
  onToggleCompletion,
}: {
  game: Game;
  onEdit: (game: Game) => void;
  onToggleCompletion: (id: string, key: CompletionKey) => void;
}) {
  const tier = game.rating ? TIER(game.rating.total) : null;
  const color = tier?.color ?? '#d4a574';
  const cover = effectiveCover(game);
  const meta = [STATE_META[game.state].label, primaryYear(game), primaryPlatform(game)]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="screen-enter">
      <div
        className="relative w-full aspect-[3/4] max-h-[34dvh] rounded-3xl overflow-hidden grain"
        style={cover ? { background: '#0a0a0c' } : { background: gradientFor(game) }}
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
      </div>

      <div className={`mt-4 ${LABEL}`}>{meta}</div>
      <h2 className="serif text-[24px] leading-tight text-white mt-1">{game.title}</h2>

      <button
        type="button"
        onClick={() => {
          onEdit(game);
        }}
        className="mt-3 w-full glass-light rounded-2xl py-2.5 text-[14px] font-medium text-white flex items-center justify-center gap-2"
      >
        <Icon name="edit" className="w-4 h-4" />
        Edit
      </button>

      {game.rating && tier ? (
        <>
          <div className="mt-4 flex items-baseline gap-2">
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
          <div className={`mt-3 mb-2 ${LABEL}`}>Breakdown</div>
          <RatingBreakdown rating={game.rating} color={color} compact />
        </>
      ) : (
        game.expectedDate && (
          <div className="mt-4">
            <div className={LABEL}>Expected</div>
            <div className="serif text-[20px] mt-0.5" style={{ color: '#d4a574' }}>
              {parseExpected(game.expectedDate).label}
            </div>
          </div>
        )
      )}

      {game.state === 'played' && (
        <>
          <div className={`mt-5 mb-2 ${LABEL}`}>Status · tap to toggle</div>
          <div className="grid grid-cols-3 gap-1.5">
            {COMPLETION_TOGGLES.map((f) => {
              const on = Boolean(game.completion?.[f.key]);
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => {
                    onToggleCompletion(game.id, f.key);
                  }}
                  aria-pressed={on}
                  className={`glass rounded-2xl py-2 flex flex-col items-center gap-1 transition-all active:scale-95 ${on ? 'ring-1 ring-white/15' : 'opacity-40'}`}
                >
                  <Icon
                    name={f.icon}
                    className="w-4 h-4"
                    style={{ color: on ? color : '#71717a' }}
                  />
                  <span className="text-[9px] uppercase tracking-wider font-medium">{f.label}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {game.notes && (
        <>
          <div className={`mt-5 mb-1 ${LABEL}`}>Notes</div>
          <p className="text-[13px] leading-relaxed text-zinc-400">{game.notes}</p>
        </>
      )}
    </div>
  );
}
