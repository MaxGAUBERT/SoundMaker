import { createContext, useContext, useState, useEffect, useMemo } from "react";

// Contexte
const ThemeContext = createContext(null);
const darkModeQuery = "(prefers-color-scheme: dark)";

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    if (typeof window === "undefined") return "light";
    return localStorage.getItem("theme") || "dark";
  });
  const [systemTheme, setSystemTheme] = useState(() =>
    typeof window !== "undefined" && window.matchMedia(darkModeQuery).matches ? "dark" : "light"
  );
  const resolvedTheme = theme === "system" ? systemTheme : theme;

  useEffect(() => {
    const preference = window.matchMedia(darkModeQuery);
    const updateSystemTheme = ({ matches }) => setSystemTheme(matches ? "dark" : "light");

    preference.addEventListener("change", updateSystemTheme);
    updateSystemTheme(preference);
    return () => preference.removeEventListener("change", updateSystemTheme);
  }, []);

  // appliquer la classe HTML
  useEffect(() => {
    const root = document.documentElement;

    root.classList.remove("light", "dark", "neon", "studio", "forest", "system", "sound-maker");

    root.classList.add(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    localStorage.setItem("theme", theme);
  }, [theme]);

  // Styles globaux dérivés du thème
  const themeStyles = useMemo(() => {
    switch (resolvedTheme) {
      case "light":
        return {
          name: "light",
          bg: "#ffffff",
          text: "#111111",
          panel: "#f3f3f3",
          accent: "#2563eb",
        };

      case "dark":
        return {
          name: "dark",
          bg: "#101116",
          text: "#ececf4",
          panel: "#191b23",
          accent: "#b19aff",
        };

      case "neon":
        return {
          name: "neon",
          bg: "#0d0221",
          text: "#7DF9FF",
          panel: "#140431",
          accent: "#ff0099",
        };

      case "studio":
        return {
          name: "studio",
          bg: "#1E1E1E",
          text: "#FFD369",
          panel: "#2b2b2b",
          accent: "#FF8800",
        };

      case "forest":
        return {
          name: "forest",
          bg: "#0b2812",
          text: "#b5f7c8",
          panel: "#10351c",
          accent: "#2ecc71",
        };

      case "sound-maker":
        return {
          name: "sound-maker",
          bg: "#008235",     // green
          text: "#4b5563",   // gray.600
          panel: "#9ca3af",  // gray.400
          accent: "#16a39a", // green.600
        };
        
      default:
        return {
          name: "light",
          bg: "#ffffff",
          text: "#111111",
          panel: "#f3f3f3",
          accent: "#2563eb",
        };
    }
  }, [resolvedTheme]);

  useEffect(() => {
    const style = document.documentElement.style;
    for (const key of ["bg", "text", "panel", "accent"]) {
      style.setProperty("--" + key, themeStyles[key]);
    }
  }, [themeStyles]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, themeStyles }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
