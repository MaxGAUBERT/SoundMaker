import { buildPlaylistTracks, PLAYLIST_COLS } from "./initialState";

export function playlistMinimum(clips) {
    let cols = 4;
    let rows = 4;

    for (const clip of clips) {
        cols = Math.max(cols, clip.start + clip.length);
        rows = Math.max(rows, clip.track + 1);
    }

    return { cols, rows };
}

export function getMaxClipLength(clip, clips, pCols) {
    let end = pCols;

    for (const other of clips) {
        if (!other || other.id === clip.id || other.track !== clip.track) continue;
        if (other.start + other.length <= clip.start) continue;

        end = Math.min(end, other.start);
    }

    return Math.max(0, end - clip.start);
}

export const createPlaylistActions = (set, get) => ({
    getTrackGrid: row => get().getTrackClips(row).map(clip => clip?.patternId ?? null),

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

    setSelectedPatternId: id => set({ selectedPatternId: id }),

    setNumberOfClipsToPlace: count => {
        if (Number.isInteger(count) && count >= 1 && count <= 128) {
            set({ numberOfClipsToPlace: count });
        }
    },

    setMultiDrawing: enabled => set({ multiDrawing: enabled }),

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
        if (clips.some(clip =>
            clip.track === track &&
            clip.start < end &&
            clip.start + clip.length > colIdx
        )) {
            return false;
        }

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

    resizeClip: (clipId, requestedLength) => {
        const { clips, pCols } = get();
        const clip = clips.find(item => item.id === clipId);
        if (!clip || !Number.isSafeInteger(requestedLength)) return false;

        const maxLength = getMaxClipLength(clip, clips, pCols);
        if (maxLength < 1) return false;

        const length = Math.max(1, Math.min(requestedLength, maxLength));
        if (length === clip.length) return false;

        get()._mutate({
            clips: clips.map(item => item === clip ? { ...item, length } : item),
        });

        return true;
    },

    moveClip: (clipId, destination) => {
      const { clips, pRows, pCols } = get();
      const clip = clips.find(item => item.id === clipId);
      if (!clip || !destination) return false;

      const { track, start } = destination;
      if (!Number.isInteger(track) || !Number.isInteger(start)) return false;

      const end = start + clip.length;

      if (track < 0 || track >= pRows || start < 0 || end > pCols) {
          return false;
      }

      if (track === clip.track && start === clip.start) return false;

      const overlaps = clips.some(other =>
          other.id !== clipId &&
          other.track === track &&
          start < other.start + other.length &&
          other.start < end
      );

      if (overlaps) return false;

      get()._mutate({
          clips: clips.map(item =>
              item.id === clipId ? { ...item, track, start } : item
          ),
      });

      return true;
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

    clearAllCells: () => get().clearPlaylist(),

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

    setPWidth: newPWidth => {
        const { pRows, playlistTracks } = get();

        get()._mutate({
            pCols: newPWidth,
            playlistTracks: buildPlaylistTracks(pRows, playlistTracks),
        });
    },

    setPHeight: newPHeight => {
        const { playlistTracks } = get();

        get()._mutate({
            pRows: newPHeight,
            playlistTracks: buildPlaylistTracks(newPHeight, playlistTracks),
        });
    },

    setPCols: value => {
        const { pRows, playlistTracks } = get();

        get()._mutate({
            pCols: value,
            playlistTracks: buildPlaylistTracks(pRows, playlistTracks),
        });
    },

    setPRows: value => {
        const { playlistTracks } = get();

        get()._mutate({
            pRows: value,
            playlistTracks: buildPlaylistTracks(value, playlistTracks),
        });
    },

    renameTrack: (trackId, newName) => {
        get()._mutate({
            playlistTracks: get().playlistTracks.map(track =>
                track.id === trackId ? { ...track, name: newName } : track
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
});