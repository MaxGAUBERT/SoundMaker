import { useState } from "react";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";
import { TbCancel, TbCapture } from "react-icons/tb";
import { LuReplace } from "react-icons/lu";

export default function PatternPicker({ isPlacing, onPlacingChange, placementError }) {
  const capture = useChannelStore(state => state.handleCaptureClips);
  const clipCount = useChannelStore(state => state.capturedClips?.length ?? 0);
  const [message, setMessage] = useState("");
  const placementLabel = isPlacing ? "Cancel placement" : "Place captured clips";

  function handleCapture() {
    if (!capture()) {
      setMessage(clipCount
        ? "No clips to capture. The previous capture is still available."
        : "No clips to capture.");
      return;
    }

    onPlacingChange(false);
    setMessage("");
  }

  return (
    <section
      aria-label="Clip capture"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-700 bg-gray-900 p-2 text-sm text-gray-100"
    >
      <button
        type="button"
        onClick={handleCapture}
        aria-label="Capture clips"
        title="Capture clips"
        className="rounded-md bg-gray-700 px-3 py-1.5 hover:bg-gray-600"
      >
        <TbCapture aria-hidden="true" />
      </button>

      <button
        type="button"
        disabled={clipCount === 0}
        aria-label={placementLabel}
        title={placementLabel}
        aria-pressed={isPlacing}
        onClick={() => {
          setMessage("");
          onPlacingChange(!isPlacing);
        }}
        className="rounded-md bg-blue-600 px-3 py-1.5 hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {isPlacing
          ? <TbCancel aria-hidden="true" />
          : <LuReplace aria-hidden="true" />}
      </button>

      <span role="status" className={placementError ? "text-xs text-red-300" : "text-xs text-gray-300"}>
        {placementError || message || (isPlacing
          ? "Click the starting cell."
          : `${clipCount} clip${clipCount === 1 ? "" : "s"} captured`)}
      </span>
    </section>
  );
}