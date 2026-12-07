import React, { useState } from 'react';
import { useGlobalColorContext } from '../../Contexts/UI/GlobalColorContext';




export default function FXPanel() {

    const [effects, setEffects] = useState(
        [
            {
                name: "Reverb",
                enabled: true,
                parameters: {
                    decay: 2.5,
                    mix: 0.5
                }
            },
            {
                name: "Delay",
                enabled: false,
                parameters: {
                    time: 0.3,
                    feedback: 0.4,
                    mix: 0.5
                }
            }
        ]

    );

    const { colorsComponent } = useGlobalColorContext();

    return (
        <div className="flex flex-col p-4 rounded-lg shadow-md" style={{ backgroundColor: colorsComponent.Background }}>
            <h2 className="text-lg font-semibold mb-4" style={{ color: colorsComponent.Text }}>Effects Panel</h2>
            {effects.map((effect, index) => (
                <div key={index} className="mb-4 p-4 rounded-lg" style={{ backgroundColor: colorsComponent.BackgroundIO }}>
                    <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold" style={{ color: colorsComponent.Text }}>{effect.name}</span>
                        <label className="switch">
                            <input type="checkbox" checked={effect.enabled} onChange={() => {
                                const newEffects = [...effects];
                                newEffects[index].enabled = !newEffects[index].enabled;
                                setEffects(newEffects);
                            }
                            } />
                            <span className="slider round" style={{ backgroundColor: effect.enabled ? colorsComponent.Border : '#ccc' }}></span>
                        </label>
                    </div>
                    <div className="flex flex-col space-y-2">
                        {Object.keys(effect.parameters).map((param, paramIndex) => (
                            <div key={paramIndex} className="flex items-center space-x-2">
                                <label className="w-24" style={{ color: colorsComponent.Text }}>{param}</label>
                                <input
                                    type="range"
                                    min={param === 'decay' ? 0 : 0}
                                    max={param === 'decay' ? 10 : 1}
                                    step={param === 'decay' ? 0.1 : 0.01}
                                    value={effect.parameters[param]}
                                    onChange={(e) => {
                                        const newEffects = [...effects];
                                        newEffects[index].parameters[param] = parseFloat(e.target.value);
                                        setEffects(newEffects);
                                    }
                                    }       
                            style={{ flex: 1 }}
                                />
                                <span style={{ color: colorsComponent.Text }}>{effect.parameters[param].toFixed(2)}</span>
                            </div>
                        ))}
                    </div>
            </div>
            )
            )}
    </div>
    );
}