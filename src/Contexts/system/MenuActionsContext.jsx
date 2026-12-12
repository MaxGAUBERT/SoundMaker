import { createContext, useContext, useState, useRef } from "react";

import { useChannels } from "../features/ChannelProvider";
import useProjectManager from "../../hooks/system/useProjectManager";

import NewProjectModal from "../../UI/Modals/NewProjectModal";
import Settings from "../../UI/Modals/Settings";
import ExportProjectModal from "../../UI/Modals/ExportProjectModal";

const MenuActionsContext = createContext(null);

export function MenuActionsProvider({ children }) {

  const { undo, redo, canUndo, canRedo } = useChannels();
  const { save, newProject, exportJSON, importJSON, projectName } = useProjectManager(); 
  const projectFile = useRef(null);

  const [showModal, setShowModal] = useState({
    New: false,
    Export: false,
    Settings: false,
    Exit: false,
    FXChain: false,
    PianoRoll: window.matchMedia("(min-width: 768px) and (min-height: 640px)").matches
  });

  const open  = (key) => setShowModal(prev => ({ ...prev, [key]: true }));
  const close = (key) => setShowModal(prev => ({ ...prev, [key]: false }));
  const toggleFXChain = () => setShowModal(prev => ({ ...prev, FXChain: !prev.FXChain }));
  const closeFXChain = () => close("FXChain");
  const togglePianoRoll = () => setShowModal(prev => ({ ...prev, PianoRoll: !prev.PianoRoll }));
  const closePianoRoll = () => close("PianoRoll");
  const closeExportModal = () => close("Export");

  const handleProjectFile = async event => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    try {
      await importJSON(file);
    } catch (error) {
      window.alert(error.message);
    }
  };




  const actions = {
    "New Project": () => open("New"),
    "Save":        () => save(),
    "Settings":    () => open("Settings"),
    "Exit":        () => { if (confirm("Exit without saving?")) window.close(); },
    "Undo":        undo,
    "Redo":        redo,
    "FXChain":     toggleFXChain,
    "PianoRoll":  togglePianoRoll,
    "Import": () => projectFile.current?.click(),
    "Export": () => open("Export"),
  };

  const executeAction = (key) => {
    const fn = actions[key];
    if (fn) fn();
    else console.warn("Unknown action:", key);
  };

  return (
    <MenuActionsContext.Provider
      value={{
        executeAction, actions, canUndo, canRedo,
        showFXChain: showModal.FXChain, closeFXChain,
        showPianoRoll: showModal.PianoRoll, closePianoRoll,
        handleProjectFile
      }}
    >
      {children}

      {/* New Project */}
      {showModal.New && (
        <NewProjectModal
          onClose={() => close("New")}
          onCreate={() => {
            newProject();     
            close("New");
            closeFXChain();
          }}
        />
      )}

      {showModal.Settings && (
      <Settings
        open={showModal.Settings}
        onClose={() => close("Settings")}
        initialTab="general"
        title="Settings"
      />
    )}
  
      {showModal.Export && (
        <ExportProjectModal
          onClose={closeExportModal}
          onExport={exportJSON}
          projectName={projectName}
        />
      )}   

      <input
        ref={projectFile}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={handleProjectFile}
      />

    </MenuActionsContext.Provider>
  );
}

export function useMenuActions() {
  const ctx = useContext(MenuActionsContext);
  if (!ctx) throw new Error("useMenuActions must be used inside provider");
  return ctx;
}
