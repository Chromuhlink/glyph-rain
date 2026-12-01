import { hasModifier, isTypingTarget } from './keys.mjs';

/**
 * The Camera timeline section: transport, scrubber, duration, loop and keyframe chips.
 */

const formatTime = (seconds) => `${seconds.toFixed(1)}s`;

/**
 * Builds the Camera timeline section.
 *
 * @param {object} data - The shared Observer data store.
 * @returns {HTMLElement} The section.
 */
export const createTimelineControls = (data) => {
    const section = document.createElement('details');
    section.className = 'control-group';
    section.open = true;
    const heading = document.createElement('summary');
    heading.textContent = 'Camera timeline';
    section.append(heading);

    // transport
    const transport = document.createElement('div');
    transport.className = 'timeline-transport';
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'timeline-play';
    const stop = document.createElement('button');
    stop.type = 'button';
    stop.className = 'timeline-stop';
    stop.textContent = '⏹ Stop';
    stop.title = 'Stop playback and return to the start';
    transport.append(play, stop);

    // scrubber
    const scrubRow = document.createElement('div');
    scrubRow.className = 'control-row control-range timeline-scrub-row';
    const scrubLabel = document.createElement('label');
    scrubLabel.textContent = 'Playhead';
    scrubLabel.htmlFor = 'timeline-scrub';
    const scrubOutput = document.createElement('output');
    scrubOutput.htmlFor = 'timeline-scrub';
    const scrub = document.createElement('input');
    scrub.type = 'range';
    scrub.id = 'timeline-scrub';
    scrub.min = '0';
    scrub.max = '12';
    scrub.step = '0.01';
    scrub.value = '0';
    scrubRow.append(scrubLabel, scrubOutput, scrub);

    // duration + loop
    const durationRow = document.createElement('div');
    durationRow.className = 'control-row';
    const durationLabel = document.createElement('label');
    durationLabel.textContent = 'Duration (s)';
    durationLabel.htmlFor = 'timeline-duration';
    const duration = document.createElement('input');
    duration.type = 'number';
    duration.id = 'timeline-duration';
    duration.min = '0.5';
    duration.max = '600';
    duration.step = '0.5';
    duration.value = '12';
    duration.className = 'timeline-number';
    durationRow.append(durationLabel, duration);

    const loopRow = document.createElement('div');
    loopRow.className = 'control-row';
    const loopLabel = document.createElement('label');
    loopLabel.textContent = 'Loop';
    loopLabel.htmlFor = 'timeline-loop';
    const loop = document.createElement('input');
    loop.type = 'checkbox';
    loop.id = 'timeline-loop';
    loop.checked = true;
    loopRow.append(loopLabel, loop);

    // keys
    const keysLabel = document.createElement('p');
    keysLabel.className = 'timeline-keys-label';
    keysLabel.textContent = 'Keys';
    const keys = document.createElement('div');
    keys.className = 'timeline-keys';

    const actions = document.createElement('div');
    actions.className = 'timeline-actions';
    const addKey = document.createElement('button');
    addKey.type = 'button';
    addKey.className = 'secondary-button';
    addKey.textContent = '+ Key';
    addKey.title = 'Add a key at the playhead from the current camera view (K)';
    const deleteKey = document.createElement('button');
    deleteKey.type = 'button';
    deleteKey.className = 'secondary-button';
    deleteKey.textContent = 'Delete key';
    deleteKey.title = 'Remove the key at the playhead';
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'secondary-button';
    clear.textContent = 'Clear keys';
    clear.title = 'Remove every key';
    actions.append(addKey, deleteKey, clear);

    const hint = document.createElement('p');
    hint.className = 'control-hint';
    hint.textContent = 'Move the camera, then add a key. Keys follow the camera\'s position and its look-at ' +
        'target, eased between keys. Press K to add a key, T to play or pause.';

    // --- sync ----------------------------------------------------------------------------------

    const renderKeys = () => {
        const times = data.get('camera.keyTimes') ?? [];
        keys.replaceChildren();
        if (!times.length) {
            const empty = document.createElement('span');
            empty.className = 'timeline-empty';
            empty.textContent = 'No keys yet';
            keys.append(empty);
        }
        for (const time of times) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'timeline-key';
            chip.dataset.time = String(time);
            chip.textContent = formatTime(time);
            chip.title = `Jump to ${formatTime(time)}`;
            chip.addEventListener('click', () => data.set('camera.playhead', time));
            chip.addEventListener('dblclick', () => {
                data.set('camera.playhead', time);
                data.set('camera.keyDelete', (data.get('camera.keyDelete') ?? 0) + 1);
            });
            keys.append(chip);
        }
        const hasKeys = times.length > 0;
        play.disabled = !hasKeys;
        deleteKey.disabled = !hasKeys;
        clear.disabled = !hasKeys;
        syncPlayhead(data.get('camera.playhead') ?? 0);
    };

    const syncTransport = () => {
        const playing = !!data.get('camera.timelinePlaying');
        play.textContent = playing ? '⏸ Pause' : '▶ Play';
        play.classList.toggle('playing', playing);
        section.classList.toggle('timeline-playing', playing);
    };

    const syncPlayhead = (time) => {
        scrub.value = String(time);
        scrubOutput.value = `${formatTime(Number(time))} / ${formatTime(Number(scrub.max))}`;
        for (const chip of keys.querySelectorAll('.timeline-key')) {
            chip.classList.toggle('active', Math.abs(Number(chip.dataset.time) - time) < 0.06);
        }
    };

    const syncDuration = () => {
        const value = Number(data.get('camera.duration')) || 12;
        duration.value = String(value);
        if (Number(scrub.max) !== value) {
            scrub.max = String(value);
            syncPlayhead(data.get('camera.playhead') ?? 0);
        }
    };

    // --- wiring --------------------------------------------------------------------------------

    play.addEventListener('click', () => data.set('camera.timelinePlaying', !data.get('camera.timelinePlaying')));
    stop.addEventListener('click', () => {
        data.set('camera.timelinePlaying', false);
        data.set('camera.playhead', 0);
    });
    scrub.addEventListener('input', () => data.set('camera.playhead', Number(scrub.value)));
    duration.addEventListener('change', () => data.set('camera.duration', Number(duration.value)));
    loop.addEventListener('change', () => data.set('camera.loop', loop.checked));
    addKey.addEventListener('click', () => data.set('camera.keyAdd', (data.get('camera.keyAdd') ?? 0) + 1));
    deleteKey.addEventListener('click', () => data.set('camera.keyDelete', (data.get('camera.keyDelete') ?? 0) + 1));
    clear.addEventListener('click', () => data.set('camera.keysClear', (data.get('camera.keysClear') ?? 0) + 1));

    data.on('camera.playhead:set', syncPlayhead);
    data.on('camera.duration:set', syncDuration);
    data.on('camera.loop:set', (value) => {
        loop.checked = !!value;
    });
    data.on('camera.timelinePlaying:set', syncTransport);
    data.on('camera.keyTimes:set', renderKeys);
    data.on('camera.keys:set', renderKeys);

    window.addEventListener('keydown', (event) => {
        if (hasModifier(event) || isTypingTarget(event.target)) return;
        const key = event.key.toLowerCase();
        if (key === 'k') {
            event.preventDefault();
            data.set('camera.keyAdd', (data.get('camera.keyAdd') ?? 0) + 1);
        } else if (key === 't') {
            event.preventDefault();
            if ((data.get('camera.keys') ?? 0) > 0) {
                data.set('camera.timelinePlaying', !data.get('camera.timelinePlaying'));
            }
        }
    });

    // initial render
    loop.checked = !!data.get('camera.loop');
    syncDuration();
    syncTransport();
    renderKeys();

    section.append(transport, scrubRow, durationRow, loopRow, keysLabel, keys, actions, hint);
    return section;
};
