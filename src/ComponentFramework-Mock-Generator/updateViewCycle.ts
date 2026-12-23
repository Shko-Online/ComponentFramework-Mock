/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

interface UpdateViewCycle {
    /** The number of `updateView` calls that did not return yet */
    depth: number;
    /** The notification received during `updateView` */
    pending?: () => void;
    isFlushing: boolean;
}

const cycles = new WeakMap<object, UpdateViewCycle>();

const getCycle = (mockGenerator: object): UpdateViewCycle => {
    let cycle = cycles.get(mockGenerator);
    if (!cycle) {
        cycle = { depth: 0, isFlushing: false };
        cycles.set(mockGenerator, cycle);
    }
    return cycle;
};

const flush = (cycle: UpdateViewCycle) => {
    const notify = cycle.pending;
    cycle.pending = undefined;
    if (!notify) return;
    cycle.isFlushing = true;
    try {
        notify();
    } finally {
        cycle.isFlushing = false;
    }
};

/**
 * Calls the `updateView` of a control, then the notification that the control sent during the call.
 * A control that notifies again while its notification is processed is called again from a timer,
 * so a control that notifies in every `updateView` can't block the page or overflow the stack.
 * @param mockGenerator The generator of the control
 * @param updateView Calls `updateView` and uses its result
 */
export const runUpdateView = (mockGenerator: object, updateView: () => void) => {
    const cycle = getCycle(mockGenerator);
    cycle.depth++;
    try {
        updateView();
    } catch (error) {
        cycle.pending = undefined;
        throw error;
    } finally {
        cycle.depth--;
    }
    if (cycle.depth > 0 || !cycle.pending) return;
    if (cycle.isFlushing) {
        setTimeout(() => flush(cycle), 0);
    } else {
        flush(cycle);
    }
};

/**
 * Runs the notification now or, when the control is inside `updateView`, as soon as `updateView` returns.
 * @param mockGenerator The generator of the control
 * @param notify Processes the notification
 */
export const notifyAfterUpdateView = (mockGenerator: object, notify: () => void) => {
    const cycle = getCycle(mockGenerator);
    if (cycle.depth > 0) {
        cycle.pending = notify;
    } else {
        notify();
    }
};
