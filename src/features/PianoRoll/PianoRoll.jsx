import React, {
  useState, useRef, useCallback, useEffect, useLayoutEffect, useMemo,
} from "react";
import * as Tone from "tone";
import { TopBar } from "./TopBar";
import { NoteBlock } from "./NoteBlock";
import { NoteLabels } from "./NoteLabels";
import ZoomBarTW from "../../UI/ZoomBarTW";
import { useChordGenerator } from "../../hooks/piano/useChordGenerator";
import { rowToNoteName } from "../../features/PianoRoll/utils/noteUtils";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";
import { usePianoRollStore } from "../../stores/usePianoRollStore";
import { usePianoRollNotes } from "../../hooks/piano/usePianoRollNotes";
import { useTransport } from "../../Contexts/features/TransportContext";

export const ROWS = 48;
export const CELL_WIDTH = 20;
export const CELL_HEIGHT = 20;
export const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const MIN_WINDOW_PERCENT = 2;

const GridLines = React.memo(({ rows, cols, cellWidth, cellHeight }) => {
  const horizontal = useMemo(() => Array.from({ length: rows + 1 }, (_, i) => (
    <div
      key={i}
      className={`absolute border-t ${i % 12 === 0 ? "border-gray-500" : "border-gray-700"}`}
      style={{ top: i * cellHeight, width: "100%", transform: "translateZ(0)" }}
    />
  )), [rows, cellHeight]);

  const vertical = useMemo(() => Array.from({ length: cols + 1 }, (_, i) => (
    <div
      key={i}
      className={`absolute border-l ${i % 4 === 0 ? "border-gray-500" : "border-gray-700"}`}
      style={{ left: i * cellWidth, height: "100%", transform: "translateZ(0)" }}
    />
  )), [cols, cellWidth]);

  return (
    <div className="absolute inset-0 pointer-events-none" style={{ willChange: "transform" }}>
      {horizontal}
      {vertical}
    </div>
  );
});

const VirtualizedCellGrid = React.memo(({
  rows, cols, cellWidth, cellHeight, onCellMouseEnter,
}) => {
  const handleMouseMove = useCallback(event => {
    const rect = event.currentTarget.getBoundingClientRect();
    const col = Math.floor((event.clientX - rect.left) / cellWidth);
    const row = Math.floor((event.clientY - rect.top) / cellHeight);

    if (row >= 0 && row < rows && col >= 0 && col < cols) {
      onCellMouseEnter(row, col);
    }
  }, [rows, cols, cellWidth, cellHeight, onCellMouseEnter]);

  return (
    <div
      className="absolute inset-0"
      style={{ width: cols * cellWidth, height: rows * cellHeight, willChange: "transform" }}
      onMouseMove={handleMouseMove}
    />
  );
});

const MeasureLabels = React.memo(({ cols, cellWidth }) => {
  const labels = useMemo(() => Array.from({ length: Math.ceil(cols / 4) }, (_, i) => (
    <div
      key={i}
      className="shrink-0 border-r border-gray-600 text-center text-xs py-1 text-gray-300"
      style={{ width: cellWidth * Math.min(4, cols - i * 4), transform: "translateZ(0)" }}
    >
      {i + 1}
    </div>
  )), [cols, cellWidth]);

  return <div className="flex border-b border-gray-600 bg-gray-800">{labels}</div>;
});

const PianoRoll = () => {
  const width = useChannelStore(s => s.width);
  const setWidth = useChannelStore(s => s.setWidth);
  const currentPatternID = useChannelStore(s => s.currentPatternID);
  const currentChannelID = useChannelStore(s => s.currentChannelID);

  const patternName = useChannelStore(s => s.patterns.find(p => p.id === s.currentPatternID)?.name);
  const channel = useChannelStore(s => {
    const pattern = s.patterns.find(p => p.id === s.currentPatternID);
    return pattern?.ch.find(c => c.id === s.currentChannelID)?.name;
  });

  const channelUrl = useChannelStore(s => {
    const pattern = s.patterns.find(p => p.id === s.currentPatternID);
    return pattern?.ch.find(c => c.id === s.currentChannelID)?.sampleUrl;
  });

  const {
    mode,
    selectedNoteId,
    isMouseDown,
    isResizing: isResizingStore,
    resizeDirection,
    windowRange,
    selectedChordType,
    setMode,
    setSelectedNoteId,
    setIsMouseDown,
    setWindowRange,
    setSelectedChordType,
    startResize,
    startResizeGrid,
    endResize,
  } = usePianoRollStore();

  const { notes, setNotes, clearNotes, transposeOctave } =
    usePianoRollNotes(currentPatternID, currentChannelID);

  const { currentStep, isPlaying, mode: playMode } = useTransport();
  const [isResizingLocal, setIsResizingLocal] = useState(false);
  const [resizeMode, setResizeMode] = useState(null);
  const [initialMouseX, setInitialMouseX] = useState(0);
  const [initialNote, setInitialNote] = useState(null);

  const samplerRef = useRef(null);
  const playModeRef = useRef(playMode);
  const gridRef = useRef(null);
  const viewportRef = useRef(null);
  const modeRef = useRef(mode);
  const noteLabelsRef = useRef([]);
  const paintThrottleRef = useRef(null);
  const zoomScroll = useRef(null);

  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { playModeRef.current = playMode; }, [playMode]);

  const keyboardRef = useRef(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const observer = new ResizeObserver(() => {
      setAvailableWidth(viewport.clientWidth - keyboardRef.current.offsetWidth);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const naturalWidthPx = Math.max(availableWidth, width * CELL_WIDTH);
  const [windowStart, windowEnd] = windowRange;
  const windowSize = Math.max(MIN_WINDOW_PERCENT, Math.min(100, windowEnd - windowStart));
  const scaleX = 100 / windowSize;
  const zoomedWidthPx = naturalWidthPx * scaleX;
  const cellWidth = zoomedWidthPx / width;

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const maxLeft = viewport.scrollWidth - viewport.clientWidth;
    const maxStart = 100 - windowSize;

    if (zoomScroll.current !== null) {
      viewport.scrollLeft = zoomScroll.current;
      zoomScroll.current = null;
    } else if (maxStart > 0) {
      viewport.scrollLeft = (windowStart / maxStart) * maxLeft;
    }
  }, [windowStart, windowSize, zoomedWidthPx]);

  const syncWindowFromScroll = useCallback(event => {
    const { scrollLeft, scrollWidth, clientWidth } = event.currentTarget;
    const maxLeft = scrollWidth - clientWidth;
    const maxStart = 100 - windowSize;
    if (maxLeft <= 0 || maxStart <= 0) return;

    const expectedLeft = (windowStart / maxStart) * maxLeft;
    if (Math.abs(scrollLeft - expectedLeft) <= 1) return;

    const start = scrollLeft >= maxLeft
      ? maxStart
      : Math.max(0, (scrollLeft / maxLeft) * maxStart);

    setWindowRange([start, start + windowSize]);
  }, [windowSize, windowStart, setWindowRange]);

  useEffect(() => {
    const viewport = viewportRef.current;

    const onWheel = event => {
      if (!event.ctrlKey || !event.deltaY) return;
      event.preventDefault();

      const gridLeft = gridRef.current.getBoundingClientRect().left;
      const anchor = Math.max(0, Math.min(naturalWidthPx, (event.clientX - gridLeft) / scaleX));
      const nextSize = Math.max(MIN_WINDOW_PERCENT, Math.min(
        100, event.deltaY > 0 ? windowSize * 1.15 : windowSize / 1.15
      ));
      if (nextSize === windowSize) return;

      const nextScale = 100 / nextSize;
      const maxLeft = Math.max(
        0,
        viewport.scrollWidth - viewport.clientWidth + naturalWidthPx * (nextScale - scaleX)
      );
      const left = Math.max(0, Math.min(maxLeft, viewport.scrollLeft + anchor * (nextScale - scaleX)));
      const start = maxLeft > 0 ? (left / maxLeft) * (100 - nextSize) : 0;

      zoomScroll.current = left;
      setWindowRange([start, start + nextSize]);
    };

    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, [naturalWidthPx, scaleX, windowSize, setWindowRange]);

  const noteLabels = useMemo(() => {
    const labels = Array.from({ length: ROWS }, (_, i) => rowToNoteName(i));
    noteLabelsRef.current = labels;
    return labels;
  }, []);

  const isBlackKey = useCallback(
    row => [1, 3, 6, 8, 10].includes((ROWS - 1 - row) % 12),
    []
  );

  const { generateChordNotes } = useChordGenerator({ ROWS, selectedChordType, noteLabelsRef });

  useEffect(() => {
    let mounted = true;

    const loadSampler = async () => {
      if (!channelUrl) return;

      samplerRef.current?.dispose();

      const sampler = new Tone.Sampler({
        urls: { C5: channelUrl },
      }).toDestination();

      await sampler.loaded;

      if (!mounted) {
        sampler.dispose();
        return;
      }

      samplerRef.current = sampler;
    };

    loadSampler();

    return () => {
      mounted = false;
      samplerRef.current?.dispose();
      samplerRef.current = null;
    };
  }, [channelUrl]);

  const handlePlaySound = useCallback(async (_, row) => {
    await Tone.start();
    samplerRef.current?.triggerAttackRelease(rowToNoteName(row), "8n");
  }, []);

  const handleColsChange = useCallback(newCols => {
    requestAnimationFrame(() => {
      setWidth(newCols);
      setWindowRange(([start, end]) => [0, Math.min(100, Math.max(MIN_WINDOW_PERCENT, end - start))]);
    });
  }, [setWidth, setWindowRange]);

  const handleResizeLeft = useCallback((event, note) => {
    event.stopPropagation();
    startResize(note, "left", event.clientX);
    setIsResizingLocal(true);
    setResizeMode("left");
    setInitialMouseX(event.clientX);
    setInitialNote({ ...note });
  }, [startResize]);

  const handleResizeRight = useCallback((event, note) => {
    event.stopPropagation();
    startResize(note, "right", event.clientX);
    setIsResizingLocal(true);
    setResizeMode("right");
    setInitialMouseX(event.clientX);
    setInitialNote({ ...note });
  }, [startResize]);

  const handleNoteMouseDown = useCallback((event, note) => {
    event.stopPropagation();
    setSelectedNoteId(note.id);
  }, [setSelectedNoteId]);

  useEffect(() => {
    const down = () => setIsMouseDown(true);
    const up = () => setIsMouseDown(false);

    window.addEventListener("mousedown", down);
    window.addEventListener("mouseup", up);

    return () => {
      window.removeEventListener("mousedown", down);
      window.removeEventListener("mouseup", up);
    };
  }, [setIsMouseDown]);

  const handleMouseMove = useCallback(event => {
    if (isResizingLocal && initialNote) {
      const deltaCells = Math.round((event.clientX - initialMouseX) / cellWidth);

      setNotes(previous => previous.map(note => {
        if (note.id !== initialNote.id) return note;
        if (resizeMode === "left") {
          const delta = Math.max(-initialNote.start, Math.min(deltaCells, initialNote.length - 1));
          return { ...note, start: initialNote.start + delta, length: initialNote.length - delta };
        }
        if (resizeMode === "right") {
          const length = Math.max(1, Math.min(initialNote.length + deltaCells, width - initialNote.start));
          return { ...note, length };
        }
        return note;
      }));

      return;
    }

    if (!isResizingStore || !selectedNoteId) return;
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) return;
    const col = Math.floor((event.clientX - rect.left) / cellWidth);

    setNotes(previous => previous.map(note => {
      if (note.id !== selectedNoteId) return note;
      if (resizeDirection === "left") {
        const start = Math.max(0, Math.min(col, note.start + note.length - 1));
        return { ...note, start, length: note.start + note.length - start };
      }
      if (resizeDirection === "right") {
        const length = Math.max(1, Math.min(col - note.start + 1, width - note.start));
        return { ...note, length };
      }
      return note;
    }));
  }, [
    isResizingLocal, isResizingStore, initialNote, initialMouseX, resizeMode, resizeDirection,
    selectedNoteId, cellWidth, width, setNotes,
  ]);

  const handleMouseUp = useCallback(() => {
    if (isResizingLocal) {
      setIsResizingLocal(false);
      setResizeMode(null);
      setInitialNote(null);
      setInitialMouseX(0);
    }
    endResize();
  }, [isResizingLocal, endResize]);

  useEffect(() => {
    if (!isResizingLocal && !isResizingStore) return;

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizingLocal, isResizingStore, handleMouseMove, handleMouseUp]);

  const handlePaintCell = useCallback((row, col) => {
    if (!isMouseDown || modeRef.current !== "paint" || paintThrottleRef.current) return;
    paintThrottleRef.current = setTimeout(() => { paintThrottleRef.current = null; }, 16);

    setNotes(previous => {
      if (previous.some(note => note.row === row && col >= note.start && col < note.start + note.length)) {
        return previous;
      }
      return [...previous, {
        id: crypto.randomUUID(), row, start: col, length: 2, height: 1, pitch: ROWS - 1 - row,
      }];
    });
  }, [isMouseDown, setNotes]);

  const handleDeleteCell = useCallback((row, col) => {
    if (!isMouseDown || modeRef.current !== "delete") return;

    setNotes(previous => {
      const index = previous.findIndex(note =>
        row >= note.row && row < note.row + note.height && col >= note.start && col < note.start + note.length
      );
      if (index === -1) return previous;
      const next = [...previous];
      next.splice(index, 1);
      setSelectedNoteId(null);
      return next;
    });
  }, [isMouseDown, setNotes, setSelectedNoteId]);

  const handleGridClick = useCallback(event => {
    if (isResizingStore) return;
    const rect = gridRef.current.getBoundingClientRect();
    const col = Math.floor((event.clientX - rect.left) / cellWidth);
    const row = Math.floor((event.clientY - rect.top) / CELL_HEIGHT);
    if (row < 0 || row >= ROWS || col < 0 || col >= width) return;

    if (mode === "draw") {
      handlePlaySound(null, row);
      setNotes(previous => {
        const index = previous.findIndex(note =>
          row >= note.row && row < note.row + note.height && col >= note.start && col < note.start + note.length
        );
        if (index !== -1) {
          const next = [...previous];
          next.splice(index, 1);
          setSelectedNoteId(null);
          return next;
        }

        const note = {
          id: crypto.randomUUID(), row, start: col, length: 2, height: 1, pitch: ROWS - 1 - row,
        };
        setSelectedNoteId(note.id);
        return [...previous, note];
      });
    }

    if (mode === "resize") {
      const note = notes.find(n =>
        row >= n.row && row < n.row + n.height && col >= n.start && col < n.start + n.length
      );
      if (!note) {
        setSelectedNoteId(null);
        return;
      }

      const clickRelX = (event.clientX - rect.left) - note.start * cellWidth;
      const direction = clickRelX < (note.length * cellWidth) / 2 ? "left" : "right";

      startResizeGrid(note.id, direction);
      setInitialNote(note);
      setInitialMouseX(event.clientX);
    }

    if (mode === "chords") {
      const chordNotes = generateChordNotes(row, col);
      if (chordNotes.length > 0) {
        setNotes(previous => [...previous, ...chordNotes]);
        setSelectedNoteId(chordNotes[0].id);
      }
      handlePlaySound(null, row);
    }
  }, [
    isResizingStore, mode, width, cellWidth, setNotes, setSelectedNoteId,
    notes, generateChordNotes, startResizeGrid, handlePlaySound,
  ]);

  const toggleMode = useCallback(newMode => setMode(newMode), [setMode]);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden piano bg-gray-900">
      <div className="shrink-0">
        <TopBar
          selectedInstrument={channel}
          selectedPattern={patternName}
          mode={mode}
          toggleMode={toggleMode}
          clearAll={clearNotes}
          selectedChordType={selectedChordType}
          setSelectedChordType={setSelectedChordType}
          width={width}
          setWidth={handleColsChange}
          transposeOctave={transposeOctave}
        />

        <div className="zoom">
          <ZoomBarTW
            windowRange={windowRange}
            setWindowRange={setWindowRange}
            minWindowPercent={MIN_WINDOW_PERCENT}
          />
        </div>
      </div>

      <div
        ref={viewportRef}
        onScroll={syncWindowFromScroll}
        className="min-h-0 min-w-0 flex-1 overflow-auto"
      >
        <div className="flex w-max min-w-full">
          <div ref={keyboardRef} className="sticky left-0 z-20 shrink-0 self-start bg-gray-900">
            <NoteLabels
              noteLabels={noteLabels}
              handlePlaySound={handlePlaySound}
              isBlackKey={isBlackKey}
            />
          </div>

          <div className="shrink-0 overflow-hidden" style={{ width: zoomedWidthPx }}>
            <div
              className="relative"
              style={{
                width: zoomedWidthPx,
              }}
            >
              <MeasureLabels cols={width} cellWidth={cellWidth} />
            </div>

            <div
              ref={gridRef}
              className="note-grid relative cursor-grab select-none"
              onClick={handleGridClick}
              onContextMenu={(e) => {
                e.preventDefault();
                setMode("delete")}
              }

              style={{
                width: zoomedWidthPx,
                height: ROWS * CELL_HEIGHT,
                willChange: "transform",
              }}
            >
              <div
                hidden={!isPlaying || playMode === "song"}
                className="absolute bg-[var(--accent)] pointer-events-none z-10"
                style={{
                  left: isPlaying && currentStep && playModeRef.current !== "song"
                    ? currentStep * cellWidth
                    : 0,
                  width: 2,
                  height: ROWS * CELL_HEIGHT,
                  transform: "translateZ(0)",
                  transition: "left 0.1s linear",
                }}
              />

              <div style={{ willChange: "transform" }}>
                {notes.map(note => (
                  <NoteBlock
                    key={note.id}
                    cellWidth={cellWidth}
                    note={note}
                    selected={selectedNoteId === note.id}
                    noteLabel={noteLabelsRef.current[note.row]}
                    onMouseDown={event => handleNoteMouseDown(event, note)}
                    onResizeLeft={handleResizeLeft}
                    onResizeRight={handleResizeRight}
                  />
                ))}
              </div>

              <VirtualizedCellGrid
                rows={ROWS}
                cols={width}
                cellWidth={cellWidth}
                cellHeight={CELL_HEIGHT}
                onCellMouseEnter={(row, col) => {
                  handlePaintCell(row, col);
                  handleDeleteCell(row, col);
                }}
              />

              <GridLines rows={ROWS} cols={width} cellWidth={cellWidth} cellHeight={CELL_HEIGHT} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default React.memo(PianoRoll);
