import { useState } from "react";
import * as Tone from "tone";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";

const PRESETS = {
  lead: {
    label: "Lead",
    oscillator: "sawtooth",
    envelope: { attack: 0.015, decay: 0.15, sustain: 0.65, release: 0.25 },
  },
  bass: {
    label: "Bass",
    oscillator: "triangle",
    envelope: { attack: 0.005, decay: 0.18, sustain: 0.35, release: 0.14 },
  },
};

function encodeMonoWav(buffer) {
  const samples = buffer.getChannelData(0);
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);

  function writeText(offset, text) {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  }

  writeText(0, "RIFF");
  view.setUint32(4, bytes.byteLength - 8, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, samples.length * 2, true);

  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    const pcm = sample < 0 ? sample * 32768 : sample * 32767;
    view.setInt16(44 + i * 2, pcm, true);
  }

  return new Blob([bytes], { type: "audio/wav" });
}

function toDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read wav file."));
    reader.readAsDataURL(blob);
  });
}

async function generateSound(preset) {
  let synth;
  let rendered;

  try {
    rendered = await Tone.Offline(context => {
      synth = new Tone.Synth({
        context,
        oscillator: { type: preset.oscillator },
        envelope: preset.envelope,
        volume: -9,
      }).toDestination();

      synth.triggerAttackRelease("C5", 0.4, 0);
    }, 1.25, 1, 44100);

    const buffer = rendered.get();
    if (!buffer) throw new Error("Tone.js n’a généré aucun son.");

    return await toDataUrl(encodeMonoWav(buffer));
  } finally {
    synth?.dispose();
    rendered?.dispose();
  }
}

export default function SoundGenerator() {
  const [presetId, setPresetId] = useState("lead");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const channel = useChannelStore(s => s.getCurrentChannel());

  async function handleGenerate() {
    if (!channel || busy) return;

    const { projectRevision, setGeneratedSample } = useChannelStore.getState();
    const preset = PRESETS[presetId];
    setBusy(true);
    setStatus("");

    try {
      await Tone.start();
      const sampleUrl = await generateSound(preset);
      const assigned = setGeneratedSample(channel.id, sampleUrl, projectRevision);

      setStatus(assigned
        ? `${preset.label} chargé sur ${channel.name}.`
        : "Le canal cible n’est plus disponible.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The generation has failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-wrap items-end gap-2 rounded bg-gray-900 p-3">
      <label className="flex flex-col gap-1 text-sm">
        Type of sound
        <select
          value={presetId}
          onChange={event => setPresetId(event.target.value)}
          disabled={busy}
          className="rounded bg-gray-800 px-2 py-1"
        >
          {Object.entries(PRESETS).map(([id, preset]) => (
            <option key={id} value={id}>{preset.label}</option>
          ))}
        </select>
      </label>

      <button
        type="button"
        onClick={handleGenerate}
        disabled={busy || !channel}
        className="rounded bg-violet-700 px-3 py-1 text-white disabled:opacity-50"
      >
        {busy ? "Generate…" : `Generate on: ${channel?.name ?? "the active channel"}`}
      </button>

      {status && <p role="status" className="w-full text-sm">{status}</p>}
    </section>
  );
}