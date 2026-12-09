import { DEFAULT_CHANNELS } from "../../hooks/Samples/useSamples";
import { channelKey } from "../../features/FXChain/fxSettings";
import { createGrid, makeInitialChannels } from "./initialState";

export const createChannelActions = (set, get) => ({
  getCurrentPattern: () => get().patterns.find(p => p.id === get().currentPatternID),

  getCurrentChannel: () => get().getCurrentPattern()?.ch.find(c => c.id === get().currentChannelID),

  getCurrentChannelUrl: () => get().getCurrentChannel()?.sampleUrl,

  getCurrentChannelName: () => get().getCurrentChannel()?.name,

  getDuration: () => get().getCurrentChannel()?.duration,

  setCurrentPatternID: id => set({ currentPatternID: id }),

  setCurrentChannelID: id => set({ currentChannelID: id }),

  toggleCell: (patternId, channelId, cellIndex) => {
    const { patterns } = get();

    get()._mutate({
      currentPatternID: patternId,
      patterns: patterns.map(p => p.id !== patternId ? p : {
        ...p,
        ch: p.ch.map(ch => ch.id !== channelId ? ch : {
          ...ch,
          grid: ch.grid.map((value, i) => i === cellIndex ? !value : value),
        }),
      }),
    });
  },

  updateDuration: (patternId, channelId, newValue) => {
    const { patterns } = get();

    get()._mutate({
      patterns: patterns.map(p => p.id !== patternId ? p : {
        ...p,
        ch: p.ch.map(ch => ch.id !== channelId ? ch : { ...ch, duration: newValue }),
      }),
    });
  },

  updateMute: (patternId, channelId, muted) => {
    const { patterns } = get();

    get()._mutate({
      patterns: patterns.map(p => p.id !== patternId ? p : {
        ...p,
        ch: p.ch.map(ch => ch.id !== channelId ? ch : { ...ch, muted }),
      }),
    });
  },

  clearCell: (patternId, channelId, cellIndex) => {
    const { patterns } = get();

    get()._mutate({
      patterns: patterns.map(p => p.id !== patternId ? p : {
        ...p,
        ch: p.ch.map(ch => ch.id !== channelId ? ch : {
          ...ch,
          grid: ch.grid.map((value, i) => i === cellIndex ? false : value),
        }),
      }),
    });
  },

  clearSteps: (patternId, channelId) => {
    const { patterns } = get();

    get()._mutate({
      patterns: patterns.map(p => p.id !== patternId ? p : {
        ...p,
        ch: p.ch.map(ch => ch.id !== channelId ? ch : {
          ...ch,
          grid: ch.grid.map((value, i) => i >= 0 && i < 16 ? false : value),
        }),
      }),
    });
  },

  fillSteps: (patternId, channelId, startIndex, n, value = true) => {
    const { patterns } = get();

    get()._mutate({
      patterns: patterns.map(p => p.id !== patternId ? p : {
        ...p,
        ch: p.ch.map(ch => ch.id !== channelId ? ch : {
          ...ch,
          grid: ch.grid.map((_, i) => {
            if (typeof n === "number") {
              return i >= startIndex && i < startIndex + n ? value : null;
            }
            if (typeof n === "string") {
              const step = parseInt(n.split("/")[1], 10);
              return !isNaN(step) && i >= startIndex && (i - startIndex) % step === 0
                ? value
                : null;
            }
          }),
        }),
      }),
    });
  },

  // Patterns

  handleAddPattern: () => {
    const { patterns, width, getCurrentPattern } = get();
    const newId = Math.max(0, ...patterns.map(pattern => pattern.id)) + 1;
    const source = getCurrentPattern()?.ch ?? patterns[0]?.ch ?? makeInitialChannels(width);
    const channels = new Map(source.map(channel => [channel.id, channel]));

    // Récupère aussi les canaux qui manquent dans certains anciens patterns.
    for (const pattern of patterns) {
      for (const channel of pattern.ch) {
        if (!channels.has(channel.id)) channels.set(channel.id, channel);
      }
    }

    const ch = [...channels.values()].map(channel => ({
      ...channel,
      grid: createGrid(width),
      pianoData: [],
    }));

    get()._mutate({
      patterns: [...patterns, { id: newId, name: `P${newId}`, steps: width, ch }],
    });
  },

  handleClonePattern: () => {
    const { patterns } = get();
    const newId = patterns.length + 1;
    const source = patterns[0];
    const ch = source.ch.map(channel => ({
      ...channel,
      grid: [...channel.grid],
      pianoData: [...channel.pianoData],
    }));

    get()._mutate({
      patterns: [...patterns, { id: newId, name: `P${newId}`, steps: source.steps, ch }],
    });
  },

  deletePattern: patternId => {
    const { patterns, currentPatternID } = get();
    const remaining = patterns.filter(pattern => pattern.id !== patternId);
    if (remaining.length === 0) return;

    const newId = currentPatternID === patternId
      ? remaining[remaining.length - 1].id
      : currentPatternID;

    get()._mutate({ patterns: remaining, currentPatternID: newId });
  },

  // Clips et Multi Drawing

  setWidth: newWidth => {
    const { patterns } = get();

    get()._mutate({
      width: newWidth,
      patterns: patterns.map(pattern => ({
        ...pattern,
        ch: pattern.ch.map(channel => {
          const grid = Array(newWidth).fill(false);
          for (let i = 0; i < Math.min(channel.grid.length, newWidth); i++) {
            grid[i] = channel.grid[i];
          }
          return { ...channel, grid };
        }),
      })),
    });
  },

  handleAddChannel: () => {
    const { patterns, width } = get();
    const newId = Math.max(-1, ...patterns.flatMap(p => p.ch.map(ch => ch.id))) + 1;

    get()._mutate({
      patterns: patterns.map(pattern => ({
        ...pattern,
        ch: [...pattern.ch, {
          id: newId,
          name: `Channel ${newId}`,
          grid: createGrid(width),
          sampleUrl: null,
          pianoData: [],
        }],
      })),
    });
  },

  deleteChannel: channelId => {
    const { patterns, fxTracks } = get();
    const nextTracks = { ...fxTracks };
    delete nextTracks[channelKey(channelId)];

    get()._mutate({
      patterns: patterns.map(p => ({ ...p, ch: p.ch.filter(ch => ch.id !== channelId) })),
      fxTracks: nextTracks,
    });
  },

  moveChannel: (fromIdx, toIdx) => {
    get()._mutate({
      patterns: get().patterns.map(pattern => {
        const ch = [...pattern.ch];
        ch.splice(toIdx, 0, ch.splice(fromIdx, 1)[0]);
        return { ...pattern, ch };
      }),
    });
  },

  renameChannel: (channelId, newName) => {
    if (newName.length > 8) return;

    get()._mutate({
      patterns: get().patterns.map(pattern => ({
        ...pattern,
        ch: pattern.ch.map(ch => ch.id === channelId ? { ...ch, name: newName } : ch),
      })),
    });
  },

  loadSample: (event, _patternID, channelId) => {
    const file = event.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);

    get()._mutate({
      patterns: get().patterns.map(pattern => ({
        ...pattern,
        ch: pattern.ch.map(ch => {
          if (ch.id !== channelId) return ch;
          if (ch.sampleUrl?.startsWith("blob:")) URL.revokeObjectURL(ch.sampleUrl);
          return { ...ch, sampleUrl: url };
        }),
      })),
    });
  },

  resetSamples: () => {
    get()._mutate({
      patterns: get().patterns.map(pattern => ({
        ...pattern,
        ch: pattern.ch.map(ch => {
          const def = DEFAULT_CHANNELS.find(channel => channel.id === ch.id);
          return { ...ch, sampleUrl: def?.sampleMap?.C5 ?? null, pianoData: [] };
        }),
      })),
    });
  },

  // Playlist et sélection de la timeline
});
