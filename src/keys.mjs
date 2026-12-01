/**
 * Keyboard shortcut helper: shortcuts stay out of the way of fields where letters mean text.
 */

const TEXT_INPUT_TYPES = new Set([
    'text', 'number', 'search', 'email', 'url', 'password', 'tel',
    'date', 'time', 'datetime-local', 'month', 'week'
]);

/**
 * Whether a keyboard event's target expects typed text, so shortcuts should be ignored.
 *
 * @param {EventTarget|null} target - The event target.
 * @returns {boolean} True when the target is a text field or editable element.
 */
export const isTypingTarget = (target) => {
    const element = /** @type {HTMLElement|null} */ (target);
    if (!element || typeof element.closest !== 'function') return false;
    if (element.isContentEditable) return true;
    if (element.closest('textarea, [contenteditable]')) return true;
    const input = /** @type {HTMLInputElement|null} */ (element.closest('input'));
    if (!input) return false;
    return TEXT_INPUT_TYPES.has((input.type || 'text').toLowerCase());
};

/**
 * Whether the event has a modifier held, which means it belongs to the browser or OS.
 *
 * @param {KeyboardEvent} event - The keyboard event.
 * @returns {boolean} True when a modifier is held.
 */
export const hasModifier = (event) => event.metaKey || event.ctrlKey || event.altKey;
