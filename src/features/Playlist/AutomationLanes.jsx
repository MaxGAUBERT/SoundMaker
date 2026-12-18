import { useEffect, useMemo, useRef, useState } from "react";
import { getAutomationDefinition, readAutomationValue, channelKey, MASTER } from "../FXChain/fxSettings";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";
import { PiBezierCurveDuotone } from "react-icons/pi";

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
  if (position === 0) return min;
  if (position === 1) return max;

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

function AutomationCurve({ clip, definition, onCommit, onAddPoint }) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const { points, lengthSteps } = clip;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx || !points.length || lengthSteps <= 0) return;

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
          x: padding + (point.step / lengthSteps) * width,
          y: padding + (1 - valueToRatio(value, definition)) * height,
        };
      });

      ctx.strokeStyle = "#e9d5ff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(positions[0].x, positions[0].y);

      positions.slice(1).forEach(({ x, y }, index) => {
        if (definition.automation === "step") {
          ctx.lineTo(x, positions[index].y);
        }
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

    const pointerY = event.clientY - rect.top;
    let index = -1;
    let nearest = 10;
    let grabOffsetY = 0;

    points.forEach((point, i) => {
      const x = padding + (point.step / lengthSteps) * width;
      const y = padding + (1 - valueToRatio(point.value, definition)) * height;
      const offsetY = pointerY - y;
      const distance = Math.hypot(event.clientX - rect.left - x, offsetY);

      if (distance < nearest) {
        nearest = distance;
        index = i;
        grabOffsetY = offsetY;
      }
    });

    if (index < 0) return;

    dragRef.current = {
      pointerId: event.pointerId,
      index,
      startY: event.clientY,
      grabOffsetY,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleDrag(event, commit) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const { rect, padding, height } = getCurveArea(event.currentTarget);
    const pointerY = event.clientY - rect.top;
    let value = points[drag.index]?.value;

    if (event.clientY !== drag.startY && height > 0) {
      const pointY = pointerY - padding - drag.grabOffsetY;
      const ratio = pointerY >= rect.height ? 0
        : pointerY <= 0 ? 1
        : 1 - pointY / height;

      value = ratioToValue(ratio, definition);
    }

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

  function addPoint(event) {
    const { rect, padding, width, height } = getCurveArea(event.currentTarget);
    if (!onAddPoint || width <= 0 || height <= 0) return;

    const x = event.clientX - rect.left - padding;
    const y = event.clientY - rect.top - padding;
    const step = Math.round((x / width) * lengthSteps);
    const value = ratioToValue(1 - y / height, definition);

    onAddPoint(clip.id, step, value);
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
      onDoubleClick={addPoint}
    />
  );
}

function AutomationClip({ clip, totalSteps, channelName, onCommit, onAddPoint, onDelete, onResize }) {
  const [previewLength, setPreviewLength] = useState(null);
  const resizeRef = useRef(null);
  const definition = getAutomationDefinition(clip.target);
   const label = [channelName, clip.target.effectName, clip.target.param]
    .filter(Boolean)
    .join(" · ");

  function startResize(event) {
    if (event.button !== 0 || resizeRef.current) return;

    const lane = event.currentTarget.closest("[data-automation-lane]");
    if (!lane) return;

    const rect = lane.getBoundingClientRect();
    const pixelsPerStep = rect.width / totalSteps;
    if (!Number.isFinite(pixelsPerStep) || pixelsPerStep <= 0) return;

    resizeRef.current = {
      pointerId: event.pointerId,
      lane,
      startX: event.clientX - rect.left,
      startLength: clip.lengthSteps,
      pixelsPerStep,
    };

    setPreviewLength(clip.lengthSteps);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveResize(event, commit) {
    const drag = resizeRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const x = event.clientX - drag.lane.getBoundingClientRect().left;
    const delta = Math.round((x - drag.startX) / drag.pixelsPerStep);
    const length = Math.max(2, clip.points.length, drag.startLength + delta);

    if (commit) {
      resizeRef.current = null;
      setPreviewLength(null);

      if (length !== clip.lengthSteps) {
        onResize(clip.id, length);
      }
    } else {
      setPreviewLength(length);
    }
  }

  function cancelResize(event) {
    if (resizeRef.current?.pointerId !== event.pointerId) return;

    resizeRef.current = null;
    setPreviewLength(null);
  }

  return (
    <div
      className="absolute inset-y-1 overflow-hidden rounded bg-violet-700 text-xs leading-5 text-white"
      style={{
        left: `${(clip.startStep / totalSteps) * 100}%`,
        width: `${((previewLength ?? clip.lengthSteps) / totalSteps) * 100}%`,
        zIndex: previewLength === null ? undefined : 1,
      }}
      title={label}
      onContextMenu={onDelete ? event => {
        event.preventDefault();
        onDelete(clip.id);
      } : undefined}
    >
      <div className="relative h-5">
        <div className="truncate pl-2 pr-7">
          {label}
          {previewLength !== null && ` · ${previewLength} step`}
        </div>

        {onResize && (
          <button
            type="button"
            className="absolute inset-y-0 right-0 flex w-5 touch-none cursor-ew-resize items-center justify-center rounded-none! border-0! bg-violet-950/60 p-0! text-violet-100"
            aria-label={`Redimensionner ${label}`}
            title="Glisser pour redimensionner"
            onPointerDown={startResize}
            onPointerMove={event => moveResize(event, false)}
            onPointerUp={event => moveResize(event, true)}
            onPointerCancel={cancelResize}
            onLostPointerCapture={cancelResize}
            onKeyDown={event => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

              event.preventDefault();
              event.stopPropagation();

              const delta = event.key === "ArrowLeft" ? -1 : 1;
              onResize(clip.id, clip.lengthSteps + delta);
            }}
          >
            <span aria-hidden="true">↔</span>
          </button>
        )}
      </div>

      {definition && (
        <AutomationCurve
          clip={clip}
          definition={definition}
          onCommit={onCommit}
          onAddPoint={onAddPoint}
        />
      )}
    </div>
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
  const addAutomationPoint = useChannelStore(s => s.addAutomationPoint);
  const deleteAutomationClip = useChannelStore(s => s.deleteAutomationClip);
  const resizeAutomationClip = useChannelStore(s => s.resizeAutomationClip);
  const patterns = useChannelStore(s => s.patterns);

  const channelNames = useMemo(() => {
    const names = new Map([[MASTER, "Master"]]);

    for (const pattern of patterns) {
      for (const channel of pattern.ch) {
        names.set(channelKey(channel.id), channel.name);
      }
    }

    return names;
  }, [patterns]);

  return (
    <div className="flex shrink-0 border-b border-gray-700">
      <div
        style={{
          borderColor: colors.Border,
          backgroundColor: colors.Background,
          color: colors.Text,
        }}
        className="sticky left-0 z-10 w-(--playlist-label-width) shrink-0 border-r px-2 py-2 text-xs"
      >
        <PiBezierCurveDuotone size={30} title="Automations"/>
      </div>

      <div className="min-w-0 flex-1 bg-gray-900">
        {lanes.map((lane, index) => (
          <div key={index} className="relative h-16" data-automation-lane>
            {lane.map(clip => (
              <AutomationClip
                key={clip.id}
                clip={clip}
                totalSteps={totalSteps}
                channelName={channelNames.get(clip.target.trackKey) ?? clip.target.trackKey}
                onCommit={onCommit}
                onAddPoint={addAutomationPoint}
                onDelete={deleteAutomationClip}
                onResize={resizeAutomationClip}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}