import { createContext, useContext, useState, useEffect } from "react";

import { readSettings } from "./settings";

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  
  const [settings, setSettings] = useState(readSettings);

  // Sauvegarde automatique à chaque changement
  useEffect(() => {
    localStorage.setItem("settings", JSON.stringify(settings));
  }, [settings]);

  // Fonction générique d’update
  const updateSetting = (key, value) => {
    setSettings(prev => ({
      ...prev,
      [key]: value,
    }));
  };

  return (
    <SettingsContext.Provider value={{ settings, updateSetting }}>
      {children}
    </SettingsContext.Provider>
  );
}

export const useSettings = () => useContext(SettingsContext);
