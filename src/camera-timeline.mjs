import { Vec3 } from 'playcanvas';

/**
 * A camera timeline: keyframes of camera position and look-at target, played back over a duration.
 *
 * Keys are plain arrays so the timeline can be saved and reloaded from JSON. While it plays, the
 * orbit controls are parked, and the view is handed back to them when it pauses, keeping the last
 * target as the new orbit focus point.
 */

const STORAGE_KEY = 'glyph-rain:camera-timeline';
const EPSILON = 0.05;
const DEFAULT_DURATION = 12;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const smoothstep = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

const tmpForward = new Vec3();
const tmpPosition = new Vec3();
const tmpTarget = new Vec3();

/** @typedef {{ time: number, position: number[], target: number[] }} CameraKey */

export class CameraTimeline {
    /**
     * @param {object} options - The timeline options.
     * @param {import('playcanvas').Entity} options.camera - The camera entity.
     * @param {Vec3} options.focusPoint - The scene's framed focus point.
     * @param {object} options.cameraControls - The CameraControls script instance.
     * @param {object} options.data - The shared Observer data store.
     */
    constructor({ camera, focusPoint, cameraControls, data }) {
        this.camera = camera;
        this.focusPoint = focusPoint.clone();
        this.cameraControls = cameraControls;
        this.data = data;

        /** @type {CameraKey[]} */
        this.keys = [];
        this.duration = DEFAULT_DURATION;
        this.loop = true;
        this.time = 0;
        this.playing = false;
        this.active = false;
        this.internal = false;

        this.load();
        this.wire();
        this.publish();
    }

    // --- storage -------------------------------------------------------------------------------

    load() {
        try {
            const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
            if (!stored) return;
            if (Array.isArray(stored.keys)) {
                this.keys = stored.keys
                    .filter((key) => Array.isArray(key?.position) && Array.isArray(key?.target))
                    .map((key) => ({
                        time: Math.max(0, Number(key.time) || 0),
                        position: key.position.slice(0, 3).map(Number),
                        target: key.target.slice(0, 3).map(Number)
                    }))
                    .sort((a, b) => a.time - b.time);
            }
            if (Number.isFinite(stored.duration)) this.duration = Math.max(0.5, stored.duration);
            if (typeof stored.loop === 'boolean') this.loop = stored.loop;
        } catch {
            // a broken or unavailable store just means starting with an empty timeline
        }
    }

    save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                duration: this.duration,
                loop: this.loop,
                keys: this.keys
            }));
        } catch {
            // private mode and the like: the timeline simply will not persist
        }
    }

    // --- data wiring ---------------------------------------------------------------------------

    wire() {
        const { data } = this;

        data.on('camera.playhead:set', (value) => {
            if (this.internal) return;
            this.time = clamp(Number(value) || 0, 0, this.duration);
            if (!this.playing && this.keys.length) {
                // show the pose at the playhead, then leave the camera free to be moved and keyed
                this.apply();
                this.syncControls();
            }
        });

        data.on('camera.duration:set', (value) => {
            if (this.internal) return;
            this.duration = clamp(Number(value) || DEFAULT_DURATION, 0.5, 600);
            if (this.time > this.duration) {
                this.time = this.duration;
                this.publishPlayhead();
            }
            this.save();
            this.publish();
        });

        data.on('camera.loop:set', (value) => {
            if (this.internal) return;
            this.loop = !!value;
            this.save();
        });

        data.on('camera.timelinePlaying:set', (playing) => {
            if (this.internal) return;
            if (playing) this.play();
            else this.pause();
        });

        data.on('camera.keyAdd:set', () => this.addKey());
        data.on('camera.keyDelete:set', () => this.removeKeyAtPlayhead());
        data.on('camera.keysClear:set', () => this.clear());
        data.on('camera.restart:set', () => this.restart());

        // the turntable takes the camera over, so the timeline steps aside
        data.on('camera.turntable:set', (enabled) => {
            if (enabled && this.playing) this.pause();
        });
    }

    /**
     * Mirrors the timeline's state into the shared data store for the controls.
     *
     * @param {boolean} [all] - Whether to publish every field, not just the key list.
     */
    publish() {
        const { data } = this;
        const times = this.keys.map((key) => Math.round(key.time * 100) / 100);

        this.internal = true;
        data.unset('camera.keyTimes');
        data.set('camera.keyTimes', times);
        data.set('camera.keys', this.keys.length);
        data.set('camera.duration', this.duration);
        data.set('camera.loop', this.loop);
        data.set('camera.timelinePlaying', this.playing);
        this.internal = false;
        this.publishPlayhead();
    }

    publishPlayhead() {
        this.internal = true;
        this.data.set('camera.playhead', Math.round(this.time * 1000) / 1000);
        this.internal = false;
    }

    // --- keyframes -----------------------------------------------------------------------------

    /**
     * Returns the point the camera is currently looking at: where the view ray passes closest to the
     * scene focus point.
     *
     * @returns {Vec3} The target point.
     */
    lookTarget() {
        const position = this.camera.getPosition();
        const forward = this.camera.getRotation().transformVector(Vec3.FORWARD, tmpForward);
        const distance = this.focusPoint.clone().sub(position).dot(forward);
        return position.clone().add(forward.mulScalar(Math.max(distance, 0.5)));
    }

    /**
     * Adds a key at the playhead from the camera's current pose, replacing a key already there.
     *
     * @returns {CameraKey} The key.
     */
    addKey() {
        const position = this.camera.getPosition();
        const target = this.lookTarget();
        const time = Math.round(this.time * 100) / 100;
        /** @type {CameraKey} */
        const key = {
            time,
            position: [position.x, position.y, position.z],
            target: [target.x, target.y, target.z]
        };

        const existing = this.keys.findIndex((item) => Math.abs(item.time - time) <= EPSILON);
        if (existing >= 0) this.keys[existing] = key;
        else this.keys.push(key);

        this.keys.sort((a, b) => a.time - b.time);
        if (time > this.duration) this.duration = Math.ceil(time);
        this.save();
        this.publish();
        return key;
    }

    removeKeyAtPlayhead() {
        const index = this.keys.findIndex((key) => Math.abs(key.time - this.time) <= 0.15);
        if (index < 0) return;
        this.keys.splice(index, 1);
        this.save();
        this.publish();
    }

    clear() {
        this.keys = [];
        this.playing = false;
        this.time = 0;
        this.syncControls();
        this.save();
        this.publish();
    }

    /**
     * Samples the keyframed pose at a time.
     *
     * @param {number} time - The timeline time in seconds.
     * @returns {{ position: Vec3, target: Vec3 } | null} The pose, or null without keys.
     */
    sample(time) {
        const keys = this.keys;
        if (!keys.length) return null;

        let position;
        let target;
        const first = keys[0];
        const last = keys[keys.length - 1];

        if (time <= first.time) {
            position = first.position;
            target = first.target;
        } else if (time >= last.time) {
            position = last.position;
            target = last.target;
        } else {
            let index = 1;
            while (index < keys.length && keys[index].time < time) index++;
            const a = keys[index - 1];
            const b = keys[index];
            const span = b.time - a.time || 1;
            const t = smoothstep(clamp((time - a.time) / span, 0, 1));
            position = a.position.map((value, i) => lerp(value, b.position[i], t));
            target = a.target.map((value, i) => lerp(value, b.target[i], t));
        }

        return {
            position: tmpPosition.set(position[0], position[1], position[2]).clone(),
            target: tmpTarget.set(target[0], target[1], target[2]).clone()
        };
    }

    apply() {
        const pose = this.sample(this.time);
        if (!pose) return;
        this.camera.setPosition(pose.position);
        this.camera.lookAt(pose.target);
    }

    // --- playback ------------------------------------------------------------------------------

    takeCamera() {
        if (this.active) return;
        this.cameraControls.enabled = false;
        this.active = true;
    }

    /**
     * Hands the camera back to the orbit controls at the pose currently shown, so it can be moved
     * freely and keyed again.
     */
    syncControls() {
        const pose = this.sample(this.time);
        const position = this.camera.getPosition().clone();
        const target = pose ? pose.target.clone() : this.focusPoint.clone();
        // keep orbiting around the target the shot is looking at
        this.cameraControls.focusPoint = target;
        this.cameraControls.reset(target, position);
        this.cameraControls.enabled = true;
        this.active = false;
    }

    releaseCamera() {
        if (!this.active) return;
        this.syncControls();
    }

    play() {
        if (!this.keys.length) {
            this.playing = false;
            this.publish();
            return;
        }
        if (this.data.get('camera.turntable')) this.data.set('camera.turntable', false);
        this.playing = true;
        this.takeCamera();
        if (this.time >= this.duration) this.time = 0;
        this.apply();
        this.publish();
    }

    pause() {
        this.playing = false;
        this.apply();
        this.syncControls();
        this.publish();
    }

    restart() {
        this.time = 0;
        this.play();
    }

    stop() {
        this.pause();
        this.time = 0;
        this.publishPlayhead();
    }

    /**
     * Advances playback. Call once per frame.
     *
     * @param {number} dt - The frame delta time in seconds.
     */
    update(dt) {
        if (!this.playing || !this.keys.length) return;

        this.time += dt;
        if (this.time >= this.duration) {
            if (this.loop) {
                this.time %= this.duration;
            } else {
                this.time = this.duration;
                this.apply();
                this.pause();
                return;
            }
        }

        this.apply();
        this.publishPlayhead();
    }
}
