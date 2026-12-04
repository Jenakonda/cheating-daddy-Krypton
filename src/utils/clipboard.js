// Clipboard work for the UI. Only the main process may use the clipboard; its objects are injected here,
// so this module can be tested without Electron.

const MAX_TEXT_LENGTH = 5 * 1024 * 1024;
const MAX_IMAGE_WIDTH = 1280;
const JPEG_QUALITY = 75;

async function writeClipboardText(clipboard, text) {
    if (typeof text !== 'string' || text.length > MAX_TEXT_LENGTH) {
        return false;
    }
    await clipboard.writeText(text);
    return true;
}

/** The picture on the clipboard as a JPEG no wider than 1280 px, or null when there is none. */
async function readClipboardImage(clipboard, nativeImage) {
    const items = await clipboard.read();
    const item = items.find(entry => entry.types.includes('image/png'));
    if (!item) {
        return null;
    }

    const blob = await item.getType('image/png');
    const image = nativeImage.createFromBuffer(Buffer.from(await blob.arrayBuffer()));
    if (image.isEmpty()) {
        return null;
    }

    const resized = image.getSize().width > MAX_IMAGE_WIDTH ? image.resize({ width: MAX_IMAGE_WIDTH }) : image;
    const jpeg = resized.toJPEG(JPEG_QUALITY);
    if (!jpeg || jpeg.length === 0) {
        return null;
    }

    const { width, height } = resized.getSize();
    const base64 = jpeg.toString('base64');
    return {
        base64,
        dataUrl: `data:image/jpeg;base64,${base64}`,
        width,
        height,
        sizeKb: Math.max(1, Math.round(jpeg.length / 1024)),
    };
}

module.exports = { MAX_TEXT_LENGTH, writeClipboardText, readClipboardImage };
