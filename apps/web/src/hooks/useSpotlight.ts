import { useEffect, useRef, useState, type SetStateAction } from 'react';
import { formToGame, type GameFormState } from '../components/forms/gameFormState.js';
import {
  isSpotlightEditDirty,
  startSpotlightEdit,
  type SpotlightEdit,
} from '../components/spotlight/spotlightEdit.js';
import type { Game } from '../types/index.js';
import { WIDE_QUERY, useMediaQuery } from './useMediaQuery.js';

interface UseSpotlightArgs {
  updateGame: (game: Game) => void;
  deleteGame: (id: string) => void;
  /** Folded to the outer display mid-edit: continue the draft elsewhere. */
  onFoldMidEdit: (edit: SpotlightEdit) => void;
}

export interface SpotlightController {
  isWide: boolean;
  /** Picked game; null = the section's default (first) game. */
  id: string | null;
  edit: SpotlightEdit | null;
  /** Game the user tried to switch to while the edit had unsaved changes. */
  pendingId: string | null;
  /** Tap on a game (list row, shelf card). Asks before dropping unsaved edits. */
  pick: (id: string | null) => void;
  /** Shelf swipe. Ignored while editing: the panel stays on the edited game. */
  focus: (game: Game) => void;
  startEdit: (game: Game) => void;
  editChange: (action: SetStateAction<GameFormState>) => void;
  save: () => void;
  cancelEdit: () => void;
  remove: (id: string) => void;
  confirmSwitch: () => void;
  keepEditing: () => void;
}

// State for the unfolded-Duo spotlight: which game it shows and the
// in-place edit, if any. Lives in App so the selection survives the library
// screen unmounting and an edit can be handed off when the phone folds.
export function useSpotlight({
  updateGame,
  deleteGame,
  onFoldMidEdit,
}: UseSpotlightArgs): SpotlightController {
  const isWide = useMediaQuery(WIDE_QUERY);
  const [id, setId] = useState<string | null>(null);
  const [edit, setEdit] = useState<SpotlightEdit | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const editRef = useRef(edit);
  editRef.current = edit;
  const onFoldRef = useRef(onFoldMidEdit);
  onFoldRef.current = onFoldMidEdit;
  useEffect(() => {
    const current = editRef.current;
    if (isWide || !current) return;
    onFoldRef.current(current);
    setEdit(null);
    setPendingId(null);
  }, [isWide]);

  return {
    isWide,
    id,
    edit,
    pendingId,
    pick: (next) => {
      if (edit) {
        if (next == null || next === edit.id) return;
        if (isSpotlightEditDirty(edit)) {
          setPendingId(next);
          return;
        }
        setEdit(null);
      }
      setId(next);
    },
    focus: (game) => {
      if (!edit) setId(game.id);
    },
    startEdit: (game) => {
      setId(game.id);
      setPendingId(null);
      setEdit(startSpotlightEdit(game));
    },
    editChange: (action) => {
      setEdit((e) =>
        e ? { ...e, form: typeof action === 'function' ? action(e.form) : action } : e,
      );
    },
    save: () => {
      if (!edit?.form.title.trim()) return;
      updateGame(formToGame(edit.form, edit.id));
      setEdit(null);
      setPendingId(null);
    },
    cancelEdit: () => {
      setEdit(null);
      setPendingId(null);
    },
    remove: (gameId) => {
      deleteGame(gameId);
      setEdit(null);
      setPendingId(null);
      setId(null);
    },
    confirmSwitch: () => {
      setEdit(null);
      setId(pendingId);
      setPendingId(null);
    },
    keepEditing: () => {
      setPendingId(null);
    },
  };
}
