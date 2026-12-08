// stores/useChannelStore.js
import { create } from 'zustand';
import { DEFAULT_CHANNELS } from '../hooks/Samples/useSamples';
import { syncFXSettings } from '../features/FXChain/fxAudio';
import { channelKey, getFXSlots, isInsertSlot, MASTER, readFXTracks, readTrackSettings, updateFXSettings } from '../features/FXChain/fxSettings';


export const PATTERN_WIDTH  = 16;
export const PLAYLIST_COLS  = 8;
export const PLAYLIST_ROWS  = 8;

// ── Helpers ────────────────────────────────────────────────────────────────

function createGrid(width = PATTERN_WIDTH) {
    return Array(width).fill(false);
}

export function buildPlaylistTracks(rows, prev = []) {
    return Array.from({ length: rows }, (_, r) => ({
        id:   r,
        name: prev[r]?.name ?? `Track ${r + 1}`,
    }));
}

export function makeInitialChannels(width) {
    return DEFAULT_CHANNELS.map(({ id, name, sampleMap }) => ({
        id, name, sampleUrl: sampleMap.C5,
        grid: createGrid(width), pianoData: [], duration: "4n", muted: false,
    }));
}

export function buildInitialState() {
    const width    = PATTERN_WIDTH;
    const channels = makeInitialChannels(width);
    return {
        // ── Patterns ──────────────────────────────────────────────────────
        width,
        fxTracks: {},
        currentPatternID:  1,
        currentChannelID:  0,
        patterns: [
            { id: 1, name: 'P1', steps: width, ch: channels.map(ch => ({ ...ch, grid: [...ch.grid], pianoData: [] })) },
            { id: 2, name: 'P2', steps: width, ch: channels.map(ch => ({ ...ch, grid: [...ch.grid], pianoData: [] })) },
        ],

        // ── Playlist — source de vérité unique ────────────────────────────
        clips: [],

        // ── Playlist UI (métadonnées uniquement, pas de grid) ─────────────
        pCols:          PLAYLIST_COLS,
        pRows:          PLAYLIST_ROWS,
        playlistTracks: buildPlaylistTracks(PLAYLIST_ROWS),

        // ── Sélection timeline ────────────────────────────────────────────
        isDragging:     false,   // l'utilisateur est en train de glisser
        isSelecting:    false,   // une boucle est définie et active pour le transport
        startSelection: null,
        selectionEnd:   null,
        selectedIds:    [],

        // ── Pattern sélectionné dans la palette ───────────────────────────
        selectedPatternId: null,
    };
}

// ── Store ──────────────────────────────────────────────────────────────────

export const useChannelStore = create((set, get) => ({
    ...buildInitialState(),
    projectRevision: 0,

    // ── Undo/redo bridge ──────────────────────────────────────────────────
    _commit: null,
    _setCommit: (fn) => set({ _commit: fn }),
    _applySnapshot: (snapshot) => {
        if (snapshot && Object.hasOwn(snapshot, 'fxTracks')) {
            set({ ...snapshot, fxTracks: readFXTracks(snapshot.fxTracks) });
        } else {
            set(snapshot);
        }
    },
    _mutate: (next) => {
        const { _commit } = get();
        _commit ? _commit('channel', next) : set(s => ({ ...s, ...next }));
    },

    // ── Sélecteurs dérivés ────────────────────────────────────────────────
    getCurrentPattern:    () => get().patterns.find(p => p.id === get().currentPatternID),
    getCurrentChannel:    () => get().getCurrentPattern()?.ch.find(c => c.id === get().currentChannelID),
    getCurrentChannelUrl: () => get().getCurrentChannel()?.sampleUrl,
    getCurrentChannelName:() => get().getCurrentChannel()?.name,
    getDuration:          () => get().getCurrentChannel()?.duration,

    getTrackGrid: (row) => {
        const { clips, pCols } = get();
        const grid = Array(pCols).fill(null);
        clips
            .filter(c => c.track === row)
            .forEach(c => {
                for (let i = 0; i < c.length; i++) {
                    if (c.start + i < pCols) grid[c.start + i] = c.patternId;
                }
            });
        return grid;
    },

    // ── Navigation (non-undoable) ─────────────────────────────────────────
    setCurrentPatternID:  (id) => set({ currentPatternID: id }),
    setCurrentChannelID:  (id) => set({ currentChannelID: id }),
    setSelectedPatternId: (id) => set({ selectedPatternId: id }),

    // ── FX Chain ──────────────────────────────────────────────────────────
    updateFXSlot: (channelId, slot) => {
        if (!isInsertSlot(slot)) return false;
        const { patterns } = get();
        if (!patterns.some(p => p.ch.some(ch => ch.id === channelId))) return false;
        const slots = getFXSlots(patterns);
        if (slots.get(channelId) === slot) return true;
        if ([...slots.values()].includes(slot)) return false;
        slots.set(channelId, slot);
        get()._mutate({
            patterns: patterns.map(pattern => ({
                ...pattern,
                ch: pattern.ch.map(channel => ({ ...channel, fxSlot: slots.get(channel.id) })),
            })),
        });
        return true;
    },

    updateFXTrack: (key, changes) => {
        const { fxTracks, patterns } = get();
        if (key !== MASTER && !patterns.some(p => p.ch.some(ch => channelKey(ch.id) === key))) return;
        const next = updateFXSettings(fxTracks, key, changes);
        if (next !== fxTracks) get()._mutate({ fxTracks: next });
    },

    // ── Séquenceur ────────────────────────────────────────────────────────
    toggleCell: (patternId, channelId, cellIndex) => {
        const { patterns } = get();
        get()._mutate({
            currentPatternID: patternId,
            patterns: patterns.map(p => p.id !== patternId ? p : {
                ...p,
                ch: p.ch.map(ch => ch.id !== channelId ? ch : {
                    ...ch,
                    grid: ch.grid.map((v, i) => i === cellIndex ? !v : v),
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
                    grid: ch.grid.map((v, i) => i === cellIndex ? false : v),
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
                    grid: ch.grid.map((n, i) => i >= 0 && i < 16 ? false : n),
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
                    grid: ch.grid.map((cell, i) => {
                        if (typeof n === 'number') {
                            return (i >= startIndex && i < startIndex + n) ? value : null;
                        }
                        if (typeof n === 'string') {
                            const step = parseInt(n.split('/')[1], 10);
                            return (!isNaN(step) && i >= startIndex && (i - startIndex) % step === 0) ? value : null;
                        }
                    }),
                }),
            }),
        });
    },

    handleAddPattern: () => {
    const { patterns, width, getCurrentPattern } = get();
    const newId = Math.max(0, ...patterns.map(pattern => pattern.id)) + 1;
    const source = getCurrentPattern()?.ch
        ?? patterns[0]?.ch
        ?? makeInitialChannels(width);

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
        const src   = patterns[0];
        const ch    = src.ch.map(c => ({ ...c, grid: [...c.grid], pianoData: [...c.pianoData] }));
        get()._mutate({ patterns: [...patterns, { id: newId, name: `P${newId}`, steps: src.steps, ch }] });
    },

    deletePattern: (patternId) => {
        const { patterns, currentPatternID } = get();
        const newPattern = patterns.filter(p => p.id !== patternId);
        if (newPattern.length === 0) return;
        const newId = currentPatternID === patternId
            ? newPattern[newPattern.length - 1].id
            : currentPatternID;
        get()._mutate({ patterns: newPattern, currentPatternID: newId });
    },

    placeClip: (track, colIdx, patternId) => {
        const { clips } = get();
        const id = patternId ?? get().selectedPatternId;
        if (!id) return;

        const alreadyExists = clips.some(c => c.start === colIdx && c.track === track);
        if (alreadyExists) return;

        get()._mutate({
            clips: [...clips, { id: Date.now(), patternId: id, start: colIdx, track, length: 1 }],
        });
    },

    resizeClip: (clipId, newLength) => {
        const { clips } = get();
        const clip = clips.find(c => c.id === clipId);
        if (!clip) return;
        get()._mutate({
            clips: clips.map(c => c.id !== clipId ? c : { ...c, length: newLength }),
        });
    },

    removeClip: (track, colIdx) => {
        const { clips } = get();
        get()._mutate({
            clips: clips.filter(c => !(c.start === colIdx && c.track === track)),
        });
    },

    clearPlaylist: () => {
        get()._mutate({ clips: [] });
    },

    handleCaptureClips: () => {
    const { clips, isSelecting, startSelection, selectionEnd } = get();
    const hasSelection = isSelecting && startSelection !== null && selectionEnd !== null;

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
        capturedClips: selection.map(({ patternId, track, start, length }) => ({
            patternId,
            trackOffset: track - originTrack,
            columnOffset: start - originColumn,
            length,
        })),
    });

    return true;
    },

    placeCapturedClips: (track, colIdx) => {
    const { capturedClips, clips, patterns, pRows, pCols } = get();
    if (!capturedClips.length || !Number.isInteger(track) || !Number.isInteger(colIdx)) {
        return false;
    }

    const placement = capturedClips.map(({ patternId, trackOffset, columnOffset, length }) => ({
        patternId,
        track: track + trackOffset,
        start: colIdx + columnOffset,
        length,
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

    // ── Dimensions ────────────────────────────────────────────────────────
    setPWidth: (newPWidth) => {
        const { pRows, playlistTracks } = get();
        get()._mutate({
            pCols: newPWidth,
            playlistTracks: buildPlaylistTracks(pRows, playlistTracks),
        });
    },

    setPHeight: (newPHeight) => {
        const { playlistTracks } = get();
        get()._mutate({
            pRows: newPHeight,
            playlistTracks: buildPlaylistTracks(newPHeight, playlistTracks),
        });
    },

    setWidth: (newWidth) => {
        const { patterns } = get();
        get()._mutate({
            width: newWidth,
            patterns: patterns.map(p => ({
                ...p,
                ch: p.ch.map(ch => {
                    const next = Array(newWidth).fill(false);
                    for (let i = 0; i < Math.min(ch.grid.length, newWidth); i++) next[i] = ch.grid[i];
                    return { ...ch, grid: next };
                }),
            })),
        });
    },

    setPCols: (value) => {
        const { pRows, playlistTracks } = get();
        get()._mutate({ pCols: value, playlistTracks: buildPlaylistTracks(pRows, playlistTracks) });
    },

    setPRows: (value) => {
        const { playlistTracks } = get();
        get()._mutate({ pRows: value, playlistTracks: buildPlaylistTracks(value, playlistTracks) });
    },

    // ── Channels ──────────────────────────────────────────────────────────
    handleAddChannel: () => {
        const { patterns, width } = get();
        const newId = Math.max(-1, ...patterns.flatMap(p => p.ch.map(ch => ch.id))) + 1;
        get()._mutate({
            patterns: patterns.map(p => ({
                ...p,
                ch: [...p.ch, { id: newId, name: `Channel ${newId}`, grid: createGrid(width), sampleUrl: null, pianoData: [] }],
            })),
        });
    },

    deleteChannel: (channelId) => {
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
            patterns: get().patterns.map(p => {
                const ch = [...p.ch];
                ch.splice(toIdx, 0, ch.splice(fromIdx, 1)[0]);
                return { ...p, ch };
            }),
        });
    },

    renameChannel: (channelId, newName) => {
        if (newName.length > 8) return;
        get()._mutate({
            patterns: get().patterns.map(p => ({
                ...p,
                ch: p.ch.map(ch => ch.id === channelId ? { ...ch, name: newName } : ch),
            })),
        });
    },

    loadSample: (e, _patternID, channelId) => {
        const file = e.target.files[0];
        if (!file) return;
        const url = URL.createObjectURL(file);
        get()._mutate({
            patterns: get().patterns.map(p => ({
                ...p,
                ch: p.ch.map(ch => {
                    if (ch.id !== channelId) return ch;
                    if (ch.sampleUrl?.startsWith('blob:')) URL.revokeObjectURL(ch.sampleUrl);
                    return { ...ch, sampleUrl: url };
                }),
            })),
        });
    },

    resetSamples: () => {
        get()._mutate({
            patterns: get().patterns.map(p => ({
                ...p,
                ch: p.ch.map(ch => {
                    const def = DEFAULT_CHANNELS.find(d => d.id === ch.id);
                    return { ...ch, sampleUrl: def?.sampleMap?.C5 ?? null, pianoData: [] };
                }),
            })),
        });
    },

    // ── Playlist UI ───────────────────────────────────────────────────────
    renameTrack: (trackId, newName) => {
        get()._mutate({
            playlistTracks: get().playlistTracks.map(t => t.id !== trackId ? t : { ...t, name: newName }),
        });
    },

    // ── Sélection timeline ────────────────────────────────────────────────
    setSelection: (start, end) => {
        const s = Math.min(start, end);
        const e = Math.max(start, end);
        set({
            isDragging:     true,
            isSelecting:    true,  // boucle active dès la sélection
            startSelection: s,
            selectionEnd:   e,
            selectedIds:    Array.from({ length: e - s + 1 }, (_, i) => s + i),
        });
    },
    stopSelection: () => set({ isDragging: false }),

    clearSelection: () => set({
        isDragging:     false,
        isSelecting:    false,
        startSelection: null,
        selectionEnd:   null,
        selectedIds:    [],
    }),

    // ── Import / Export ────────────────────────────────────────────────────
    getState: () => {
        const { width, currentPatternID, patterns, clips, pCols, pRows, playlistTracks, selectedPatternId, fxTracks } = get();
        return {
            width, currentPatternID, selectedPatternId,
            fxTracks: Object.fromEntries(Object.entries(fxTracks).map(([key, track]) => [key, readTrackSettings(track)])),
            pCols, pRows,
            patterns: patterns.map(p => ({
                id: p.id, name: p.name,
                channels: p.ch.map(ch => ({
                    id: ch.id, name: ch.name, fxSlot: ch.fxSlot, grid: [...ch.grid],
                    sampleUrl: ch.sampleUrl, pianoData: ch.pianoData,
                    duration: ch.duration, muted: ch.muted,
                })),
            })),
            clips: [...clips],
            // On n'exporte plus playlistTracks.grid (dérivé à la volée)
            playlistTracks: playlistTracks.map(t => ({ id: t.id, name: t.name })),
        };
    },

    setState: (data) => {
        if (!data) return;
        const pCols = data.pCols ?? PLAYLIST_COLS;
        const pRows = data.pRows ?? PLAYLIST_ROWS;
        const importedTracks = data.fxTracks ?? {};
        const keys = new Set([MASTER]);
        for (const pattern of data.patterns ?? []) {
            for (const channel of pattern.channels ?? []) keys.add(channelKey(channel.id));
        }
        const fxTracks = Object.fromEntries(
            [...keys].filter(key => Object.hasOwn(importedTracks, key))
                .map(key => [key, readTrackSettings(importedTracks[key])]),
        );
        set({
            fxTracks,
            width:             data.width ?? PATTERN_WIDTH,
            currentPatternID:  data.currentPatternID ?? 1,
            selectedPatternId: data.selectedPatternId ?? null,
            patterns: (data.patterns ?? []).map(p => ({
                id: p.id, name: p.name,
                steps: p.channels?.[0]?.grid?.length ?? PATTERN_WIDTH,
                ch: p.channels.map(ch => ({
                    id: ch.id, name: ch.name, fxSlot: ch.fxSlot,
                    grid: [...ch.grid],
                    sampleUrl: ch.sampleUrl ?? null,
                    pianoData: ch.pianoData ?? [],
                    duration: ch.duration,
                    muted: ch.muted ?? false,
                })),
            })),
            clips: data.clips ?? [],
            pCols,
            pRows,
            playlistTracks: buildPlaylistTracks(pRows, data.playlistTracks ?? []),
        });
    },

    reset: () => set(state => ({
        ...buildInitialState(),
        projectRevision: state.projectRevision + 1,
    })),

}));

useChannelStore.subscribe((state, previous) => {
    if (state.fxTracks !== previous.fxTracks) syncFXSettings(state.fxTracks);
});
