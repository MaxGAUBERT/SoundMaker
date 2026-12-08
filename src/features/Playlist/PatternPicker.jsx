import { useChannelStore } from "../../stores/useChannelStore";




export default function PatternPicker(){
    const {placeCapturedClips, handleCaptureClips} = useChannelStore();
    
    

    return (
        <div className="bg-red-500 fixed justify-between top-0">
            <title> Pattern Picker - Let's easily capture your patterns </title>
            <button className="rounded-2xl hover:bg-gray-600" onClick={handleCaptureClips} >
                Capture - {console.log(handleCaptureClips)}
            </button>

        </div>

    )
}

