/**
 * Records the app canvas to a video file using the browser's MediaRecorder, and saves PNG snapshots.
 *
 * The canvas is captured with `canvas.captureStream(fps)`, so the recording resolution follows the
 * drawing buffer (window size x device pixel ratio, capped by the renderer) and the frame rate is
 * the one requested here. Audio is not included.
 */

const FORMATS = [
    ['video/webm;codecs=vp9', 'webm'],
    ['video/webm;codecs=vp8', 'webm'],
    ['video/mp4;codecs=avc1.42E01E', 'mp4'],
    ['video/mp4', 'mp4'],
    ['video/webm', 'webm']
];

export const canRecord = typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function';

/**
 * Picks the first video format the browser can record.
 *
 * @returns {{ mimeType: string, ext: string } | null} The format, or null when unsupported.
 */
export const pickFormat = () => {
    if (!canRecord) return null;
    for (const [mimeType, ext] of FORMATS) {
        if (MediaRecorder.isTypeSupported(mimeType)) return { mimeType, ext };
    }
    return { mimeType: '', ext: 'webm' };
};

/** @returns {string} A filename-safe timestamp, e.g. 2026-11-16T14-21-12. */
export const timestamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

/**
 * Triggers a browser download.
 *
 * @param {Blob} blob - The file contents.
 * @param {string} filename - The file name.
 */
export const download = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    // give the browser a moment to start the download before releasing the blob
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

/**
 * @param {number} seconds - The duration.
 * @returns {string} The duration as m:ss.
 */
export const formatDuration = (seconds) => {
    const whole = Math.max(0, Math.floor(seconds));
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
};

/**
 * @param {number} bytes - The size in bytes.
 * @returns {string} The size in MB.
 */
export const formatSize = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export class CanvasRecorder {
    /**
     * @param {HTMLCanvasElement} canvas - The canvas to record.
     * @param {object} [callbacks] - Progress callbacks.
     * @param {(seconds: number) => void} [callbacks.onProgress] - Called while recording.
     * @param {(file: { blob: Blob, ext: string, seconds: number }) => void} [callbacks.onFinish] - Called with the file.
     * @param {(error: Error) => void} [callbacks.onError] - Called when recording cannot start.
     */
    constructor(canvas, { onProgress, onFinish, onError } = {}) {
        this.canvas = canvas;
        this.onProgress = onProgress;
        this.onFinish = onFinish;
        this.onError = onError;

        /** @type {MediaRecorder|null} */
        this.recorder = null;
        /** @type {MediaStream|null} */
        this.stream = null;
        this.chunks = [];
        this.startedAt = 0;
        this.frame = 0;
        this.timeout = 0;
    }

    get recording() {
        return this.recorder !== null && this.recorder.state === 'recording';
    }

    get seconds() {
        return this.recording ? (performance.now() - this.startedAt) / 1000 : 0;
    }

    /**
     * Starts recording.
     *
     * @param {object} [options] - Recording options.
     * @param {number} [options.fps] - The frame rate to capture at.
     * @param {number} [options.bitrate] - The video bitrate in bits per second.
     * @param {number} [options.duration] - Auto-stop after this many seconds, 0 to record until stopped.
     * @returns {boolean} Whether recording started.
     */
    start({ fps = 60, bitrate = 20_000_000, duration = 0 } = {}) {
        if (this.recording) return false;

        const format = pickFormat();
        if (!format) {
            this.onError?.(new Error('This browser cannot record video from a canvas.'));
            return false;
        }

        try {
            this.stream = this.canvas.captureStream(fps);
            this.chunks = [];
            this.recorder = new MediaRecorder(this.stream, {
                ...(format.mimeType ? { mimeType: format.mimeType } : {}),
                videoBitsPerSecond: Math.round(bitrate)
            });
        } catch (err) {
            this.cleanup();
            this.onError?.(/** @type {Error} */ (err));
            return false;
        }

        this.recorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) this.chunks.push(event.data);
        };
        this.recorder.onerror = (event) => {
            this.onError?.(/** @type {Error} */ (event.error ?? new Error('Recording failed.')));
        };
        this.recorder.onstop = () => {
            const seconds = (performance.now() - this.startedAt) / 1000;
            const type = format.mimeType || this.chunks[0]?.type || 'video/webm';
            const blob = new Blob(this.chunks, { type });
            this.cleanup();
            this.onFinish?.({ blob, ext: format.ext, seconds });
        };

        this.startedAt = performance.now();
        // ask for data regularly so a long recording is not held in memory as one block
        this.recorder.start(1000);

        const tick = () => {
            if (!this.recording) return;
            this.onProgress?.(this.seconds);
            this.frame = requestAnimationFrame(tick);
        };
        this.frame = requestAnimationFrame(tick);

        if (duration > 0) {
            this.timeout = window.setTimeout(() => this.stop(), duration * 1000);
        }
        return true;
    }

    stop() {
        if (!this.recording) return;
        this.recorder?.stop();
        cancelAnimationFrame(this.frame);
        clearTimeout(this.timeout);
    }

    cleanup() {
        cancelAnimationFrame(this.frame);
        clearTimeout(this.timeout);
        this.stream?.getTracks().forEach((track) => track.stop());
        this.stream = null;
        this.recorder = null;
    }
}

/**
 * Saves the current canvas contents as a PNG, grabbed right after the next render.
 *
 * @param {object} app - The PlayCanvas application.
 * @param {HTMLCanvasElement} canvas - The canvas.
 * @param {string} filename - The file name.
 * @returns {Promise<void>} Resolves once the download starts.
 */
export const saveSnapshot = (app, canvas, filename) => new Promise((resolve, reject) => {
    // the drawing buffer is only readable in the same frame it is drawn, so wait for the render
    app.once('postrender', () => {
        canvas.toBlob((blob) => {
            if (!blob) {
                reject(new Error('Could not read the canvas.'));
                return;
            }
            download(blob, filename);
            resolve();
        }, 'image/png');
    });
    app.renderNextFrame = true;
});
