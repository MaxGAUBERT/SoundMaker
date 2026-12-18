import React, { useMemo, useCallback, useState, useEffect, memo, useRef } from "react";
import { LuListMusic } from "react-icons/lu";
import { RxWidth, RxHeight } from "react-icons/rx";
import { playlistMinimum } from "../../stores/useChannelStore/playlistActions";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";
import { useGlobalColorContext } from "../../Contexts/UI/GlobalColorContext";
import { useTransport } from "../../Contexts/features/TransportContext";
import PatternPicker from "./PatternPicker";
import AutomationLanes from "./AutomationLanes";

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
  cellPatternId,
  cIdx,
  rIdx,
  patternName,
  isSelected,
  placePattern,
  clearCell,
  openPatternInEditor,
}) => {
  const onClick = useCallback(event => {
    if (event.detail <= 1) placePattern(rIdx, cIdx);
  }, [placePattern, rIdx, cIdx]);

  const onContextMenu = useCallback(event => {
    event.preventDefault();
    clearCell(rIdx, cIdx);
  }, [clearCell, rIdx, cIdx]);

  const onDoubleClick = useCallback(event => {
    if (cellPatternId) {
      event.stopPropagation();
      openPatternInEditor(cellPatternId);
    }
  }, [cellPatternId, openPatternInEditor]);

  return (
    <div
      onClick={onClick}
      onContextMenu={onContextMenu}
      onDoubleClick={onDoubleClick}
      className={`
        clip w-(--playlist-column-width) min-w-0 shrink-0 cursor-pointer border-r border-b transition-colors
        ${cIdx % 4 === 0 ? "border-r-gray-500" : "border-r-gray-700"}
        border-b-gray-700
        ${cellPatternId
          ? `bg-gradient-to-b from-green-500 to-green-600 hover:from-green-400 hover:to-green-500
             ${isSelected ? "ring-2 ring-green-400 ring-inset" : ""}`
          : "bg-gray-800 hover:bg-gray-700"}
      `}
      data-selected={isSelected}
      data-filled={!!cellPatternId}
      title={patternName
        ? `${patternName} · Right-click to remove · Double-click to edit`
        : "Click to place a clip"}
    >
      {patternName && (
        <div className="truncate px-1 pt-1 text-center text-xs font-semibold">
          {patternName}
        </div>
      )}
    </div>
  );
});

const TrackRow = memo(({
  track,
  rIdx,
  patternMap,
  currentPatternID,
  colorsComponent,
  placePattern,
  clearCell,
  openPatternInEditor,
  renameTracks,
}) => (
  <div className="track flex min-h-8 flex-1 hover:bg-gray-800/50">
    <TrackLabel
      track={track}
      colorsComponent={colorsComponent}
      renameTracks={renameTracks}
    />

    {track.grid.map((clip, cIdx) => {
      const pattern = patternMap[clip?.patternId];
      const clipName = typeof clip?.name === "string" ? clip.name.trim() : "";
      const patternName = typeof pattern?.name === "string" ? pattern.name.trim() : "";

      return (
        <PlaylistCell
          key={`${track.id}-${cIdx}`}
          cellPatternId={clip?.patternId}
          cIdx={cIdx}
          rIdx={rIdx}
          patternName={clip ? clipName || patternName || `P${clip.patternId}` : null}
          isSelected={clip?.patternId === currentPatternID}
          placePattern={placePattern}
          clearCell={clearCell}
          openPatternInEditor={openPatternInEditor}
        />
      );
    })}
  </div>
));

const Playlist = memo(() => {
  const patterns = useChannelStore(s => s.patterns);
  const setCurrentPatternID = useChannelStore(s => s.setCurrentPatternID);
  const width = useChannelStore(s => s.width);
  const pCols = useChannelStore(s => s.pCols);
  const pRows = useChannelStore(s => s.pRows);
  const playlistTracks = useChannelStore(s => s.playlistTracks);
  const getTrackClips = useChannelStore(s => s.getTrackClips);
  const currentPatternID = useChannelStore(s => s.currentPatternID);
  const selectedPatternId = useChannelStore(s => s.selectedPatternId);
  const clips = useChannelStore(s => s.clips);
  const automations = useChannelStore(s => s.automations);
  const updateAutomationPoint = useChannelStore(s => s.updateAutomationPoint);
  const playlistStepsPerColumn = useChannelStore(s => s.playlistStepsPerColumn);
  const totalSteps = pCols * playlistStepsPerColumn;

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

  const placePattern = useCallback((rIdx, cIdx) => {
    if (!isPlacing) {
      const place = multiDrawing ? placeSomeClips : placePatternRaw;
      place(rIdx, cIdx, selectedPatternId);
      return;
    }

    if (placeCapturedClips(rIdx, cIdx)) {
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
        style={{ borderColor: colorsComponent.Border, backgroundColor: colorsComponent.Background }}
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
                <div className="absolute bottom-0 left-0 right-0 bg-red-500" style={{ height: 2 }} />
              )}
            </div>
          );
        })}
      </div>
    );
  }, [pCols, selectedIds, colorsComponent, startSelection, setSelection, clearSelection, playFromColumn]);

  const patternMap = useMemo(() => {
    const map = Object.create(null);
    for (const pattern of patterns) map[pattern.id] = pattern;
    return map;
  }, [patterns]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        style={{ backgroundColor: colorsComponent.Background, borderColor: colorsComponent.Border }}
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

        <div aria-label="Patterns" className="flex min-w-16 flex-[2] items-center gap-1 overflow-x-auto py-0.5">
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
          <button onClick={clearAllCells}>Delete All</button>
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
          <Playhead step={currentStep} patternLength={playlistStepsPerColumn} isPlaying={isPlaying} />
          {headerRow}

          <div className="overflow-auto max-h-30">

          <AutomationLanes
            automations={automations}
            totalSteps={totalSteps}
            colors={colorsComponent}
            onCommit={updateAutomationPoint}
          />

          </div>

          {tracksWithGrid.map((track, rIdx) => (
            <TrackRow
              key={track.id}
              track={track}
              rIdx={rIdx}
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