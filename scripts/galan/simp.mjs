// in: json [{v,t,po,io,err}] + bin (pos f32, idx u32) -> out bin: idx u32 je Teil, json counts
import { MeshoptSimplifier } from 'meshoptimizer'; import fs from 'fs';
await MeshoptSimplifier.ready;
const [, , inJ, inB, outJ, outB] = process.argv;
const meta = JSON.parse(fs.readFileSync(inJ)); const b = fs.readFileSync(inB); const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const outs = []; const res = [];
for (const m of meta) {
  const pos = new Float32Array(ab, m.po, m.v * 3); const idx = new Uint32Array(ab, m.io, m.t * 3);
  let r = idx, e = 0;
  if (m.err > 0) [r, e] = MeshoptSimplifier.simplify(idx, pos, 3, Math.floor(idx.length * (m.min ?? 0) / 3) * 3, m.err, ['ErrorAbsolute', ...(m.lock ? ['LockBorder'] : [])]);
  outs.push(Buffer.from(r.buffer, r.byteOffset, r.byteLength)); res.push({ t: r.length / 3, e });
}
fs.writeFileSync(outB, Buffer.concat(outs)); fs.writeFileSync(outJ, JSON.stringify(res));
