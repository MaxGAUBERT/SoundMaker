import { playlistMinimum } from "./playlistActions";
import { channelKey, MASTER, readTrackSettings } from "../../features/FXChain/fxSettings";
import {
  buildInitialState,
  buildPlaylistTracks,
  PATTERN_WIDTH,
  PLAYLIST_COLS,
  PLAYLIST_ROWS,
} from "./initialState";

// The first edit after import/reset must start from the newly loaded project.
function replaceProject(set, get, project) {
  set({ ...project, projectRevision: get().projectRevision + 1 });
  get()._commit?.("reset", project);
}

export const createProjectActions = (set, get) => ({
  getState: () => {
    const {
      width, currentPatternID, currentChannelID, patterns, clips, pCols, pRows,
      playlistTracks, selectedPatternId, fxTracks, automations, playlistStepsPerColumn
    } = get();

    return {
      width,
      currentPatternID,
      currentChannelID,
      selectedPatternId,
      fxTracks: Object.fromEntries(
        Object.entries(fxTracks).map(([key, track]) => [key, readTrackSettings(track)])
      ),
      pCols,
      pRows,
      patterns: patterns.map(pattern => ({
        id: pattern.id,
        name: pattern.name,
        steps: pattern.steps,
        channels: pattern.ch.map(ch => ({
          id: ch.id,
          name: ch.name,
          fxSlot: ch.fxSlot,
          grid: [...ch.grid],
          sampleUrl: ch.sampleUrl,
          pianoData: ch.pianoData,
          duration: ch.duration,
          muted: ch.muted,
        })),
      })),
      clips: clips.map(clip => ({ ...clip })),
      automations,
      playlistTracks: playlistTracks.map(track => ({ id: track.id, name: track.name })),
      playlistStepsPerColumn
    };
  },

  setState: data => {
    if (!data) return;

    const minimum = playlistMinimum(data.clips ?? []);
    const pCols = Math.max(data.pCols ?? PLAYLIST_COLS, minimum.cols);
    const pRows = Math.max(data.pRows ?? PLAYLIST_ROWS, minimum.rows);
    const importedTracks = data.fxTracks ?? {};
    const keys = new Set([MASTER]);

    for (const pattern of data.patterns ?? []) {
      for (const channel of pattern.channels ?? []) keys.add(channelKey(channel.id));
    }

    const fxTracks = Object.fromEntries(
      [...keys]
        .filter(key => Object.hasOwn(importedTracks, key))
        .map(key => [key, readTrackSettings(importedTracks[key])])
    );

    replaceProject(set, get, {
      ...buildInitialState(),
      fxTracks,
      width: data.width ?? PATTERN_WIDTH,
      currentPatternID: data.currentPatternID ?? 1,
      currentChannelID: data.currentChannelID ?? 0,
      selectedPatternId: data.selectedPatternId ?? null,
      patterns: (data.patterns ?? []).map(pattern => ({
        id: pattern.id,
        name: pattern.name,
        steps: pattern.steps ?? pattern.channels?.[0]?.grid?.length ?? PATTERN_WIDTH,
        ch: pattern.channels.map(ch => ({
          id: ch.id,
          name: ch.name,
          fxSlot: ch.fxSlot,
          grid: [...ch.grid],
          sampleUrl: ch.sampleUrl ?? null,
          pianoData: ch.pianoData ?? [],
          duration: ch.duration,
          muted: ch.muted ?? false,
        })),
      })),
      clips: data.clips ?? [],
      capturedClips: [],
      pCols,
      pRows,
      playlistTracks: buildPlaylistTracks(pRows, data.playlistTracks ?? []),
      automations: Array.isArray(data.automations) ? data.automations : [],
      playlistStepsPerColumn: data.playlistStepsPerColumn ?? data.width ?? 16
    });
  },

  reset: channelCount => replaceProject(set, get, buildInitialState(channelCount)),
});
