const test = require('node:test');
const assert = require('node:assert/strict');

const { MAX_TEXT_LENGTH, writeClipboardText, readClipboardImage } = require('../src/utils/clipboard');

function fakeImage(width, height) {
    return {
        isEmpty: () => width === 0,
        getSize: () => ({ width, height }),
        resize: size => fakeImage(size.width, Math.round((height * size.width) / width)),
        toJPEG: quality => Buffer.from(`jpeg ${width} ${quality}`),
    };
}

const clipboardWith = (...items) => ({
    read: async () => items.map(types => ({ types, getType: async () => new Blob(['png bytes']) })),
});

test('writeClipboardText writes only a string of a reasonable size', async () => {
    const written = [];
    const clipboard = { writeText: async text => written.push(text) };

    assert.equal(await writeClipboardText(clipboard, 'answer'), true);
    assert.equal(await writeClipboardText(clipboard, { text: 'object' }), false);
    assert.equal(await writeClipboardText(clipboard, 'x'.repeat(MAX_TEXT_LENGTH + 1)), false);
    assert.deepEqual(written, ['answer']);
});

test('readClipboardImage turns a copied picture into a JPEG no wider than 1280 px', async () => {
    const seen = [];
    const nativeImage = {
        createFromBuffer: buffer => {
            seen.push(buffer.toString());
            return fakeImage(2560, 1440);
        },
    };

    const result = await readClipboardImage(clipboardWith(['text/html'], ['image/png']), nativeImage);

    assert.deepEqual(seen, ['png bytes']);
    assert.deepEqual([result.width, result.height], [1280, 720]);
    assert.equal(Buffer.from(result.base64, 'base64').toString(), 'jpeg 1280 75');
    assert.equal(result.dataUrl, `data:image/jpeg;base64,${result.base64}`);
});

test('readClipboardImage returns null without a readable picture', async () => {
    const broken = { createFromBuffer: () => fakeImage(0, 0) };
    assert.equal(await readClipboardImage(clipboardWith(['text/plain']), broken), null);
    assert.equal(await readClipboardImage(clipboardWith(), broken), null);
    assert.equal(await readClipboardImage(clipboardWith(['image/png']), broken), null);
});
