import { useEffect } from "react";
import { useUndoManagerContext } from "../../Contexts/system/UndoManagerContext";
import { useTransport } from "../../Contexts/features/TransportContext";
import { useMenuActions } from "../../Contexts/system/MenuActionsContext";

export function useKeyboardShortcuts() {
  const { undo, redo } = useUndoManagerContext();
  const { play, pause, isPlaying, stop, toggleLoop, toggleMetronome, mode, setMode } = useTransport();
  const { executeAction } = useMenuActions();

  useEffect(() => {
    const handleKeyDown = event => {
      const { target, altKey, ctrlKey, metaKey, shiftKey } = event;
      if (event.defaultPrevented || event.isComposing) return;

      if (
        target instanceof Element &&
        (target.isContentEditable || target.closest("input, textarea, select, [role='textbox']"))
      ) return;

      const key = event.key.toLowerCase();

      if (document.querySelector('[role="dialog"]')) return;
      if (!altKey && !ctrlKey && !metaKey && (key === "p" || key === "f")) {
        event.preventDefault();
        if (!event.repeat) executeAction(key === "p" ? "PianoRoll" : "FXChain");
        return;
      }

      if (ctrlKey && key === "z" && !shiftKey) {
        event.preventDefault();
        undo();
      } else if (ctrlKey && (key === "y" || (shiftKey && key === "z"))) {
        event.preventDefault();
        redo();
      }

      if (altKey && !ctrlKey && !metaKey) {
        if (key === "n") { event.preventDefault(); executeAction("New Project"); }
        if (key === "l") { event.preventDefault(); executeAction("Load Project"); }
        if (key === "s") { event.preventDefault(); executeAction(shiftKey ? "Save" : "Save As"); }
        if (key === ":") { event.preventDefault(); executeAction("Settings"); }
        if (key === "f4") { event.preventDefault(); executeAction("Exit"); }
        return;
      }

      if (altKey || ctrlKey || metaKey || shiftKey) return;

      if (event.code === "Space" && !target.closest?.("button")) {
        event.preventDefault();
        if (!event.repeat) (isPlaying ? pause : play)();
      }
      if (event.code === "KeyS") { event.preventDefault(); stop(); }
      if (event.code === "KeyM") { event.preventDefault(); toggleMetronome(); }
      if (event.code === "KeyL") { event.preventDefault(); toggleLoop(); }
      if (key === "t") {
        event.preventDefault();
        setMode(mode === "pattern" ? "song" : "pattern");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPlaying, undo, redo, play, pause, stop, toggleLoop, toggleMetronome, executeAction, mode, setMode]);
}