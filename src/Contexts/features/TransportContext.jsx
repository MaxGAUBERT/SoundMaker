import {
  createContext,
  useContext,
  useRef,
  useReducer,
  useEffect,
  useCallback,
} from "react";
import * as Tone from "tone";
import { useChannels } from "./ChannelProvider";
import { useSettings } from "../system/SettingsContexts";
import {
  TRANSPORT_ACTIONS,
  initialState,
  transportReducer,
} from "../../reducers/transportReducer";
import { rowToNoteName } from "../../features/PianoRoll/utils/noteUtils";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";
import {
  applyAutomations,
  connectFXSource,
  stopAutomations,
} from "../../features/FXChain/fxAudio";

const TransportContext = createContext();
const RESET_TRANSPORT = Symbol("reset transport");

function makeTransportState(defaultBpm) {
  const bpm = typeof defaultBpm === "string" ? Number(defaultBpm) : defaultBpm;
  if (!Number.isFinite(bpm) || bpm <= 0) return { ...initialState };

  return transportReducer(initialState, {
    type: TRANSPORT_ACTIONS.SET_BPM,
    payload: bpm,
  });
}

function disposeSampler({ sampler, disconnectFX }) {
  disconnectFX();
  sampler.dispose();
}

export function TransportProvider({ children }) {
  const { settings } = useSettings();
  const defaultBpm = settings?.bpm;

  const [state, dispatch] = useReducer(
    (current, action) =>
      action.type === RESET_TRANSPORT
        ? makeTransportState(action.payload)
        : transportReducer(current, action),
    defaultBpm,
    makeTransportState,
  );

  const { patterns, currentPatternID, width } = useChannels();
  const clips = useChannelStore(s => s.clips);
  const pCols = useChannelStore(s => s.pCols);
  const isSelecting = useChannelStore(s => s.isSelecting);
  const startSelection = useChannelStore(s => s.startSelection);
  const selectionEnd = useChannelStore(s => s.selectionEnd);

  const loopRef = useRef(null);
  const metronomeSynthRef = useRef(null);
  const samplersRef = useRef(new Map());
  const stepIndexRef = useRef(0);

  const modeRef = useRef(state.mode);
  const widthRef = useRef(width);
  const patternsRef = useRef(patterns);
  const currentPatternIDRef = useRef(currentPatternID);
  const clipsRef = useRef(clips);
  const pColsRef = useRef(pCols);
  const isSelectingRef = useRef(isSelecting);
  const startSelRef = useRef(startSelection);
  const endSelRef = useRef(selectionEnd);

  useEffect(() => { modeRef.current = state.mode; }, [state.mode]);
  useEffect(() => { widthRef.current = width; }, [width]);
  useEffect(() => { patternsRef.current = patterns; }, [patterns]);
  useEffect(() => { currentPatternIDRef.current = currentPatternID; }, [currentPatternID]);
  useEffect(() => { clipsRef.current = clips; }, [clips]);
  useEffect(() => { pColsRef.current = pCols; }, [pCols]);
  useEffect(() => { isSelectingRef.current = isSelecting; }, [isSelecting]);
  useEffect(() => { startSelRef.current = startSelection; }, [startSelection]);
  useEffect(() => { endSelRef.current = selectionEnd; }, [selectionEnd]);

  // Un sampler par canal et URL, partagé entre les patterns.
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

  useEffect(() => {
    metronomeSynthRef.current = new Tone.Synth({
      oscillator: { type: "square" },
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 },
      volume: -8,
    }).toDestination();

    return () => {
      metronomeSynthRef.current?.dispose();
      metronomeSynthRef.current = null;
    };
  }, []);

  function playChannels(channels, localStep, time) {
    for (const channel of channels) {
      const sampler = samplersRef.current
        .get(channel.id)
        ?.get(channel.sampleUrl)
        ?.sampler;

      if (!sampler?.loaded) continue;

      for (const note of channel.pianoData ?? []) {
        if (note.start !== localStep) continue;

        const duration = Tone.Time(channel.duration).toSeconds() * note.length;
        if (channel.muted) return;
        sampler.triggerAttackRelease(rowToNoteName(note.row), duration, time);
      }

      if (channel.grid?.[localStep] && !channel.muted) {
        sampler.triggerAttackRelease("C5", channel.duration, time);
      } else if (channel.muted) {
        return;
      }
    }
  }

  useEffect(() => {
    const transport = Tone.getTransport();

    const cleanup = () => {
      loopRef.current?.stop();
      loopRef.current?.dispose();
      loopRef.current = null;

      stopAutomations();
      transport.stop();
      transport.cancel();
      transport.position = 0;

      stepIndexRef.current = 0;
      dispatch({ type: TRANSPORT_ACTIONS.SET_CURRENT_STEP, payload: 0 });
    };

    if (!state.isPlaying) {
      cleanup();
      return;
    }

    let cancelled = false;

    const start = async () => {
      await Tone.start();
      if (cancelled) return;

      loopRef.current = new Tone.Loop(time => {
        const mode = modeRef.current;
        const patternLength = widthRef.current;
        const step = stepIndexRef.current;
        const currentPatterns = patternsRef.current;

        const automations = mode === "song"
          ? (useChannelStore.getState().automations ?? [])
          : [];

        applyAutomations(automations, step, time, Tone.Time("16n").toSeconds());

        let nextStep;

        if (mode === "pattern") {
          const localStep = step % patternLength;
          const pattern = currentPatterns.find(p => p.id === currentPatternIDRef.current);

          if (pattern) playChannels(pattern.ch, localStep, time);

          nextStep = (step + 1) % patternLength;
        } else if (mode === "song") {
          for (const clip of clipsRef.current) {
            const clipStart = clip.start * playlistStepsPerColumn;
            const clipEnd = clipStart + clip.length * playlistStepsPerColumn;
            if (step >= clipStart && step < clipEnd) {
              const patternSteps = pat.steps ?? widthRef.current;
              const localStep = (step - clipStart) % patternSteps;
              playChannels(pat.ch, localStep, time);
            }

            const pattern = currentPatterns.find(p => p.id === clip.patternId);
            if (!pattern) continue;

            const localStep = (step - clipStart) % patternLength;

            playChannels(pattern.ch, localStep, time);
          }

          nextStep = step + 1;

          const selectionStart = startSelRef.current;
          const selectionEnd = endSelRef.current;

          if (isSelectingRef.current && selectionStart !== null && selectionEnd !== null) {
            const loopEnd = (selectionEnd + 1) * patternLength;

            if (nextStep >= loopEnd) {
              nextStep = selectionStart * patternLength;
            }
          }
        } else {
          return;
        }

        stepIndexRef.current = nextStep;

        Tone.getDraw().schedule(() => {
          dispatch({
            type: TRANSPORT_ACTIONS.SET_CURRENT_STEP,
            payload: nextStep,
          });
        }, time);
      }, "16n");

      loopRef.current.start(0);
      transport.start();
    };

    start();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [state.isPlaying]);

  useEffect(() => {
    Tone.getTransport().bpm.value = state.bpm;
  }, [state.bpm]);

  const play = useCallback(() => {
    dispatch({ type: TRANSPORT_ACTIONS.PLAY });
  }, []);

  const pause = useCallback(() => {
    dispatch({ type: TRANSPORT_ACTIONS.PAUSE });
  }, []);

  const stop = useCallback(() => {
    stepIndexRef.current = isSelecting && startSelection !== null
      ? startSelection * widthRef.current
      : 0;

    dispatch({ type: TRANSPORT_ACTIONS.STOP });
  }, [isSelecting, startSelection]);

  const toggleMetronome = useCallback(() => {
    dispatch({ type: TRANSPORT_ACTIONS.TOGGLE_METRONOME });
  }, []);

  const toggleLoop = useCallback(() => {
    dispatch({ type: TRANSPORT_ACTIONS.TOGGLE_LOOP });
  }, []);

  const setBpm = useCallback(value => {
    const bpm = typeof value === "string" ? Number(value) : value;
    if (Number.isFinite(bpm) && bpm > 0) {
      dispatch({ type: TRANSPORT_ACTIONS.SET_BPM, payload: bpm });
    }
  }, []);

  const setMode = useCallback(mode => {
    dispatch({ type: TRANSPORT_ACTIONS.SET_MODE, payload: mode });
  }, []);

  const setCurrentStep = useCallback(step => {
    stepIndexRef.current = step;
    dispatch({ type: TRANSPORT_ACTIONS.SET_CURRENT_STEP, payload: step });
  }, []);

  const playFromColumn = useCallback(columnIndex => {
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

  const setTimeSignature = useCallback((numerator, denominator) => {
    dispatch({
      type: TRANSPORT_ACTIONS.SET_TIME_SIGNATURE,
      payload: { numerator, denominator },
    });
  }, []);

  const getState = useCallback(() => ({
    bpm: state.bpm,
    timeSignature: state.timeSignature,
    loopEnabled: state.loopEnabled,
    metronomeEnabled: state.metronomeEnabled,
  }), [state.bpm, state.timeSignature, state.loopEnabled, state.metronomeEnabled]);

  const setState = useCallback(data => {
    if (!data) return;

    stop();
    setBpm(data.bpm);

    if (data.timeSignature) {
      dispatch({
        type: TRANSPORT_ACTIONS.SET_TIME_SIGNATURE,
        payload: data.timeSignature,
      });
    }

    if (typeof data.loopEnabled === "boolean" && data.loopEnabled !== state.loopEnabled) {
      dispatch({ type: TRANSPORT_ACTIONS.TOGGLE_LOOP });
    }

    if (
      typeof data.metronomeEnabled === "boolean" &&
      data.metronomeEnabled !== state.metronomeEnabled
    ) {
      dispatch({ type: TRANSPORT_ACTIONS.TOGGLE_METRONOME });
    }
  }, [stop, setBpm, state.loopEnabled, state.metronomeEnabled]);

  const reset = useCallback(() => {
    stepIndexRef.current = 0;

    for (const byUrl of samplersRef.current.values()) {
      for (const { sampler } of byUrl.values()) sampler.releaseAll();
    }

    metronomeSynthRef.current?.triggerRelease();
    dispatch({ type: RESET_TRANSPORT, payload: defaultBpm });
  }, [defaultBpm]);

  const value = {
    ...state,
    play,
    pause,
    stop,
    playFromColumn,
    setMode,
    toggleMetronome,
    toggleLoop,
    setBpm,
    setCurrentStep,
    setTimeSignature,
    getState,
    setState,
    reset,
  };

  return <TransportContext.Provider value={value}>{children}</TransportContext.Provider>;
}

export function useTransport() {
  const context = useContext(TransportContext);
  if (!context) throw new Error("useTransport must be used within a TransportProvider");
  return context;
}

export { TRANSPORT_ACTIONS };