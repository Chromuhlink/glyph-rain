import { hasModifier, isTypingTarget } from './keys.mjs';
import { createOutputControls } from './output.mjs';
import { restoreSavedSettings, savedSettingsName } from './saved-settings.mjs';
import { createTimelineControls } from './timeline-ui.mjs';

const PRESET_NAMES = ['None / original splat', 'Neon Cyan', 'Ghost Room', 'Snowfall', 'Deep Sea', 'Hologram', 'Uplink'];

// [data path, label, minimum/type, maximum, step]
const GROUPS = [
    ['Playback', [
        ['preset', 'Preset', 'select'],
        ['animate', 'Animate effect', 'checkbox'],
        ['autoPlay', 'Cycle presets', 'checkbox'],
        ['fadeDuration', 'Transition (s)', 0, 10, 0.1],
        ['holdDuration', 'Hold preset (s)', 0.5, 30, 0.5]
    ]],
    ['Glyphs', [
        ['glyph.percent', 'Amount (%)', 0, 100, 1],
        ['glyph.size', 'Size', 0.001, 0.2, 0.001],
        ['glyph.snap', 'Snap to grid', 'checkbox'],
        ['glyph.swaps', 'Swap rate', 0, 10, 0.1],
        ['glyph.brightness', 'Brightness', 0, 10, 0.1],
        ['glyph.glow', 'Resting glow', 0, 1, 0.01],
        ['glyph.shading', 'Scene shading', 0, 1, 0.01],
        ['glyph.opacity', 'Opacity', 0, 1, 0.01],
        ['glyph.color', 'Glyph color', 'color'],
        ['glyph.head', 'Head color', 'color']
    ]],
    ['Rain & falling', [
        ['rain.speed', 'Rain speed', -50, 50, 0.1],
        ['rain.trail', 'Trail length', 0.1, 60, 0.1],
        ['rain.spacing', 'Drop spacing', 1, 150, 1],
        ['rain.head', 'Head intensity', 0, 1, 0.01],
        ['fall.distance', 'Fall distance', 0, 5, 0.01],
        ['fall.speed', 'Fall speed', -2, 2, 0.01]
    ]],
    ['Other splats', [
        ['others.density', 'Density', 0, 1, 0.01],
        ['others.maxSize', 'Maximum size', 0.001, 1, 0.001],
        ['others.opacity', 'Opacity', 0, 1, 0.01],
        ['others.brightness', 'Brightness', 0, 3, 0.01],
        ['others.tint', 'Color tint', 0, 1, 0.01],
        ['others.rain', 'Rain response', 0, 2, 0.01]
    ]],
    ['Turbulence', [
        ['turb.amount', 'Amount', 0, 2, 0.01],
        ['turb.scale', 'Swirl size', 0.01, 3, 0.01],
        ['turb.speed', 'Speed', 0, 3, 0.01],
        ['turb.room', 'Other splats', 0, 1, 0.01]
    ]],
    ['Bloom', [
        ['post.bloom', 'Intensity', 0, 0.5, 0.001],
        ['post.blurLevel', 'Blur level', 1, 16, 1]
    ]],
    ['Camera', [
        ['camera.fov', 'Field of view', 20, 120, 1],
        ['camera.orbitSpeed', 'Orbit speed', 0.02, 1, 0.01],
        ['camera.zoomSpeed', 'Zoom speed', 0.0002, 0.01, 0.0002],
        ['camera.damping', 'Smoothing', 0, 0.995, 0.005],
        ['camera.fly', 'Fly (WASD / QE)', 'checkbox'],
        ['camera.turntable', 'Turntable', 'checkbox'],
        ['camera.turntableSpeed', 'Turntable speed (°/s)', 0, 60, 1],
        ['camera.reset', 'Reset view', 'button']
    ]]
];

export function createControls(data) {
    const body = document.getElementById('controlPanelBody');
    body.replaceChildren();

    const playback = document.createElement('button');
    playback.type = 'button';
    playback.className = 'effect-playback';
    const syncPlayback = () => {
        const playing = data.get('effectPlaying');
        playback.textContent = playing ? '■ Stop effect' : '▶ Play effect';
        playback.title = playing ? 'Fade back to the original splat' : 'Fade in the selected effect';
    };
    playback.addEventListener('click', () => data.set('effectPlaying', !data.get('effectPlaying')));
    data.on('effectPlaying:set', syncPlayback);
    syncPlayback();

    // P starts and stops the effect from anywhere, panel hidden or not
    window.addEventListener('keydown', (event) => {
        if (hasModifier(event) || isTypingTarget(event.target)) return;
        if (event.key.toLowerCase() === 'p') {
            event.preventDefault();
            data.set('effectPlaying', !data.get('effectPlaying'));
        }
    });
    const playbackHint = document.createElement('p');
    playbackHint.className = 'control-hint playback-hint';
    playbackHint.textContent = 'Play / Stop (P) fades the effect in or out using Transition (s).';
    body.append(playback, playbackHint);

    const restore = document.createElement('button');
    restore.type = 'button';
    restore.className = 'restore-settings';
    restore.textContent = 'Restore Green Rain 01';
    restore.title = `Restore all settings from ${savedSettingsName}`;
    restore.addEventListener('click', () => restoreSavedSettings(data));
    body.append(restore);

    for (const [title, fields] of GROUPS) {
        const section = document.createElement('details');
        section.className = 'control-group';
        section.open = ['Playback', 'Glyphs', 'Camera'].includes(title);
        const heading = document.createElement('summary');
        heading.textContent = title;
        section.append(heading);

        for (const [path, label, typeOrMin, max, step] of fields) {
            if (typeOrMin === 'button') {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'secondary-button';
                button.textContent = label;
                button.addEventListener('click', () => data.set(path, (data.get(path) ?? 0) + 1));
                section.append(button);
                continue;
            }
            const row = document.createElement('div');
            row.className = 'control-row';
            const caption = document.createElement('label');
            caption.textContent = label;
            const input = document.createElement(typeOrMin === 'select' ? 'select' : 'input');
            input.id = `control-${path.replaceAll('.', '-')}`;
            caption.htmlFor = input.id;
            const numeric = typeof typeOrMin === 'number';
            let output;

            if (numeric) {
                input.type = 'range';
                input.min = typeOrMin;
                input.max = max;
                input.step = step;
                output = document.createElement('output');
                output.htmlFor = input.id;
                row.classList.add('control-range');
            } else if (typeOrMin === 'select') {
                PRESET_NAMES.forEach((name, index) => input.add(new Option(name, index)));
            } else {
                input.type = typeOrMin;
            }

            const sync = () => {
                const value = data.get(path);
                if (typeOrMin === 'checkbox') {
                    input.checked = value;
                } else if (typeOrMin === 'color') {
                    input.value = '#' + [0, 1, 2].map((i) =>
                        Math.round(Math.min(1, Math.max(0, value[i])) * 255).toString(16).padStart(2, '0')
                    ).join('');
                } else {
                    input.value = value;
                    if (output) output.value = String(Number(Number(value).toFixed(3)));
                }
            };

            input.addEventListener('input', () => {
                // Preserve manual edits instead of letting the next preset replace them.
                if (path === 'preset' || path.includes('.')) data.set('autoPlay', false);
                let value;
                if (typeOrMin === 'checkbox') value = input.checked;
                else if (typeOrMin === 'color') {
                    value = [1, 3, 5].map((start) => parseInt(input.value.slice(start, start + 2), 16) / 255);
                    if (!Array.isArray(data.get(path))) data.unset(path);
                } else value = Number(input.value);
                data.set(path, value);
            });
            data.on(`${path}:set`, sync);
            sync();
            row.append(caption);
            if (output) row.append(output);
            row.append(input);
            section.append(row);
        }
        body.append(section);
    }

    const footer = document.createElement('p');
    footer.className = 'control-hint';
    footer.textContent = 'Drag to orbit · right drag to look · scroll to zoom · WASD / QE to fly · ' +
        'P play / stop effect · R record · T camera timeline · K add key. Manual edits pause preset cycling.';
    const stats = document.createElement('p');
    stats.className = 'control-stats';
    const updateStats = () => {
        stats.textContent = `Rendered splats: ${data.get('data.stats.gsplats') ?? '—'}`;
    };
    data.on('data.stats.gsplats:set', updateStats);
    updateStats();
    body.append(footer, stats);
    body.append(createTimelineControls(data));
    body.append(createOutputControls(data));
}

