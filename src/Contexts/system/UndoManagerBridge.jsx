import { useEffect } from 'react';
import { useUndoManagerContext } from './UndoManagerContext';
import { useChannelStore } from '../../stores/useChannelStore/useChannelStore';

export function UndoManagerBridge() {
    const { setChannelState, channelState, reset } = useUndoManagerContext();

    const setChannelCommit = useChannelStore(s => s._setCommit);
    const applyChannelSnap = useChannelStore(s => s._applySnapshot);

    useEffect(() => {
        setChannelCommit((scope, next) => {
            if (scope === "reset") {
                reset({ channel: next });
                return;
            }
            setChannelState(draft => {
                Object.keys(next).forEach(key => {
                    draft[key] = next[key];
                });
            });
        });

        return () => setChannelCommit(null);
    }, [setChannelState, setChannelCommit, reset]);

    useEffect(() => {
        if (channelState) applyChannelSnap(channelState);
    }, [channelState, applyChannelSnap]);

    return null;
}