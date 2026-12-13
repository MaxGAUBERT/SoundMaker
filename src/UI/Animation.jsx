import { useEffect, useRef, useState } from "react";
import { useSettings } from "../Contexts/system/SettingsContexts";
import "./Animation.css";

const duration = 5000;
const wave = new Path2D("M3 12h5v8h4v-16h4v8h5");

// Draw once at display resolution, then break the actual logo and lettering into tiles.
function makeLogo(size, colors) {
  const logo = document.createElement("canvas");
  logo.width = Math.ceil(size * 1.5);
  logo.height = Math.ceil(size * 1.25);
  const ctx = logo.getContext("2d");
  ctx.save();
  ctx.translate((logo.width - size) / 2, 0);
  ctx.scale(size / 24, size / 24);
  const gradient = ctx.createLinearGradient(4, 18, 19, 5);
  gradient.addColorStop(0, colors.getPropertyValue("--mint"));
  gradient.addColorStop(0.65, colors.getPropertyValue("--accent"));
  gradient.addColorStop(1, colors.color);
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.stroke(wave);
  ctx.restore();

  ctx.fillStyle = colors.color;
  ctx.font = `700 ${size * 0.19}px ${colors.fontFamily}`;
  ctx.textAlign = "center";
  ctx.fillText("", logo.width / 2, size * 1.15);
  return logo;
}

function animateLogo(canvas) {
  const ctx = canvas.getContext("2d");
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const size = Math.round(Math.min(canvas.clientWidth * 0.65, canvas.clientHeight * 0.55, 460) * ratio);
  if (!ctx || !size) return;
  canvas.width = canvas.clientWidth * ratio;
  canvas.height = canvas.clientHeight * ratio;
  const logo = makeLogo(size, getComputedStyle(canvas));
  const source = logo.getContext("2d");
  const { width, height } = logo;
  const pixels = source.getImageData(0, 0, width, height).data;
  const tile = Math.max(2, Math.round(size / 105));
  const fragments = [];
  function hasInk(x, y) {
    for (let row = y; row < Math.min(y + tile, height); row++) {
      for (let col = x; col < Math.min(x + tile, width); col++) {
        if (pixels[(row * width + col) * 4 + 3]) return true;
      }
    }
    return false;
  }

  for (let y = 0; y < height; y += tile) {
    for (let x = 0; x < width; x += tile) {
      if (!hasInk(x, y)) continue;
      fragments.push({
        x, y,
        start: 1450 + (1 - x / width) * 1750 + y / height * 320 + Math.random() * 350,
        life: 950 + Math.random() * 850,
        dx: size * (0.18 + Math.random() * 0.82),
        dy: size * (Math.random() * 0.8 - 0.6),
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  const left = Math.round((canvas.width - width) / 2);
  const top = Math.round((canvas.height - height) / 2);
  ctx.translate(left, top);
  ctx.drawImage(logo, 0, 0);
  const remaining = document.createElement("canvas");
  remaining.width = width;
  remaining.height = height;
  const mask = remaining.getContext("2d");
  mask.drawImage(logo, 0, 0);
  fragments.sort((a, b) => a.start - b.start);
  let released = 0;
  const began = performance.now();
  let frame;
  function draw(now) {
    const elapsed = now - began;
    if (elapsed < duration) frame = requestAnimationFrame(draw);
    while (released < fragments.length && fragments[released].start <= elapsed) {
      const part = fragments[released++];
      mask.clearRect(part.x, part.y, tile, tile);
    }
    if (!released) return;
    ctx.clearRect(-left, -top, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
    ctx.drawImage(remaining, 0, 0);
    for (let i = 0; i < released; i++) {
      const part = fragments[i];
      const t = (elapsed - part.start) / part.life;
      if (t >= 1) continue;
      const drift = t * (0.5 + t * 0.5);
      const curl = Math.sin(part.phase + t * 6) * size * 0.07 * t;
      const edge = tile * (1 - t * 0.8);
      ctx.globalAlpha = 1 - t * t;
      ctx.drawImage(logo, part.x, part.y, tile, tile,
        part.x + part.dx * drift, part.y + part.dy * t + curl, edge, edge);
    }
  }
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

export default function StartupAnimation() {
  const { settings } = useSettings();
  // Read once so changing the preference or opening a project never replays the intro.
  const [visible, setVisible] = useState(() =>
    settings.startupAnimation && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const dialog = useRef(null);
  const canvas = useRef(null);

  useEffect(() => {
    if (!visible) return;
    const element = dialog.current;
    element.showModal();
    const timeout = window.setTimeout(() => setVisible(false), duration);
    let stop;
    const frame = requestAnimationFrame(() => { stop = animateLogo(canvas.current); });
    return () => {
      cancelAnimationFrame(frame);
      stop?.();
      window.clearTimeout(timeout);
      element.close();
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <dialog
      ref={dialog}
      role="dialog"
      aria-label="Sound Maker"
      className="startup"
      style={{ "--intro-duration": `${duration}ms` }}
      onCancel={() => setVisible(false)}
    >
      <button type="button" aria-label="Passer l’animation" onClick={() => setVisible(false)}>
        <canvas ref={canvas} aria-hidden="true" />
      </button>
    </dialog>
  );
}
