// A model can accept a request and then never answer. This gives up when nothing has arrived for a while.
// No Electron imports so this module is unit-testable in Node.

const RESPONSE_TIMEOUT_MS = 60000;

/**
 * Starts counting at once. Call feed() whenever something arrives and stop() when the answer is complete.
 * `signal` cancels the request; guard(promise) fails with the timeout even if the request ignores the signal.
 */
function createIdleTimeout(message, ms = RESPONSE_TIMEOUT_MS) {
    const controller = new AbortController();
    const expired = new Promise((_, reject) => {
        controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true });
    });
    expired.catch(() => {});
    let timer = null;
    const stop = () => clearTimeout(timer);
    const feed = () => {
        stop();
        timer = setTimeout(() => controller.abort(Object.assign(new Error(message), { timedOut: true })), ms);
    };
    feed();
    return { signal: controller.signal, feed, stop, guard: promise => Promise.race([promise, expired]) };
}

module.exports = { RESPONSE_TIMEOUT_MS, createIdleTimeout };
