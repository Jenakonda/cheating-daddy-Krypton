const test = require('node:test');
const assert = require('node:assert/strict');

const {
    API_CONTEXT_LIMITS,
    CONTEXT_SEARCH_TOOL,
    SEARCH_TOOL_NAME,
    sanitizeApiContextLimit,
    withExcerpts,
    answerToolCall,
} = require('../src/utils/api-context');
const { chunkDocumentSections, searchContextBundle } = require('../src/utils/context-folder');
const { getSystemPrompt } = require('../src/utils/prompts');

const largeFolder = {
    mode: 'rag',
    inlineText: 'Loaded documents:\n- biology.md',
    chunks: chunkDocumentSections('biology.md', [
        { heading: 'Plants', text: 'Photosynthesis turns light into chemical energy inside chloroplasts.' },
        { heading: 'Cells', text: 'Mitochondria release energy through respiration.' },
    ]),
};

test('only the offered context limits are accepted', () => {
    assert.equal(API_CONTEXT_LIMITS[0], 24000);
    assert.equal(sanitizeApiContextLimit('60000'), 60000);
    assert.equal(sanitizeApiContextLimit(100000), 100000);
    for (const value of [undefined, null, '', 'lots', -1, 0, 24001, 1e9]) {
        assert.equal(sanitizeApiContextLimit(value), 24000);
    }
});

test('matching excerpts travel with a question about a large folder only', () => {
    const message = withExcerpts(largeFolder, 'What is photosynthesis?');
    assert.match(message, /\[Context: biology\.md · Plants\][\s\S]*chloroplasts/);
    assert.ok(message.endsWith('[Current question]:\nWhat is photosynthesis?'));

    // The search uses the question, the message may carry more around it
    const wrapped = withExcerpts(largeFolder, 'photosynthesis', 'Earlier answer.\n\nMy message: photosynthesis');
    assert.ok(wrapped.endsWith('My message: photosynthesis'));

    assert.equal(withExcerpts(largeFolder, 'quarterly revenue'), 'quarterly revenue');
    assert.equal(withExcerpts({ ...largeFolder, mode: 'inline' }, 'photosynthesis'), 'photosynthesis');
    assert.equal(withExcerpts(null, 'photosynthesis'), 'photosynthesis');
});

test('a search with several matching parts returns the best one first', () => {
    const folder = {
        chunks: chunkDocumentSections('notes.md', [
            { heading: 'Weak', text: 'The ledger is kept in the office, next to many other unrelated things and papers.' },
            { heading: 'Best', text: 'Ledger ledger: the seedling ledger.' },
            { heading: 'None', text: 'Nothing to do with it.' },
        ]),
    };
    const { matches, formattedText } = searchContextBundle(folder, 'seedling ledger');
    assert.deepEqual(
        matches.map(match => match.section),
        ['Best', 'Weak']
    );
    assert.ok(formattedText.indexOf('Best') < formattedText.indexOf('Weak'));
});

test('every function call gets a response with its id', () => {
    const call = (args, name = SEARCH_TOOL_NAME) => answerToolCall(largeFolder, { id: 'call-1', name, args });

    const found = call({ query: 'respiration' });
    assert.equal(found.id, 'call-1');
    assert.equal(found.name, SEARCH_TOOL_NAME);
    assert.match(found.response.output, /Mitochondria/);

    assert.equal(call({ query: 'quarterly revenue' }).response.output, 'Nothing in the files matches this query.');
    for (const args of [undefined, {}, { query: '  ' }, { query: 42 }]) {
        assert.ok(call(args).response.error);
    }
    assert.ok(call({ query: 'respiration' }, 'delete_files').response.error);
    assert.equal(answerToolCall(null, { id: 'x', name: SEARCH_TOOL_NAME, args: { query: 'a b' } }).id, 'x');
});

test('the role and the files are not presented as the limit of what may be answered', () => {
    const { profilePrompts } = require('../src/utils/prompts');
    for (const profile of Object.keys(profilePrompts)) {
        for (const folder of [null, largeFolder]) {
            const prompt = getSystemPrompt(profile, 'MY-OWN-RULE', false, 'auto', folder);
            assert.equal(prompt.split('**SCOPE:**').length, 2, `${profile}: the scope rule appears once`);
            assert.match(prompt, /Never refuse, and never say that a question is outside/);
            // The user's own instructions come after the default and so can restrict it
            assert.ok(prompt.indexOf('**SCOPE:**') < prompt.indexOf('MY-OWN-RULE'), profile);
        }
    }
    assert.match(getSystemPrompt('exam', '', false, 'auto', largeFolder), /they do not limit what you may answer/);
});

test('the model is told to search only when it has the function', () => {
    assert.equal(CONTEXT_SEARCH_TOOL.functionDeclarations[0].behavior, 'BLOCKING');
    const prompt = notes => getSystemPrompt('interview', '', false, 'auto', { ...largeFolder, ...notes });
    assert.ok(prompt({ searchTool: true }).includes(`call ${SEARCH_TOOL_NAME}`));
    assert.ok(!prompt({ searchTool: false }).includes(SEARCH_TOOL_NAME));
    assert.ok(!prompt({ excerptsAttached: true }).includes(SEARCH_TOOL_NAME));
    assert.ok(prompt({ excerptsAttached: true }).includes('never invent'));
});
