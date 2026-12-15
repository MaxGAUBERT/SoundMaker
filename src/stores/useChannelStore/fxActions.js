import {
    channelKey,
    getAutomationDefinition,
    getFXSlots,
    isInsertSlot,
    MASTER,
    readAutomationValue,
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
                ch: pattern.ch.map(channel => ({
                    ...channel,
                    fxSlot: slots.get(channel.id),
                })),
            })),
        });

        return true;
    },

    
    deleteAutomationClip: (clipId) => {
        const { automations, _mutate } = get();
        const remaining = automations.filter(clip => clip.id !== clipId);

        if (remaining.length === automations.length) return;

        _mutate({ automations: remaining });
    },

    updateFXTrack: (key, changes) => {
        const { fxTracks, patterns } = get();

        if (
            key !== MASTER &&
            !patterns.some(p => p.ch.some(ch => channelKey(ch.id) === key))
        ) {
            return;
        }

        const next = updateFXSettings(fxTracks, key, changes);
        if (next !== fxTracks) get()._mutate({ fxTracks: next });
    },

    createAutomation: ({ trackKey, effectName, param, value, startStep }) => {
        const { automations, fxTracks, patterns, pCols, width, _mutate } = get();
        const isVolume = param === "volume";
        const target = { trackKey, effectName: isVolume ? null : effectName, param };
        const definition = getAutomationDefinition(target);

        if (!definition || !Number.isSafeInteger(startStep) || startStep < 0) return;

        if (
            trackKey !== MASTER &&
            !patterns.some(p => p.ch.some(ch => channelKey(ch.id) === trackKey))
        ) {
            return;
        }

        if (!isVolume && fxTracks[trackKey]?.effect !== effectName) return;

        const initial = readAutomationValue(definition, value);
        if (initial === undefined) return;

        const lengthSteps = 32;
        const lastPointStep = definition.automation === "ramp"
            ? lengthSteps
            : lengthSteps - 1;

        const clip = {
            id: crypto.randomUUID(),
            target,
            startStep,
            lengthSteps,
            points: [
                { step: 0, value: initial },
                { step: lastPointStep, value: initial },
            ],
        };

        const lastColumn = Math.ceil((startStep + lengthSteps) / width);

        _mutate({
            automations: [...automations, clip],
            pCols: Math.max(pCols, lastColumn),
        });
    },


    updateAutomationPoint: (clipId, pointIndex, rawValue) => {
        const { automations, _mutate } = get();
        const clip = automations.find(item => item.id === clipId);
        const point = clip?.points[pointIndex];
        if (!point) return;

        const definition = getAutomationDefinition(clip.target);
        if (!definition) return;

        const value = readAutomationValue(definition, rawValue);
        if (value === undefined || point.value === value) return;

        const points = clip.points.map((item, index) =>
            index === pointIndex ? { ...item, value } : item
        );

        _mutate({
            automations: automations.map(item =>
                item === clip ? { ...item, points } : item
            ),
        });
    },

    addAutomationPoint: (clipId, step, rawValue) => {
        const { automations, _mutate } = get();
        const clip = automations.find(item => item.id === clipId);

        if (!clip || !Number.isSafeInteger(step)) return;
        if (step <= 0 || step >= clip.lengthSteps) return;
        if (clip.points.some(point => point.step === step)) return;

        const definition = getAutomationDefinition(clip.target);
        if (!definition) return;

        const value = readAutomationValue(definition, rawValue);
        if (value === undefined) return;

        const points = [...clip.points, { step, value }]
            .sort((a, b) => a.step - b.step);

        _mutate({
            automations: automations.map(item =>
                item.id === clipId ? { ...item, points } : item
            ),
        });
    },
});