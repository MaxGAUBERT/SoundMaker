export const DEFAULT_CHANNEL_COUNT = 16;
export const MAX_CHANNEL_COUNT = 100;

export function normalizeChannelCount(value) {
  if (!Number.isInteger(value) || value < 1) return DEFAULT_CHANNEL_COUNT;
  return Math.min(value, MAX_CHANNEL_COUNT);
}

export function readSettings() {
  const defaults = {
    startupAnimation: false,
    darkMode: false,
    autoSave: true,
    historyEnabled: true,
    bpm: 130,
    sampleRate: 44100,
    bufferSize: 256,
    channels: DEFAULT_CHANNEL_COUNT,
  };
  if (typeof window === "undefined") return defaults;
  try {
    const saved = JSON.parse(window.localStorage.getItem("settings"));
    return { ...defaults, ...saved, channels: normalizeChannelCount(saved?.channels) };
  } catch {
    return defaults;
  }
}
