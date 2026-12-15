import { useEffect, useMemo, useRef, useState } from "react";
import { getAutomationDefinition, readAutomationValue } from "../FXChain/fxSettings";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";

const clampRatio = value => Math.max(0, Math.min(1, value));


function valueToRatio(value, definition) {
  const { choices, min, max } = definition;

  if (choices) {
    return clampRatio(choices.indexOf(value) / Math.max(1, choices.length - 1));
  }

  const numeric = readAutomationValue(definition, value) ?? definition.initial;
  return clampRatio((numeric - min) / (max - min));
}

function ratioToValue(ratio, definition) {
  const { choices, min, max, step } = definition;
  const position = clampRatio(ratio);

  if (choices) return choices[Math.round(position * (choices.length - 1))];

  const value = min + position * (max - min);
  const snapped = step ? min + Math.round((value - min) / step) * step : value;
  return Math.max(min, Math.min(max, Number(snapped.toFixed(8))));
}

function getCurveArea(canvas) {
  const rect = canvas.getBoundingClientRect();
  const padding = Math.min(4, rect.width / 3, rect.height / 3);

  return {
    rect,
    padding,
    width: rect.width - 2 * padding,
    height: rect.height - 2 * padding,
  };
}

function AutomationCurve({ clip, definition, onCommit }) {
  const addAutomationPoint = useChannelStore(s => s.addAutomationPoint);
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const { points, lengthSteps } = clip;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx || !points.length) return;

    function draw() {
      const { rect, padding, width, height } = getCurveArea(canvas);
      if (width <= 0 || height <= 0) return;

      const dpi = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpi);
      canvas.height = Math.round(rect.height * dpi);
      ctx.scale(dpi, dpi);

      const positions = points.map((point, index) => {
        const value = preview?.index === index ? preview.value : point.value;

        return {
          x: padding + point.step / lengthSteps * width,
          y: padding + (1 - valueToRatio(value, definition)) * height,
        };
      });

      ctx.strokeStyle = "#e9d5ff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(positions[0].x, positions[0].y);

      positions.slice(1).forEach(({ x, y }, i) => {
        if (definition.automation === "step") ctx.lineTo(x, positions[i].y);
        ctx.lineTo(x, y);
      });

      ctx.lineTo(padding + width, positions.at(-1).y);
      ctx.stroke();

      ctx.fillStyle = "#fff";
      positions.forEach(({ x, y }) => {
        ctx.beginPath();
        ctx.arc(x, y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [points, lengthSteps, definition, preview]);

  function startDrag(event) {
    if (event.button !== 0 || dragRef.current) return;

    const { rect, padding, width, height } = getCurveArea(event.currentTarget);
    if (height <= 0) return;

    let index = -1;
    let nearest = 10;

    points.forEach((point, i) => {
      const x = padding + point.step / lengthSteps * width;
      const y = padding + (1 - valueToRatio(point.value, definition)) * height;
      const distance = Math.hypot(
        event.clientX - rect.left - x,
        event.clientY - rect.top - y
      );

      if (distance < nearest) {
        nearest = distance;
        index = i;
      }
    });

    if (index < 0) return;

    dragRef.current = { pointerId: event.pointerId, index, y: event.clientY, height };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleDrag(event, commit) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const original = points[drag.index]?.value;
    const delta = drag.y - event.clientY;
    const value = delta
      ? ratioToValue(valueToRatio(original, definition) + delta / drag.height, definition)
      : original;

    if (commit) {
      dragRef.current = null;
      setPreview(null);
      onCommit(clip.id, drag.index, value);
    } else {
      setPreview({ index: drag.index, value });
    }
  }

  function cancelDrag(event) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setPreview(null);
  }

  function handleDoubleClick(event) {
  const { rect, padding, width, height } = getCurveArea(event.currentTarget);
  if (width <= 0 || height <= 0) return;

  const x = event.clientX - rect.left - padding;
  const y = event.clientY - rect.top - padding;
  const step = Math.round((x / width) * clip.lengthSteps);
  const value = ratioToValue(1 - y / height, definition);

  addAutomationPoint(clip.id, step, value);
}

  return (
    <canvas
      ref={canvasRef}
      className="block h-8 w-full touch-none cursor-ns-resize"
      onPointerDown={startDrag}
      onPointerMove={event => handleDrag(event, false)}
      onPointerUp={event => handleDrag(event, true)}
      onPointerCancel={cancelDrag}
      onLostPointerCapture={cancelDrag}
      onDoubleClick={handleDoubleClick}
    />
  );
}

function groupByLane(automations) {
  const lanes = [[]];
  const ordered = [...(automations ?? [])].sort((a, b) => a.startStep - b.startStep);

  for (const clip of ordered) {
    const lane = lanes.find(items => {
      const last = items.at(-1);
      return !last || last.startStep + last.lengthSteps <= clip.startStep;
    });

    if (lane) lane.push(clip);
    else lanes.push([clip]);
  }

  return lanes;
}

export default function AutomationLanes({ automations, totalSteps, colors, onCommit }) {
  const lanes = useMemo(() => groupByLane(automations), [automations]);
  const deleteAutomationClip = useChannelStore(s => s.deleteAutomationClip);

  return (
    <div className="flex flex-row shrink-0 border-b border-gray-700">
      <div
        style={{
          borderColor: colors.Border,
          backgroundColor: colors.Background,
          color: colors.Text,
        }}
        className="sticky left-0 z-10 w-(--playlist-label-width) shrink-0 border-r px-2 py-2 text-xs"
      >
        Automations
      </div>

      <div className="min-w-0 flex-1 bg-gray-900">
        {lanes.map((lane, index) => (
          <div key={index} className="relative h-20">
            {lane.map(clip => {
              const definition = getAutomationDefinition(clip.target);
              const label = [clip.target.effectName, clip.target.param]
                .filter(Boolean)
                .join(" · ");

              return (
                <div
                  key={clip.id}
                  className="absolute inset-y-1 overflow-hidden rounded bg-violet-700 text-xs leading-5 text-white"
                  style={{
                    left: `${clip.startStep / totalSteps * 100}%`,
                    width: `${clip.lengthSteps / totalSteps * 100}%`,
                  }}
                  onContextMenu={e => {e.preventDefault(); deleteAutomationClip(clip.id)}}
                  title={label}
                >
                  <div className="truncate px-2">{label}</div>
                  {definition && (
                    <AutomationCurve clip={clip} definition={definition} onCommit={onCommit} />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}