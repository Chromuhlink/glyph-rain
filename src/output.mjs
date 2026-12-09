import { Color, PIXELFORMAT_RGBA16F, PIXELFORMAT_RGBA32F } from 'playcanvas';

import { app, camera, cameraFrame } from './example.mjs';
import { hasModifier, isTypingTarget } from './keys.mjs';
import {
    canRecord,
    CanvasRecorder,
    download,
    formatDuration,
    formatSize,
    pickFormat,
    saveSnapshot,
    timestamp
} from './recorder.mjs';

const STORAGE_KEY = 'glyph-rain:output';

const FPS_OPTIONS = [30, 60, 120];
const QUALITY_OPTIONS = [
    ['High', 40_000_000],
    ['Balanced', 20_000_000],
    ['Small', 8_000_000]
];
const LENGTH_OPTIONS = [
    ['Until stopped', 0],
    ['5 seconds', 5],
    ['10 seconds', 10],
    ['20 seconds', 20],
    ['30 seconds', 30]
];

const loadSettings = () => {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    } catch {
        return {};
    }
};

const saveSettings = (settings) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
        // private mode and the like: settings simply will not persist
    }
};

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('application-canvas'));

const createRow = (label, input) => {
    const row = document.createElement('div');
    row.className = 'control-row';
    const caption = document.createElement('label');
    caption.textContent = label;
    caption.htmlFor = input.id;
    row.append(caption, input);
    return row;
};

const createSelect = (id, options) => {
    const select = document.createElement('select');
    select.id = id;
    for (const [label, value] of options) {
        select.add(new Option(label, String(value)));
    }
    return select;
};

/**
 * Builds the Output section: video recording and PNG snapshots.
 *
 * @param {object} data - The shared Observer data store.
 * @returns {HTMLElement} The section.
 */
export const createOutputControls = (data) => {
    const stored = loadSettings();

    const section = document.createElement('details');
    section.className = 'control-group';
    section.open = true;
    const heading = document.createElement('summary');
    heading.textContent = 'Output';
    section.append(heading);

    const format = pickFormat();
    const formatLabel = format ? (format.ext === 'mp4' ? 'MP4' : 'WebM') : '';
    const fps = createSelect('record-fps', FPS_OPTIONS.map((value) => [`${value} fps`, value]));
    const quality = createSelect('record-quality', QUALITY_OPTIONS);
    const length = createSelect('record-length', LENGTH_OPTIONS);
    fps.value = String(FPS_OPTIONS.includes(stored.fps) ? stored.fps : 60);
    quality.value = String(QUALITY_OPTIONS.some(([, v]) => v === stored.bitrate) ? stored.bitrate : 20_000_000);
    length.value = String(LENGTH_OPTIONS.some(([, v]) => v === stored.duration) ? stored.duration : 0);

    const transparent = document.createElement('input');
    transparent.type = 'checkbox';
    transparent.id = 'record-transparent';
    transparent.checked = stored.transparent !== false;
    const transparentRow = document.createElement('div');
    transparentRow.className = 'control-row';
    const transparentLabel = document.createElement('label');
    transparentLabel.textContent = 'Transparent PNG';
    transparentLabel.htmlFor = transparent.id;
    transparentRow.append(transparentLabel, transparent);

    const hide = document.createElement('input');
    hide.type = 'checkbox';
    hide.id = 'record-hide-panel';
    hide.checked = stored.hidePanel !== false;
    const timelineRestart = document.createElement('input');
    timelineRestart.type = 'checkbox';
    timelineRestart.id = 'record-timeline';
    timelineRestart.checked = stored.timelineRestart !== false;
    const timelineRow = document.createElement('div');
    timelineRow.className = 'control-row';
    const timelineLabel = document.createElement('label');
    timelineLabel.textContent = 'Restart camera timeline';
    timelineLabel.htmlFor = timelineRestart.id;
    timelineRow.append(timelineLabel, timelineRestart);

    const hideRow = document.createElement('div');
    hideRow.className = 'control-row';
    const hideLabel = document.createElement('label');
    hideLabel.textContent = 'Hide panel while recording';
    hideLabel.htmlFor = hide.id;
    hideRow.append(hideLabel, hide);

    const persist = () => saveSettings({
        fps: Number(fps.value),
        bitrate: Number(quality.value),
        duration: Number(length.value),
        hidePanel: hide.checked,
        timelineRestart: timelineRestart.checked,
        transparentPng: transparent.checked
    });
    [fps, quality, length, hide, timelineRestart, transparent].forEach((input) => input.addEventListener('change', persist));

    const record = document.createElement('button');
    record.type = 'button';
    record.className = 'record-button';
    record.textContent = '● Record video';
    record.disabled = !canRecord;

    const snapshot = document.createElement('button');
    snapshot.type = 'button';
    snapshot.className = 'secondary-button';
    snapshot.textContent = 'Save PNG snapshot';

    const status = document.createElement('p');
    status.className = 'record-status';

    const badge = document.createElement('div');
    badge.className = 'record-badge';
    badge.hidden = true;
    badge.title = 'Click or press R to stop recording';

    const setStatus = (text, tone = '') => {
        status.textContent = text;
        status.dataset.tone = tone;
    };

    const recorder = new CanvasRecorder(canvas, {
        onProgress: (seconds) => {
            record.textContent = `■ Stop recording (${formatDuration(seconds)})`;
            badge.textContent = `● REC ${formatDuration(seconds)} — click or press R to stop`;
            setStatus(`Recording ${formatDuration(seconds)} · ${formatLabel}`, 'live');
        },
        onFinish: ({ blob, ext, seconds }) => {
            const name = `glyph-rain-${timestamp()}.${ext}`;
            download(blob, name);
            setStatus(`Saved ${name} · ${formatDuration(seconds)} · ${formatSize(blob.size)}`, 'done');
            finish();
        },
        onError: (error) => {
            setStatus(error.message, 'error');
            finish();
        }
    });

    const finish = () => {
        document.body.classList.remove('hide-panel');
        badge.hidden = true;
        badge.textContent = '';
        record.textContent = '● Record video';
        record.classList.remove('recording');
    };

    const start = () => {
        if (!canRecord) return;
        const hidePanel = hide.checked;
        if (!recorder.start({
            fps: Number(fps.value),
            bitrate: Number(quality.value),
            duration: Number(length.value)
        })) {
            return;
        }
        if (timelineRestart.checked && (data.get('camera.keys') ?? 0) > 0) {
            data.set('camera.restart', (data.get('camera.restart') ?? 0) + 1);
        }
        record.classList.add('recording');
        if (hidePanel) {
            document.body.classList.add('hide-panel');
            badge.hidden = false;
            badge.textContent = `● REC ${formatDuration(0)} — click or press R to stop`;
            document.body.append(badge);
        }
        setStatus(`Recording ${formatDuration(0)} · ${formatLabel}`, 'live');
    };

    const stop = () => recorder.stop();

    record.addEventListener('click', () => {
        if (recorder.recording) stop();
        else start();
    });
    badge.addEventListener('click', stop);

    snapshot.addEventListener('click', async () => {
        snapshot.disabled = true;
        const clearColor = camera.camera.clearColor.clone();
        const formats = cameraFrame.rendering.renderFormats.slice();
        const alpha = transparent.checked;

        try {
            if (alpha) {
                // the default HDR scene target (RG11B10F) has no alpha channel, so the frame would
                // come out opaque. Capture on an RGBA target, cleared to alpha 0.
                cameraFrame.rendering.renderFormats = [PIXELFORMAT_RGBA16F, PIXELFORMAT_RGBA32F];
                cameraFrame.update();
                camera.camera.clearColor = new Color(clearColor.r, clearColor.g, clearColor.b, 0);
            }
            const name = `glyph-rain-${timestamp()}.png`;
            await saveSnapshot(app, canvas, name);
            setStatus(`Saved ${name}${alpha ? ' · transparent background' : ''}`, 'done');
        } catch (error) {
            setStatus(error.message, 'error');
        } finally {
            camera.camera.clearColor = clearColor;
            if (alpha) {
                cameraFrame.rendering.renderFormats = formats;
                cameraFrame.update();
            }
            snapshot.disabled = false;
        }
    });

    window.addEventListener('keydown', (event) => {
        if (hasModifier(event) || isTypingTarget(event.target)) return;
        if (event.key.toLowerCase() === 'r') {
            event.preventDefault();
            if (recorder.recording) stop();
            else start();
        }
    });

    setStatus(
        canRecord ? `Ready · ${formatLabel} · press R to record` : 'Video recording is not supported in this browser.',
        canRecord ? '' : 'error'
    );

    const hint = document.createElement('p');
    hint.className = 'control-hint';
    hint.textContent = 'Records the canvas exactly as shown at the current window size. Use a larger window or a ' +
        'fullscreen tab for a bigger video. Audio is not recorded. Transparent PNGs keep an alpha channel, ' +
        'ready to drop onto another background.';

    section.append(
        createRow('Frame rate', fps),
        createRow('Quality', quality),
        createRow('Length', length),
        transparentRow,
        timelineRow,
        hideRow,
        record,
        snapshot,
        status,
        hint
    );

    return section;
};
