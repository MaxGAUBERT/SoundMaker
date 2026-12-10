import { createContext, useContext, useState, useRef } from "react";

import { useChannels } from "../features/ChannelProvider";
import useProjectManager from "../../hooks/system/useProjectManager";

import NewProjectModal from "../../UI/Modals/NewProjectModal";
import LoadProjectModal from "../../UI/Modals/LoadProjectModal";
import SaveAsProjectModal from "../../UI/Modals/SaveAsProjectModal";
import Settings from "../../UI/Modals/Settings";
import PianoRoll from "../../features/PianoRoll/PianoRoll";

const MenuActionsContext = createContext(null);

export function MenuActionsProvider({ children }) {

  const { undo, redo, canUndo, canRedo } = useChannels();
  //const {settings} = useSettings();

  const { save, saveAs, load, newProject, exportJSON, importJSON } = useProjectManager(); 
  const projectFile = useRef(null);

  const [showModal, setShowModal] = useState({
    New: false,
    Load: false,
    SaveAs: false,
    Settings: false,
    Exit: false,
    FXChain: false,
    PianoRoll: false
  });

  const open  = (key) => setShowModal(prev => ({ ...prev, [key]: true }));
  const close = (key) => setShowModal(prev => ({ ...prev, [key]: false }));
  const toggleFXChain = () => setShowModal(prev => ({ ...prev, FXChain: !prev.FXChain }));
  const closeFXChain = () => close("FXChain");
  const togglePianoRoll = () => setShowModal(prev => ({ ...prev, PianoRoll: !prev.PianoRoll }));
  const closePianoRoll = () => close("PianoRoll");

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
    "Load Project": () => open("Load"),
    "Save":        () => save(),
    "Save As":     () => open("SaveAs"),
    "Settings":    () => open("Settings"),
    "Exit":        () => { if (confirm("Exit without saving?")) window.close(); },
    "Undo":        undo,
    "Redo":        redo,
    "FXChain":     toggleFXChain,
    "PianoRoll":  togglePianoRoll,
    "Import": () => projectFile.current?.click(),
    "Export": () => exportJSON().catch(error => window.alert(error.message)),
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
          onCreate={(name) => {
            newProject();   
            saveAs(name);   
            close("New");
            closeFXChain();
          }}
        />
      )}

      {/* Load */}
      {showModal.Load && (
        <LoadProjectModal
          onClose={() => close("Load")}
          onLoad={(id) => {
            load(id);     
            close("Load");
          }}
        />
      )}

      {/* Save As */}
      {showModal.SaveAs && (
        <SaveAsProjectModal
          onClose={() => close("SaveAs")}
          onSaveAs={(name) => {
            saveAs(name);   
            close("SaveAs");
          }}
        />
      )}

      {/* Settings */}
      {showModal.Settings && (
        <Settings 
          open={() => open("Settings")}
          onClose={() => close("Settings")}
          initialTab
          title="Settings"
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
