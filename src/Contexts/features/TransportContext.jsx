import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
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

function getPlaylistStepsPerColumn() {
  return useChannelStore.getState().playlistStepsPerColumn ?? 16;
}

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
    (current, action) => action.type === RESET_TRANSPORT
      ? makeTransportState(action.payload)
      : transportReducer(current, action),
    defaultBpm,
    makeTransportState
  );

  const { patterns, currentPatternID, width } = useChannels();
  const clips = useChannelStore(store => store.clips);
  const isSelecting = useChannelStore(store => store.isSelecting);
  const startSelection = useChannelStore(store => store.startSelection);
  const selectionEnd = useChannelStore(store => store.selectionEnd);

  const loopRef = useRef(null);
  const metronomeSynthRef = useRef(null);
  const samplersRef = useRef(new Map());
  const stepIndexRef = useRef(0);

  const modeRef = useRef(state.mode);
  const widthRef = useRef(width);
  const patternsRef = useRef(patterns);
  const currentPatternIDRef = useRef(currentPatternID);
  const clipsRef = useRef(clips);
  const isSelectingRef = useRef(isSelecting);
  const startSelRef = useRef(startSelection);
  const endSelRef = useRef(selectionEnd);

  useEffect(() => {
    modeRef.current = state.mode;
  }, [state.mode]);

  useEffect(() => {
    widthRef.current = width;
    patternsRef.current = patterns;
    currentPatternIDRef.current = currentPatternID;
  }, [width, patterns, currentPatternID]);

  useEffect(() => {
    clipsRef.current = clips;
    isSelectingRef.current = isSelecting;
    startSelRef.current = startSelection;
    endSelRef.current = selectionEnd;
  }, [clips, isSelecting, startSelection, selectionEnd]);

  // Les samplers d'un même canal et d'une même URL sont partagés entre les patterns.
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
          entry = {
            sampler,
            disconnectFX: connectFXSource(sampler, id),
          };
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
        .get(channel.id)?.get(channel.sampleUrl)?.sampler;

      if (!sampler?.loaded) continue;

      if (channel.pianoData?.length) {
        for (const note of channel.pianoData) {
          if (note.start !== localStep) continue;

          const pitch = rowToNoteName(note.row);
          const duration = Tone.Time(channel.duration).toSeconds() * note.length;
          sampler.triggerAttackRelease(pitch, duration, time);
        }
      }

      if (channel.grid?.[localStep] && !channel.muted) {
        sampler.triggerAttackRelease("C5", channel.duration, time);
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
        const step = stepIndexRef.current;
        const width = widthRef.current;
        const automations = mode === "song"
          ? useChannelStore.getState().automations ?? []
          : [];

        applyAutomations(automations, step, time, Tone.Time("16n").toSeconds());

        let nextStep = step + 1;

        if (mode === "pattern") {
          const pattern = patternsRef.current.find(
            item => item.id === currentPatternIDRef.current
          );

          if (pattern) {
            playChannels(pattern.ch, step % width, time);
          }

          nextStep %= width;
        }

        if (mode === "song") {
          const playlistStepsPerColumn = getPlaylistStepsPerColumn();

          for (const clip of clipsRef.current) {
            const clipStart = clip.start * playlistStepsPerColumn;
            const clipEnd = clipStart + clip.length * playlistStepsPerColumn;

            if (step < clipStart || step >= clipEnd) continue;

            const pattern = patternsRef.current.find(item => item.id === clip.patternId);
            if (!pattern) continue;

            const patternLength = pattern.steps > 0 ? pattern.steps : width;
            const localStep = (step - clipStart) % patternLength;
            playChannels(pattern.ch, localStep, time);
          }

          const selectionStart = startSelRef.current;
          const selectionEnd = endSelRef.current;

          if (isSelectingRef.current && selectionStart !== null && selectionEnd !== null) {
            const loopStart = selectionStart * playlistStepsPerColumn;
            const loopEnd = (selectionEnd + 1) * playlistStepsPerColumn;

            if (nextStep >= loopEnd) nextStep = loopStart;
          }
        }

        stepIndexRef.current = nextStep;

        Tone.Draw.schedule(() => {
          if (cancelled) return;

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

  const setCurrentStep = useCallback(step => {
    stepIndexRef.current = step;
    dispatch({ type: TRANSPORT_ACTIONS.SET_CURRENT_STEP, payload: step });
  }, []);

  const stop = useCallback(() => {
    const step = modeRef.current === "song" && isSelecting && startSelection !== null
      ? startSelection * getPlaylistStepsPerColumn()
      : 0;

    dispatch({ type: TRANSPORT_ACTIONS.STOP });
    setCurrentStep(step);
  }, [isSelecting, startSelection, setCurrentStep]);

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
    modeRef.current = mode;
    dispatch({ type: TRANSPORT_ACTIONS.SET_MODE, payload: mode });
  }, []);

  const playFromColumn = useCallback(columnIndex => {
    const { pCols } = useChannelStore.getState();

    if (!Number.isInteger(columnIndex) || columnIndex < 0 || columnIndex >= pCols) {
      return;
    }

    setMode("song");
    setCurrentStep(columnIndex * getPlaylistStepsPerColumn());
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

  return (
    <TransportContext.Provider value={value}>
      {children}
    </TransportContext.Provider>
  );
}

export function useTransport() {
  const context = useContext(TransportContext);

  if (!context) {
    throw new Error("useTransport must be used within a TransportProvider");
  }

  return context;
}

export { TRANSPORT_ACTIONS };