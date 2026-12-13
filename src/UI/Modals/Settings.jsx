// Settings.jsx
import { useEffect, useRef, useState } from "react";
import { LuAudioLines } from "react-icons/lu";
import { IoMdSettings } from "react-icons/io";
import { FaKeyboard, FaRegKeyboard } from "react-icons/fa";
import { IoMdHome } from "react-icons/io";
import { FcAbout } from "react-icons/fc";
import { useSettings } from "../../Contexts/system/SettingsContexts";
import { MAX_CHANNEL_COUNT } from "../../Contexts/system/settings";
import { useTheme } from "../../Contexts/UI/ThemeContext";
import { TbWaveSquare } from "react-icons/tb";

function classNames(...arr){ return arr.filter(Boolean).join(" "); }

function Settings({
  open,
  onClose,
  initialTab = "general",
  title = "Settings",
}) {
  const [active, setActive] = useState(initialTab);
  const overlayRef = useRef(null);
  const firstFocusableRef = useRef(null);
  const {settings, updateSetting} = useSettings();
  const {theme, setTheme, themeStyles} = useTheme();

  useEffect(() => { setActive(initialTab); }, [initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => firstFocusableRef.current?.focus(), 0);
    return () => clearTimeout(id);
  }, [open]);

  if (!open) return null;

  const tabs = [
  {
    id: "general",
    label: "General",
    
    content: (
      <div className="flex flex-col gap-4">
       <select
          value={theme}
          onChange={(e) => setTheme(e.target.value)}
          aria-label="Theme"
          className="border rounded p-1"
          style={{ backgroundColor: themeStyles.panel, color: themeStyles.text }}
        >
          <option value="light">Light</option>
          <option value="dark">Dark</option>
          <option value="system">System</option>
          <option value="neon">Neon</option>
          <option value="studio">Studio</option>
          <option value="forest">Forest</option>
          <option value="sound-maker">Sound Maker</option>
        </select>

        <label className="flex items-center gap-2">
          <input type="checkbox" checked={settings.startupAnimation} onChange={event => updateSetting("startupAnimation", event.target.checked)} />
          <span>Animate from startup</span>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={!!settings.historyEnabled} onChange={event => updateSetting("historyEnabled", event.target.checked)} />
          <span>Enable global history</span>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={!!settings.autoSave} onChange={event => updateSetting("autoSave", event.target.checked)} />
          <span>Auto save</span>
        </label>
      </div>
    ),
  
  },
  {
    id: "audio",
    label: "Audio",
    content: (
      <div className="flex flex-col gap-4">
        <label className="flex flex-col">
          <span>Default BPM</span>
          <input
            type="number"
            min="20"
            max="300"
            className="bg-black/40 border rounded p-1"
            value={settings.bpm}
            onChange={(e) => updateSetting("bpm", Number(e.target.value))}
          />
        </label>

        <label className="flex flex-col">
          <span>Number of default channels</span>
          <input
            type="number"
            min={1}
            max={MAX_CHANNEL_COUNT}
            step={1}
            className="bg-black/40 border rounded p-1"
            defaultValue={settings.channels}
            onChange={({ target }) => {
              if (target.value && target.validity.valid) {
                updateSetting("channels", target.valueAsNumber);
              }
            }}
            onBlur={({ target }) => { target.value = settings.channels; }}
          />
          <small>Applies to new projects only (1–{MAX_CHANNEL_COUNT}).</small>
        </label>



      </div>
    ),
  },
  {
  id: "shortcuts",
  label: "Shortcuts",
  content: (
    <div className="max-h-[min(60vh,26rem)] space-y-3 overflow-y-auto pr-2">
      {[
        {
          title: "Transport",
          shortcuts: [
            ["Play", ["Space"]],
            ["Pause", ["Space"]],
            ["Stop", ["S"]],
            ["Toggle metronome", ["M"]],
            ["Toggle loop", ["L"]],
            ["Switch between Song and Pattern", ["T"]],
          ],
        },
        {
          title: "Edit",
          shortcuts: [
            ["Undo", ["Ctrl + Z"]],
            ["Redo", ["Ctrl + Y", "Ctrl + Shift + Z"]],
          ],
        },
        {
          title: "Project",
          shortcuts: [
            ["New Project", ["Alt + N"]],
            ["Load Project", ["Alt + L"]],
            ["Save As", ["Alt + S"]],
            ["Save", ["Alt + Shift + S"]],
          ],
        },
        {
          title: "View",
          shortcuts: [
            ["Paint notes", ["B"]],
            ["Clear all notes", ["Shift + A"]],
            ["Show / hide Piano Roll", ["P"]],
            ["Show / hide FX Chain", ["F"]],
          ],
        },
      ].map(({ title, shortcuts }) => (
        <section
          key={title}
          className="rounded-lg border border-gray-700 bg-gray-900 text-gray-100"
        >
          <h3 className="border-b border-gray-700 px-3 py-2 text-sm font-semibold">
            {title}
          </h3>

          <dl className="divide-y divide-gray-800">
            {shortcuts.map(([action, combinations]) => (
              <div
                key={action}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2"
              >
                <dt className="text-sm text-gray-200">{action}</dt>
                <dd className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
                  {combinations.map((combination, index) => (
                    <span key={combination} className="inline-flex items-center gap-1.5">
                      {index > 0 && <span className="text-xs text-gray-400">or</span>}
                      <kbd className="whitespace-nowrap rounded border border-gray-600 border-b-2 bg-gray-800 px-2 py-0.5 font-mono text-xs text-gray-100">
                        {combination}
                      </kbd>

                       <FaKeyboard />
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  ),
},
  {
    id: "about",
    label: "About",
    content: (
      <div className="flex flex-col gap-2 text-sm">
        <p>
          <strong>Sound Maker</strong> 
          <h3 className="italic bold"> Create beyond your limit </h3>
        </p>
        <p>A powerfull digital audio workstation made in React JS</p>
        <div className="items-center">
          <TbWaveSquare size={80} />
        </div>
      </div>
    ),
  },
];


  const idx = Math.max(0, tabs.findIndex(t => t.id === active));
  const activeTab = tabs[idx];

  const handleOverlayMouseDown = (e) => {
    if (e.target === overlayRef.current) onClose?.();
  };

  return (
    <div
      ref={overlayRef}
      onMouseDown={handleOverlayMouseDown}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
    >
      <div
        role="dialog" aria-modal="true" aria-labelledby="settings-title"
        onMouseDown={(e)=>e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl shadow-xl bg-white text-gray-900 border"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h2 id="settings-title" className="text-xl font-semibold">{title}</h2>
          <IoMdSettings className="relative text-4xl align-right" />
          <button type="button" ref={firstFocusableRef} onClick={onClose} className="rounded px-2 py-1 hover:bg-gray-100">✕</button>
        </div>

        <div className="flex">
          <aside className="w-48 border-r p-3 space-y-1" role="tablist" aria-orientation="vertical">
            {tabs.map(t => (
              <button
                key={t.id} type="button" role="tab"
                aria-selected={active === t.id}
                onClick={() => setActive(t.id)}
                className={classNames(
                  "w-full text-left px-3 py-2 rounded text-sm",
                  active === t.id ? "bg-gray-900 text-white" : "hover:bg-gray-100"
                )}
              >
                {t.id === "general" && <IoMdHome size={20} className="inline-block mr-2" />}
                {t.id === "audio" && <LuAudioLines size={20} className="inline-block mr-2" />}
                {t.id === "Shortcuts" && <FaRegKeyboard size={20} className="inline-block mr-2" />}
                {t.id === "about" && <FcAbout size={20} className="inline-block mr-2" />}
                {t.label}
              </button>
            ))}
          </aside>

          <section className="flex-1 p-5 min-h-[280px]" role="tabpanel" aria-labelledby={activeTab?.id}>
            {activeTab?.content}
          </section>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t">
          <button type="button" onClick={onClose} className="primary px-4 py-2">Done</button>
        </div>
      </div>
    </div>
  );
}

export default Settings;
