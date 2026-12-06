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

    root.classList.remove("light", "dark", "neon", "studio", "forest", "system");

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
          bg: "#111111",
          text: "#e5e5e5",
          panel: "#1e1e1e",
          accent: "#3b82f6",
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

  return (
    <ThemeContext.Provider value={{ theme, setTheme, themeStyles }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
