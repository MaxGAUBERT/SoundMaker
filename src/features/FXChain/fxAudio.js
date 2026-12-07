import { Gain, Volume } from "tone";
import { applyEffectParams, channelKey, createEffect, DEFAULT_SETTINGS, MASTER, readFXTracks } from "./fxSettings";

let settings = {};
const buses = new Map();

export function syncFXSettings(nextSettings) {
  const normalized = readFXTracks(nextSettings);
  for (const [key, bus] of buses) {
    const previous = settings[key] ?? DEFAULT_SETTINGS;
    const next = normalized[key] ?? DEFAULT_SETTINGS;
    if (next.effect !== previous.effect) setEffect(bus, next);
    else if (bus.effect) applyEffectParams(bus.effect, next.effect, previous.params, next.params);
    if (next.volume !== previous.volume) bus.output.volume.rampTo(next.volume, 0.03);
  }
  settings = normalized;
}

function setEffect(bus, { effect: name, params }) {
  const effect = createEffect(name, params);
  bus.input.disconnect();
  bus.effect?.dispose();
  bus.effect = effect;
  if (effect) bus.input.chain(effect, bus.output);
  else bus.input.connect(bus.output);
}

function getBus(key) {
  const existing = buses.get(key);
  if (existing) return existing;

  const preset = settings[key] ?? DEFAULT_SETTINGS;
  const bus = { input: new Gain(), output: new Volume(preset.volume), effect: null, sources: 0 };
  setEffect(bus, preset);
  if (key === MASTER) bus.output.toDestination();
  else bus.output.connect(getBus(MASTER).input);
  buses.set(key, bus);
  return bus;
}

// Pass a newly created Tone source before connecting it to any other output.
// Call the returned cleanup before disposing or replacing that source.
export function connectFXSource(source, channelId) {
  const key = channelKey(channelId);
  const bus = getBus(key);
  source.connect(bus.input);
  bus.sources += 1;

  let connected = true;
  return () => {
    if (!connected) return;
    connected = false;
    source.disconnect(bus.input);
    bus.sources -= 1;
    if (bus.sources === 0) {
      bus.input.dispose();
      bus.effect?.dispose();
      bus.output.dispose();
      buses.delete(key);
    }
  };
}
