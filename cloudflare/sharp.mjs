// sharp is a native module and cannot run on Workers. The admin panel already
// resizes and encodes to WEBP in the browser, so the server only verifies the
// file: real WEBP, one frame, readable size. Metadata chunks are removed.
function parse(bytes) {
  let width, height, pages = 1;
  const keep = [];
  for (let at = 12; at + 8 <= bytes.length;) {
    const type = bytes.toString('latin1', at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    const next = at + 8 + size + (size % 2);
    if (at + 8 + size > bytes.length) throw Error('truncated');
    const data = bytes.subarray(at + 8, at + 8 + size);
    if (type === 'ANIM' || type === 'ANMF') pages = 2;
    if (type === 'VP8X' && size >= 10) {
      width = data.readUIntLE(4, 3) + 1;
      height = data.readUIntLE(7, 3) + 1;
    } else if (type === 'VP8 ' && size > 10 && data.toString('hex', 3, 6) === '9d012a') {
      width ??= data.readUInt16LE(6) & 0x3fff;
      height ??= data.readUInt16LE(8) & 0x3fff;
    } else if (type === 'VP8L' && size > 5 && data[0] === 0x2f) {
      const bits = data.readUInt32LE(1);
      width ??= (bits & 0x3fff) + 1;
      height ??= ((bits >>> 14) & 0x3fff) + 1;
    }
    if (type !== 'EXIF' && type !== 'XMP ') keep.push(Buffer.from(bytes.subarray(at, Math.min(next, bytes.length))));
    at = next;
  }
  if (!keep.some(chunk => /^(VP8 |VP8L|ANMF)/.test(chunk.toString('latin1', 0, 4)))) throw Error('no image');
  return { format: 'webp', width, height, pages, keep };
}

export default function sharp(bytes) {
  const image = () => parse(bytes);
  return {
    async metadata() {
      const { keep, ...info } = image();
      return info;
    },
    webp: () => ({
      async toBuffer() {
        const body = Buffer.concat(image().keep);
        const header = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1');
        header.writeUInt32LE(body.length + 4, 4);
        if (body.toString('latin1', 0, 4) === 'VP8X') body[8] &= ~0x0c; // no EXIF/XMP
        return Buffer.concat([header, body]);
      },
    }),
  };
}
