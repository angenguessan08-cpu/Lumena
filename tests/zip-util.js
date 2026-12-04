'use strict';
/* Écriture / réécriture ZIP minimale (tests uniquement) : sert à fabriquer un .docx et à fausser la plage d'une feuille xlsx. */
const zlib = require('zlib');
const P = require('path').join(__dirname, '..', 'docs', 'import-parser.js');

function zipWrite(files) {           /* files: { 'nom': Buffer|string } */
  const locals = [], centrals = []; let off = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const comp = zlib.deflateRawSync(data), crc = zlib.crc32(data) >>> 0, nb = Buffer.from(name, 'utf8');
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26);
    locals.push(lh, nb, comp);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    centrals.push(ch, nb);
    off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

async function zipRead(buf) {        /* → { nom: Buffer } (déflate brut via zlib Node) */
  const { util } = require(P), entries = await util.unzip(buf), out = {};
  for (const [n, f] of Object.entries(entries)) out[n] = f.method === 0 ? Buffer.from(f.data) : zlib.inflateRawSync(Buffer.from(f.data));
  return out;
}

module.exports = { zipWrite, zipRead };
