import { Gain, immediate, Volume } from "tone";
import {
  applyEffectParams,
  channelKey,
  createEffect,
  DEFAULT_SETTINGS,
  getAutomationDefinition,
  MASTER,
  readAutomationValue,
  readFXTracks,
} from "./fxSettings";

let settings = {};
const buses = new Map();

let activeAutomations = new Map();
const pendingSteps = new Map();

function resolveAutomationTarget(target) {
  const { trackKey, effectName, param } = target;
  const bus = buses.get(trackKey);
  const preset = settings[trackKey] ?? DEFAULT_SETTINGS;
  const definition = getAutomationDefinition(target);

  if (!bus || !definition) return undefined;
  if (param !== "volume" && preset.effect !== effectName) return undefined;

  const node = param === "volume" ? bus.output : bus.effect;
  if (!node) return undefined;

  const property = definition.property ?? param;
  const control = node[property];

  if (
    definition.automation === "ramp" &&
    typeof control?.linearRampToValueAtTime !== "function"
  ) {
    return undefined;
  }

  return { target, node, property, control, definition };
}

function valueAtStep(points, step, mode) {
  if (step <= points[0].step) return points[0].value;

  for (let i = 1; i < points.length; i++) {
    const left = points[i - 1];
    const right = points[i];

    if (step >= right.step) continue;
    if (mode === "step") return left.value;

    const progress = (step - left.step) / (right.step - left.step);
    return left.value + (right.value - left.value) * progress;
  }

  return points.at(-1).value;
}

function scheduleStep(key, binding, value, time) {
  const apply = () => {
    if (resolveAutomationTarget(binding.target)?.node === binding.node) {
      binding.node.set({ [binding.property]: value });
    }
  };

  const delayMs = (time - immediate()) * 1000;

  if (delayMs <= 0) {
    apply();
    return;
  }

  const timer = setTimeout(() => {
    pendingSteps.delete(timer);
    apply();
  }, delayMs);

  pendingSteps.set(timer, { key, binding });
}

function restoreAutomation(key, binding, time) {
  if (resolveAutomationTarget(binding.target)?.node !== binding.node) return;

  const { trackKey, param } = binding.target;
  const preset = settings[trackKey] ?? DEFAULT_SETTINGS;
  const manualValue = param === "volume" ? preset.volume : preset.params[param];
  const value = readAutomationValue(binding.definition, manualValue);

  if (value === undefined) return;

  if (binding.definition.automation === "ramp") {
    binding.control.cancelAndHoldAtTime(time);
    binding.control.linearRampToValueAtTime(value, time + 0.015);
  } else {
    scheduleStep(key, binding, value, time);
  }
}

export function applyAutomations(clips, step, time, stepDuration) {
  const clipsByTarget = new Map();

  for (const clip of clips) {
    const localStep = step - clip.startStep;

    if (!clip.points.length || localStep < 0 || localStep >= clip.lengthSteps) {
      continue;
    }

    const { trackKey, effectName, param } = clip.target;
    const key = JSON.stringify([trackKey, effectName, param]);
    clipsByTarget.set(key, { clip, localStep });
  }

  const nextActive = new Map();

  for (const [key, { clip, localStep }] of clipsByTarget) {
    const binding = resolveAutomationTarget(clip.target);
    if (!binding) continue;

    const mode = binding.definition.automation;
    let value = valueAtStep(clip.points, localStep, mode);

    if (mode === "ramp") {
      const nextValue = valueAtStep(clip.points, localStep + 1, mode);
      binding.control.setValueAtTime(value, time);
      binding.control.linearRampToValueAtTime(nextValue, time + stepDuration);
    } else {
      const previous = activeAutomations.get(key);
      let lastValue = previous?.node === binding.node ? previous.value : undefined;
      const subdivisions = mode === "sampled" ? 4 : 1;

      for (let i = 0; i < subdivisions; i++) {
        const offset = i / subdivisions;
        value = valueAtStep(clip.points, localStep + offset, mode);

        if (value === lastValue) continue;

        scheduleStep(key, binding, value, time + offset * stepDuration);
        lastValue = value;
      }
    }

    nextActive.set(key, { ...binding, value });
  }

  for (const [key, binding] of activeAutomations) {
    if (nextActive.get(key)?.node !== binding.node) {
      restoreAutomation(key, binding, time);
    }
  }

  activeAutomations = nextActive;
}

export function stopAutomations() {
  const toRestore = new Map(activeAutomations);

  for (const [timer, { key, binding }] of pendingSteps) {
    clearTimeout(timer);

    if (
      !toRestore.has(key) &&
      resolveAutomationTarget(binding.target)?.node === binding.node
    ) {
      toRestore.set(key, binding);
    }
  }

  pendingSteps.clear();
  activeAutomations.clear();

  const time = immediate();
  for (const [key, binding] of toRestore) {
    restoreAutomation(key, binding, time);
  }
}

export function syncFXSettings(nextSettings) {
  const normalized = readFXTracks(nextSettings);

  for (const [key, bus] of buses) {
    const previous = settings[key] ?? DEFAULT_SETTINGS;
    const next = normalized[key] ?? DEFAULT_SETTINGS;

    if (next.effect !== previous.effect) {
      setEffect(bus, next);
    } else if (bus.effect) {
      applyEffectParams(bus.effect, next.effect, previous.params, next.params);
    }

    if (next.volume !== previous.volume) {
      bus.output.volume.rampTo(next.volume, 0.03);
    }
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
  const bus = {
    input: new Gain(),
    output: new Volume(preset.volume),
    effect: null,
    sources: 0,
  };

  setEffect(bus, preset);

  if (key === MASTER) {
    bus.output.toDestination();
  } else {
    bus.output.connect(getBus(MASTER).input);
  }

  buses.set(key, bus);
  return bus;
}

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