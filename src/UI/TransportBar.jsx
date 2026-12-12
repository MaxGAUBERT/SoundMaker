import { useTransport } from "../Contexts/features/TransportContext"
import { IoPause, IoPlay, IoStop } from "react-icons/io5";
import { PiMetronomeFill } from "react-icons/pi";
import { SlLoop } from "react-icons/sl";
import { FaItunesNote } from "react-icons/fa";
import { BiSolidPlaylist } from "react-icons/bi";
import { useState } from "react";

export default function TransportBar(){
    const { play, isPlaying, pause, stop, toggleMetronome, metronomeEnabled,
        toggleLoop, loopEnabled, mode, setMode, bpm, setBpm} = useTransport();

    const [bpmDraft, setBpmDraft] = useState(null);

    const commitBpm = () => {
        if (bpmDraft !== null) setBpm(bpmDraft);
        setBpmDraft(null);
    };

    return (
        <div className="transport" role="group" aria-label="Transport">
            <button className="play" onClick={isPlaying ? pause : play} title={isPlaying ? "Pause" : "Play"}>
                {isPlaying ? <IoPause /> : <IoPlay />}
            </button>
            <button onClick={stop} title="Stop"><IoStop /></button>
            <button className="mode" title="Toggle mode (T)" onClick={() => setMode(mode === "pattern" ? "song" : "pattern")}>
                {mode === "pattern" ? <FaItunesNote /> : <BiSolidPlaylist />}{mode}
            </button>
            <button onClick={toggleMetronome} aria-pressed={metronomeEnabled} title="Metronome (M)"><PiMetronomeFill /></button>
            <button onClick={toggleLoop} aria-pressed={loopEnabled} title="Loop (L)"><SlLoop /></button>
            <label className="tempo">
                <input
                    type="number"
                    aria-label="BPM"
                    min={20}
                    max={300}
                    step={1}
                    value={bpmDraft ?? bpm}
                    onChange={event => setBpmDraft(event.currentTarget.value)}
                    onBlur={commitBpm}
                    onKeyDown={event => {
                        if (event.key === "Enter") {
                            event.preventDefault();
                            event.currentTarget.blur();
                        }
                        if (event.key === "Escape") setBpmDraft(null);
                    }}
                />
                BPM
            </label>
        </div>

    )
}