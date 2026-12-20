import { useRef, useState } from "react";

const sliderKeys = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

// Keep intermediate values local so one gesture creates a single undo entry.
export function useStepsSlider(width, setWidth) {
  const [draft, setDraft] = useState(null);
  const editing = useRef(false);

  function finish() {
    if (!editing.current) return;
    editing.current = false;
    if (draft !== null && draft !== width) setWidth(draft);
    setDraft(null);
  }

  function cancel() {
    editing.current = false;
    setDraft(null);
  }

  return {
    value: draft ?? width,
    onPointerDown(event) {
      if (!event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      editing.current = true;
    },
    onChange(event) {
      const next = event.currentTarget.valueAsNumber;
      if (editing.current) setDraft(next);
      else setWidth(next);
    },
    onPointerUp: finish,
    onPointerCancel: cancel,
    onLostPointerCapture: finish,
    onKeyDown(event) {
      if (sliderKeys.has(event.key)) editing.current = true;
      if (event.key === "Escape") cancel();
    },
    onKeyUp(event) {
      if (sliderKeys.has(event.key)) finish();
    },
    onBlur: finish,
  };
}
