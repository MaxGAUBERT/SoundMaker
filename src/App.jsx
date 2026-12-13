import { useChannelStore } from "./stores/useChannelStore/useChannelStore";
import { useMenuActions } from "./Contexts/system/MenuActionsContext";
import { useState, useRef } from 'react';
import { LuPiano, LuSlidersVertical, LuSettings2 } from "react-icons/lu";
import StartupAnimation from "./UI/Animation";
import { TbWaveSquare } from "react-icons/tb";

import ChannelRack    from './features/ChannelRack';
import Playlist       from './features/Playlist/Playlist';
import StripMenu      from './UI/StripMenu';
import TransportBar   from './UI/TransportBar';
import AppProviders   from './Contexts/features/AppProviders';
import PianoRoll      from './features/PianoRoll/PianoRoll';
import FXChain        from './features/FXChain/FXChain';

function WorkspaceDivider({
  vertical,
  label,
  panelId,
  size,
  min,
  max,
  onResize,
  containerRef,
}) {
  const drag = useRef(null);
  const position = event => vertical ? event.clientX : event.clientY;
  const direction = vertical ? 1 : -1;
  const resize = next => onResize(Math.min(max, Math.max(min, next)));

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-controls={panelId}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(size)}
      className={`shrink-0 touch-none select-none divider ${
        vertical ? "hidden w-1.5 cursor-col-resize md:block" : "h-1.5 cursor-row-resize"
      }`}
      onPointerDown={event => {
        if (event.button !== 0 || drag.current) return;
        const bounds = containerRef.current?.getBoundingClientRect();
        const length = vertical ? bounds?.width : bounds?.height;
        if (!length) return;

        drag.current = { id: event.pointerId, start: position(event), length, size };
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
      }}
      onPointerMove={event => {
        const active = drag.current;
        if (active?.id !== event.pointerId) return;
        const delta = (position(event) - active.start) / active.length * 100;
        resize(active.size + direction * delta);
      }}
      onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={event => {
        const previous = vertical ? "ArrowLeft" : "ArrowUp";
        const next = vertical ? "ArrowRight" : "ArrowDown";
        if (event.key !== previous && event.key !== next) return;
        event.preventDefault();
        resize(size + (event.key === next ? direction : -direction) * 2);
      }}
    />
  );
}

function ProjectWorkspace() {
  const { showFXChain, showPianoRoll, executeAction } = useMenuActions();
  const [rackSize, setRackSize] = useState(30);
  const [pianoSize, setPianoSize] = useState(50);
  const editorsRef = useRef(null);
  const arrangementRef = useRef(null);

  return (
    <div
      className="studio-app flex h-dvh flex-col overflow-hidden"
    >
      <header className="app-bar relative z-50">
        <div className="brand"><TbWaveSquare size={25} /><span>Sound Maker</span></div>
        <StripMenu />
        <TransportBar />
        <nav className="views" aria-label="Workspace">
          <button title="Piano Roll (P)" aria-pressed={showPianoRoll} onClick={() => executeAction("PianoRoll")}>
            <LuPiano /><span>Piano Roll</span>
          </button>
          <button title="FX Chain (F)" aria-pressed={showFXChain} onClick={() => executeAction("FXChain")}>
            <LuSlidersVertical /><span>FX Chain</span>
          </button>
          <button title="Settings" onClick={() => executeAction("Settings")}><LuSettings2 /></button>
        </nav>
      </header>

      <div className="workspace flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          <div
            ref={arrangementRef}
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:flex-row"
          >
            <div
              ref={editorsRef}
              id="editors"
              style={{ flexBasis: `${rackSize}%` }}
              className="flex min-h-0 min-w-0 shrink-0 flex-col overflow-hidden"
            >
              <section
                id="channel-rack-panel"
                aria-label="Channel Rack"
                className="panel min-h-0 flex-1 overflow-hidden"
              >
                <ChannelRack />
              </section>

              {showPianoRoll && (
                <>
                  <WorkspaceDivider
                    label="Resize Piano Roll"
                    panelId="piano-roll-panel"
                    size={pianoSize}
                    min={22}
                    max={78}
                    onResize={setPianoSize}
                    containerRef={editorsRef}
                  />
                  <section
                    id="piano-roll-panel"
                    aria-label="Piano Roll"
                    style={{ flexBasis: `${pianoSize}%` }}
                    className="panel min-h-0 shrink-0 overflow-hidden"
                  >
                    <PianoRoll />
                  </section>
                </>
              )}
            </div>

            <WorkspaceDivider
              vertical
              label="Resize Channel Rack"
              panelId="editors"
              size={rackSize}
              min={28}
              max={80}
              onResize={setRackSize}
              containerRef={arrangementRef}
            />

            <main aria-label="Playlist" className="panel min-h-0 min-w-0 flex-1 overflow-hidden">
              <Playlist />
            </main>
          </div>

          {showFXChain && (
            <aside
              aria-label="FX Chain"
              className="panel fx h-[30%] min-h-0 shrink-0 overflow-hidden border-gray-700 md:h-full md:w-[280px] md:max-w-[50%] md:border-l"
            >
              <FXChain />
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const revision = useChannelStore(state => state.projectRevision);
  return (
    <AppProviders>
      <StartupAnimation />
      <ProjectWorkspace key={revision} />
    </AppProviders>
  );
}
