import React, { useState, useRef, useEffect } from "react";
import { useMenuActions } from "../Contexts/system/MenuActionsContext";

const MENU = [
  {
    id: "file",
    label: "File",
    items: ["New Project", "Save", "Import", "Export", "Settings", "Exit"],
  },
  {
    id: "edit",
    label: "Edit",
    items: ["Undo", "Redo"],
  },
  {
    id: "view",
    label: "View",
    items: ["FXChain", "PianoRoll"],
  },
  {
    id: "tools",
    label: "Tools",
    items: ["Perform mode"],
  },
  {
    id: "about",
    label: "About",
    items: ["About SoundMaker"],
  }
];

const StripMenu = React.memo(() =>{
  const [openDropdown, setOpenDropdown] = useState(null);
  const menuRef = useRef(null);
  const { executeAction, showFXChain, showPianoRoll } = useMenuActions();

  const panelVisibility = { FXChain: showFXChain, PianoRoll: showPianoRoll };
  const panelLabels = { FXChain: "FX Chain", PianoRoll: "Piano Roll" };

  // 🔒 Fermer si clic à l'extérieur
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleDropdownToggle = (id) => {
    setOpenDropdown((prev) => (prev === id ? null : id));
  };

  const handleItemClick = (item) => {
    executeAction(item); 
    setOpenDropdown(null);
  };

  return (
    <div
      ref={menuRef}
      className="flex flex-row bg-gray-900 border-1 gap-1 italic border-gray-700"
    >
      {MENU.map((menu) => (
        <div key={menu.id} className="relative">
          <button
            type="button"
            aria-expanded={openDropdown === menu.id}
            onClick={() => handleDropdownToggle(menu.id)}
            className={`px-3 py-1 rounded-md text-sm transition-colors duration-150 ${
              openDropdown === menu.id
                ? "bg-blue-600"
                : "bg-gray-800 hover:bg-gray-700"
            }`}
          >
            {menu.label} 
          </button>

          {openDropdown === menu.id && (
            <div className="absolute mt-1 left-0 w-40 z-50 bg-gray-800 border border-gray-700 rounded-md shadow-lg">
              {menu.items.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={panelVisibility[item]}
                  onClick={() => handleItemClick(item)}
                  className="w-full text-left px-4 py-2 text-sm hover:bg-gray-700 first:rounded-t-md last:rounded-b-md transition-colors"
                >
                  {panelLabels[item] ?? item}
                  {panelVisibility[item] && (
                    <span aria-hidden="true" className="float-right">✓</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
});

export default StripMenu;
