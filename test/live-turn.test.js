const test = require('node:test');
const assert = require('node:assert/strict');

const { createLiveTurn, formatSpeakerResults } = require('../src/utils/live-turn');

function setUp() {
    let streams = 0;
    const saved = [];
    const turn = createLiveTurn({ nextStreamId: prefix => `${prefix}-${++streams}` });
    return { turn, saved, save: (question, answer) => saved.push([question, answer]) };
}

test('speakers are named, and results without a speaker or text are left out', () => {
    const results = [{ transcript: 'hello', speakerId: 1 }, { transcript: 'hi', speakerId: 2 }, { transcript: 'noise' }, { speakerId: 1 }];
    assert.equal(formatSpeakerResults(results), '[Interviewer]: hello\n[Candidate]: hi\n');
});

test('an answer grows on one stream and is saved with what was heard', () => {
    const { turn, saved, save } = setUp();
    turn.addSpeech('what is ');
    turn.addSpeech('   ');
    turn.addSpeech('a closure');
    assert.deepEqual(turn.addAnswer('A function '), { text: 'A function ', isFirst: true, stream: 'live-1' });
    assert.deepEqual(turn.addAnswer('with its scope'), { text: 'A function with its scope', isFirst: false, stream: 'live-1' });
    assert.equal(turn.completeTurn(save), false);
    assert.deepEqual(saved, [['what is a closure', 'A function with its scope']]);

    turn.addSpeech('and another one');
    assert.equal(turn.addAnswer('Sure').stream, 'live-2');
});

test('an answer without a question, or a question without an answer, is not saved', () => {
    const { turn, saved, save } = setUp();
    turn.addAnswer('hello there');
    turn.completeTurn(save);
    turn.addSpeech('are you there');
    turn.completeTurn(save);
    turn.addAnswer('   ');
    turn.completeTurn(save);
    assert.deepEqual(saved, []);
});

test('after generationComplete, new speech belongs to the next question', () => {
    const { turn, saved, save } = setUp();
    turn.addSpeech('first');
    turn.addAnswer('one');
    turn.completeGeneration(save);
    turn.addSpeech('second');
    // A late word of the finished answer is shown on a stream of its own and must not join the next one
    turn.addAnswer(' (late)');
    assert.equal(turn.completeTurn(save), true);
    assert.deepEqual(turn.addAnswer('two'), { text: 'two', isFirst: true, stream: 'live-3' });
    turn.completeTurn(save);
    assert.deepEqual(saved, [
        ['first', 'one'],
        ['second', 'two'],
    ]);
});

test('an interrupted answer keeps what was said after it began for the next question', () => {
    const { turn, saved, save } = setUp();
    turn.addSpeech('explain this');
    turn.addAnswer('Well');
    turn.addSpeech('wait, something else');
    turn.interrupt();
    turn.completeTurn(save);
    turn.addAnswer('Yes?');
    turn.completeTurn(save);
    assert.deepEqual(saved, [
        ['explain this', 'Well'],
        ['wait, something else', 'Yes?'],
    ]);
});

test('a typed question labels the answer that starts after it, until something is said', () => {
    const { turn, saved, save } = setUp();
    turn.setTypedQuestion('typed one');
    turn.addAnswer('to the typed one');
    turn.completeTurn(save);

    turn.setTypedQuestion('typed two');
    turn.addSpeech('said instead');
    turn.addAnswer('to what was said');
    turn.completeTurn(save);
    assert.deepEqual(saved, [
        ['typed one', 'to the typed one'],
        ['said instead', 'to what was said'],
    ]);
});

test('the question for another model is given once per turn', () => {
    const { turn, save } = setUp();
    assert.equal(turn.takeQuestion(), '');
    turn.addSpeech(' tell me ');
    assert.equal(turn.takeQuestion(), 'tell me');
    turn.addSpeech('more');
    assert.equal(turn.takeQuestion(), '');
    turn.completeTurn(save);

    turn.addSpeech('next');
    turn.markSent();
    assert.equal(turn.takeQuestion(), '', 'a typed question has already gone');
});

test('a reset forgets the whole turn', () => {
    const { turn, saved, save } = setUp();
    turn.addSpeech('old words');
    turn.takeQuestion();
    turn.setTypedQuestion('old typed');
    turn.addAnswer('half an answer');
    turn.reset();
    assert.equal(turn.addAnswer('new').text, 'new');
    turn.completeTurn(save);
    assert.deepEqual(saved, []);

    turn.addSpeech('next');
    turn.takeQuestion();
    turn.reset();
    turn.addSpeech('after');
    assert.equal(turn.takeQuestion(), 'after');
});
