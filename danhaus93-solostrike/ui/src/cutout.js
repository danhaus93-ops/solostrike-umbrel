// Cuts a miner out of a photo, in the browser (3.9.52, MinerPhoto.jsx): what lies along the frame's edge is the
// room, and by its colors and the lines in the picture the rest is told apart (Rother and others' GrabCut: two
// mixtures of five colors each, and the cheapest cut between them, found by Boykov and Kolmogorov's max-flow).
// First on a small copy, then once more along the cut at full size. No DOM in here: tests/ui/test_cutout.mjs runs it.

const DX = [1, -1, 0, 0, 1, -1, -1, 1], DY = [0, 0, 1, -1, 1, -1, 1, -1];          // each direction next to its opposite: d ^ 1
const K = 5, GAMMA = 50;

// five colors a side is made of, each with how it spreads: fitted to the pixels it has now
function mixture(px, of, side, comp) {
  const w = new Float64Array(K), mean = new Float64Array(K * 3), cov = new Float64Array(K * 9); let all = 0;
  for (let i = 0; i < of.length; i++) if (of[i] === side) { const k = comp[i]; w[k]++; all++; for (let a = 0; a < 3; a++) { mean[k * 3 + a] += px[i * 3 + a]; for (let b = 0; b < 3; b++) cov[k * 9 + a * 3 + b] += px[i * 3 + a] * px[i * 3 + b]; } }
  const inv = new Float64Array(K * 9), c0 = new Float64Array(K);
  for (let k = 0; k < K; k++) {
    if (!w[k]) { c0[k] = Infinity; continue; }
    const m = [0, 1, 2].map((a) => (mean[k * 3 + a] /= w[k])), c = [];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) c.push(cov[k * 9 + a * 3 + b] / w[k] - m[a] * m[b] + (a === b ? 1.5 : 0));
    const det = c[0] * (c[4] * c[8] - c[5] * c[7]) - c[1] * (c[3] * c[8] - c[5] * c[6]) + c[2] * (c[3] * c[7] - c[4] * c[6]);
    [c[4] * c[8] - c[5] * c[7], c[2] * c[7] - c[1] * c[8], c[1] * c[5] - c[2] * c[4], c[5] * c[6] - c[3] * c[8], c[0] * c[8] - c[2] * c[6], c[2] * c[3] - c[0] * c[5], c[3] * c[7] - c[4] * c[6], c[1] * c[6] - c[0] * c[7], c[0] * c[4] - c[1] * c[3]].forEach((v, j) => { inv[k * 9 + j] = v / det; });
    c0[k] = -Math.log(w[k] / all) + 0.5 * Math.log(det);
  }
  return { mean, inv, c0 };
}
function near(g, px, i, k) {            // how badly a pixel fits one of the five
  const x = px[i * 3] - g.mean[k * 3], y = px[i * 3 + 1] - g.mean[k * 3 + 1], z = px[i * 3 + 2] - g.mean[k * 3 + 2], v = g.inv, o = k * 9;
  return g.c0[k] + 0.5 * (x * (x * v[o] + y * v[o + 3] + z * v[o + 6]) + y * (x * v[o + 1] + y * v[o + 4] + z * v[o + 7]) + z * (x * v[o + 2] + y * v[o + 5] + z * v[o + 8]));
}
function fits(g, px, i) { let s = 0; for (let k = 0; k < K; k++) if (g.c0[k] < 1e9) s += Math.exp(-Math.min(700, near(g, px, i, k))); return -Math.log(s + 1e-300); }
function sort(g, px, of, side, comp) { for (let i = 0; i < of.length; i++) if (of[i] === side) { let b = 0, best = Infinity; for (let k = 0; k < K; k++) { const d = near(g, px, i, k); if (d < best) { best = d; b = k; } } comp[i] = b; } }
// to begin with, five groups by their color alone
function groups(px, of, side, comp) {
  const at = []; for (let i = 0; i < of.length; i++) if (of[i] === side) at.push(i);
  if (!at.length) return;
  const c = [], far = new Float64Array(at.length).fill(Infinity); let pick = at[at.length >> 1];
  for (let k = 0; k < K; k++) { c.push([px[pick * 3], px[pick * 3 + 1], px[pick * 3 + 2]]); let b = 0; at.forEach((i, j) => { const d = (px[i * 3] - c[k][0]) ** 2 + (px[i * 3 + 1] - c[k][1]) ** 2 + (px[i * 3 + 2] - c[k][2]) ** 2; if (d < far[j]) far[j] = d; if (far[j] > far[b]) b = j; }); pick = at[b]; }
  for (let round = 0; round < 8; round++) {
    const s = c.map(() => [0, 0, 0, 0]);
    for (const i of at) { let b = 0, best = Infinity; for (let k = 0; k < K; k++) { const d = (px[i * 3] - c[k][0]) ** 2 + (px[i * 3 + 1] - c[k][1]) ** 2 + (px[i * 3 + 2] - c[k][2]) ** 2; if (d < best) { best = d; b = k; } } comp[i] = b; const q = s[b]; q[0] += px[i * 3]; q[1] += px[i * 3 + 1]; q[2] += px[i * 3 + 2]; q[3]++; }
    s.forEach((q, k) => { if (q[3]) c[k] = [q[0] / q[3], q[1] / q[3], q[2] / q[3]]; });
  }
}

// the cheapest cut. ends: what ties a pixel to the miner (> 0) or to the room (< 0); caps: to its eight neighbors.
// -> 1 where it is the miner's. Two trees grow from both ends until they meet; what flows there is taken off, and
// branches that came loose look for a new hold
export function cheapestCut(W, H, ends, caps, use) {
  const n = W * H, tree = new Uint8Array(n), up = new Int8Array(n).fill(-2), mark = new Int32Array(n), dist = new Int32Array(n), next = new Int32Array(n).fill(-1), off = DX.map((x, d) => x + DY[d] * W);
  let first = -1, last = -1, time = 0; const loose = [];
  const wake = (i) => { if (next[i] !== -1) return; next[i] = -2; if (last >= 0) next[last] = i; else first = i; last = i; };
  const inside = (i, d) => { const x = i % W + DX[d], y = (i / W | 0) + DY[d]; return x >= 0 && y >= 0 && x < W && y < H && (!use || use[i + off[d]]); };
  for (let i = 0; i < n; i++) if ((!use || use[i]) && ends[i] !== 0) { tree[i] = ends[i] > 0 ? 1 : 2; up[i] = -1; dist[i] = 1; wake(i); }
  const rooted = (j) => {               // how far it is from its end, or 0 when it hangs in the air
    let d = 0, k = j;
    for (;;) { if (mark[k] === time) { d += dist[k]; break; } if (up[k] === -2) return 0; d++; if (up[k] === -1) { mark[k] = time; dist[k] = 1; break; } k += off[up[k]]; }
    for (let q = j, r = d; mark[q] !== time; q += off[up[q]]) { mark[q] = time; dist[q] = r--; }
    return d;
  };
  while (first >= 0) {
    const i = first; let meet = -1, by = -1;
    if (up[i] !== -2) {
      const mine = tree[i];
      for (let d = 0; d < 8 && meet < 0; d++) {
        if (!inside(i, d)) continue;
        const j = i + off[d]; if ((mine === 1 ? caps[i * 8 + d] : caps[j * 8 + (d ^ 1)]) <= 0) continue;
        if (!tree[j]) { tree[j] = mine; up[j] = d ^ 1; mark[j] = mark[i]; dist[j] = dist[i] + 1; wake(j); }
        else if (tree[j] !== mine) { meet = mine === 1 ? i : j; by = mine === 1 ? d : d ^ 1; }
        else if (mark[j] <= mark[i] && dist[j] > dist[i] + 1 && up[j] >= 0) { up[j] = d ^ 1; mark[j] = mark[i]; dist[j] = dist[i] + 1; }
      }
    }
    if (meet < 0) { first = next[i] === -2 ? -1 : next[i]; if (first < 0) last = -1; next[i] = -1; continue; }
    // the way from one end to the other over the place where they met: as much as its narrowest part lets through
    const a = meet, b = meet + off[by]; let f = caps[a * 8 + by], k;
    for (k = a; up[k] >= 0; k += off[up[k]]) f = Math.min(f, caps[(k + off[up[k]]) * 8 + (up[k] ^ 1)]);
    f = Math.min(f, ends[k]);
    for (k = b; up[k] >= 0; k += off[up[k]]) f = Math.min(f, caps[k * 8 + up[k]]);
    f = Math.min(f, -ends[k]);
    caps[a * 8 + by] -= f; caps[b * 8 + (by ^ 1)] += f; time++;
    for (k = a; up[k] >= 0;) { const d = up[k], p = k + off[d]; caps[k * 8 + d] += f; if ((caps[p * 8 + (d ^ 1)] -= f) <= 1e-9) { caps[p * 8 + (d ^ 1)] = 0; up[k] = -2; loose.push(k); } k = p; }
    if ((ends[k] -= f) <= 1e-9) { ends[k] = 0; up[k] = -2; loose.push(k); }
    for (k = b; up[k] >= 0;) { const d = up[k], p = k + off[d]; caps[p * 8 + (d ^ 1)] += f; if ((caps[k * 8 + d] -= f) <= 1e-9) { caps[k * 8 + d] = 0; up[k] = -2; loose.push(k); } k = p; }
    if ((ends[k] += f) >= -1e-9) { ends[k] = 0; up[k] = -2; loose.push(k); }
    while (loose.length) {
      const o = loose.pop(), mine = tree[o]; let best = -2, shortest = Infinity;
      for (let d = 0; d < 8; d++) {
        if (!inside(o, d)) continue;
        const j = o + off[d]; if (tree[j] !== mine || (mine === 1 ? caps[j * 8 + (d ^ 1)] : caps[o * 8 + d]) <= 0) continue;
        const r = rooted(j); if (r && r < shortest) { shortest = r; best = d; }
      }
      if (best >= 0) { up[o] = best; mark[o] = time; dist[o] = shortest + 1; continue; }
      for (let d = 0; d < 8; d++) {
        if (!inside(o, d)) continue;
        const j = o + off[d]; if (tree[j] !== mine) continue;
        if ((mine === 1 ? caps[j * 8 + (d ^ 1)] : caps[o * 8 + d]) > 0) wake(j);
        if (up[j] === (d ^ 1)) { up[j] = -2; loose.push(j); }
      }
      tree[o] = 0;
    }
  }
  const out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = tree[i] === 1 ? 1 : 0; return out;
}

// ties between neighbors: strong where the picture is even, weak over a line in it
function ties(px, W, H) {
  let sum = 0, count = 0; const gap = (i, j) => (px[i * 3] - px[j * 3]) ** 2 + (px[i * 3 + 1] - px[j * 3 + 1]) ** 2 + (px[i * 3 + 2] - px[j * 3 + 2]) ** 2;
  const each = (fn) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let d = 0; d < 8; d += 2) { const a = x + DX[d], b = y + DY[d]; if (a >= 0 && b >= 0 && a < W && b < H) fn(y * W + x, b * W + a, d); } };
  each((i, j) => { sum += gap(i, j); count++; });
  const beta = 1 / Math.max(1e-6, (2 * sum) / count), caps = new Float32Array(W * H * 8);
  each((i, j, d) => { const c = (GAMMA * Math.exp(-beta * gap(i, j))) / (d >= 4 ? Math.SQRT2 : 1); caps[i * 8 + d] = c; caps[j * 8 + d + 1] = c; });
  return caps;
}
// the largest piece, without thin threads that hang on it, and without holes
function tidy(m, W, H, r) {
  const grown = (src, by, v) => { let a = src; for (let k = 0; k < by; k++) { const o = a.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[y * W + x] === v) for (let d = 0; d < (k % 2 ? 8 : 4); d++) { const p = x + DX[d], q = y + DY[d]; if (p >= 0 && q >= 0 && p < W && q < H) o[q * W + p] = v; } a = o; } return a; };
  const piece = (src, v, start) => { const seen = new Uint8Array(W * H), st = [...start]; st.forEach((i) => { seen[i] = 1; }); while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; for (let d = 0; d < 4; d++) { const p = x + DX[d], q = y + DY[d], j = q * W + p; if (p >= 0 && q >= 0 && p < W && q < H && !seen[j] && src[j] === v) { seen[j] = 1; st.push(j); } } } return seen; };
  let core = grown(m, r, 0); const done = new Uint8Array(W * H); let best = null, most = 0;
  for (let i = 0; i < W * H; i++) if (core[i] && !done[i]) { const s = piece(core, 1, [i]); let c = 0; for (let j = 0; j < s.length; j++) if (s[j]) { done[j] = 1; c++; } if (c > most) { most = c; best = s; } }
  if (!best) return new Uint8Array(W * H);
  core = grown(best, r + 1, 1); for (let i = 0; i < W * H; i++) core[i] = core[i] && m[i] ? 1 : 0;
  const edge = []; for (let x = 0; x < W; x++) edge.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) edge.push(y * W, y * W + W - 1);
  const room = piece(core, 0, edge.filter((i) => !core[i])); for (let i = 0; i < W * H; i++) core[i] = room[i] ? 0 : 1;
  return core;
}

// data: RGBA of a square picture, side pixels wide, even; what is along its edge is the room. Its alpha becomes the
// miner's, and the colors along the cut lose what they had of the room. -> how much of the square the miner fills, 0 to 1
export function cutOut(data, side) {
  const S = side >> 1, n = S * S, px = new Float32Array(n * 3);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 3; c++) { const o = (y * 2 * side + x * 2) * 4 + c; px[(y * S + x) * 3 + c] = (data[o] + data[o + 4] + data[o + side * 4] + data[o + side * 4 + 4]) / 4; }
  const rim = Math.round(S * 0.045), sure = new Uint8Array(n), of = new Uint8Array(n), comp = new Uint8Array(n);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; sure[i] = x < rim || y < rim || x >= S - rim || y >= S - rim ? 1 : 0; of[i] = sure[i] ? 0 : 1; }
  groups(px, of, 0, comp); groups(px, of, 1, comp);
  const base = ties(px, S, S); let room, miner;
  for (let round = 0; round < 5; round++) {
    if (round) { sort(room, px, of, 0, comp); sort(miner, px, of, 1, comp); }
    room = mixture(px, of, 0, comp); miner = mixture(px, of, 1, comp);
    const ends = new Float32Array(n); for (let i = 0; i < n; i++) ends[i] = sure[i] ? -1e4 : Math.max(-900, Math.min(900, fits(room, px, i) - fits(miner, px, i)));
    const cut = cheapestCut(S, S, ends, base.slice()); let some = 0, moved = 0; for (let i = 0; i < n; i++) { const v = sure[i] ? 0 : cut[i]; if (v !== of[i]) moved++; of[i] = v; some += v; }
    if (some < 40) return 0;
    if (round && moved < n / 2000) break;
  }
  const small = tidy(of, S, S, 2);
  // once more at full size, in a band along the cut
  const N = side * side, big = new Float32Array(N * 3), use = new Uint8Array(N), set = new Uint8Array(N); for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) big[i * 3 + c] = data[i * 4 + c];
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const v = small[(y >> 1) * S + (x >> 1)], i = y * side + x; set[i] = v; for (let d = 0; d < 8 && !use[i]; d++) for (const far of [1, 3]) { const p = (x >> 1) + DX[d] * far, q = (y >> 1) + DY[d] * far; if (p >= 0 && q >= 0 && p < S && q < S && small[q * S + p] !== v) { use[i] = 1; break; } } }
  const caps = ties(big, side, side), ends = new Float32Array(N);
  for (let i = 0; i < N; i++) if (use[i]) {
    ends[i] = Math.max(-900, Math.min(900, fits(room, big, i) - fits(miner, big, i))) * 0.6; const x = i % side, y = (i / side) | 0;
    for (let d = 0; d < 8; d++) { const p = x + DX[d], q = y + DY[d]; if (p < 0 || q < 0 || p >= side || q >= side) continue; const j = q * side + p; if (!use[j]) ends[i] += (set[j] ? 1 : -1) * caps[i * 8 + d]; }
  }
  const fine = cheapestCut(side, side, ends, caps, use); for (let i = 0; i < N; i++) if (use[i]) set[i] = fine[i];
  const m = tidy(set, side, side, 2), G = [1, 4, 6, 4, 1], soft = new Float32Array(N), t = new Float32Array(N);
  const at = (a, x, y) => a[Math.min(side - 1, Math.max(0, y)) * side + Math.min(side - 1, Math.max(0, x))];
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += G[k + 2] * at(m, x + k, y); t[y * side + x] = s / 16; }
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += G[k + 2] * at(t, x, y + k); soft[y * side + x] = s / 16; }
  let full = 0;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const i = y * side + x, a = Math.min(1, Math.max(0, (soft[i] - 0.42) / 0.5)); full += a;
    if (a > 0 && soft[i] < 0.995) { let s = 0; const q = [0, 0, 0]; for (let b = -3; b <= 3; b++) for (let c = -3; c <= 3; c++) if (at(soft, x + c, y + b) > 0.99) { const o = (Math.min(side - 1, Math.max(0, y + b)) * side + Math.min(side - 1, Math.max(0, x + c))) * 3, w = 1 / (1 + b * b + c * c); s += w; for (let e = 0; e < 3; e++) q[e] += w * big[o + e]; } if (s) for (let e = 0; e < 3; e++) data[i * 4 + e] = Math.round((q[e] / s) * 0.75 + big[i * 3 + e] * 0.25); }
    data[i * 4 + 3] = Math.round(a * 255);
  }
  return full / N;
}
