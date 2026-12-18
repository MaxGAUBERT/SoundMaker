import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { LuListMusic } from "react-icons/lu";
import { RxWidth, RxHeight } from "react-icons/rx";
import {
  getMaxClipLength,
  playlistMinimum,
} from "../../stores/useChannelStore/playlistActions";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";
import { useGlobalColorContext } from "../../Contexts/UI/GlobalColorContext";
import { useTransport } from "../../Contexts/features/TransportContext";
import PatternPicker from "./PatternPicker";
import AutomationLanes from "./AutomationLanes";
import { PiTrash } from "react-icons/pi";

const MIN_COLUMN_WIDTH = 34;
const LABEL_WIDTH = 80;
const HEADER_PER_COL = 4;

const Playhead = memo(({ step, patternLength, isPlaying }) => {
  if (!isPlaying) return null;

  const progress = step / patternLength;

  return (
    <div
      className="absolute top-0 bottom-0 z-30 pointer-events-none bg-green-500/30"
      style={{
        width: 2,
        left: `calc(var(--playlist-label-width) + var(--playlist-column-width) * ${progress})`,
      }}
    />
  );
});

const TrackLabel = memo(({ track, colorsComponent, renameTracks }) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [trackName, setTrackName] = useState(track.name);

  useEffect(() => {
    if (!isRenaming) setTrackName(track.name);
  }, [track.name, isRenaming]);

  const startRename = useCallback(() => {
    setTrackName(track.name);
    setIsRenaming(true);
  }, [track.name]);

  const commitRename = useCallback(() => {
    const next = trackName.trim();
    if (next === "" || next.length > 10) return;

    if (next !== track.name) renameTracks(track.id, next);
    setIsRenaming(false);
  }, [trackName, track.name, track.id, renameTracks]);

  const style = {
    color: colorsComponent.Text,
    backgroundColor: colorsComponent.Background,
  };

  if (isRenaming) {
    return (
      <input
        type="text"
        value={trackName}
        onChange={event => setTrackName(event.target.value)}
        onBlur={commitRename}
        onKeyDown={event => {
          if (event.key === "Enter") commitRename();
          if (event.key === "Escape") setIsRenaming(false);
        }}
        autoFocus
        style={style}
        className="sticky left-0 z-10 w-(--playlist-label-width) shrink-0 rounded px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    );
  }

  return (
    <span
      onDoubleClick={startRename}
      style={style}
      className="sticky left-0 z-10 flex w-(--playlist-label-width) shrink-0 cursor-pointer items-center px-2 text-xs transition-colors hover:bg-gray-700"
      title={`${track.name} · Double-click to rename`}
    >
      <span className="truncate">{track.name}</span>
    </span>
  );
});

const PlaylistCell = memo(({
  clip,
  column,
  trackId,
  patternName,
  isSelected,
  placePattern,
  clearCell,
  openPatternInEditor,
  onResize,
  onResizePreview,
  onMove,
  onMovePreview,
  maxLength,
}) => {
  const resizeRef = useRef(null);
  const moveRef = useRef(null);

  function startMove(event) {
    if (!clip || event.button !== 0 || !event.isPrimary || moveRef.current) return;

    const grid = event.currentTarget.closest("[data-track-grid]");
    if (!grid) return;

    const rect = grid.getBoundingClientRect();
    const columns = Number(grid.dataset.trackGrid);
    if (rect.width <= 0 || columns < 1) return;

    const column = Math.floor((event.clientX - rect.left) / (rect.width / columns));

    moveRef.current = {
      pointerId: event.pointerId,
      columnOffset: column - clip.start,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function getMoveDestination(event, drag) {
    const grid = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest("[data-track-grid][data-track-id]");

    if (!grid) return null;

    const rect = grid.getBoundingClientRect();
    const columns = Number(grid.dataset.trackGrid);
    if (rect.width <= 0 || columns < 1) return null;

    const column = Math.floor((event.clientX - rect.left) / (rect.width / columns));
    const start = column - drag.columnOffset;

    if (start < 0 || start + clip.length > columns) return null;

    return { track: Number(grid.dataset.trackId), start };
  }

  function moveClipPointer(event) {
    const drag = moveRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const destination = getMoveDestination(event, drag);
    onMovePreview(destination ? { ...destination, length: clip.length } : null);
  }

  function finishMove(event) {
    const drag = moveRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const destination = getMoveDestination(event, drag);
    moveRef.current = null;
    onMovePreview(null);

    if (destination) onMove(clip.id, destination);
  }

  function cancelMove(event) {
    if (moveRef.current?.pointerId !== event.pointerId) return;

    moveRef.current = null;
    onMovePreview(null);
  }

  function startResize(event) {
    if (event.button !== 0 || !event.isPrimary || resizeRef.current || maxLength < 1) {
      return;
    }

    const grid = event.currentTarget.closest("[data-track-grid]");
    if (!grid) return;

    const rect = grid.getBoundingClientRect();
    const columns = Number(grid.dataset.trackGrid);
    const pixelsPerColumn = rect.width / columns;
    if (!Number.isFinite(pixelsPerColumn) || pixelsPerColumn <= 0) return;

    resizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX - rect.left,
      startLength: clip.length,
      pixelsPerColumn,
      grid,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveResize(event, commit) {
    const drag = resizeRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const x = event.clientX - drag.grid.getBoundingClientRect().left;
    const delta = Math.round((x - drag.startX) / drag.pixelsPerColumn);
    const length = Math.max(1, Math.min(maxLength, drag.startLength + delta));

    if (commit) {
      resizeRef.current = null;
      onResizePreview(null);

      if (length !== drag.startLength) {
        onResize(clip.id, length);
      }
    } else {
      onResizePreview({ id: clip.id, start: clip.start, length });
    }
  }

  function cancelResize(event) {
    if (resizeRef.current?.pointerId !== event.pointerId) return;

    resizeRef.current = null;
    onResizePreview(null);
  }

  return (
    <div
      onClick={event => {
        if (event.detail <= 1) placePattern(trackId, column);
      }}
      onContextMenu={event => {
        event.preventDefault();
        clearCell(trackId, column);
      }}
      onDoubleClick={() => {
        if (clip) openPatternInEditor(clip.patternId);
      }}
      style={{ gridColumn: `${column + 1} / span ${clip?.length ?? 1}` }}
      className={`
        clip relative min-w-0 cursor-pointer border-r border-b border-b-gray-700 transition-colors
        ${column % 4 === 0 ? "border-r-gray-500" : "border-r-gray-700"}
        ${clip
          ? `bg-gradient-to-b from-green-500 to-green-600 hover:from-green-400 hover:to-green-500
             ${isSelected ? "ring-2 ring-blue-400 ring-inset" : ""}`
          : "bg-gray-800 hover:bg-gray-700"}
      `}
      data-selected={isSelected}
      data-filled={!!clip}
      title={patternName
        ? `${patternName} · Right-click to remove · Double-click to edit`
        : "Click to place a clip"}
    >
      {patternName && (
        <div className="truncate pl-4 pt-1 pr-3 text-center text-xs font-semibold">
          {patternName}
        </div>
      )}

      {clip && (
        <button
          type="button"
          aria-label={`Déplacer ${patternName}`}
          title="Hold and move to a desired destination"
          className="absolute inset-y-0 left-0 w-4 touch-none cursor-grab rounded-none! border-0! bg-black/25 p-0! active:cursor-grabbing"
          onPointerDown={startMove}
          onPointerMove={moveClipPointer}
          onPointerUp={finishMove}
          onPointerCancel={cancelMove}
          onLostPointerCapture={cancelMove}
          onClick={event => event.stopPropagation()}
          onDoubleClick={event => event.stopPropagation()}
        >
          <span aria-hidden="true">⋮⋮</span>
        </button>
      )}

      {clip && (
        <button
          type="button"
          aria-label={`Redimensionner ${patternName}`}
          title="Glisser pour redimensionner le clip"
          className="absolute inset-y-0 right-0 w-3 touch-none cursor-ew-resize rounded-none! border-0! bg-black/25 p-0! hover:bg-black/50"
          onPointerDown={startResize}
          onPointerMove={event => moveResize(event, false)}
          onPointerUp={event => moveResize(event, true)}
          onPointerCancel={cancelResize}
          onLostPointerCapture={cancelResize}
          onClick={event => event.stopPropagation()}
          onDoubleClick={event => event.stopPropagation()}
          onKeyDown={event => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

            event.preventDefault();
            event.stopPropagation();

            const delta = event.key === "ArrowLeft" ? -1 : 1;
            onResize(clip.id, clip.length + delta);
          }}
        />
      )}
    </div>
  );
});

const TrackRow = memo(({
  track,
  patternMap,
  currentPatternID,
  colorsComponent,
  placePattern,
  clearCell,
  openPatternInEditor,
  renameTracks,
  onResize,
  onMove,
  onMovePreview,
  movePreview,
}) => {
  const [resizePreview, setResizePreview] = useState(null);

  const grid = useMemo(() => {
    if (!resizePreview) return track.grid;

    const original = track.grid[resizePreview.start];
    if (original?.id !== resizePreview.id) return track.grid;

    const maxLength = getMaxClipLength(original, track.grid, track.grid.length);
    if (!maxLength) return track.grid;

    const length = Math.min(resizePreview.length, maxLength);
    const next = track.grid.map(clip => clip?.id === resizePreview.id ? null : clip);
    next.fill({ ...original, length }, original.start, original.start + length);
    return next;
  }, [track.grid, resizePreview]);

  return (
    <div className="track flex min-h-8 flex-1 hover:bg-gray-800/50">
      <TrackLabel
        track={track}
        colorsComponent={colorsComponent}
        renameTracks={renameTracks}
      />

      <div
        className="relative grid min-w-0 flex-1"
        data-track-grid={grid.length}
        data-track-id={track.id}
        style={{ gridTemplateColumns: `repeat(${grid.length}, minmax(0, 1fr))` }}
      >
        {grid.map((clip, column) => {
          // Un clip couvrant plusieurs colonnes se dessine depuis sa première colonne.
          if (clip && column !== clip.start) return null;

          const pattern = patternMap[clip?.patternId];
          const clipName = typeof clip?.name === "string" ? clip.name.trim() : "";
          const patternName = typeof pattern?.name === "string" ? pattern.name.trim() : "";

          return (
            <PlaylistCell
              key={clip ? `clip-${clip.id}` : `empty-${column}`}
              clip={clip}
              column={column}
              trackId={track.id}
              patternName={clip ? clipName || patternName || `P${clip.patternId}` : null}
              isSelected={clip?.patternId === currentPatternID}
              placePattern={placePattern}
              clearCell={clearCell}
              openPatternInEditor={openPatternInEditor}
              onResize={onResize}
              onResizePreview={setResizePreview}
              maxLength={clip ? getMaxClipLength(clip, track.grid, track.grid.length) : 0}
              onMove={onMove}
              onMovePreview={onMovePreview}
            />
          );
        })}

        {movePreview && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 z-10 rounded border border-violet-300 bg-violet-500/40"
            style={{
              left: `${(movePreview.start / grid.length) * 100}%`,
              width: `${(movePreview.length / grid.length) * 100}%`,
            }}
          />
        )}
      </div>
    </div>
  );
});

const Playlist = memo(() => {
  const patterns = useChannelStore(s => s.patterns);
  const setCurrentPatternID = useChannelStore(s => s.setCurrentPatternID);
  const pCols = useChannelStore(s => s.pCols);
  const pRows = useChannelStore(s => s.pRows);
  const playlistTracks = useChannelStore(s => s.playlistTracks);
  const getTrackClips = useChannelStore(s => s.getTrackClips);
  const currentPatternID = useChannelStore(s => s.currentPatternID);
  const selectedPatternId = useChannelStore(s => s.selectedPatternId);
  const clips = useChannelStore(s => s.clips);
  const automations = useChannelStore(s => s.automations);
  const updateAutomationPoint = useChannelStore(s => s.updateAutomationPoint);
  const playlistStepsPerColumn = useChannelStore(s => s.playlistStepsPerColumn) ?? 16;
  const totalSteps = pCols * playlistStepsPerColumn;

  const moveClip = useChannelStore(s => s.moveClip);
  const [movePreview, setMovePreview] = useState(null);
  const resizeClip = useChannelStore(s => s.resizeClip);

  const minimum = useMemo(() => playlistMinimum(clips), [clips]);
  const multiDrawing = useChannelStore(s => s.multiDrawing);
  const setMultiDrawing = useChannelStore(s => s.setMultiDrawing);
  const placeSomeClips = useChannelStore(s => s.placeSomeClips);
  const numberOfClipsToPlace = useChannelStore(s => s.numberOfClipsToPlace);
  const setNumberOfClipsToPlace = useChannelStore(s => s.setNumberOfClipsToPlace);

  const setPWidth = useChannelStore(s => s.setPCols);
  const setPHeight = useChannelStore(s => s.setPRows);
  const setSelectedPatternId = useChannelStore(s => s.setSelectedPatternId);
  const placePatternRaw = useChannelStore(s => s.placeClip);
  const clearCellRaw = useChannelStore(s => s.removeClip);
  const clearAllCells = useChannelStore(s => s.clearAllCells);
  const renameTracks = useChannelStore(s => s.renameTrack);

  const isDragging = useChannelStore(s => s.isDragging);
  const isDraggingRef = useRef(false);
  const startSelection = useChannelStore(s => s.startSelection);
  const selectedIds = useChannelStore(s => s.selectedIds);
  const setSelection = useChannelStore(s => s.setSelection);
  const clearSelection = useChannelStore(s => s.clearSelection);
  const stopSelection = useChannelStore(s => s.stopSelection);
  const holdTimer = useRef(null);
  const didHoldHeader = useRef(false);

  const placeCapturedClips = useChannelStore(s => s.placeCapturedClips);
  const hasCapture = useChannelStore(s => (s.capturedClips?.length ?? 0) > 0);
  const [isPlacingCapture, setIsPlacingCapture] = useState(false);
  const [placementError, setPlacementError] = useState("");
  const isPlacing = isPlacingCapture && hasCapture;

  const { colorsComponent } = useGlobalColorContext();
  const { currentStep, isPlaying, playFromColumn } = useTransport();

  useEffect(() => {
    isDraggingRef.current = isDragging;
  }, [isDragging]);

  const tracksWithGrid = useMemo(
    () => playlistTracks.map(track => ({ ...track, grid: getTrackClips(track.id) })),
    [playlistTracks, getTrackClips, clips, pCols]
  );

  const openPatternInEditor = useCallback(
    patternId => setCurrentPatternID(patternId),
    [setCurrentPatternID]
  );

  const changeCapturePlacement = useCallback(active => {
    setIsPlacingCapture(active);
    setPlacementError("");
  }, []);

  const placePattern = useCallback((row, column) => {
    if (!isPlacing) {
      const place = multiDrawing ? placeSomeClips : placePatternRaw;
      place(row, column, selectedPatternId);
      return;
    }

    if (placeCapturedClips(row, column)) {
      changeCapturePlacement(false);
    } else {
      setPlacementError("Placement impossible ici. Essaie une autre cellule.");
    }
  }, [
    isPlacing,
    placeCapturedClips,
    placePatternRaw,
    multiDrawing,
    placeSomeClips,
    selectedPatternId,
    changeCapturePlacement,
  ]);

  const clearCell = useCallback(
    (row, column) => clearCellRaw(row, column),
    [clearCellRaw]
  );

  function handleMouseDown(event, headerIdx) {
    if (event.button !== 0) return;

    didHoldHeader.current = false;
    clearTimeout(holdTimer.current);

    const col = Math.floor(headerIdx / HEADER_PER_COL);
    holdTimer.current = setTimeout(() => {
      didHoldHeader.current = true;
      setSelection(col, col);
    }, 300);
  }

  function handleMouseEnter(headerIdx) {
    if (!isDraggingRef.current) return;

    const col = Math.floor(headerIdx / HEADER_PER_COL);
    const from = Math.min(startSelection ?? col, col);
    const to = Math.max(startSelection ?? col, col);
    setSelection(from, to);
  }

  useEffect(() => {
    const stop = () => {
      clearTimeout(holdTimer.current);
      stopSelection();
    };

    document.addEventListener("mouseup", stop);

    return () => {
      clearTimeout(holdTimer.current);
      document.removeEventListener("mouseup", stop);
    };
  }, [stopSelection]);

  const headerRow = useMemo(() => {
    const totalHeaderCells = pCols * HEADER_PER_COL;

    return (
      <div
        style={{
          borderColor: colorsComponent.Border,
          backgroundColor: colorsComponent.Background,
        }}
        className="ruler sticky top-0 z-20 flex shrink-0 border-b"
        title="Click to play · Hold and drag to select · Double-click to clear selection"
      >
        <div
          style={{
            borderColor: colorsComponent.Border,
            backgroundColor: colorsComponent.Background,
            color: colorsComponent.Text,
          }}
          className="sticky left-0 z-10 w-(--playlist-label-width) shrink-0 border-r px-2 text-xs leading-6"
        >
          Tracks
        </div>

        {Array.from({ length: totalHeaderCells }, (_, index) => {
          const col = Math.floor(index / HEADER_PER_COL);
          const isColStart = index % HEADER_PER_COL === 0;
          const isColSel = selectedIds.includes(col);

          return (
            <div
              key={index}
              onMouseDown={event => handleMouseDown(event, index)}
              onMouseEnter={() => handleMouseEnter(index)}
              onClick={event => {
                if (didHoldHeader.current || event.detail !== 1) return;
                playFromColumn(col);
              }}
              onDoubleClick={clearSelection}
              style={{ width: `calc(var(--playlist-column-width) / ${HEADER_PER_COL})` }}
              className={`
                relative flex h-6 shrink-0 cursor-pointer select-none items-center justify-center border-r text-xs
                ${isColStart ? "border-r-gray-500 bg-gray-800" : "border-r-gray-700"}
                ${isColSel ? "text-white" : "text-gray-400"}
              `}
            >
              {isColStart ? col + 1 : ""}
              {isColSel && (
                <div
                  className="absolute bottom-0 left-0 right-0 bg-red-500"
                  style={{ height: 2 }}
                />
              )}
            </div>
          );
        })}
      </div>
    );
  }, [
    pCols, selectedIds, colorsComponent, startSelection,
    setSelection, clearSelection, playFromColumn,
  ]);

  const patternMap = useMemo(() => {
    const map = Object.create(null);
    for (const pattern of patterns) map[pattern.id] = pattern;
    return map;
  }, [patterns]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        style={{
          backgroundColor: colorsComponent.Background,
          borderColor: colorsComponent.Border,
        }}
        className="toolbar playlist-bar"
      >
        <h2 style={{ color: colorsComponent.Text }} className="text-sm font-semibold">
          <LuListMusic />Playlist
        </h2>

        <label
          className="flex min-w-24 flex-1 items-center gap-1 text-xs"
          title={`Playlist columns · Minimum ${minimum.cols} to keep all clips visible`}
        >
          <RxWidth aria-hidden="true" size={14} />
          <input
            type="range"
            min={minimum.cols}
            max={Math.max(128, pCols)}
            value={pCols}
            onChange={event => setPWidth(Number(event.target.value))}
            aria-label="Playlist columns"
            className="min-w-0 flex-1"
          />
          <span className="min-w-6 text-right tabular-nums">{pCols}</span>
        </label>

        <label
          className="flex min-w-24 flex-1 items-center gap-1 text-xs"
          title={`Playlist tracks · Minimum ${minimum.rows} to keep all clips visible`}
        >
          <RxHeight aria-hidden="true" size={14} />
          <input
            type="range"
            min={minimum.rows}
            max={Math.max(32, pRows)}
            value={pRows}
            onChange={event => setPHeight(Number(event.target.value))}
            aria-label="Playlist tracks"
            className="min-w-0 flex-1"
          />
          <span className="min-w-6 text-right tabular-nums">{pRows}</span>
        </label>

        <div
          aria-label="Patterns"
          className="flex min-w-16 flex-[2] items-center gap-1 overflow-x-auto py-0.5"
        >
          {patterns.map(pattern => (
            <button
              key={pattern.id}
              type="button"
              title={`${pattern.name} · Double-click to edit`}
              aria-pressed={selectedPatternId === pattern.id}
              onClick={() => setSelectedPatternId(pattern.id)}
              onDoubleClick={() => openPatternInEditor(pattern.id)}
              className={`max-w-32 shrink-0 truncate rounded! px-2! py-0.5! text-xs! ${
                selectedPatternId === pattern.id
                  ? "bg-blue-600 text-white"
                  : "bg-gray-700 text-gray-300 hover:bg-gray-600"
              }`}
            >
              {pattern.name}
            </button>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 text-xs">
          <label className="flex items-center gap-1 whitespace-nowrap">
            <input
              type="checkbox"
              checked={multiDrawing}
              onChange={event => setMultiDrawing(event.target.checked)}
            />
            Multi-draw
          </label>
          <input
            type="number"
            min={1}
            max={128}
            step={1}
            disabled={!multiDrawing}
            value={numberOfClipsToPlace}
            onChange={event => setNumberOfClipsToPlace(event.target.valueAsNumber)}
            aria-label="Clips per click"
            title="Clips per click"
            className="h-6 w-12 rounded border border-gray-600 bg-gray-800 px-1 text-white disabled:opacity-50"
          />
          <button onClick={clearAllCells}> <PiTrash size={20} title="Delete All Clips" /></button>
        </div>

        <PatternPicker
          isPlacing={isPlacing}
          onPlacingChange={changeCapturePlacement}
          placementError={isPlacing ? placementError : ""}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div
          className="relative flex min-h-full w-full flex-col"
          style={{
            minWidth: LABEL_WIDTH + pCols * MIN_COLUMN_WIDTH,
            "--playlist-label-width": `${LABEL_WIDTH}px`,
            "--playlist-column-width": `calc((100% - var(--playlist-label-width)) / ${pCols})`,
          }}
        >
          <Playhead
            step={currentStep}
            patternLength={playlistStepsPerColumn}
            isPlaying={isPlaying}
          />

          {headerRow}

          <div className="overflow-auto max-h-30">
            <AutomationLanes
              automations={automations}
              totalSteps={totalSteps}
              colors={colorsComponent}
              onCommit={updateAutomationPoint}
            />
          </div>

          {tracksWithGrid.map(track => (
            <TrackRow
              key={track.id}
              track={track}
              onMove={moveClip}
              onMovePreview={setMovePreview}
              movePreview={movePreview?.track === track.id ? movePreview : null}
              onResize={resizeClip}
              patternMap={patternMap}
              currentPatternID={currentPatternID}
              colorsComponent={colorsComponent}
              placePattern={placePattern}
              clearCell={clearCell}
              openPatternInEditor={openPatternInEditor}
              renameTracks={renameTracks}
            />
          ))}
        </div>
      </div>
    </div>
  );
});

export default Playlist;