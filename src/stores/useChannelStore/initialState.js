import { DEFAULT_CHANNELS } from "../../hooks/Samples/useSamples";

export const PATTERN_WIDTH = 16;
export const PLAYLIST_COLS = 8;
export const PLAYLIST_ROWS = 8;

export function createGrid(width = PATTERN_WIDTH) {
  return Array(width).fill(false);
}

export function buildPlaylistTracks(rows, prev = []) {
  return Array.from({ length: rows }, (_, row) => ({
    id: row,
    name: prev[row]?.name ?? `Track ${row + 1}`,
  }));
}

export function makeInitialChannels(width) {
  return DEFAULT_CHANNELS.map(({ id, name, sampleMap }) => ({
    id,
    name,
    sampleUrl: sampleMap.C5,
    grid: createGrid(width),
    pianoData: [],
    duration: "4n",
    muted: false,
  }));
}

export function buildInitialState() {
  const width = PATTERN_WIDTH;
  const channels = makeInitialChannels(width);

  return {
    width,
    fxTracks: {},
    currentPatternID: 1,
    currentChannelID: 0,
    patterns: [
      {
        id: 1,
        name: "P1",
        steps: width,
        ch: channels.map(ch => ({ ...ch, grid: [...ch.grid], pianoData: [] })),
      },
      {
        id: 2,
        name: "P2",
        steps: width,
        ch: channels.map(ch => ({ ...ch, grid: [...ch.grid], pianoData: [] })),
      },
    ],

    clips: [],
    capturedClips: [],
    pCols: PLAYLIST_COLS,
    pRows: PLAYLIST_ROWS,
    playlistTracks: buildPlaylistTracks(PLAYLIST_ROWS),

    isDragging: false,
    isSelecting: false,
    startSelection: null,
    selectionEnd: null,
    selectedIds: [],

    selectedPatternId: null,
    numberOfClipsToPlace: 1,
    multiDrawing: false,
  };
}
