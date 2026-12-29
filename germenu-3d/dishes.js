/* Dishes, described as parametric surfaces and turned into points.
   To add a dish: add an entry to DISHES. Each part has a label (or none), a `lift`
   (how far it rises when the dish is taken apart), and a list of surfaces.
   A surface is f(u,v) -> [x,y,z] with u,v in 0..1; the table is y = 0. */
(() => {
  const { sin, cos, PI, abs, sqrt, hypot, min, max, pow } = Math, TAU = PI * 2;

  // Seeded random, so a dish always looks the same.
  const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const lump = (x, y, z) => (sin(x * 5.1 + z * 3.7) + sin(y * 7.3 - x * 4.1) + sin(z * 6.7 + y * 3.3)) / 3;
  const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(c => c / 255);
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const step = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Colour that wanders between two tones.
  const tones = (a, b, k = 4) => { a = hex(a); b = hex(b); return p => mix(a, b, .5 + .5 * lump(p[0] * k, p[1] * k, p[2] * k)); };

  // ---- shapes ----
  const revolve = (prof, color, o = {}) => ({ f: (u, v) => { const [r, y] = prof(v), a = u * TAU; return [(o.x || 0) + r * cos(a), y, (o.z || 0) + r * sin(a)]; }, core: () => [o.x || 0, o.y || 0, o.z || 0], color, ...o });
  // Round-edged disc or puck.
  const puck = (x, y, z, r, h, color, o = {}) => ({
    f: (u, v) => { const a = u * TAU, b = (v - .5) * PI, e = 2 / (o.e || .35), m = pow(pow(cos(b), e) + pow(abs(sin(b)), e), -1 / e), c = cos(b) * m, s = sin(b) * m, rr = r * (1 + (o.rough || 0) * lump(cos(a) * 2, s, sin(a) * 2)); return [x + rr * c * cos(a), y + h / 2 * s + (o.rough || 0) * .5 * lump(c * cos(a) * 3, 1, c * sin(a) * 3), z + rr * c * sin(a)]; },
    core: () => [x, y, z], color, ...o });
  const ball = (x, y, z, rx, ry, rz, color, o = {}) => ({
    f: (u, v) => { const a = u * TAU, b = (v - .5) * PI, t = o.turn || 0, k = 1 + (o.rough || 0) * lump(cos(a) * cos(b) * 2.5, sin(b) * 2.5, sin(a) * cos(b) * 2.5), px = rx * k * cos(b) * cos(a), pz = rz * k * cos(b) * sin(a); return [x + px * cos(t) - pz * sin(t), y + ry * k * sin(b), z + px * sin(t) + pz * cos(t)]; },
    core: () => [x, y, z], color, ...o });
  const block = (x, y, z, rx, ry, rz, color, o = {}) => ({
    f: (u, v) => { const a = u * TAU, b = (v - .5) * PI, e = 2 / (o.e || .4), t = o.turn || 0, X = cos(b) * cos(a), Y = sin(b), Z = cos(b) * sin(a), m = pow(pow(abs(X), e) + pow(abs(Y), e) + pow(abs(Z), e), -1 / e), px = rx * X * m, pz = rz * Z * m; return [x + px * cos(t) - pz * sin(t), y + ry * Y * m + (o.bend ? o.bend(px, pz) : 0), z + px * sin(t) + pz * cos(t)]; },
    core: () => [x, y, z], color, ...o });
  // Straight-sided slab: a top and four walls (the underside is never seen).
  const slab = (x, y, z, rx, ry, rz, color) => {
    const wall = f => ({ f, core: () => [x, y, z], color });
    return [wall((u, v) => [x + rx * (u * 2 - 1), y + ry, z + rz * (v * 2 - 1)]),
      ...[-1, 1].map(s => wall((u, v) => [x + rx * (u * 2 - 1), y + ry * (v * 2 - 1), z + rz * s])),
      ...[-1, 1].map(s => wall((u, v) => [x + rx * s, y + ry * (v * 2 - 1), z + rz * (u * 2 - 1)]))];
  };
  const tube = (curve, r, color, o = {}) => ({
    f: (u, v) => { const p = curve(u), q = curve(u + 1e-3), a = v * TAU; let tx = q[0] - p[0], tz = q[2] - p[2]; const l = hypot(tx, tz) || 1; return [p[0] - tz / l * r * cos(a), p[1] + r * sin(a), p[2] + tx / l * r * cos(a)]; },
    core: u => curve(u), color, ...o });
  const sheet = (f, color, o = {}) => ({ f, color, two: true, ...o });
  const ring = (x, y, z, R, r, color, o) => tube(u => [x + R * cos(u * TAU), y, z + R * sin(u * TAU)], r, color, o);

  const plate = (R, c1 = 0xe9dfd2, c2 = 0xd8cabb) => ({ lift: 0, s: [revolve(v => { const r = R * v; return [r, .05 + .13 * step(.62, 1, v)]; }, tones(c1, c2, 1), { two: true })] });

  // ---- dishes ----
  const R = rng(7);
  const scatter = (n, rad, fn) => Array.from({ length: n }, (_, i) => { const a = i * 2.39996 + R() * .5, r = rad * sqrt((i + .5) / n); return fn(r * cos(a), r * sin(a), a, i); });

  const DISHES = [
    { id: 'burger', name: 'Smash burger', about: 'Seared beef, melted cheddar and a toasted sesame bun.', warm: 1, parts: [
      plate(1.62),
      { label: 'Toasted bun', lift: .12, s: [puck(0, .3, 0, 1.0, .34, p => mix(hex(0xc9782e), hex(0xf6d9a0), step(.3, .46, p[1])), { e: .4 })] },
      { label: 'Beef patty', lift: .5, s: [puck(0, .6, 0, 1.06, .3, tones(0x4a2414, 0x93502c, 6), { rough: .09 })] },
      { label: 'Cheddar', lift: .84, s: [sheet((u, v) => { const x = (u - .5) * 1.9, z = (v - .5) * 1.9, r = hypot(x, z); return [x * .87 - z * .5, .79 - max(0, r - .93) * .75, x * .5 + z * .87]; }, tones(0xffa51f, 0xffc247, 1))] },
      { label: 'Tomato', lift: 1.2, s: [[-.42, -.3], [.44, -.24], [.02, .46]].map(([x, z], i) => puck(x, .88 + i * .025, z, .5, .1, p => { const r = hypot(p[0] - x, p[2] - z) / .5, a = Math.atan2(p[2] - z, p[0] - x); return r > .8 ? hex(0xd52b1e) : mix(hex(0xe8492f), hex(0xffa274), step(.2, .9, abs(sin(a * 3))) * step(.15, .3, r)); })) },
      { label: 'Lettuce', lift: 1.56, s: [sheet((u, v) => { const a = u * TAU, r = 1.2 * sqrt(v), k = v * v; return [r * cos(a), 1.02 + k * (.1 * sin(a * 11) + .05 * sin(a * 23 + 1)) - k * .06, r * sin(a)]; }, p => mix(hex(0xc4e27a), hex(0x4f9e2f), step(.4, 1.2, hypot(p[0], p[2]))))] },
      { label: 'Sesame bun', lift: 1.95, s: [
        revolve(v => v < .75 ? [1.04 * pow(sin(v / .75 * PI / 2), .8), 1.14 + .58 * cos(v / .75 * PI / 2)] : [1.04 * (1 - (v - .75) * 4), 1.14 - .05 * sin((v - .75) * 4 * PI)], p => p[1] < 1.13 ? hex(0xf6d9a0) : mix(hex(0xe09a45), hex(0xa95518), step(1.15, 1.7, p[1]) * .8 + .1 * lump(p[0] * 4, 0, p[2] * 4)), { y: 1.3 }),
        ...scatter(46, .74, (x, z, a) => { const q = hypot(x, z) / 1.04, y = 1.14 + .58 * sqrt(max(0, 1 - pow(q, 2.5))); return ball(x, y + .012, z, .055, .025, .032, tones(0xfff3d2, 0xf3dba6), { turn: a * 3, w: 2.2 }); })] },
    ] },

    { id: 'ramen', name: 'Shoyu ramen', about: 'Soy broth, springy noodles and a soft egg.', warm: 1, parts: [
      { label: 'Soy broth', lift: 0, s: [
        revolve(v => [.5 + .95 * pow(v, .62), .08 + .95 * v], p => p[1] > .97 ? hex(0xf0dfc4) : mix(hex(0x8c1f1c), hex(0xb3382a), step(.1, .9, p[1])), { two: true }),
        revolve(v => [1.37 * v, .86], p => { const l = lump(p[0] * 3, 2, p[2] * 3); return l > .45 ? hex(0xf5b04a) : mix(hex(0x8a4512), hex(0xc47524), .5 + l); }, { two: true })] },
      { label: 'Noodles', lift: .6, s: Array.from({ length: 34 }, (_, i) => { const a = R() * TAU, d = (R() - .5) * 1.7, len = sqrt(max(.1, 1.2 - d * d)) * .95, ph = R() * 6, y = .86 + R() * .1; return tube(u => { const s = (u * 2 - 1) * len, w = d + .09 * sin(s * 5 + ph); return [s * cos(a) - w * sin(a), y + .035 * sin(s * 7 + ph) - .05 * s * s, s * sin(a) + w * cos(a)]; }, .034, tones(0xf7d98c, 0xe9b957, 2)); }) },
      { label: 'Pork belly', lift: 1.1, s: [[-.62, .34], [-.3, .66], [-.78, -.05]].map(([x, z], i) => puck(x, 1.02 + i * .05, z, .38, .09, p => { const r = hypot(p[0] - x, p[2] - z), a = Math.atan2(p[2] - z, p[0] - x); return r > .34 ? hex(0x7c3517) : mix(hex(0xb8694a), hex(0xf3cdb0), step(.35, .9, sin(r * 34 + a))); })) },
      { label: 'Soft egg', lift: 1.5, s: [[.5, .5, .5], [.8, .05, 1.2]].flatMap(([x, z, t]) => [
        puck(x, 1.03, z, .27, .2, tones(0xfffaf0, 0xf1e4d0, 2), { e: .6 }), puck(x, 1.12, z, .15, .07, tones(0xff9d1c, 0xf27a0c, 6), { e: .8, w: 1.5 })]) },
      { label: 'Scallion', lift: 1.85, s: scatter(26, .42, (x, z, a, i) => ring(x + .1, 1.04 + (i % 3) * .035, z - .12, .055, .016, tones(i % 2 ? 0x6fbf3a : 0xbfe58a, 0x3f8f2a), { w: 2 })) },
      { label: 'Nori', lift: 1.9, s: [0, 1].map(i => sheet((u, v) => { const t = -.35 + i * .32, x = (u - .5) * .62; return [.25 + i * .34 + x * cos(t), .82 + v * .85, -.86 + i * .1 + x * sin(t) - v * .2]; }, tones(0x1d3a2a, 0x2f5a3c, 7))) },
    ] },

    { id: 'pizza', name: 'Pepperoni pizza', about: 'Blistered crust, tomato, mozzarella and basil.', warm: 1, parts: [
      { lift: 0, s: [puck(0, .06, 0, 1.78, .1, p => mix(hex(0x6b3d20), hex(0x9a6034), .5 + .5 * sin(p[0] * 9 + sin(p[2] * 2))), { e: .25 })] },
      { label: 'Blistered crust', lift: .3, s: [
        puck(0, .16, 0, 1.45, .08, tones(0xe7b873, 0xd69a50, 3)),
        ring(0, .23, 0, 1.45, .13, p => { const l = lump(p[0] * 3, p[1] * 5, p[2] * 3); return l > .5 ? hex(0x5d2f14) : mix(hex(0xe8b266), hex(0xc27a32), .5 + l * .6); })] },
      { label: 'Tomato sauce', lift: .78, s: [revolve(v => [1.37 * v, .225], tones(0xb3210f, 0xe0431f, 3), { two: true })] },
      { label: 'Mozzarella', lift: 1.22, s: [revolve(v => [1.3 * v, .25 + .012 * sin(v * 30)], p => { const l = lump(p[0] * 1.9, 1, p[2] * 1.9); return l > .42 ? hex(0xe79a45) : l < -.4 ? hex(0xf0a24f) : mix(hex(0xffeec6), hex(0xffd98a), .5 + l); }, { two: true })] },
      { label: 'Pepperoni', lift: 1.62, s: scatter(13, 1.12, (x, z) => puck(x, .285, z, .2, .05, p => { const r = hypot(p[0] - x, p[2] - z); return r > .165 ? hex(0x86200f) : mix(hex(0xc93a20), hex(0xea7449), step(.3, .8, lump(p[0] * 13, 0, p[2] * 13))); })) },
      { label: 'Basil', lift: 2.0, s: scatter(7, .95, (x, z, a) => sheet((u, v) => { const l = (u - .5) * .4, w = (v - .5) * .24 * sqrt(max(0, 1 - pow(u * 2 - 1, 2))), b = a * 2; return [x + .2 + l * cos(b) - w * sin(b), .34 + abs(w) * .5 - l * l * .8, z + l * sin(b) + w * cos(b)]; }, tones(0x2f8a2c, 0x6cc04a, 6), { w: 1.4 })) },
    ] },

    { id: 'sushi', name: 'Sushi board', about: 'Salmon and tuna nigiri with cucumber rolls.', warm: 0, parts: (() => {
      const nig = [-.95, -.32, .31, .94], rolls = [-.75, -.15, .45], rz = .62, z0 = -.32, t = .28;
      const fish = (x, a, b) => block(x, .62, z0, .25, .075, .58, p => sin((p[2] - z0) * 26 + (p[0] - x) * 9) > .72 ? hex(b) : hex(a), { e: .55, turn: 0, bend: (px, pz) => -.34 * pz * pz - .9 * px * px });
      return [
        { lift: 0, s: slab(0, .09, 0, 1.6, .08, 1.12, p => mix(hex(0x8a5a34), hex(0xc08a55), .5 + .5 * sin(p[2] * 16 + sin(p[0] * 2.2)))) },
        { label: 'Nori', lift: .25, s: rolls.map(x => ({ ...revolve(v => [t, .19 + .4 * v], tones(0x17301f, 0x2d5638, 6), { x, z: rz, two: true }) })) },
        { label: 'Seasoned rice', lift: .75, s: [...nig.map(x => block(x, .36, z0, .22, .17, .46, tones(0xfffaf0, 0xe4d8c6, 9), { e: .6 })), ...rolls.map(x => puck(x, .39, rz, t - .035, .42, tones(0xfffaf0, 0xe4d8c6, 9), { e: .2 }))] },
        { label: 'Cucumber', lift: 1.2, s: rolls.map(x => puck(x, .56, rz, .1, .1, p => hypot(p[0] - x, p[2] - rz) > .075 ? hex(0x2f7d32) : hex(0xb9e08a), { w: 1.6 })) },
        { label: 'Salmon', lift: 1.45, s: [fish(nig[0], 0xff7a3d, 0xffd2b0), fish(nig[1], 0xff7a3d, 0xffd2b0)] },
        { label: 'Tuna', lift: 1.75, s: [fish(nig[2], 0xc21f35, 0xe45a63), fish(nig[3], 0xc21f35, 0xe45a63)] },
        { label: 'Wasabi', lift: .4, s: [ball(1.05, .26, .62, .17, .12, .15, tones(0x9ccb4a, 0x7aae35, 6), { rough: .15 })] },
      ];
    })() },

    { id: 'sundae', name: 'Three-scoop sundae', about: 'Strawberry, vanilla and chocolate under warm fudge.', warm: 0, parts: [
      { lift: 0, s: [revolve(v => v < .3 ? [.62 - .5 * step(0, .3, v), .04 + v * .3] : v < .45 ? [.12, .13 + (v - .3) * 1.8] : [.12 + 1.0 * pow((v - .45) / .55, .6), .4 + (v - .45) * 1.1], p => mix(hex(0x5f8f9c), hex(0xd9f3f5), step(.2, 1, p[1])), { two: true, w: .8 })] },
      { label: 'Strawberry', lift: .3, s: [ball(-.45, 1.05, .22, .54, .5, .54, tones(0xf58aa0, 0xffb9c2, 5), { rough: .07 })] },
      { label: 'Chocolate', lift: .7, s: [ball(.46, 1.05, .22, .54, .5, .54, tones(0x5b3220, 0x8a5334, 5), { rough: .07 })] },
      { label: 'Vanilla', lift: 1.1, s: [ball(0, 1.5, -.1, .54, .5, .54, tones(0xfff0c9, 0xf5dda0, 5), { rough: .07 })] },
      { label: 'Warm fudge', lift: 1.5, s: [sheet((u, v) => { const a = u * TAU, reach = 1.0 + .45 * pow(.5 + .5 * sin(a * 5), 2), b = v * reach, r = .575; return [r * sin(b) * cos(a), 1.5 + .54 * cos(b), -.1 + r * sin(b) * sin(a)]; }, tones(0x2c120a, 0x54281a, 3))] },
      { label: 'Wafer', lift: 1.65, s: [tube(u => [.3 + .42 * u, 1.45 + .95 * u, -.35 - .2 * u], .075, p => sin(p[1] * 26 + p[0] * 14) > .2 ? hex(0xe6b566) : hex(0xa8652c))] },
      { label: 'Cherry', lift: 1.95, s: [ball(0, 2.16, -.1, .15, .14, .15, tones(0xd0142c, 0xf0384a, 3), { w: 1.6 }), tube(u => [.12 * u * u, 2.28 + .3 * u, -.1], .012, tones(0x5d7a2b, 0x7f9c3f), { w: 2 })] },
    ] },
  ];

  // Turn a dish into `n` points: position, normal and colour, whole and taken apart.
  // Normals of open sheets are stored at half length; the shader lights both their sides.
  function build(dish, n) {
    const rnd = rng(dish.id.length * 97 + 5), H = 1e-3, surfs = [];
    const at = (s, u, v) => {
      const p = s.f(u, v), a = s.f(u + H, v), b = s.f(u, v + H);
      const x1 = a[0] - p[0], y1 = a[1] - p[1], z1 = a[2] - p[2], x2 = b[0] - p[0], y2 = b[1] - p[1], z2 = b[2] - p[2];
      const nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2, l = hypot(nx, ny, nz);
      return { p, l: Number.isFinite(l) ? l / H / H : 0, n: l ? [nx / l, ny / l, nz / l] : [0, 1, 0] };
    };
    dish.parts.forEach(part => part.s.forEach(s => {
      // Measure the surface on a grid, so points can be spread evenly over its real area.
      const G = 36, row = new Float64Array(G + 1), cell = new Float64Array(G * (G + 1)), sizes = [];
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) sizes.push(at(s, (i + .5) / G * .998, (j + .5) / G * .998).l);
      const cap = sizes.slice().sort((a, b) => a - b)[sizes.length * .98 | 0];
      for (let j = 0; j < G; j++) { let sum = 0; for (let i = 0; i < G; i++) cell[j * (G + 1) + i + 1] = sum += min(sizes[j * G + i], cap) + 1e-9; row[j + 1] = row[j] + sum; }
      surfs.push({ s, lift: part.lift, G, row, cell, area: row[G] / G / G * (s.w || 1) });
    }));
    const total = surfs.reduce((a, x) => a + x.area, 0), whole = new Float32Array(n * 9), apart = new Float32Array(n * 9);
    let i = 0, acc = 0;
    const pick = (sums, from, G, t) => { t *= sums[from + G]; let k = 0; while (k < G - 1 && sums[from + k + 1] < t) k++; return (k + (t - sums[from + k]) / (sums[from + k + 1] - sums[from + k])) / G * .998; };
    for (const { s, lift, G, row: rows, cell, area } of surfs) {
      acc += area;
      const end = s === surfs[surfs.length - 1].s ? n : Math.round(acc / total * n), ou = rnd(), ov = rnd();
      for (let k = 1; i < end; i++, k++) {
        // R2 sequence: evenly spaced without lining up, so no bare patches.
        const v = pick(rows, 0, G, (ov + k * .5698402909980532) % 1), u = pick(cell, min(G - 1, v / .998 * G | 0) * (G + 1), G, (ou + k * .7548776662466927) % 1), q = at(s, u, v);
        let [x, y, z] = q.p, m = q.n;
        if (s.two) m = m.map(c => c * .5);
        else { const c = s.core(u, v); if (m[0] * (x - c[0]) + m[1] * (y - c[1]) + m[2] * (z - c[2]) < 0) m = m.map(c => -c); }
        const g = .9 + rnd() * .2, c = s.color(q.p), row = [x, y, z, ...m, c[0] * g, c[1] * g, c[2] * g];
        whole.set(row, i * 9); row[1] += lift; apart.set(row, i * 9);
      }
    }
    // Same shuffle for every state, so one dish dissolves into another evenly.
    const order = Uint32Array.from({ length: n }, (_, k) => k), sh = rng(3);
    for (let k = n - 1; k > 0; k--) { const j = sh() * (k + 1) | 0, t = order[k]; order[k] = order[j]; order[j] = t; }
    const shuffled = src => { const out = new Float32Array(src.length); for (let k = 0; k < n; k++) out.set(src.subarray(order[k] * 9, order[k] * 9 + 9), k * 9); return out; };
    // Where each label hangs: the part's middle, half width and height once lifted.
    const labels = dish.parts.filter(p => p.label).map(part => {
      const lo = [9, 9, 9], hi = [-9, -9, -9];
      part.s.forEach(s => { for (let k = 0; k < 200; k++) s.f(rnd(), rnd()).forEach((c, a) => { lo[a] = min(lo[a], c); hi[a] = max(hi[a], c); }); });
      return { text: part.label, at: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2 + part.lift, (lo[2] + hi[2]) / 2], r: max(hi[0] - lo[0], hi[2] - lo[2]) / 2 };
    });
    let radius = 0; for (let k = 0; k < whole.length; k += 9) radius = max(radius, hypot(whole[k], whole[k + 2]));
    let hw = 0, ha = 0; for (let k = 1; k < whole.length; k += 9) { hw = max(hw, whole[k]); ha = max(ha, apart[k]); }
    return { whole: shuffled(whole), apart: shuffled(apart), labels, radius, grain: sqrt(total / n), height: [hw, ha] };
  }

  window.GERMENU_3D = { DISHES, build };
})();
