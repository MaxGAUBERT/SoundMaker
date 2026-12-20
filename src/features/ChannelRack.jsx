import { useStepsSlider } from "../hooks/useStepsSlider";
import { useState, useRef, useMemo, useCallback, memo } from "react";
import { useChannelStore } from "../stores/useChannelStore/useChannelStore";
import { useTransport } from "../Contexts/features/TransportContext";
import { useGlobalColorContext } from "../Contexts/UI/GlobalColorContext";
import { IoAddOutline } from "react-icons/io5";
import { MdClearAll, MdDelete } from "react-icons/md";
import { LuGrid2X2, LuGripVertical } from "react-icons/lu";
import { FaClone, FaFileAudio, FaFill, FaVolumeMute, FaVolumeUp } from "react-icons/fa";
import { getFXSlots, MAX_INSERT_SLOT } from "./FXChain/fxSettings";
import { BiRename } from "react-icons/bi";

const iconButtonClass = "inline-grid size-7 shrink-0 place-items-center rounded! p-0! text-sm! hover:bg-gray-700 hover:text-white disabled:opacity-30";

const StepsSlider = memo(function StepsSlider({ width }) {
  const setWidth = useChannelStore(s => s.setWidth);
  const slider = useStepsSlider(width, setWidth);

  return (
    <div className="flex min-w-24 flex-1 items-center gap-1.5">
      <input
        type="range"
        min={16}
        max={1024}
        {...slider}
        aria-label="Pattern length in steps"
        className="min-w-0 flex-1"
      />
      <span className="min-w-11 whitespace-nowrap text-right font-mono text-xs">
        {slider.value} steps
      </span>
    </div>
  );
});

const Cell = memo(({ value, index, playing, onToggle, onFill, onClear }) => {
  return (
    <button
      type="button"
      aria-label={`Step ${index + 1}`}
      aria-pressed={!!value}
      onClick={(e) => {
        if (e.shiftKey) onFill(index);
        else onToggle(index);
      }}
      onContextMenu={(e) => { e.preventDefault(); onClear(index); }}
      className="pad"
      data-playing={playing}
    />
  );
});


const StepsGrid = memo(function StepsGrid({ grid, width, onToggle, onFill, onClear }) {
  const { currentStep, isPlaying, mode } = useTransport();
  const activeStep = isPlaying && mode === "pattern" ? currentStep : -1;
  const visibleSteps = useMemo(() => grid.slice(0, width), [grid, width]);

  return (
    <div className="pads grid" style={{ gridTemplateColumns: `repeat(${width}, minmax(14px, 1fr))` }}>
      {visibleSteps.map((value, index) => (
        <Cell
          key={index}
          value={value}
          index={index}
          playing={index === activeStep}
          onToggle={onToggle}
          onFill={onFill}
          onClear={onClear}
        />
      ))}
    </div>
  );
});

const ChannelRow = memo(({ ch, index, currentPatternID, width,
  colorsComponent, canDelete, isDragging, dragOverIndex, dragIndexRef,
  toggleCell, fillSteps, clearCell, renameChannel, loadSample, deleteChannel, 
  moveChannel, setDragOverIndex, setIsDragging, updateDuration, updateMute, clearSteps, fxSlot, updateFXSlot
}) => {
  
  const [renaming, setRenaming] = useState(false);
  const [fillValue, setFillValue] = useState(4);
  const [slotDraft, setSlotDraft] = useState(null);
  const selected = useChannelStore(s => s.currentChannelID === ch.id);
  const setCurrentChannelID = useChannelStore(s => s.setCurrentChannelID);

  function confirmRename(event) {
    const name = event.currentTarget.value.trim();
    if (name && name !== ch.name) renameChannel(ch.id, name);
    setRenaming(false);
  }

  function handleDragStart(e) {
    dragIndexRef.current = index;
    setIsDragging(true);
    e.dataTransfer.effectAllowed = "move";  
    e.dataTransfer.setData("text/plain", index);
  }

  function handleDrop(e) {
    e.preventDefault();
    const fromIndex = dragIndexRef.current;
    if (fromIndex === null || fromIndex === index) return;  
    moveChannel(fromIndex, index);
    dragIndexRef.current = null;
    setDragOverIndex(null);
    setIsDragging(false);
  }

  const onToggle = useCallback(
    step => toggleCell(currentPatternID, ch.id, step),
    [toggleCell, currentPatternID, ch.id]
  );
  const onFill = useCallback(
    step => fillSteps(currentPatternID, ch.id, step, fillValue, true),
    [fillSteps, currentPatternID, ch.id, fillValue]
  );
  const onClear = useCallback(
    step => clearCell(currentPatternID, ch.id, step),
    [clearCell, currentPatternID, ch.id]
  );


  return (
    <div
      role="group"
      aria-label={ch.name}
      data-selected={selected}
      style={{ "--channel": ["#b19aff", "#65daca", "#f7b76c", "#ee8fb7", "#82baff"][index % 5] }}
      draggable={!renaming}
      onDragStart={handleDragStart}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
      onDragEnter={() => setDragOverIndex(index)}
      onDragLeave={() => setDragOverIndex(null)}
      onDragEnd={() => { dragIndexRef.current = null; setDragOverIndex(null); setIsDragging(false); }}
      onDrop={handleDrop}
      className={`
        channel border transition-colors
        ${isDragging && dragOverIndex === index ? 'border-blue-400 bg-blue-900/30' : 'border-transparent'}
        ${dragIndexRef.current === index ? 'opacity-50' : 'opacity-100'}
      `}
    >
      <div className="channel-tools">
      <LuGripVertical className="grip" />
      {renaming ? (
        <input
          type="text"
          aria-label={`Rename ${ch.name}`}
          defaultValue={ch.name}
          onFocus={event => event.currentTarget.select()}
          onBlur={confirmRename}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key !== "Enter" && event.key !== "Escape") return;
            event.preventDefault();
            if (event.key === "Escape") event.currentTarget.value = ch.name;
            event.currentTarget.blur();
          }}
          autoFocus
          style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
          className="channel-name h-7 rounded px-1.5 text-xs"
        />
        
      ) : (
        <button
          aria-pressed={selected}
          onDoubleClick={() => setRenaming(true)}
          onKeyDown={event => {
            if (event.key === "F2") setRenaming(true);
          }}
          onClick={(e) => {
            e.stopPropagation();
            setCurrentChannelID(ch.id)
          }}
          onMouseUp={(e) => e.stopPropagation()}
          style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
          className="h-7 channel-name cursor-pointer truncate rounded px-1.5 text-xs leading-7"
          title={ch.name + " · Double-click or press F2 to rename"}
        >
          {ch.name}
        </button>
      )}

      <label className={iconButtonClass + " cursor-pointer focus-within:ring-2 focus-within:ring-blue-500"} title="Load sample">
        <FaFileAudio aria-hidden="true" />
        <input
          type="file"
          accept="audio/*"
          aria-label={`Load sample for ${ch.name}`}
          onChange={(e) => loadSample(e, currentPatternID, ch.id)}
          className="sr-only"
        />
      </label>

      <button
        type="button"
        aria-label={`Mute ${ch.name}`}
        aria-pressed={ch.muted}
        title={ch.muted ? "Unmute channel" : "Mute channel"}
        onClick={() => updateMute(currentPatternID, ch.id, !ch.muted)}
        className={iconButtonClass + (ch.muted ? " text-red-400" : "")}
      >
        {ch.muted ? <FaVolumeMute /> : <FaVolumeUp />}
      </button>

      <span className="tool-label">Note</span>
      <select
        value={ch.duration ?? "4n"}
        aria-label="Note duration"
        title="Note duration"
        className="h-7 w-12 shrink-0 rounded bg-gray-800 px-1 text-xs text-white"
        onChange={(e) => {
          const v = e.target.value;
          updateDuration(currentPatternID, ch.id, v);
        }}
      >
        {["1m", "1n", "2n", "4n", "8n", "16n", "32n"].map(n =>
          <option className="hover:bg-gray-500 bg-gray-800" key={n} value={n}>{n}</option>
        )}
      </select>

      <span className="tool-label">FX</span>
      <input
        placeholder="FX"
        type="number"
        min={1}
        max={MAX_INSERT_SLOT}
        value={slotDraft ?? fxSlot ?? ""}
        aria-label={`Slot FX — ${ch.name}`}
        aria-invalid={slotDraft !== null && slotDraft !== ""}
        title={slotDraft ? "Choose a free insert between 1 and 100" : "Assign to a free slot"}
        onChange={event => {
          const value = event.target.value;
          const accepted = value !== "" && updateFXSlot(ch.id, Number(value));
          setSlotDraft(accepted ? null : value);
        }}
        onBlur={() => setSlotDraft(null)}
        onKeyDown={event => {
          if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
        }}
        style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
        className="h-7 w-12 shrink-0 rounded px-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red-500"
      />

      <div className="flex shrink-0 items-center gap-0.5">
        <span className="tool-label">Fill</span>
        <select
          value={fillValue}
          aria-label="Fill interval"
          title="Fill interval"
          onChange={(e) => {
            const v = e.target.value;
            setFillValue(isNaN(Number(v)) ? v : Number(v));
          }}
          style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
          className="h-7 w-12 rounded px-1 text-xs"
        >
          {[4, 8, 12, 16, 32, 64, "1/2", "1/4", "1/8"].map(n =>
            <option key={n} value={n}>{n}</option>
          )}
        </select>

        <button
          onClick={() => onFill(0)}
          type="button"
          className={iconButtonClass}
          title={`Fill every ${fillValue} steps`}
        >
          <FaFill className="text-sm" />
        </button>

        <button
          onClick={() => clearSteps(currentPatternID, ch.id)}
          type="button"
          className={iconButtonClass}
          title="Clear visible steps"
        >
          <MdClearAll className="text-sm" />
        </button>

        <button
          disabled={!canDelete}
          title={canDelete ? "Delete channel" : "Minimum 2 channels required"}
          onClick={() => deleteChannel(ch.id)}
          type="button"
          aria-label="Delete channel"
          className={iconButtonClass + " hover:text-red-400"}
        >
          <MdDelete className="text-sm" />
        </button>
      </div>

      </div>
      <StepsGrid grid={ch.grid} width={width} onToggle={onToggle} onFill={onFill} onClear={onClear} />
    </div>
  );
});

// ── Composant principal ───────────────────────────────────────────────────────
export default function ChannelRack() {

  const width            = useChannelStore(s => s.width);
  const patterns         = useChannelStore(s => s.patterns);
  const currentPatternID = useChannelStore(s => s.currentPatternID);
  const currentPattern   = useChannelStore(s => s.getCurrentPattern());
  const [showRename, setShowRename] = useState(false);
  const setCurrentPatternID  = useChannelStore(s => s.setCurrentPatternID);
  const toggleCell           = useChannelStore(s => s.toggleCell);
  const clearCell            = useChannelStore(s => s.clearCell);
  const renameChannel        = useChannelStore(s => s.renameChannel);
  const handleAddChannel     = useChannelStore(s => s.handleAddChannel);
  const handleAddPattern     = useChannelStore(s => s.handleAddPattern);
  const handleClonePattern = useChannelStore(s => s.handleClonePattern);
  const handleRenamePattern = useChannelStore(s => s.handleRenamePattern)
  const deletePattern = useChannelStore(s => s.deletePattern);
  const loadSample           = useChannelStore(s => s.loadSample);
  const moveChannel          = useChannelStore(s => s.moveChannel);
  const deleteChannel        = useChannelStore(s => s.deleteChannel);
  const fillSteps           = useChannelStore(s => s.fillSteps);
  const updateDuration      = useChannelStore(s => s.updateDuration);
  const updateMute          = useChannelStore(s => s.updateMute);
  const clearSteps          = useChannelStore(s => s.clearSteps);
  const updateFXSlot         = useChannelStore(s => s.updateFXSlot);
  const fxSlots = useMemo(() => getFXSlots(patterns), [patterns]);
  const { colorsComponent } = useGlobalColorContext();

  const dragIndexRef = useRef(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [isDragging, setIsDragging]       = useState(false);

  const canDelete = currentPattern?.ch.length > 1;

  return (
    <div className="flex h-full min-h-0 overflow-x-auto flex-col">
      {/* Header fixe */}
      <div style={{ backgroundColor: colorsComponent.Background, borderColor: colorsComponent.Border }} className="toolbar rack-bar">
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          <h2 style={{ color: colorsComponent.Text }} className="mr-1 text-sm font-semibold"><LuGrid2X2 />Channel Rack</h2>

          <select
            value={currentPatternID}
            onChange={e => {
              setCurrentPatternID(Number(e.target.value));
            }}
            onMouseUp={e => e.stopPropagation()} 
            style={{ backgroundColor: colorsComponent.Background, color: colorsComponent.Text }}
            aria-label="Current pattern"
            className="h-7 min-w-0 max-w-36 rounded px-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {patterns.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>

          <button onClick={handleAddPattern} title="Add patterns" style={{color: colorsComponent.Button}} className={iconButtonClass}>
            <IoAddOutline />
          </button>

          <button onClick={handleClonePattern} title="Clone pattern" style={{color: colorsComponent.Button}} className={iconButtonClass}>
            <FaClone />
          </button>

          {currentPattern && (
            showRename ? (
              <input
                key={currentPattern.id}
                type="text"
                aria-label="Pattern name"
                className="h-7 w-28 rounded px-1 text-xs"
                defaultValue={currentPattern.name ?? ""}
                autoFocus
                onBlur={(e) => {
                  handleRenamePattern(currentPattern.id, e.currentTarget.value);
                  setShowRename(false);
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;

                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }

                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.currentTarget.value = currentPattern.name ?? "";
                    e.currentTarget.blur();
                  }
                }}
              />
            ) : (
              <button type="button" title="Rename pattern" className={iconButtonClass} onClick={() => setShowRename(true)}>
                <BiRename />
              </button>
            )
          )}

          <button onClick={() => deletePattern(currentPatternID)} title="Delete pattern" style={{color: colorsComponent.Button}} className={iconButtonClass}>
            <MdDelete />
          </button>

        </div>

        <StepsSlider width={width} />
        {currentPattern && (
          <button type="button" onClick={handleAddChannel} title="Add channel" className="add-channel">
            <IoAddOutline /><span>Channel</span>
          </button>
        )}
      </div>

      {/* Contenu scrollable */}
      <div className="rack-scroll min-h-0 flex-1 overflow-auto">
        {currentPattern && (
          <div className="channels grid min-h-full">
            {currentPattern.ch.map((ch, index) => (
              <ChannelRow
                key={ch.id}
                ch={ch}
                index={index}
                currentPatternID={currentPatternID}
                width={width}
                colorsComponent={colorsComponent}
                canDelete={canDelete}
                isDragging={isDragging}
                dragOverIndex={dragOverIndex}
                dragIndexRef={dragIndexRef}
                toggleCell={toggleCell}
                fillSteps={fillSteps}
                clearCell={clearCell}
                renameChannel={renameChannel}
                loadSample={loadSample}
                deleteChannel={deleteChannel}
                moveChannel={moveChannel}
                setDragOverIndex={setDragOverIndex}
                setIsDragging={setIsDragging}
                updateDuration={updateDuration}
                updateMute={updateMute}
                clearSteps={clearSteps}
                fxSlot={fxSlots.get(ch.id)}
                updateFXSlot={updateFXSlot}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
