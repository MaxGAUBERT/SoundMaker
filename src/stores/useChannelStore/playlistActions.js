import { buildPlaylistTracks } from "./initialState";

export function playlistMinimum(clips) {
  let cols = 8;
  let rows = 4;
  for (const clip of clips) {
    cols = Math.max(cols, clip.start + clip.length);
    rows = Math.max(rows, clip.track + 1);
  }
  return { cols: Math.min(cols, 128), rows: Math.min(rows, 32) };
}

export const createPlaylistActions = (set, get) => ({
  getTrackGrid: row =>
  get().getTrackClips(row).map(clip => clip?.patternId ?? null),

  getTrackClips: row => {
    const { clips, pCols } = get();
    const grid = Array(pCols).fill(null);

    for (const clip of clips) {
      if (clip.track !== row) continue;
      const start = Math.max(0, clip.start);
      const end = Math.min(pCols, clip.start + clip.length);
      for (let col = start; col < end; col++) grid[col] = clip;
    }

    return grid;
  },
 

  // Navigation et outils de placement

  setSelectedPatternId: id => set({ selectedPatternId: id }),

  setNumberOfClipsToPlace: count => {
    if (Number.isInteger(count) && count >= 1 && count <= 128) {
      set({ numberOfClipsToPlace: count });
    }
  },

  setMultiDrawing: enabled => set({ multiDrawing: enabled }),

  // FX Chain

  placeClip: (track, colIdx, patternId) =>
    get().placeSomeClips(track, colIdx, patternId, 1),

  placeSomeClips: (track, colIdx, patternId, count = get().numberOfClipsToPlace) => {
    const { clips, patterns, selectedPatternId, pRows, pCols } = get();
    const id = patternId ?? selectedPatternId;

    if (!patterns.some(pattern => pattern.id === id)) return false;

    if (
      !Number.isInteger(track) || track < 0 || track >= pRows ||
      !Number.isInteger(colIdx) || colIdx < 0 ||
      !Number.isInteger(count) || count < 1 || colIdx + count > pCols
    ) {
      return false;
    }

    const end = colIdx + count;
    const occupied = clips.some(clip =>
      clip.track === track &&
      clip.start < end &&
      clip.start + clip.length > colIdx
    );
    if (occupied) return false;

    let nextId = Date.now();
    for (const clip of clips) {
      if (Number.isSafeInteger(clip.id)) nextId = Math.max(nextId, clip.id + 1);
    }

    const batch = Array.from({ length: count }, (_, offset) => ({
      id: nextId + offset,
      patternId: id,
      track,
      start: colIdx + offset,
      length: 1,
    }));

    get()._mutate({ clips: [...clips, ...batch] });
    return true;
  },

  resizeClip: (clipId, newLength) => {
    const { clips } = get();
    if (!clips.some(clip => clip.id === clipId)) return;

    get()._mutate({
      clips: clips.map(clip => clip.id !== clipId ? clip : { ...clip, length: newLength }),
    });
  },

  removeClip: (track, colIdx) => {
    const { clips } = get();

    get()._mutate({
      clips: clips.filter(clip => !(clip.start === colIdx && clip.track === track)),
    });
  },

  clearPlaylist: () => {
    get()._mutate({ clips: [] });
  },

  // Pattern Picker

  handleCaptureClips: () => {
      const { clips, isSelecting, startSelection, selectionEnd } = get();
      const hasSelection =
          isSelecting && startSelection !== null && selectionEnd !== null;

      const selection = hasSelection
          ? clips.filter(clip =>
              clip.start <= selectionEnd &&
              clip.start + clip.length > startSelection
          )
          : clips;

      if (selection.length === 0) return false;

      const originTrack = Math.min(...selection.map(clip => clip.track));
      const originColumn = Math.min(...selection.map(clip => clip.start));

      set({
          capturedClips: selection.map(({ patternId, track, start, length, name }) => ({
              patternId,
              trackOffset: track - originTrack,
              columnOffset: start - originColumn,
              length,
              ...(typeof name === "string" ? { name } : {}),
          })),
      });

      return true;
  },

  placeCapturedClips: (track, colIdx) => {
      const { capturedClips, clips, patterns, pRows, pCols } = get();

      if (!capturedClips?.length || !Number.isInteger(track) || !Number.isInteger(colIdx)) {
          return false;
      }

      const placement = capturedClips.map(({
          patternId, trackOffset, columnOffset, length, name,
      }) => ({
          patternId,
          track: track + trackOffset,
          start: colIdx + columnOffset,
          length,
          ...(typeof name === "string" ? { name } : {}),
      }));

      const patternIds = new Set(patterns.map(pattern => pattern.id));
      const blocked = placement.some(clip =>
          clip.track < 0 ||
          clip.track >= pRows ||
          clip.start < 0 ||
          clip.start + clip.length > pCols ||
          !patternIds.has(clip.patternId) ||
          clips.some(existing =>
              existing.track === clip.track &&
              existing.start < clip.start + clip.length &&
              clip.start < existing.start + existing.length
          )
      );

      if (blocked) return false;

      let nextId = Date.now();
      for (const clip of clips) {
          if (Number.isSafeInteger(clip.id)) nextId = Math.max(nextId, clip.id + 1);
      }

      get()._mutate({
          clips: [...clips, ...placement.map(clip => ({ ...clip, id: nextId++ }))],
      });

      return true;
  },

  // Dimensions

  setPWidth: value => get().setPCols(value),
  setPHeight: value => get().setPRows(value),

  setPCols: value => {
    const { clips, pCols } = get();
    if (!Number.isInteger(value)) return;
    const cols = Math.max(value, playlistMinimum(clips).cols);
    if (cols !== pCols) get()._mutate({ pCols: cols });
  },

  setPRows: value => {
    const { clips, pRows, playlistTracks } = get();
    if (!Number.isInteger(value)) return;
    const rows = Math.max(value, playlistMinimum(clips).rows);
    if (rows === pRows) return;
    get()._mutate({
      pRows: rows,
      playlistTracks: buildPlaylistTracks(rows, playlistTracks),
    });
  },

  // Canaux

  renameTrack: (trackId, newName) => {
    get()._mutate({
      playlistTracks: get().playlistTracks.map(track =>
        track.id !== trackId ? track : { ...track, name: newName }
      ),
    });
  },

  setSelection: (start, end) => {
    const first = Math.min(start, end);
    const last = Math.max(start, end);

    set({
      isDragging: true,
      isSelecting: true,
      startSelection: first,
      selectionEnd: last,
      selectedIds: Array.from({ length: last - first + 1 }, (_, i) => first + i),
    });
  },

  stopSelection: () => set({ isDragging: false }),

  clearSelection: () => set({
    isDragging: false,
    isSelecting: false,
    startSelection: null,
    selectionEnd: null,
    selectedIds: [],
  }),

  // Import / Export
});
