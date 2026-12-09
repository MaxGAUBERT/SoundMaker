import { useChannelStore } from "./stores/useChannelStore/useChannelStore";
import { useMenuActions } from "./Contexts/system/MenuActionsContext";
import { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence, useAnimate, stagger } from 'motion/react';

import ChannelRack    from './features/ChannelRack';
import Playlist       from './features/Playlist/Playlist';
import StripMenu      from './UI/StripMenu';
import TransportBar   from './UI/TransportBar';
import AppProviders   from './Contexts/features/AppProviders';
import PianoRoll      from './features/PianoRoll/PianoRoll';
import SoundMakerLogo from './UI/Animation';
import FXChain        from './features/FXChain/FXChain';
import PatternPicker from "./features/Playlist/PatternPicker";

// Scanlines 
function ScanLines() {
  return (
    <div style={{
      position: 'absolute', inset: 0,
      pointerEvents: 'none', zIndex: 10,
      backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.13) 2px, rgba(0,0,0,0.13) 4px)',
      mixBlendMode: 'multiply',
    }} />
  );
}

// ── Splash Screen ────────────────────────────────────────────
function SplashScreen({ onStart }) {
  return (
    <motion.div
      key="splash"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 1.8, ease: [0.4, 0, 0.2, 1] }}
      style={{
        position: 'fixed', inset: 0,
        background: '#070709',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        gap: '2.5rem',
        overflow: 'hidden',
      }}
    >
      <ScanLines />

      <motion.div
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 4.5, ease: 'easeOut' }}
        style={{
          position: 'absolute', inset: 0,
          background: 'radial-gradient(ellipse at center, #000 0%, #000 60%, transparent 100%)',
          pointerEvents: 'none', zIndex: 5,
        }}
      />

      {/* Logo animé */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2, delay: 0.8, ease: 'easeOut' }}
        style={{ position: 'relative', zIndex: 6 }}
      >
        <SoundMakerLogo />
      </motion.div>

      {/* Bouton START */}
      <motion.button
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 1.8, ease: 'easeOut' }}
        onClick={onStart}
        whileHover={{
          scale: 1.04,
          borderColor: '#ff6a00',
          color: '#ff6a00',
          boxShadow: '0 0 18px #ff6a0033',
        }}
        whileTap={{ scale: 0.95 }}
        style={{
          position: 'relative', zIndex: 6,
          padding: '10px 52px',
          background: 'transparent',
          border: '1px solid #2a2a35',
          borderRadius: 3,
          color: '#b0b0b8',
          fontFamily: "'Courier New', monospace",
          fontSize: '0.85rem',
          fontWeight: 900,
          letterSpacing: '0.4em',
          cursor: 'pointer',
          transition: 'border-color 0.2s, color 0.2s, box-shadow 0.2s',
        }}
      >
        START
      </motion.button>

      {/* Version */}
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2, duration: 0.8 }}
        style={{
          position: 'absolute', bottom: 24, zIndex: 6,
          fontFamily: "'Courier New', monospace",
          fontSize: '1.2rem',
          color: "red",
          letterSpacing: '0.25em',
        }}
      >
        SOUND MAKER
      </motion.span>
    </motion.div>
  );
}

// ── Désintégration gauche → droite ────────────────────────────────────────────
function DisintegrationReveal({ children }) {
  const COLS      = 36;
  const PARTICLES = 60;
  const [showParticles, setShowParticles] = useState(true);
  const [scope, animate] = useAnimate();

  useEffect(() => {
    const run = async () => {
      await animate(
        '.col',
        { opacity: [0, 1, 0], scaleY: [0.4, 1, 0.2], y: [20, 0, -30] },
        {
          duration: 0.8,
          delay: stagger(0.035, { from: 'first' }),
          ease: ['easeOut', 'easeIn'],
        }
      );
      setShowParticles(false);
    };
    run();
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100vh' }}>

      {/* Contenu réel — révélé par clip-path gauche → droite */}
      <motion.div
        initial={{ clipPath: 'inset(0 100% 0 0)' }}
        animate={{ clipPath: 'inset(0 0% 0 0)' }}
        transition={{ duration: 0.5, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
        style={{ width: '100%', height: '100%' }}
      >
        {children}
      </motion.div>

      {/* Rideau de particules orange */}
      {showParticles && (
        <div
          ref={scope}
          style={{
            position: 'absolute', inset: 0,
            display: 'flex',
            pointerEvents: 'none',
            zIndex: 50,
            overflow: 'hidden',
          }}
        >
          {Array.from({ length: COLS }).map((_, c) => (
            <div
              key={c}
              className="col"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-around',
                alignItems: 'center',
                opacity: 0,
              }}
            >
              {Array.from({ length: PARTICLES }).map((_, p) => {
                const size   = 2 + Math.random() * 8;
                const bright = Math.random() > 0.65;
                return (
                  <div
                    key={p}
                    style={{
                      width: size, height: size,
                      borderRadius: Math.random() > 0.5 ? '50%' : 1,
                      background: bright ? 'red' : '#3a1800',
                      boxShadow: bright ? '0 0 6px #ff6a00' : 'none',
                      opacity: 0.6 + Math.random() * 0.4,
                      flexShrink: 0,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────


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
      className={`shrink-0 touch-none select-none bg-gray-700 hover:bg-blue-500 focus-visible:bg-blue-500 ${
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
  const { showFXChain, closeFXChain } = useMenuActions();
  const {showPianoRoll} = useMenuActions();
  const [rackSize, setRackSize] = useState(50);
  const [pianoSize, setPianoSize] = useState(38);
  const workspaceRef = useRef(null);
  const arrangementRef = useRef(null);

  return (
    <div
      style={{ fontFamily: "Tomorrow, sans-serif" }}
      className="flex h-screen flex-col overflow-hidden bg-gray-900"
    >
      <header className="relative z-50 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-700 px-2 py-1">
        <StripMenu />
        <TransportBar />
        <span className="ml-auto font-bold italic text-gray-400">Sound Maker</span>
      </header>

      <div ref={workspaceRef} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          <div
            ref={arrangementRef}
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:flex-row"
          >
            <section
              id="channel-rack-panel"
              aria-label="Channel Rack"
              style={{ flexBasis: `${rackSize}%` }}
              className="min-h-0 min-w-0 shrink-0 overflow-auto border-b border-gray-700 bg-gray-800 md:border-b-0"
            >
              <ChannelRack />
            </section>

            <WorkspaceDivider
              vertical
              label="Resize Channel Rack"
              panelId="channel-rack-panel"
              size={rackSize}
              min={22}
              max={45}
              onResize={setRackSize}
              containerRef={arrangementRef}
            />

            <main aria-label="Playlist" className="min-h-0 min-w-0 flex-1 overflow-hidden">
              <Playlist />
              <PatternPicker />
            </main>
          </div>

          {showFXChain && (
            <aside
              aria-label="FX Chain"
              className="h-[30%] min-h-0 shrink-0 overflow-hidden border-gray-700 md:h-full md:w-[280px] md:max-w-[30%] md:border-l"
            >
              <FXChain onClose={closeFXChain} />
            </aside>
          )}
        </div>

        {showPianoRoll && (
          <WorkspaceDivider
            label="Resize Piano Roll"
            panelId="piano-roll-panel"
            size={pianoSize}
            min={50}
            max={100}
            onResize={setPianoSize}
            containerRef={workspaceRef}
          />
        )}

        <section
          id="piano-roll-panel"
          aria-label="Piano Roll"
          hidden={!showPianoRoll}
          style={{ flexBasis: `${pianoSize}%` }}
          className="min-h-0 min-w-0 shrink-0 overflow-auto bg-gray-800"
        >
          {showPianoRoll && <PianoRoll />}
        </section>
      </div>
    </div>
  );
}

export default function App() {
  const [started, setStarted] = useState(false);
  const projectRevision = useChannelStore(state => state.projectRevision);

  return (
    <>
      {/* ── Splash screen Digitone ── */}
      <AnimatePresence mode="wait">
        {!started && <SplashScreen onStart={() => setStarted(true)} />}
      </AnimatePresence>

      {/* ── App — désintégration gauche → droite ── */}
      <AnimatePresence>
        {started && (
          <DisintegrationReveal key="app">
            <AppProviders>
              <ProjectWorkspace key={projectRevision} />
            </AppProviders>
          </DisintegrationReveal>
        )}
      </AnimatePresence>
    </>
  );
}
