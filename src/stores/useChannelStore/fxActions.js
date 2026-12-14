import {
    channelKey,
    FX_PARAMETERS,
    getFXSlots,
    isInsertSlot,
    MASTER,
    updateFXSettings,
} from "../../features/FXChain/fxSettings";

export const createFXActions = (get) => ({
    updateFXSlot: (channelId, slot) => {
        if (!isInsertSlot(slot)) return false;

        const { patterns } = get();
        if (!patterns.some(p => p.ch.some(ch => ch.id === channelId))) return false;

        const slots = getFXSlots(patterns);
        if (slots.get(channelId) === slot) return true;
        if ([...slots.values()].includes(slot)) return false;

        slots.set(channelId, slot);
        get()._mutate({
            patterns: patterns.map(pattern => ({
                ...pattern,
                ch: pattern.ch.map(channel => ({ ...channel, fxSlot: slots.get(channel.id) })),
            })),
        });
        return true;
    },

    updateFXTrack: (key, changes) => {
        const { fxTracks, patterns } = get();
        if (key !== MASTER && !patterns.some(p => p.ch.some(ch => channelKey(ch.id) === key))) return;

        const next = updateFXSettings(fxTracks, key, changes);
        if (next !== fxTracks) get()._mutate({ fxTracks: next });
    },

    createWetAutomation: ({ trackKey, effectName, wet, startStep }) => {
        const { automations, fxTracks, _mutate } = get();
        const definition = FX_PARAMETERS[effectName]?.wet;

        if (!definition || fxTracks[trackKey]?.effect !== effectName) return;
        if (!Number.isFinite(wet) || wet < definition.min || wet > definition.max) return;
        if (!Number.isSafeInteger(startStep) || startStep < 0) return;

        const lengthSteps = 32;
        const clip = {
            id: crypto.randomUUID(),
            target: { trackKey, effectName, param: "wet" },
            startStep,
            lengthSteps,
            points: [
                { step: 0, value: wet },
                { step: lengthSteps, value: wet },
            ],
        };

        _mutate({ automations: [...automations, clip] });
    },
});