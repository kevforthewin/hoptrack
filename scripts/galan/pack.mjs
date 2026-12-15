// galan.bin (roh) -> galan.mesh (meshopt-kodiert, Positionen 16 bit quantisiert)
import { MeshoptEncoder } from 'meshoptimizer'; import fs from 'fs';
await MeshoptEncoder.ready;
const [, , dir] = process.argv;
const meta = JSON.parse(fs.readFileSync(dir + '/galan.json')); const raw = fs.readFileSync(dir + '/galan.bin');
const sec = (n, T) => { const [o, l] = meta.sections[n]; return new T(raw.buffer.slice(raw.byteOffset + o, raw.byteOffset + o + l)); };
const n = meta.vertices;
const pos = sec('pos', Float32Array), nor = sec('nor', Int8Array), si = sec('si', Uint8Array), sw = sec('sw', Uint8Array);
const reg = sec('region', Uint8Array), ten = sec('tendon', Uint8Array), tenHl = sec('tenHl', Uint8Array), skin = sec('skin', Uint8Array);
let index = sec('index', Uint32Array);
// Reihenfolge für Cache und Kompression optimieren
const [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true);
const N = unique;
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], pos[i * 3 + c]); hi[c] = Math.max(hi[c], pos[i * 3 + c]); }
const q = new Uint16Array(N * 4), nn = new Int8Array(N * 4), s4 = new Uint8Array(N * 4), w4 = new Uint8Array(N * 4), a4 = new Uint8Array(N * 4);
for (let i = 0; i < n; i++) {
  const j = remap[i]; if (j === 0xffffffff) continue;
  for (let c = 0; c < 3; c++) { q[j * 4 + c] = Math.round(((pos[i * 3 + c] - lo[c]) / (hi[c] - lo[c])) * 65535); nn[j * 4 + c] = nor[i * 3 + c]; }
  for (let c = 0; c < 4; c++) { s4[j * 4 + c] = si[i * 4 + c]; w4[j * 4 + c] = sw[i * 4 + c]; }
  a4[j * 4] = reg[i]; a4[j * 4 + 1] = ten[i]; a4[j * 4 + 2] = tenHl[i]; a4[j * 4 + 3] = skin[i];
}
const parts = []; const out = [];
const put = (name, buf) => { parts.push([name, out.reduce((a, b) => a + b.length, 0), buf.length]); out.push(Buffer.from(buf)); };
put('pos', MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(q.buffer), N, 8, 2, 0));
put('nor', MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(nn.buffer), N, 4, 2, 0));
put('si', MeshoptEncoder.encodeVertexBufferLevel(s4, N, 4, 2, 0));
put('sw', MeshoptEncoder.encodeVertexBufferLevel(w4, N, 4, 2, 0));
put('attr', MeshoptEncoder.encodeVertexBufferLevel(a4, N, 4, 2, 0));
put('index', MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4));
fs.writeFileSync(dir + '/galan.mesh', Buffer.concat(out));
fs.writeFileSync(dir + '/galan.json', JSON.stringify({ vertices: N, indices: index.length, lo, hi, sections: Object.fromEntries(parts.map(([k, o, l]) => [k, [o, l]])), hands: !!meta.hands, credit: meta.credit }));
console.log('mesh bytes', out.reduce((a, b) => a + b.length, 0));
