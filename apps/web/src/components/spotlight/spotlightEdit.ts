import { formFromGame, type GameFormState } from '../forms/gameFormState.js';
import type { Game } from '../../types/index.js';

// An edit in progress inside the unfolded-Duo spotlight. Held in App (not
// the panel) so folding mid-edit can hand the draft to EditGameSheet.
export interface SpotlightEdit {
  id: string;
  form: GameFormState;
  original: GameFormState;
}

export function startSpotlightEdit(game: Game): SpotlightEdit {
  const form = formFromGame(game);
  return { id: game.id, form, original: form };
}

export function isSpotlightEditDirty(edit: SpotlightEdit | null): boolean {
  return edit != null && JSON.stringify(edit.form) !== JSON.stringify(edit.original);
}
