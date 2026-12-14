import { memo, useMemo, useState } from "react";
import { useGlobalColorContext } from "../../Contexts/UI/GlobalColorContext";
import { useTransport } from "../../Contexts/features/TransportContext";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";
import {
  channelKey,
  DEFAULT_SETTINGS,
  EFFECT_NAMES,
  FX_PARAMETERS,
  getFXSlots,
  MASTER,
  readFXParam,
} from "./fxSettings";

function FXParamInput({ param, definition, value, onCommit, onCreateAutomation }) {
  const [draft, setDraft] = useState(null);

  return (
    <label
      className="block text-xs text-gray-300"
      onDoubleClick={() => onCreateAutomation?.(value)}
    >
      {param}{definition.unit && ` (${definition.unit})`}
      {definition.choices ? (
        <select
          className="w-full rounded bg-gray-700 p-1"
          value={value}
          onChange={event => onCommit(event.target.value)}
        >
          {definition.choices.map(choice => <option key={choice}>{choice}</option>)}
        </select>
      ) : (
        <input
          className="w-full rounded bg-gray-700 p-1"
          type={definition.time ? "text" : "number"}
          min={definition.time ? undefined : definition.min}
          max={definition.time ? undefined : definition.max}
          step={definition.step}
          value={draft ?? value}
          onChange={event => setDraft(event.target.value)}
          onBlur={() => {
            if (draft === null) return;
            const next = readFXParam(definition, draft);
            if (next !== undefined) onCommit(next);
            setDraft(null);
          }}
          onKeyDown={event => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
            if (event.key === "Escape") setDraft(null);
          }}
        />
      )}
    </label>
  );
}

const FXSlot = memo(function FXSlot({
  label,
  slot,
  selected,
  preset,
  onSelect,
  trackKey,
  updateTrack,
  onCreateAutomation,
}) {
  return (
    <section className={`min-w-0 rounded border p-2 text-gray-100 ${
      selected ? "border-[var(--highlight)] bg-gray-800" : "border-gray-700 bg-gray-900"
    }`}>
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          className="block w-full truncate text-left text-sm font-semibold"
          title={label}
        >
          {label}
          <span className="block text-xs font-normal text-gray-400">
            {slot ? `Insert ${slot}` : "Unassigned"}
          </span>
        </button>
      ) : (
        <h3 className="mb-2 text-sm font-semibold">{label}</h3>
      )}

      <select
        className="w-full rounded bg-gray-700 p-1 text-sm"
        aria-label={`Effet — ${label}`}
        value={preset.effect}
        onChange={event => updateTrack(trackKey, { effect: event.target.value })}
      >
        <option value="">No Effect</option>
        {EFFECT_NAMES.map(name => <option key={name}>{name}</option>)}
      </select>

      <div className="mt-3 flex flex-col items-center gap-2">
        <input
          type="range"
          min={-60}
          max={6}
          value={preset.volume}
          onChange={event => updateTrack(trackKey, { volume: Number(event.target.value) })}
          className="h-28"
          style={{ writingMode: "vertical-lr", direction: "rtl" }}
          aria-label={`Volume — ${label}`}
          aria-valuetext={`${preset.volume} dB`}
        />
        <span
          className="text-xs tabular-nums"
          onDoubleClick={() =>
            onCreateAutomation({ trackKey, param: "volume", value: preset.volume })
          }
        >
          {preset.volume} dB
        </span>

        {FX_PARAMETERS[preset.effect] && (
          <div className="mt-2 grid w-full gap-2">
            {Object.entries(FX_PARAMETERS[preset.effect]).map(([param, definition]) => (
              <FXParamInput
                key={`${preset.effect}:${param}`}
                param={param}
                definition={definition}
                value={preset.params?.[param] ?? definition.initial}
                onCommit={value => updateTrack(trackKey, { params: { [param]: value } })}
                onCreateAutomation={value =>
                  onCreateAutomation({ trackKey, effectName: preset.effect, param, value })
                }
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
});

export default function FXChain() {
  const { colorsComponent } = useGlobalColorContext();
  const patterns = useChannelStore(state => state.patterns);
  const slots = useMemo(() => getFXSlots(patterns), [patterns]);
  const pattern = useChannelStore(state => state.getCurrentPattern());
  const channelId = useChannelStore(state => state.currentChannelID);
  const selectChannel = useChannelStore(state => state.setCurrentChannelID);
  const mix = useChannelStore(state => state.fxTracks);

  const updateTrack = useChannelStore(state => state.updateFXTrack);
  const createAutomation = useChannelStore(state => state.createAutomation);
  const { mode, currentStep } = useTransport();

  const handleCreateAutomation = (target) => {
    createAutomation({
      ...target,
      startStep: mode === "song" ? currentStep : 0,
    });
  }

  return (
    <div
      className="flex h-full flex-col overflow-auto"
      style={{ color: colorsComponent.Text, backgroundColor: colorsComponent.Background }}
    >
      <div className="grid grid-cols-2 items-start gap-2 p-2">
        <FXSlot
          label="Master"
          slot={0}
          trackKey={MASTER}
          preset={mix[MASTER] ?? DEFAULT_SETTINGS}
          updateTrack={updateTrack}
          onCreateAutomation={handleCreateAutomation}
        />

        {[...(pattern?.ch ?? [])].sort((a, b) =>
          (slots.get(a.id) ?? Infinity) - (slots.get(b.id) ?? Infinity)
        ).map(channel => {
          const key = channelKey(channel.id);
          return (
            <FXSlot
              key={key}
              slot={slots.get(channel.id)}
              label={channel.name}
              trackKey={key}
              selected={channel.id === channelId}
              preset={mix[key] ?? DEFAULT_SETTINGS}
              updateTrack={updateTrack}
              onCreateAutomation={handleCreateAutomation}
              onSelect={() => selectChannel(channel.id)}
            />
          );
        })}
      </div>
    </div>
  );
}