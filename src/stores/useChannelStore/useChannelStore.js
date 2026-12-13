import { create } from "zustand";
import { readSettings } from "../../Contexts/system/settings";
import { readFXTracks } from "../../features/FXChain/fxSettings";
import { syncFXSettings } from "../../features/FXChain/fxAudio";
import { buildInitialState } from "./initialState";
import { createChannelActions } from "./channelActions";
import { createPlaylistActions } from "./playlistActions";
import { createFXActions } from "./fxActions";
import { createProjectActions } from "./projectActions";
export {
  PATTERN_WIDTH,
  PLAYLIST_COLS,
  PLAYLIST_ROWS,
  buildPlaylistTracks,
  makeInitialChannels,
  buildInitialState,
} from "./initialState";

export const initialProject = buildInitialState(readSettings().channels);

export const useChannelStore = create((set, get) => ({
  ...initialProject,
  projectRevision: 0,

  // Undo / redo
  _commit: null,
  _setCommit: fn => set({ _commit: fn }),
  /*
  _applySnapshot: snapshot => {
    if (snapshot && Object.hasOwn(snapshot, "fxTracks")) {
      set({ ...snapshot, fxTracks: readFXTracks(snapshot.fxTracks) });

    } else {
      set(snapshot);

    }
  },
  */
 /*
  _applySnapshot: snapshot => {
    if (!snapshot) return;

    const next = Object.hasOwn(snapshot, "fxTracks")
      ? { ...snapshot, fxTracks: readFXTracks(snapshot.fxTracks) }
      : snapshot;

    set(state => ({
      ...next,
      multiDrawing: state.multiDrawing,
      numberOfClipsToPlace: state.numberOfClipsToPlace,
    }));
  },
  */
  _applySnapshot: snapshot => {
    if (!snapshot) return;

    const next = Object.hasOwn(snapshot, "fxTracks")
        ? { ...snapshot, fxTracks: readFXTracks(snapshot.fxTracks) }
        : snapshot;

    set(state => {
        const patterns = next.patterns ?? state.patterns;

        return {
            ...next,
            currentPatternID: patterns.some(p => p.id === state.currentPatternID)
                ? state.currentPatternID
                : patterns.at(-1)?.id ?? null,
            selectedPatternId: patterns.some(p => p.id === state.selectedPatternId)
                ? state.selectedPatternId
                : null,
            multiDrawing: state.multiDrawing,
            numberOfClipsToPlace: state.numberOfClipsToPlace,
        };
    });
  },
  _mutate: next => {
    const { _commit } = get();
    if (_commit) {
      _commit("channel", next);
    } else {
      set(state => ({ ...state, ...next }));
    }
  },

  // Sélecteurs dérivés

  ...createChannelActions(set, get),
  ...createPlaylistActions(set, get),
  ...createFXActions(get),
  ...createProjectActions(set, get),
}));

useChannelStore.subscribe((state, previous) => {
  if (state.fxTracks !== previous.fxTracks) syncFXSettings(state.fxTracks);
});
