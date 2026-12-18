import { DEFAULT_CHANNELS } from "../../hooks/Samples/useSamples";
import { normalizeChannelCount } from "../../Contexts/system/settings";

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

export function makeInitialChannels(width, count) {
  return Array.from({ length: normalizeChannelCount(count) }, (_, id) => ({
    id,
    name: DEFAULT_CHANNELS[id]?.name ?? `Channel ${id + 1}`,
    sampleUrl: DEFAULT_CHANNELS[id]?.sampleMap.C5 ?? null,
    grid: createGrid(width),
    pianoData: [],
    duration: "4n",
    muted: false,
  }));
}

export function buildInitialState(channelCount) {
  const width = PATTERN_WIDTH;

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
        ch: makeInitialChannels(width, channelCount),
      },
      {
        id: 2,
        name: "P2",
        steps: width,
        ch: makeInitialChannels(width, channelCount),
      },
    ],

    clips: [],
    capturedClips: [],
    automations: [],
    pCols: PLAYLIST_COLS,
    playlistStepsPerColumn: 16,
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
