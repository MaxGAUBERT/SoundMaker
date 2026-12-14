import { Chorus, Distortion, FeedbackDelay, Filter, Reverb, Time, FrequencyShifter} from "tone";

const MAX_DELAY_SECONDS = 10;

const STEP_AUTOMATION_PARAMS = new Set(["distortion", "decay"]);

export function getAutomationDefinition({ effectName, param }) {
  if (param === "volume") {
    return { initial: 0, min: -60, max: 6, step: 1, automation: "ramp" };
  }

  const definition = FX_PARAMETERS[effectName]?.[param];
  if (!definition) return undefined;

  if (effectName === "Hypno Chorus" && param === "depth") {
  return { ...definition, automation: "sampled" };
  }

  const automation = definition.choices || STEP_AUTOMATION_PARAMS.has(param)
    ? "step"
    : "ramp";

  return { ...definition, automation };
}

export function readAutomationValue(definition, raw) {
  const value = readFXParam(definition, raw);
  if (value === undefined) return undefined;

  return definition.time ? delayInSeconds(value) : value;
}

function delayInSeconds(value) {
  return Math.min(MAX_DELAY_SECONDS, Time(value).toSeconds());
}

export function interpolateAutomation(points, step) {
  const first = points[0];
  if (step <= first.step) return first.value;

  for (let i = 1; i < points.length; i++) {
    const left = points[i - 1];
    const right = points[i];

    if (step <= right.step) {
      const progress = (step - left.step) / (right.step - left.step);
      return left.value + (right.value - left.value) * progress;
    }
  }

  return points.at(-1).value;
}

const effects = new Map([
  ["Low pass", {
    create: params => new Filter({ type: "lowpass", ...params }),
    params: { frequency: { initial: 1200, min: 20, max: 20000, step: 1, unit: "Hz" } },
  }],
  ["Reverberator", {
    create: params => new Reverb(params),
    params: {
      decay: { initial: 1.5, min: 0.1, max: 8, step: 0.1, unit: "s" },
      wet: { initial: 0.4, min: 0, max: 1, step: 0.01 },
    },
  }],
  ["Hypno Chorus", {
    create: ({ rate, ...params }) => new Chorus({ frequency: rate, ...params }).start(),
    params: {
      rate: { initial: 1.5, min: 0.1, max: 20, step: 0.1, unit: "Hz", property: "frequency" },
      depth: { initial: 0.7, min: 0, max: 1, step: 0.01 },
      feedback: { initial: 0.1, min: 0, max: 0.95, step: 0.01 },
    },
  }],
  ["Super Delay", {
    create: ({ delayTime, ...params }) => new FeedbackDelay({
      maxDelay: MAX_DELAY_SECONDS, wet: 0.25, delayTime: delayInSeconds(delayTime), ...params,
    }),
    params: {
      delayTime: { initial: "8n", min: 0.001, max: MAX_DELAY_SECONDS, unit: "s ou division (8n)", time: true },
      feedback: { initial: 0.5, min: 0, max: 0.95, step: 0.01 },
    },
  }],
  ["Complex Distortion", {
    create: params => new Distortion({ wet: 0.35, ...params }),
    params: {
      distortion: { initial: 0.8, min: 0, max: 1, step: 0.01 },
      oversample: { initial: "4x", choices: ["none", "2x", "4x"] },
    },
  }],
  ["Secret Pitch", {
    create: params => new FrequencyShifter({
      value: 0.02, ...params
    }),
    params: {
      frequency: {
        initial: 0, min: -100, max: 100, step: 10
      }
    }
  }]
]);

const legacyNames = new Map([
  ["Passe-bas", "Low pass"],
  ["Delay", "Super Delay"],
  ["Distorsion", "Complex Distortion"],
  ["Chorus", "Hypno Chorus"],
  ["Frequency Shifter", "Secret Pitch"]
]);

export const EFFECT_NAMES = [...effects.keys()];
export const FX_PARAMETERS = Object.fromEntries([...effects].map(([name, effect]) => [name, effect.params]));
export const DEFAULT_FX_PARAMS = Object.fromEntries(
  Object.entries(FX_PARAMETERS).map(([name, params]) => [
    name, Object.fromEntries(Object.entries(params).map(([param, { initial }]) => [param, initial])),
  ])
);

export const MASTER = "master";
export const DEFAULT_SETTINGS = Object.freeze({ effect: "", volume: 0, params: Object.freeze({}) });

export function channelKey(channelId) {
  return `channel:${channelId}`;
}

export function readFXParam(definition, raw) {
  if (definition.choices) return definition.choices.includes(raw) ? raw : undefined;
  if (typeof raw !== "number" && typeof raw !== "string") return undefined;
  const text = String(raw).trim();
  if (definition.time && /^(?:1|2|4|8|16|32|64)(?:n\.?|t)$/.test(text)) return text;
  if (!text || !Number.isFinite(Number(text))) return undefined;
  return Math.min(definition.max, Math.max(definition.min, Number(text)));
}

export function readTrackSettings(value) {
  const name = legacyNames.get(value?.effect) ?? value?.effect;
  const effect = effects.has(name) ? name : DEFAULT_SETTINGS.effect;
  const params = Object.fromEntries(
    Object.entries(effects.get(effect)?.params ?? {}).map(([param, definition]) => [
      param, readFXParam(definition, value?.params?.[param]) ?? definition.initial,
    ])
  );
  return {
    effect,
    volume: Number.isFinite(value?.volume) ? Math.min(6, Math.max(-60, value.volume)) : DEFAULT_SETTINGS.volume,
    params,
  };
}

export function readFXTracks(tracks) {
  return Object.fromEntries(
    Object.entries(tracks ?? {}).map(([key, track]) => [key, readTrackSettings(track)])
  );
}

export function updateFXSettings(settings, channelId, next) {
  const key = channelId === MASTER || String(channelId).startsWith("channel:") ? channelId : channelKey(channelId);
  const previous = settings[key] ?? DEFAULT_SETTINGS;
  const effect = next.effect ?? previous.effect;
  const params = effect === previous.effect ? { ...previous.params, ...next.params } : next.params;
  const updated = readTrackSettings({ ...previous, ...next, effect, params });
  if (previous.effect === updated.effect && previous.volume === updated.volume &&
      Object.entries(updated.params).every(([param, value]) => previous.params?.[param] === value)) {
    return settings;
  }
  return { ...settings, [key]: updated };
}

export function createEffect(name, params) {
  return effects.get(name)?.create(params) ?? null;
}

export function applyEffectParams(node, name, previous, next) {
  for (const [param, value] of Object.entries(next)) {
    if (value !== previous[param]) {
      const definition = FX_PARAMETERS[name][param];
      const property = definition.property ?? param;
      node.set({ [property]: definition.time ? delayInSeconds(value) : value });
    }
  }
}

export const MAX_INSERT_SLOT = 100;

export function isInsertSlot(slot) {
  return Number.isInteger(slot) && slot >= 1 && slot <= MAX_INSERT_SLOT;
}

export function getFXSlots(patterns) {
  const slots = new Map();
  const taken = new Set();
  const ids = new Set();

  for (const { ch } of patterns) {
    for (const { id, fxSlot } of ch) {
      ids.add(id);
      if (isInsertSlot(fxSlot) && !slots.has(id) && !taken.has(fxSlot)) {
        slots.set(id, fxSlot);
        taken.add(fxSlot);
      }
    }
  }

  let firstFree = 1;
  for (const id of [...ids].sort((a, b) => a - b)) {
    if (slots.has(id)) continue;
    while (taken.has(firstFree)) firstFree++;
    if (firstFree > MAX_INSERT_SLOT) break;
    slots.set(id, firstFree);
    taken.add(firstFree);
  }
  return slots;
}
