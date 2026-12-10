const SAMPLE_PREFIX = "soundmaker-sample:";
const isPositiveInteger = value => Number.isSafeInteger(value) && value > 0;
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);

function mapSamples(channels, mapUrl) {
  return {
    ...channels,
    patterns: channels.patterns.map(pattern => ({
      ...pattern,
      channels: pattern.channels.map(channel => ({
        ...channel,
        sampleUrl: mapUrl(channel.sampleUrl),
      })),
    })),
  };
}

async function encodeSample(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Un sample local est devenu inaccessible.");
  const blob = await response.blob();

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Impossible de lire un sample local."));
    reader.readAsDataURL(blob);
  });
}

export async function exportProjectFile(project) {
  const byUrl = new Map();

  const channels = mapSamples(project.channels, url => {
    if (!url?.startsWith("blob:") && !url?.startsWith("data:")) return url;

    if (!byUrl.has(url)) {
      byUrl.set(url, {
        key: String(byUrl.size),
        content: url.startsWith("blob:") ? encodeSample(url) : url,
      });
    }

    return SAMPLE_PREFIX + byUrl.get(url).key;
  });

  const samples = Object.fromEntries(await Promise.all(
    [...byUrl.values()].map(async ({ key, content }) => [key, await content])
  ));

  const json = JSON.stringify({
    ...project,
    meta: { ...project.meta, format: "SoundMaker", version: 1 },
    channels,
    samples,
  });

  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  const name = (project.meta?.name ?? "")
  .replace(/[<>:"/\\|?*]/g, "-")
  .replace(/\.json$/i, "")
  .trim();

  link.download = `${name || "sound-maker"}.json`;
  document.body.append(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importProjectFile(file) {
  let project;

  try {
    project = JSON.parse(await file.text());
  } catch {
    throw new Error("Le fichier ne contient pas un JSON valide.");
  }

  if (project?.meta?.format !== "SoundMaker" || project.meta.version !== 1) {
    throw new Error("Format de projet Sound Maker non pris en charge.");
  }

  const { channels, transport } = project;

  if (
    !isRecord(transport) || !isRecord(channels) ||
    !isPositiveInteger(channels.width) ||
    !isPositiveInteger(channels.pRows) ||
    !isPositiveInteger(channels.pCols) ||
    !Array.isArray(channels.patterns) ||
    !channels.patterns.every(pattern =>
      Array.isArray(pattern?.channels) &&
      pattern.channels.every(channel => Array.isArray(channel?.grid))
    ) ||
    !Array.isArray(channels.clips) ||
    !channels.clips.every(clip =>
      Number.isSafeInteger(clip?.track) &&
      Number.isSafeInteger(clip.start) &&
      isPositiveInteger(clip.length)
    ) ||
    !Array.isArray(channels.playlistTracks) ||
    !channels.playlistTracks.every(isRecord)
  ) {
    throw new Error("Le projet JSON est incomplet ou invalide.");
  }

  const restored = mapSamples(channels, url => {
    if (url == null) return null;
    if (typeof url !== "string" || url.startsWith("blob:")) {
      throw new Error("Une référence de sample est invalide.");
    }
    if (!url.startsWith(SAMPLE_PREFIX)) return url;

    const data = project.samples?.[url.slice(SAMPLE_PREFIX.length)];
    if (typeof data !== "string" || !data.startsWith("data:")) {
      throw new Error("A sample is missing.");
    }
    return data;
  });

  return { channels: restored, transport };
}