// Phrases are recognised faster than they can be answered. While one answer is being generated, whatever is
// said next waits here and then goes to the model as one message, so nothing is lost and answers do not pile up.
// No Electron imports so this module is unit-testable in Node.

const MAX_WAITING_PHRASES = 12;

/** answer(text) is called for one batch at a time. */
function createSpeechQueue(answer, { maxWaiting = MAX_WAITING_PHRASES } = {}) {
    let waiting = [];
    let busy = false;
    let generation = 0;

    async function drain() {
        const current = generation;
        while (current === generation && waiting.length > 0) {
            const batch = waiting.splice(0);
            try {
                await answer(batch.map(phrase => phrase.text).join('\n'));
                batch.forEach(phrase => phrase.resolve());
            } catch (error) {
                batch.forEach(phrase => phrase.reject(error));
            }
        }
        if (current === generation) busy = false;
    }

    return {
        /** Settles when the batch that contains this phrase has been answered. */
        push(text) {
            return new Promise((resolve, reject) => {
                waiting.push({ text, resolve, reject });
                // A very long wait keeps the newest phrases
                while (waiting.length > maxWaiting) waiting.shift().resolve();
                if (!busy) {
                    busy = true;
                    drain();
                }
            });
        },
        /** For the end of a session: what is waiting is dropped and a running answer is no longer waited for. */
        clear() {
            generation += 1;
            busy = false;
            waiting.splice(0).forEach(phrase => phrase.resolve());
        },
    };
}

module.exports = { MAX_WAITING_PHRASES, createSpeechQueue };
