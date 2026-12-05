// Where the current turn of Gemini Live stands: what was heard, what is being answered and which question
// that answer belongs to. No Electron or network code here.

function formatSpeakerResults(results) {
    let text = '';
    for (const result of results) {
        if (result.transcript && result.speakerId) {
            const speakerLabel = result.speakerId === 1 ? 'Interviewer' : 'Candidate';
            text += `[${speakerLabel}]: ${result.transcript}\n`;
        }
    }
    return text;
}

/**
 * `nextStreamId` names each answer on the screen. The `save(question, answer)` callbacks get a finished answer
 * with its question.
 */
function createLiveTurn({ nextStreamId }) {
    let heard = '';
    let answer = '';
    let stream = '';
    // A question typed into Gemini Live is not transcribed: it is kept here to be saved with its answer
    let typedQuestion = ''; // sent, the answer has not started
    let answeringTypedQuestion = ''; // the answer being received is for this one
    let heardAtAnswerStart = 0; // length of the transcription when the answer began
    let interrupted = false;
    let closed = false; // saved on generationComplete, so the turnComplete that follows must not clear again
    let sentOn = false; // the question of this turn has gone to another model

    function resetMarks() {
        heardAtAnswerStart = 0;
        interrupted = false;
        closed = false;
    }

    /** Saves the answer with its question. */
    function closeAnswer(save) {
        // An answer that was cut off leaves what was said after it began: that is the next question
        const asked = interrupted ? heard.slice(0, heardAtAnswerStart) : heard;
        const next = interrupted ? heard.slice(heardAtAnswerStart) : '';
        const question = answeringTypedQuestion || asked.trim();
        if (question && answer.trim() !== '') {
            save(question, answer);
        }
        heard = next;
        answeringTypedQuestion = '';
        answer = '';
        heardAtAnswerStart = 0;
        interrupted = false;
    }

    return {
        /** For a new conversation. */
        startSession() {
            heard = '';
            typedQuestion = '';
            answeringTypedQuestion = '';
            resetMarks();
            sentOn = false;
        },

        /** For a new connection of the same conversation. */
        reconnect() {
            answer = '';
            heard = '';
            typedQuestion = '';
            answeringTypedQuestion = '';
            resetMarks();
        },

        addSpeakers(results) {
            heard += formatSpeakerResults(results);
        },

        addSpeech(text) {
            if (text.trim() === '') return;
            heard += text;
            // Speech after typing: the next answer is for what was said
            typedQuestion = '';
        },

        /** A part of the answer: returns everything to show so far. */
        addAnswer(text) {
            const isFirst = answer === '';
            if (isFirst) {
                stream = nextStreamId('live');
                heardAtAnswerStart = heard.length;
                // Only an answer that starts now can be for the typed question: an earlier one may still be ending
                answeringTypedQuestion = typedQuestion;
                typedQuestion = '';
            }
            answer += text;
            return { text: answer, isFirst, stream };
        },

        interrupt() {
            interrupted = true;
        },

        completeGeneration(save) {
            closeAnswer(save);
            closed = true;
        },

        /** Returns whether something has been heard that already belongs to the next question. */
        completeTurn(save) {
            // After generationComplete, what has been heard since belongs to the next question
            const heardNext = closed && heard.trim() !== '';
            if (closed) {
                // Words of the finished answer that came late are not the start of the next one
                answer = '';
                typedQuestion = answeringTypedQuestion || typedQuestion;
                answeringTypedQuestion = '';
            } else {
                // Not every model sends generationComplete, so the end of the turn saves it too
                closeAnswer(save);
            }
            closed = false;
            sentOn = false;
            return heardNext;
        },

        /** What was heard, once per turn: for the model that answers instead of Live. Empty when there is nothing to send. */
        takeQuestion() {
            const question = heard.trim();
            if (sentOn || question === '') return '';
            sentOn = true;
            return question;
        },

        /** A typed question has gone to that other model: what is heard now is not sent after it. */
        markSent() {
            sentOn = true;
        },

        setTypedQuestion(text) {
            typedQuestion = text;
        },
    };
}

module.exports = { createLiveTurn, formatSpeakerResults };
