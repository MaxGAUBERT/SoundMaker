import { useState, useRef, useMemo, memo} from "react";
import { useChannelStore } from "../stores/useChannelStore/useChannelStore";
import { useTransport } from "../Contexts/features/TransportContext";
import { useGlobalColorContext } from "../Contexts/UI/GlobalColorContext";
import { IoAddCircle, IoAddOutline } from "react-icons/io5";
import { MdClearAll, MdDelete } from "react-icons/md";
import { BsBarChartSteps } from "react-icons/bs";
import { FaClone, FaFill } from "react-icons/fa";
import { getFXSlots, MAX_INSERT_SLOT } from "./FXChain/fxSettings";
import { BiRename } from "react-icons/bi";

const Cell = memo(({ value, index, currentStep, isPlaying, onToggle, onFill, onClear }) => {
  const state = useTransport();
  
  return (
    <div
      onClick={(e) => {
        if (e.shiftKey) onFill();
        else onToggle();
      }}
      onContextMenu={(e) => { e.preventDefault(); onClear(); }}
      className={`
        w-5 h-8 cursor-pointer transition-all
        ${index === currentStep && isPlaying && state.mode === "pattern" ? 'ring-2 ring-green-500' : ''}
        ${index === currentStep && !isPlaying ? 'ring-2 ring-red-500'   : ''}
        ${index % 4 === 0 ? 'ml-1' : ''}
        ${value
          ? "bg-green-500 hover:bg-green-400 shadow-md shadow-green-500/25"
          : "bg-gray-700 hover:bg-gray-600 border border-gray-600"
        }
      `}
    />
  );
});


const ChannelRow = memo(({ ch, index, currentPatternID, currentStep, isPlaying,
  colorsComponent, canDelete, isDragging, dragOverIndex, dragIndexRef,
  toggleCell, fillSteps, clearCell, renameChannel, loadSample, deleteChannel, 
  moveChannel, setDragOverIndex, setIsDragging, updateDuration, updateMute, clearSteps, fxSlot, updateFXSlot
}) => {
  
  const [renamingChannelId, setRenamingChannelId] = useState(null);
  const [newName, setNewName] = useState("");
  const [fillValue, setFillValue] = useState(4);
  const [slotDraft, setSlotDraft] = useState(null);
  const setCurrentChannelID = useChannelStore(s => s.setCurrentChannelID);

  function startRename() { setRenamingChannelId(ch.id); setNewName(ch.name); }

  function confirmRename() {
    if (newName.trim()) renameChannel(ch.id, newName.trim());
    setRenamingChannelId(null); setNewName("");
  }

 
  function cancelRename() { setRenamingChannelId(null); setNewName(""); }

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

  const duration = useChannelStore(s =>
    s.patterns
     .find(p => p.id === currentPatternID)
     ?.ch.find(c => c.id === ch.id)
     ?.duration ?? "4n"
  );


  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
      onDragEnter={() => setDragOverIndex(index)}
      onDragLeave={() => setDragOverIndex(null)}
      onDragEnd={() => { dragIndexRef.current = null; setDragOverIndex(null); setIsDragging(false); }}
      onDrop={handleDrop}
      className={`
        flex gap-1 mb-2 rounded transition-all
        ${isDragging && dragOverIndex === index ? 'border-2 border-blue-400 bg-blue-900/30' : 'border-2 border-transparent'}
        ${dragIndexRef.current === index ? 'opacity-50' : 'opacity-100'}
      `}
    >
      {/* Label / rename */}
      {renamingChannelId === ch.id ? (
        <input
          type="text" value={newName} onChange={(e) => setNewName(e.target.value)}
          onBlur={confirmRename}
          onKeyDown={(e) => { if (e.key === 'Enter') confirmRename(); if (e.key === 'Escape') cancelRename(); }}
          autoFocus
          style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
          className="w-24 text-sm sticky left-0 z-10 px-2 py-1 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        
      ) : (
        <span
          onDoubleClick={startRename}
          onClick={(e) => {
            e.stopPropagation();
            setCurrentChannelID(ch.id)
          }}
          onMouseUp={(e) => e.stopPropagation()}
          style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
          className="w-24 text-sm sticky left-0 z-10 flex items-center px-2 cursor-pointer hover:bg-gray-700 rounded transition-colors"
          title="Double-click to rename"
        >
          {ch.name}
        </span>
      )}

      <input
        type="file" accept="audio/*" title="Load Sample"
        onChange={(e) => loadSample(e, currentPatternID, ch.id)}
        style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
        className="text-xs file:mr-2 file:py-1 file:px-2 file:rounded file:border-1 file:text-xs file:bg-gray-700 file:text-white hover:file:bg-gray-600"
      />

      <div>
         <input type="checkbox" title="toggle mute" checked={ch.muted} 
       onChange={(e) => updateMute(currentPatternID, ch.id, e.target.checked)} 
       />
      <span className="text-[9px] leading-none mt-0.5"> {ch.muted ? "muted" : "unmuted"} </span>
      </div>

      <select
        value={duration}
        onChange={(e) => {
          const v = e.target.value;
          updateDuration(currentPatternID, ch.id, v);
        }}
      >
        {["1m", "1n", "2n", "4n", "8n", "16n", "32n"].map(n =>
          <option className="hover:bg-gray-500 bg-gray-800" key={n} value={n}>{n}</option>
        )}
      </select>

      <input
        type="number"
        min={1}
        max={MAX_INSERT_SLOT}
        value={slotDraft ?? fxSlot ?? ""}
        aria-label={`Slot FX — ${ch.name}`}
        aria-invalid={slotDraft !== null && slotDraft !== ""}
        title={slotDraft ? "Choisis un insert libre entre 1 et 100" : "Assigner à un insert FX libre"}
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
        className="w-16 shrink-0 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red-500"
      />
    
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <select
          value={fillValue}
          onChange={(e) => {
            const v = e.target.value;
            setFillValue(isNaN(Number(v)) ? v : Number(v));
          }}
          style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
          className="text-xs rounded px-1 py-0.5"
        >
          {[4, 8, 12, 16, 32, 64, "1/2", "1/4", "1/8"].map(n =>
            <option key={n} value={n}>{n}</option>
          )}
        </select>

        <button
          onClick={() => fillSteps(currentPatternID, ch.id, 0, fillValue, true)}
          className="flex flex-col items-center text-gray-300 hover:text-white transition-colors"
          title={`Fill every ${fillValue} steps`}
        >
          <FaFill className="text-sm" />
          <span className="text-[9px] leading-none mt-0.5">Fill</span>
        </button>

        <button
          onClick={() => clearSteps(currentPatternID, ch.id)}
          className="flex flex-col items-center text-gray-300 hover:text-white transition-colors"
          title="Clear all steps"
        >
          <MdClearAll className="text-sm" />
          <span className="text-[9px] leading-none mt-0.5">Clear</span>
        </button>

        <button
          disabled={!canDelete}
          title={canDelete ? "Delete channel" : "Minimum 2 channels required"}
          onClick={() => deleteChannel(ch.id)}
          className="flex flex-col items-center text-gray-300 hover:text-red-500 transition-colors disabled:opacity-30"
        >
          <MdDelete className="text-sm" />
          <span className="text-[9px] leading-none mt-0.5">Del</span>
        </button>
      </div>
    </div>

      {/* Cellules */}
      <div className="flex gap-1">
        {ch.grid.map((cell, i) => (
          <Cell
            key={i}
            value={cell}
            index={i}
            currentStep={currentStep}
            isPlaying={isPlaying}
            onToggle={() => toggleCell(currentPatternID, ch.id, i)}
            fillSteps={() => fillSteps(currentPatternID, ch.id, i, fillValue, true)}
            onClear={() => clearCell(currentPatternID, ch.id, i)}
          />
        ))}
      </div>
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
  const setWidth             = useChannelStore(s => s.setWidth);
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
  const { isPlaying, currentStep } = useTransport();

  const dragIndexRef = useRef(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [isDragging, setIsDragging]       = useState(false);

  const canDelete = currentPattern?.ch.length > 1;

  return (
    <div className="flex h-full flex-col">
      {/* Header fixe */}
      <div style={{ backgroundColor: colorsComponent.Background, borderColor: colorsComponent.Border }} className="p-3 border-b flex-shrink-0">
        <div className="flex items-center gap-4 mb-3">
          <h2 style={{ color: colorsComponent.Text }} className="font-semibold text-lg">Channel Rack</h2>

          <select
            value={currentPatternID}
            onChange={e => {
              setCurrentPatternID(Number(e.target.value));
            }}
            onMouseUp={e => e.stopPropagation()} 
            style={{ backgroundColor: colorsComponent.Background, color: colorsComponent.Text }}
            className="px-3 py-1 rounded text-sm focus:outline-none focus:ring-2 focus:bg-gray-800 focus:ring-blue-500"
          >
            {patterns.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>

          <button onClick={handleAddPattern} title="Add patterns" style={{color: colorsComponent.Button}} className="hover:bg-gray-700 px-3 py-1 rounded text-sm transition-colors">
            <IoAddOutline />
          </button>

          <button onClick={handleClonePattern} title="Clone pattern" style={{color: colorsComponent.Button}} className=" hover:bg-gray-700 px-3 py-1 rounded text-sm transition-colors">
            <FaClone />
          </button>

          {currentPattern && (
            showRename ? (
              <input
                key={currentPattern.id}
                type="text"
                aria-label="Pattern name"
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
              <button type="button" title="Rename ..." onClick={() => setShowRename(true)}>
                <BiRename />
              </button>
            )
          )}

          <button onClick={() => deletePattern(currentPatternID)} title="Delete pattern" style={{color: colorsComponent.Button}} className=" hover:bg-gray-700 px-3 py-1 rounded text-sm transition-colors">
            <MdDelete />
          </button>

        </div>

        <div className="flex items-center gap-3">
          <input type="range" min={16} max={128} value={width} onChange={e => setWidth(Number(e.target.value))} className="flex-1" />
          <span style={{ color: colorsComponent.Text }} className="text-sm font-mono w-12">
            <BsBarChartSteps title="step length" />{width}
          </span>
        </div>
      </div>

      {/* Contenu scrollable */}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {currentPattern && (
          <div>
            <div className="overflow-x-auto">
              <div className="inline-block min-w-full">
                {currentPattern.ch.map((ch, index) => (
                  <ChannelRow
                    key={ch.id}
                    ch={ch}
                    index={index}
                    currentPatternID={currentPatternID}
                    currentStep={currentStep}
                    isPlaying={isPlaying}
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
            </div>

            <button
              onClick={handleAddChannel}
              style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
              className=" hover:bg-gray-400 rounded text-sm transition-colors w-13.5"
            >
              <IoAddCircle title="Add channels" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}