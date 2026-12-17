import { DEFAULT_CHANNELS } from "../../hooks/Samples/useSamples";
import { channelKey } from "../../features/FXChain/fxSettings";
import { createGrid, makeInitialChannels, PATTERN_WIDTH } from "./initialState";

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
        patterns: patterns.map(p => p.id !== patternId ? p : {
            ...p,
            ch: p.ch.map(ch => ch.id !== channelId ? ch : {
                ...ch,
                grid: ch.grid.map((value, i) =>
                    i === cellIndex ? !value : value
                ),
            }),
        }),
    });

    get().setCurrentPatternID(patternId);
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

  clearAllCells: () => {
  const { clips } = get();
  if (clips.length === 0) return;

  get()._mutate({ clips: [] });
  },

  clearSteps: (patternId, channelId) => {
    const { patterns, width } = get();

    get()._mutate({
      patterns: patterns.map(p => p.id !== patternId ? p : {
        ...p,
        ch: p.ch.map(ch => ch.id !== channelId ? ch : {
          ...ch,
          grid: ch.grid.map((cell, index) => index < width ? false : cell),
        }),
      }),
    });
  },

  fillSteps: (patternId, channelId, startIndex, n, value = true) => {
    if (!Number.isInteger(startIndex) || startIndex < 0) return;

    const repeat = typeof n === "string";
    const amount = repeat ? Number(/^1\/([1-9]\d*)$/.exec(n)?.[1]) : n;
    if (!Number.isSafeInteger(amount) || amount < 1) return;

    const { patterns, width } = get();
    const pattern = patterns.find(p => p.id === patternId);
    const channel = pattern?.ch.find(ch => ch.id === channelId);
    if (!channel || startIndex >= width) return;

    const grid = channel.grid.map((cell, index) => {
        const offset = index - startIndex;
        if (offset < 0 || index >= width) return cell;

        const shouldFill = repeat
            ? offset % amount === 0
            : offset < amount;

        return shouldFill ? value : false;
    });

    if (grid.every((cell, index) => cell === channel.grid[index])) return;

    get()._mutate({
        patterns: patterns.map(p => p.id !== patternId ? p : {
            ...p,
            ch: p.ch.map(ch => ch.id === channelId ? { ...ch, grid } : ch),
        }),
    });
  },

  // Patterns

  handleAddPattern: () => {
    const { patterns, width, getCurrentPattern } = get();
    const newId = Math.max(0, ...patterns.map(pattern => pattern.id)) + 1;
    const source = getCurrentPattern()?.ch ?? patterns[0]?.ch ?? makeInitialChannels(width);
    const channels = new Map(source.map(channel => [channel.id, channel]));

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

    set({ currentPatternID: newId, selectedPatternId: newId });
  },

  handleRenamePattern: (patternId, newName) => {
  const name = newName.trim();
  const { patterns } = get();
  const pattern = patterns.find(p => p.id === patternId);

  if (!name || !pattern || pattern.name === name) return;

  get()._mutate({
    patterns: patterns.map(p =>
      p.id === patternId ? { ...p, name } : p
    ),
  });
  },

  handleClonePattern: () => {
  const { patterns, currentPatternID } = get();
  const source = patterns.find(pattern => pattern.id === currentPatternID);
  if (!source) return;

  const newId = Math.max(...patterns.map(pattern => pattern.id)) + 1;

  const ch = source.ch.map(channel => ({
    ...channel,
    grid: [...channel.grid],
    pianoData: [...channel.pianoData],
  }));

  get()._mutate({
    patterns: [
      ...patterns,
      { id: newId, name: source.name, steps: source.steps, ch },
    ],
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

  // La longueur active peut être inférieure à la grille mémorisée.
  setWidth: newWidth => {
    const { patterns, width } = get();
    if (!Number.isInteger(newWidth) || newWidth < 1 || newWidth === width) return;

    get()._mutate({
      width: newWidth,
      patterns: patterns.map(pattern => ({
        ...pattern,
        steps: newWidth,
        ch: pattern.ch.map(channel => {
          const missing = newWidth - channel.grid.length;
          if (missing <= 0) return channel;
          return { ...channel, grid: channel.grid.concat(createGrid(missing)) };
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
          name: `Channel ${newId + 1}`,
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
    const name = newName.trim();
    if (!name) return;

    get()._mutate({
      patterns: get().patterns.map(pattern => ({
        ...pattern,
        ch: pattern.ch.map(ch => ch.id === channelId ? { ...ch, name } : ch),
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

  setGeneratedSample: (channelId, sampleUrl, projectRevision) => {
    const { patterns, _mutate, projectRevision: currentRevision } = get();

    if (currentRevision !== projectRevision) return false;
    if (!patterns.some(p => p.ch.some(ch => ch.id === channelId))) return false;

    _mutate({
        patterns: patterns.map(pattern => ({
            ...pattern,
            ch: pattern.ch.map(channel =>
                channel.id === channelId ? { ...channel, sampleUrl } : channel
            ),
        })),
    });

    return true;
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
