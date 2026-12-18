import {
    channelKey,
    getAutomationDefinition,
    getFXSlots,
    isInsertSlot,
    MASTER,
    readAutomationValue,
    updateFXSettings,
} from "../../features/FXChain/fxSettings";

function getEndColumn(startStep, lengthSteps, playlistStepsPerColumn) {
    const stepsPerColumn =
        Number.isSafeInteger(playlistStepsPerColumn) && playlistStepsPerColumn > 0
            ? playlistStepsPerColumn
            : 16;

    return Math.ceil((startStep + lengthSteps) / stepsPerColumn);
}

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

    resizeAutomationClip: (clipId, requestedLength) => {
        const { automations, pCols, playlistStepsPerColumn, _mutate } = get();
        const clip = automations.find(item => item.id === clipId);

        if (!clip || !Number.isSafeInteger(requestedLength)) return;

        const definition = getAutomationDefinition(clip.target);
        if (!definition) return;

        const isRamp = definition.automation === "ramp";
        const lengthSteps = Math.max(2, requestedLength, clip.points.length);
        if (lengthSteps === clip.lengthSteps) return;

        const oldEnd = Math.max(1, clip.points.at(-1)?.step ?? 0);
        const newEnd = isRamp ? lengthSteps : lengthSteps - 1;
        const points = [];

        for (const [index, point] of clip.points.entries()) {
            const scaledStep = Math.round((point.step / oldEnd) * newEnd);
            const firstFreeStep = (points.at(-1)?.step ?? -1) + 1;
            const lastFreeStep = newEnd - (clip.points.length - 1 - index);

            points.push({
                ...point,
                step: Math.max(firstFreeStep, Math.min(lastFreeStep, scaledStep)),
            });
        }

        const endColumn = getEndColumn(clip.startStep, lengthSteps, playlistStepsPerColumn);

        _mutate({
            automations: automations.map(item =>
                item === clip ? { ...item, lengthSteps, points } : item
            ),
            pCols: Math.max(pCols, endColumn),
        });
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
        const { automations, fxTracks, patterns, pCols, playlistStepsPerColumn, _mutate } = get();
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

        const endColumn = getEndColumn(startStep, lengthSteps, playlistStepsPerColumn);

        _mutate({
            automations: [...automations, clip],
            pCols: Math.max(pCols, endColumn),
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