import { createContext, useContext, useRef, useReducer, useEffect, useCallback } from "react";
import * as Tone from "tone";
import { useChannels } from "./ChannelProvider";
import { TRANSPORT_ACTIONS, initialState, transportReducer } from "../../reducers/transportReducer";
import { rowToNoteName } from "../../features/PianoRoll/utils/noteUtils";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";
import { connectFXSource } from "../../features/FXChain/fxAudio";
import { useSettings } from "../system/SettingsContexts";

const TransportContext = createContext();
const RESET_TRANSPORT = Symbol("reset transport");

function disposeSampler({ sampler, disconnectFX }) {
  disconnectFX();
  sampler.dispose();
}


function makeTransportState(defaultBpm) {
  const bpm = typeof defaultBpm === "string" ? Number(defaultBpm) : defaultBpm;
  if (!Number.isFinite(bpm) || bpm <= 0) return { ...initialState };

  return transportReducer(initialState, {
    type: TRANSPORT_ACTIONS.SET_BPM,
    payload: bpm,
  });
}

export function TransportProvider({ children }) {
  const { settings } = useSettings();
  const defaultBpm = settings?.bpm;

  const [state, dispatch] = useReducer(
    (current, action) => action.type === RESET_TRANSPORT
      ? makeTransportState(action.payload)
      : transportReducer(current, action),
    defaultBpm,
    makeTransportState,
  );

  // ── Store unifié ──────────────────────────────────────────────────────────
  const { patterns, currentPatternID, width } = useChannels();
  const clips          = useChannelStore(s => s.clips);
  const pCols          = useChannelStore(s => s.pCols);
  const isSelecting    = useChannelStore(s => s.isSelecting);
  const setSelection   = useChannelStore(s => s.setSelection);
  const startSelection = useChannelStore(s => s.startSelection);
  const selectionEnd   = useChannelStore(s => s.selectionEnd);
  const bpm            = useChannelStore(s => s.bpm);

  // ── Refs audio ────────────────────────────────────────────────────────────
  const loopRef           = useRef(null);
  const metronomeSynthRef = useRef(null);
  const samplersRef       = useRef(new Map());
  const stepIndexRef      = useRef(0);
  const bpmRef            = useRef(bpm);

  // ── Refs réactives (lues dans Tone.Loop sans recréer la loop) ─────────────
  const metronomeEnabledRef = useRef(state.metronomeEnabled);
  const signatureRef = useRef(state.timeSignature);
  const modeRef             = useRef(state.mode);
  const widthRef            = useRef(width);
  const patternsRef         = useRef(patterns);
  const currentPatternIDRef = useRef(currentPatternID);
  const clipsRef            = useRef(clips);
  const pColsRef            = useRef(pCols);
  const isSelectingRef      = useRef(isSelecting);
  const setSelectionRef     = useRef(setSelection);
  const startSelRef         = useRef(startSelection);
  const endSelRef           = useRef(selectionEnd);

  useEffect(() => { metronomeEnabledRef.current = state.metronomeEnabled; }, [state.metronomeEnabled]);
  useEffect(() => { signatureRef.current = state.timeSignature; }, [state.timeSignature]);
  useEffect(() => { modeRef.current             = state.mode;             }, [state.mode]);
  useEffect(() => { widthRef.current            = width;                  }, [width]);
  useEffect(() => { patternsRef.current         = patterns;               }, [patterns]);
  useEffect(() => { currentPatternIDRef.current = currentPatternID;       }, [currentPatternID]);
  useEffect(() => { clipsRef.current            = clips;                  }, [clips]);
  useEffect(() => { pColsRef.current            = pCols;                  }, [pCols]);
  useEffect(() => { isSelectingRef.current      = isSelecting;            }, [isSelecting]);
  useEffect(() => { setSelectionRef.current     = setSelection;           }, [setSelection]);
  // FIX : dépendances correctes (la valeur, pas ref.current)
  useEffect(() => { startSelRef.current         = startSelection;         }, [startSelection]);
  useEffect(() => { endSelRef.current           = selectionEnd;           }, [selectionEnd]);
  useEffect(() => {bpmRef.current               = bpm                     }, [bpm]);

  // ── Samplers par canal et URL, partagés entre les patterns ─────────────────
  useEffect(() => {
    const previous = samplersRef.current;
    const next = new Map();

    for (const { ch } of patterns) {
      for (const { id, sampleUrl } of ch) {
        if (!sampleUrl) continue;

        let byUrl = next.get(id);
        if (!byUrl) {
          byUrl = new Map();
          next.set(id, byUrl);
        }
        if (byUrl.has(sampleUrl)) continue;

        let entry = previous.get(id)?.get(sampleUrl);
        if (!entry) {
          const sampler = new Tone.Sampler({ urls: { C5: sampleUrl } });
          entry = { sampler, disconnectFX: connectFXSource(sampler, id) };
        }
        byUrl.set(sampleUrl, entry);
      }
    }

    samplersRef.current = next;
    for (const [id, byUrl] of previous) {
      for (const [url, entry] of byUrl) {
        if (!next.get(id)?.has(url)) disposeSampler(entry);
      }
    }
  }, [patterns]);

  useEffect(() => () => {
    for (const byUrl of samplersRef.current.values()) {
      for (const entry of byUrl.values()) disposeSampler(entry);
    }
    samplersRef.current.clear();
  }, []);

  // ── Métronome ─────────────────────────────────────────────────────────────
  useEffect(() => {
    metronomeSynthRef.current = new Tone.Synth({
      oscillator: { type: "square" },
      envelope:   { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 },
      volume: -8,
    }).toDestination();

    return () => {
      metronomeSynthRef.current?.dispose();
      metronomeSynthRef.current = null;
    };
  }, []);

  // ── Helpers lecture ───────────────────────────────────────────────────────
  function playChannels(ch_list, localStep, time) {
    ch_list.forEach(ch => {
      const sampler = samplersRef.current.get(ch.id)?.get(ch.sampleUrl)?.sampler;
      if (!sampler?.loaded) return;

      if (ch.pianoData?.length) {
        ch.pianoData
          .filter(n => n.start === localStep)
          .forEach(n => {
            const note = rowToNoteName(n.row);
            const dur  = Tone.Time(ch.duration).toSeconds() * n.length;
            sampler.triggerAttackRelease(note, dur, time);
          });
      }

      if (ch.grid?.[localStep] && !ch.muted) {
        sampler.triggerAttackRelease("C5", ch.duration, time);
      }
    });
  }

  // ── Transport loop ────────────────────────────────────────────────────────
  useEffect(() => {
    const cleanup = () => {
      loopRef.current?.stop();
      loopRef.current?.dispose();
      loopRef.current = null;
      Tone.Transport.stop();
      Tone.Transport.cancel();
      Tone.Transport.position = 0;
      stepIndexRef.current = 0;
      dispatch({ type: TRANSPORT_ACTIONS.SET_CURRENT_STEP, payload: 0 });
    };

    if (!state.isPlaying) { cleanup(); return; }

    let cancelled = false;
    let clockStep = 0;
    const start = async () => {
      await Tone.start();
      if (cancelled) return;

      loopRef.current = new Tone.Loop((time) => {
        const mode      = modeRef.current;
        const w         = widthRef.current;
        const curPatId  = currentPatternIDRef.current;
        const clips     = clipsRef.current;
        const selecting = isSelectingRef.current;

        const step = stepIndexRef.current;

        // Keep the beat independent of pattern lengths and selection wraps.
        const { numerator, denominator } = signatureRef.current;
        const beatSteps = [1, 2, 4, 8, 16].includes(denominator) ? 16 / denominator : 4;
        if (metronomeEnabledRef.current && clockStep % beatSteps === 0) {
          const downbeat = clockStep % (beatSteps * (numerator || 4)) === 0;
          metronomeSynthRef.current?.triggerAttackRelease(
            downbeat ? "C6" : "G5", 0.035, time, downbeat ? 0.85 : 0.6
          );
        }
        clockStep += 1;

        // ── Pattern mode ────────────────────────────────────────────────
        if (mode === "pattern") {
          const localStep = step % w;
          const pat       = patternsRef.current.find(p => p.id === curPatId);

          if (pat) playChannels(pat.ch, localStep, time);

          const nextStep = (step + 1) % w;
          stepIndexRef.current = nextStep;

          Tone.Draw.schedule(() => {
            dispatch({ type: TRANSPORT_ACTIONS.SET_CURRENT_STEP, payload: nextStep });
          }, time);

          return;
        }

        // ── Song mode ───────────────────────────────────────────────────
        if (mode === "song") {
          const patternLength = w;

          clips.forEach(clip => {
            const { patternId, start, length } = clip;
            const clipStart = start * patternLength;
            const clipEnd   = clipStart + length * patternLength;

            if (step < clipStart || step >= clipEnd) return;

            const pat = patternsRef.current.find(p => p.id === patternId);
            if (!pat) return;

            const localStep = (step - clipStart) % patternLength;
            playChannels(pat.ch, localStep, time);
          });

          const nextRaw = step + 1;
          let nextStep;

          const selStart = startSelRef.current;
          const selEnd   = endSelRef.current;

          if (selecting && selStart !== null && selEnd !== null) {
            const loopStart = selStart * patternLength;
            const loopEnd   = (selEnd + 1) * patternLength;
            nextStep = nextRaw >= loopEnd ? loopStart : nextRaw;
          } else {
            nextStep = nextRaw;
          }

          stepIndexRef.current = nextStep;

          Tone.Draw.schedule(() => {
            dispatch({ type: TRANSPORT_ACTIONS.SET_CURRENT_STEP, payload: nextStep });
          }, time);
        }

      }, "16n");

      loopRef.current.start(0);
      Tone.Transport.start();
    };

    start();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [state.isPlaying]);

  // ── BPM ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    Tone.getTransport().bpm.value = state.bpm;
  }, [state.bpm]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const play  = useCallback(() => dispatch({ type: TRANSPORT_ACTIONS.PLAY }),  []);
  const pause = useCallback(() => dispatch({ type: TRANSPORT_ACTIONS.PAUSE }), []);

  const stop = useCallback(() => {
    // FIX : on repart du début de la sélection si active
    stepIndexRef.current =
      isSelecting && startSelection !== null
        ? startSelection * widthRef.current
        : 0;
    dispatch({ type: TRANSPORT_ACTIONS.STOP });
  }, [isSelecting, startSelection]);

  const toggleMetronome  = useCallback(() => dispatch({ type: TRANSPORT_ACTIONS.TOGGLE_METRONOME }), []);
  const toggleLoop       = useCallback(() => dispatch({ type: TRANSPORT_ACTIONS.TOGGLE_LOOP }),       []);
  //const setBpm           = useCallback((bpm)  => dispatch({ type: TRANSPORT_ACTIONS.SET_BPM,           payload: bpm  }), []);
  const setBpm = useCallback(value => {
    const bpm = typeof value === "string" ? Number(value) : value;

    if (Number.isFinite(bpm) && bpm > 0) {
      dispatch({ type: TRANSPORT_ACTIONS.SET_BPM, payload: bpm });
    }
  }, []);
  const setMode          = useCallback((mode) => dispatch({ type: TRANSPORT_ACTIONS.SET_MODE,          payload: mode }), []);
  const setCurrentStep   = useCallback((step) => {
    stepIndexRef.current = step;
    dispatch({ type: TRANSPORT_ACTIONS.SET_CURRENT_STEP, payload: step });
  }, []);
  const playFromColumn = useCallback((columnIndex) => {
  if (
    !Number.isInteger(columnIndex) ||
    columnIndex < 0 ||
    columnIndex >= pColsRef.current
  ) {
    return;
  }

  modeRef.current = "song";
  setMode("song");
  setCurrentStep(columnIndex * widthRef.current);
  play();
  }, [setMode, setCurrentStep, play]);
  const setTimeSignature = useCallback((numerator, denominator) =>
    dispatch({ type: TRANSPORT_ACTIONS.SET_TIME_SIGNATURE, payload: { numerator, denominator } }),
  []);

  // ── State IO ──────────────────────────────────────────────────────────────
  const getState = useCallback(() => ({
    bpm:              state.bpm,
    timeSignature:    state.timeSignature,
    loopEnabled:      state.loopEnabled,
    metronomeEnabled: state.metronomeEnabled,
  }), [state.bpm, state.timeSignature, state.loopEnabled, state.metronomeEnabled]);

  const setState = useCallback((data) => {
    if (!data) return;
    stop();
    if (typeof data.bpm === "number")
      dispatch({ type: TRANSPORT_ACTIONS.SET_BPM, payload: data.bpm });
    if (data.timeSignature)
      dispatch({ type: TRANSPORT_ACTIONS.SET_TIME_SIGNATURE, payload: data.timeSignature });
    if (typeof data.loopEnabled === "boolean" && data.loopEnabled !== state.loopEnabled)
      dispatch({ type: TRANSPORT_ACTIONS.TOGGLE_LOOP });
    if (typeof data.metronomeEnabled === "boolean" && data.metronomeEnabled !== state.metronomeEnabled)
      dispatch({ type: TRANSPORT_ACTIONS.TOGGLE_METRONOME });
  }, [stop, state.loopEnabled, state.metronomeEnabled]);

  const reset = useCallback(() => {
    stepIndexRef.current = 0;
    for (const byUrl of samplersRef.current.values()) {
      for (const { sampler } of byUrl.values()) sampler.releaseAll();
    }
    metronomeSynthRef.current?.triggerRelease();
    dispatch({ type: RESET_TRANSPORT, payload: defaultBpm })
  }, [defaultBpm]);

  // ── Context value ─────────────────────────────────────────────────────────
  const value = {
    ...state,
    play, pause, stop,
    setMode, toggleMetronome, toggleLoop,
    setBpm, setCurrentStep, setTimeSignature,
    getState, setState, reset, playFromColumn
  };

  return <TransportContext.Provider value={value}>{children}</TransportContext.Provider>;
}

export function useTransport() {
  const context = useContext(TransportContext);
  if (!context) throw new Error("useTransport must be used within a TransportProvider");
  return context;
}

export { TRANSPORT_ACTIONS };
