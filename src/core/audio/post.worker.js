// Web Worker: runs finishArrays() (reverb, DC block, normalise, trim / loop fold) off the
// main thread. Message: {id, jobs: [job]} -> {id, results: [{L, R, stats}]} (arrays transferred).
import { finishArrays } from './post.js';

self.onmessage = (e) => {
  const { id, jobs } = e.data;
  const results = [], transfer = [];
  for (const job of jobs) {
    let r;
    try { r = finishArrays(job); } catch (err) { r = { L: null, R: null, stats: { error: String(err), silent: true } }; }
    results.push(r);
    if (r.L) transfer.push(r.L.buffer, r.R.buffer);
  }
  self.postMessage({ id, results }, transfer);
};
