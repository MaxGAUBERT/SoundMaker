import React, { useMemo, useCallback, useState, useEffect, memo, useRef } from "react";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";
import { useGlobalColorContext } from "../../Contexts/UI/GlobalColorContext";
import { RxWidth, RxHeight } from "react-icons/rx";
import { useTransport } from "../../Contexts/features/TransportContext";
import PatternPicker from "./PatternPicker";

const CELL_W = 128;
const LABEL_W = 80;
const HEADER_CELL_W = 32;
const HEADER_PER_COL = CELL_W / HEADER_CELL_W;

const Playhead = memo(({ step, patternLength, isPlaying }) => {
  if (!isPlaying) return null;

  const px = (step / patternLength) * CELL_W;
  return (
    <div
      className="absolute top-0 bottom-0 bg-green-500/30 pointer-events-none z-30"
      style={{ width: 2, transform: `translateX(${LABEL_W + px}px)` }}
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
        style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
        className="w-20 text-sm sticky left-0 z-10 px-2 py-1 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    );
  }

  return (
    <span
      onDoubleClick={startRename}
      style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
      className="w-20 text-sm sticky left-0 z-10 flex items-center cursor-pointer hover:bg-gray-700 transition-colors"
      title="Double-click to rename"
    >
      {track.name}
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
      style={{ width: CELL_W, height: 56 }}
      className={`
        border-r border-b cursor-pointer transition-all flex-shrink-0
        ${cIdx % 4 === 0 ? "border-r-gray-500" : "border-r-gray-700"}
        border-b-gray-700
        ${cellPatternId
          ? `bg-gradient-to-b from-green-500 to-green-600 hover:from-green-400 hover:to-green-500
             ${isSelected ? "ring-2 ring-blue-400 ring-inset" : ""}`
          : "bg-gray-800 hover:bg-gray-700"}
      `}
      title={patternName ?? "Empty"}
    >
      {patternName && (
        <div className="text-[10px] font-bold text-center leading-tight pt-1">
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
  <div className="flex hover:bg-gray-800/50">
    <TrackLabel track={track} colorsComponent={colorsComponent} renameTracks={renameTracks} />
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
  const renameTracks = useChannelStore(s => s.renameTrack);

  const isDragging = useChannelStore(s => s.isDragging);
  const isDraggingRef = useRef(false);
  const startSelection = useChannelStore(s => s.startSelection);
  const selectedIds = useChannelStore(s => s.selectedIds);
  const setSelection = useChannelStore(s => s.setSelection);
  const clearSelection = useChannelStore(s => s.clearSelection);
  const stopSelection = useChannelStore(s => s.stopSelection);
  const holdTimer = useRef(null);

  const placeCapturedClips = useChannelStore(s => s.placeCapturedClips);
  const hasCapture = useChannelStore(s => (s.capturedClips?.length ?? 0) > 0);
  const [isPlacingCapture, setIsPlacingCapture] = useState(false);
  const [placementError, setPlacementError] = useState("");
  const isPlacing = isPlacingCapture && hasCapture;

  useEffect(() => {
    isDraggingRef.current = isDragging;
  }, [isDragging]);

  const { colorsComponent } = useGlobalColorContext();
  const { currentStep, isPlaying, playFromColumn} = useTransport();
  const didHoldHeader = useRef(false);
  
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
    isPlacing, placeCapturedClips, placePatternRaw, multiDrawing, placeSomeClips,
    selectedPatternId, changeCapturePlacement,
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
        className="flex relative top-0 z-20 border-b"
      >
        <div
          style={{ minWidth: LABEL_W, borderColor: colorsComponent.Border, color: colorsComponent.Text }}
          className="border-r flex items-center justify-center text-xs flex-shrink-0"
        />
        {Array.from({ length: totalHeaderCells }, (_, index) => {
          const col = Math.floor(index / HEADER_PER_COL);
          const isColStart = index % HEADER_PER_COL === 0;
          const isColSel = selectedIds.includes(col);

          return (
            <div
              key={index}
              onMouseDown={(e) => handleMouseDown(e, index)}
              onMouseEnter={() => handleMouseEnter(index)}
              onClick={(event) => {
                if (didHoldHeader.current || event.detail !== 1) return;
                playFromColumn(col);
              }}
              onDoubleClick={clearSelection}
              style={{ width: HEADER_CELL_W }}
              className={`
                h-8 text-xs flex items-center justify-center border-r cursor-pointer select-none relative flex-shrink-0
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
    <div className="flex flex-col h-full">
      <div
        style={{ backgroundColor: colorsComponent.Background, borderColor: colorsComponent.Border }}
        className="p-3 border-b flex-shrink-0"
      >
        <h2 style={{ color: colorsComponent.Text }} className="font-semibold text-lg mb-3">
          Playlist
        </h2>

        <div className="grid grid-cols-8 gap-4 mb-3">
          <div>
            <label style={{ color: colorsComponent.Text }} className="text-xs block mb-1">
              <RxWidth size={15} />: {pCols}
            </label>
            <input
              type="range"
              min={8}
              max={128}
              value={pCols}
              onChange={event => setPWidth(Number(event.target.value))}
              className="w-full"
            />
          </div>
          <div>
            <label style={{ color: colorsComponent.Text }} className="text-xs block mb-1">
              <RxHeight size={15} />: {pRows}
            </label>
            <input
              type="range"
              min={4}
              max={32}
              value={pRows}
              onChange={event => setPHeight(Number(event.target.value))}
              className="w-full"
            />
          </div>
          <div className="flex gap-2 flex-row overflow-auto w-120">
          <span className="text-gray-400 text-xs">Patterns:</span>
          {patterns.map(pattern => (
            <button
              key={pattern.id}
              onClick={() => setSelectedPatternId(pattern.id)}
              onDoubleClick={() => openPatternInEditor(pattern.id)}
              className={`px-3 py-1 rounded text-xs transition-all ${
                selectedPatternId === pattern.id
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-500/50"
                  : "bg-gray-700 text-gray-300 hover:bg-gray-600"
              }`}
            >
              {`Pattern ${pattern.name}`}
            </button>
          ))}
        </div>
        </div>
        <div className="mt-2">
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-gray-200">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={multiDrawing}
                onChange={event => setMultiDrawing(event.target.checked)}
              />
              Multi Drawing
            </label>
            <label className="flex items-center gap-2">
              Clips per click
              <input
                type="number"
                min={1}
                max={128}
                step={1}
                disabled={!multiDrawing}
                value={numberOfClipsToPlace}
                onChange={event => setNumberOfClipsToPlace(event.target.valueAsNumber)}
                className="w-16 rounded border border-gray-600 bg-gray-800 px-2 py-1 disabled:opacity-50"
              />
            </label>
            <PatternPicker
            isPlacing={isPlacing}
            onPlacingChange={changeCapturePlacement}
            placementError={isPlacing ? placementError : ""}
          />
          </div>
        </div>

        <div style={{ color: colorsComponent.Text }} className="text-[10px] mt-2">
          Left click: place | Click: play from position | Click + hold: song selection | Double click header: clear selection | Right click: remove | Double click cell: edit
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <div className="relative inline-block min-w-full">
          <Playhead step={currentStep} patternLength={width} isPlaying={isPlaying} />
          {headerRow}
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