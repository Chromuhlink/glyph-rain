import snapshot from '../presets/antithesis-green-rain-01.json';

export const savedSettingsName = snapshot.name;

export function restoreSavedSettings(data) {
    const settings = snapshot.settings;
    // Apply playback/preset changes first: their listeners can replace effect values.
    data.set('autoPlay', false);
    data.set('effectPlaying', settings.effectPlaying);
    data.set('preset', settings.preset);
    for (const [key, value] of Object.entries(settings)) {
        if (['autoPlay', 'effectPlaying', 'preset'].includes(key)) continue;
        if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
            for (const [property, setting] of Object.entries(value)) {
                const path = `${key}.${property}`;
                if (Array.isArray(setting)) {
                    data.unset(path);
                    data.set(path, setting.slice());
                } else {
                    data.set(path, setting);
                }
            }
        } else {
            data.set(key, value);
        }
    }
}
