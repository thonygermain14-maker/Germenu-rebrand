/* Germenu 3D: draws the dishes from dishes.js as points on a lamplit table. Plain WebGL2, no libraries.
   Deep links: index.html#ramen opens a dish, index.html#ramen-apart opens it taken apart. */
(() => {
  const { DISHES, build } = window.GERMENU_3D, $ = id => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), small = Math.min(innerWidth, innerHeight) < 600;
  const N = small ? 70000 : 110000, DUST = small ? 14000 : 26000, STEAM = 700, FOV = Math.tan(17 * Math.PI / 180);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = t => t * t * t * (t * (6 * t - 15) + 10);

  let dish = 0, apart = false;
  const readHash = () => { const [id, s] = location.hash.slice(1).split('-'), i = DISHES.findIndex(d => d.id === id); if (i >= 0) { dish = i; apart = s === 'apart'; } };
  readHash();

  // ---- page ----
  const tabs = DISHES.map((d, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = d.name; b.onclick = () => go(i, false); $('dishes').append(b); return b; });
  $('toggle').onclick = () => go(dish, !apart);
  addEventListener('hashchange', () => { const a = dish, b = apart; readHash(); const i = dish, s = apart; dish = a; apart = b; go(i, s); });
  function paint() {
    const d = DISHES[dish];
    $('name').textContent = d.name; $('about').textContent = d.about;
    $('toggle').textContent = apart ? 'Put it together' : 'Take it apart';
    $('toggle').setAttribute('aria-pressed', apart);
    $('gl').setAttribute('aria-label', `${d.name}, ${apart ? 'taken apart into its ingredients' : 'on a table'}. Drag or use the arrow keys to turn it.`);
    tabs.forEach((b, i) => b.setAttribute('aria-current', i === dish));
    $('parts').replaceChildren(...d.parts.filter(p => p.label).map(p => { const li = document.createElement('li'); li.textContent = p.label; return li; }));
  }
  function go(i, open) {
    if (i === dish && open === apart) return;
    dish = i; apart = open;
    history.replaceState(null, '', '#' + DISHES[i].id + (open ? '-apart' : ''));
    paint(); tabs[i].scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  paint(); tabs[dish].scrollIntoView({ block: 'nearest', inline: 'center' });

  const canvas = $('gl'), gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { document.documentElement.classList.add('nogl'); return; }
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  // ---- shaders ----
  const WAVES = `uniform vec3 uRip[6];
    float waves(vec2 p){float h=0.;for(int i=0;i<6;i++){float a=uRip[i].z;if(a<0.||a>5.)continue;float d=distance(p,uRip[i].xy),w=d-a*1.5;h+=sin(w*11.)*exp(-w*w*5.)*exp(-a*.9)*min(1.,a*5.);}return h;}`;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, src]) => { const s = gl.createShader(t); gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const tableP = program(`out vec2 q;void main(){q=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(q,0,1);}`,
    `in vec2 q;out vec4 o;uniform vec3 uEye,uX,uY,uZ;uniform vec3 uLens;${WAVES}
    void main(){vec3 d=normalize(uX*q.x*uLens.x+uY*(q.y-uLens.z)*uLens.y+uZ);vec3 c=vec3(0.,.122,.086);
      if(d.y<0.){vec3 p=uEye-d*uEye.y/d.y;float r=length(p.xz);float e=.03,h=waves(p.xz);vec2 g=vec2(waves(p.xz+vec2(e,0))-h,waves(p.xz+vec2(0,e))-h)/e;
        float lit=exp(-r*r*.085);c+=vec3(.055,.27,.13)*lit;c+=vec3(.55,.95,.35)*lit*clamp(g.x*.035+g.y*.05,-.06,.25);c*=1.-.5*exp(-r*r*.9);}
      c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.2)))*43758.5)-.5)/255.;o=vec4(c,1);}`);
  const foodP = program(`layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec3 aC;layout(location=3)in vec3 bP;layout(location=4)in vec3 bN;layout(location=5)in vec3 bC;layout(location=6)in float aS;
    uniform mat4 uVP;uniform vec3 uEye;uniform float uT,uM,uSwirl,uPx,uMirror;out vec3 c;out float fade;${WAVES}
    void main(){float t=clamp(uM*1.45-aS*.45,0.,1.);t=t*t*(3.-2.*t);float k=sin(t*3.14159)*uSwirl;
      vec3 p=mix(aP,bP,t),n=mix(aN,bN,t);c=mix(aC,bC,t);
      float a=k*(1.1+aS*1.6);p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz*(1.+k*(.25+.5*fract(aS*91.7)));p.y+=k*(.5+1.1*fract(aS*37.3));
      bool two=length(n)<.75;n=normalize(n+1e-5);vec3 v=uEye-p;
      if(uMirror>0.)v.y=-uEye.y-p.y;
      float dist=length(v);v/=dist;float f=dot(n,v);if(two&&f<0.){n=-n;f=-f;}
      vec3 L=normalize(vec3(.35,1.,.45));float dif=max(dot(n,L),0.),sp=pow(max(dot(n,normalize(L+v)),0.),36.);
      c=c*c*(vec3(.27,.30,.27)+vec3(1.14,1.08,.94)*dif)+vec3(1.,.8,.55)*sp*.16+c*vec3(.3,.45,.15)*pow(1.-clamp(f,0.,1.),3.)*.5;c=sqrt(c);
      fade=1.;if(uMirror>0.){fade=.42*exp(-p.y*1.1);p.y=-p.y;float w=waves(p.xz);p.xz+=w*.12;}
      gl_Position=uVP*vec4(p,1);float s=f<-.05&&k<.02?0.:1.;
      gl_PointSize=s*uPx*(.8+.5*fract(aS*53.1))/dist;if(s==0.)gl_Position=vec4(2,2,2,1);}`,
    `in vec3 c;in float fade;out vec4 o;void main(){vec2 d=gl_PointCoord-.5;if(dot(d,d)>.25)discard;o=vec4(c*fade,fade);}`);
  const dustP = program(`layout(location=0)in vec4 aD;uniform mat4 uVP;uniform vec3 uEye;uniform float uT,uPx,uSteam,uTop;out vec4 c;${WAVES}
    void main(){vec3 p;float s=aD.z,a;
      if(uSteam>0.){float l=fract(uT*.07*(.6+s)+aD.w);p=vec3(aD.x*(.5+l*.7)+sin(l*5.+aD.w*30.+uT*.3)*.14*l,uTop*.8+l*1.7,aD.y*(.5+l*.7)+cos(l*4.+s*20.)*.14*l);a=sin(l*3.14159)*.2*uSteam;c=vec4(1.,.86,.72,a);}
      else{float h=waves(aD.xy);p=vec3(aD.x,h*.11+.012*sin(aD.x*2.+uT)*sin(aD.y*1.7+uT*.8),aD.y);float r=length(aD.xy);
        a=(.10+.5*pow(.5+.5*sin(uT*(.4+s)+aD.w*40.),6.))*exp(-r*r*.045)*smoothstep(.9,1.9,r)+clamp(h,0.,1.)*.8*exp(-r*r*.04);c=vec4(mix(vec3(.35,.85,.35),vec3(.75,.96,.35),s),a);}
      gl_Position=uVP*vec4(p,1);gl_PointSize=uPx*(uSteam>0.?2.6:.55+s*.7)/distance(uEye,p);}`,
    `in vec4 c;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.;o=vec4(c.rgb*c.a*smoothstep(1.,.2,d),0);}`);

  // ---- buffers ----
  const buffer = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const made = [];
  const get = i => made[i] || (made[i] = (() => { const m = build(DISHES[i], N); return { buf: [buffer(m.whole), buffer(m.apart)], labels: m.labels, height: m.height, radius: m.radius, grain: m.grain }; })());
  const seedB = buffer(Float32Array.from({ length: N }, Math.random)), foodVAO = gl.createVertexArray();
  const cloud = (n, r) => { const d = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const a = Math.random() * 6.2832, q = r * Math.sqrt(Math.random()); d.set([q * Math.cos(a), q * Math.sin(a), Math.random(), Math.random()], i * 4); } const v = gl.createVertexArray(); gl.bindVertexArray(v); buffer(d); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); return v; };
  const dustV = cloud(DUST, 8), steamV = cloud(STEAM, .9);
  function bindFood(a, b) {
    gl.bindVertexArray(foodVAO);
    [a, b].forEach((buf, k) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let j = 0; j < 3; j++) { gl.enableVertexAttribArray(k * 3 + j); gl.vertexAttribPointer(k * 3 + j, 3, gl.FLOAT, false, 36, j * 12); } });
    gl.bindBuffer(gl.ARRAY_BUFFER, seedB); gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 1, gl.FLOAT, false, 0, 0);
  }

  // ---- state: `shown` is on the table, `next` is where the points are heading ----
  let shown = { dish, apart }, next = null, m = 0, span = 1, labelsFor = -1, labels = [];
  bindFood(get(dish).buf[+apart], get(dish).buf[+apart]);
  const same = (a, b) => a.dish === b.dish && a.apart === b.apart;
  const cam = { yaw: .5, pitch: .42, vy: 0, vp: 0, zoom: 1, top: get(dish).height[+apart], radius: get(dish).radius, grain: get(dish).grain, open: +apart };
  const rip = new Float32Array(18).fill(-1); let ripAt = 0, idle = 0, warm = DISHES[dish].warm;
  const ripple = (x, z) => { rip.set([x, z, 0], ripAt * 3); ripAt = (ripAt + 1) % 6; };

  function setLabels(i) {
    labelsFor = i;
    labels = get(i).labels.map((l, k) => { const el = document.createElement('span'); el.className = 'label ' + (k % 2 ? 'l' : 'r'); el.textContent = l.text; return { ...l, el, side: k % 2 ? -1 : 1, on: 0 }; });
    $('labels').replaceChildren(...labels.map(l => l.el));
    labels.forEach(l => { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; });
  }

  // ---- camera ----
  let W = 1, H = 1, dpr = 1, eye, X, Y, Z, lens, VP, dist;
  const resize = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; canvas.width = W * dpr; canvas.height = H * dpr; labels.forEach(l => { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }); };
  if (document.fonts) document.fonts.ready.then(() => resize());
  addEventListener('resize', resize); resize();
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function aim() {
    const asp = W / H, head = $('about').getBoundingClientRect().bottom, foot = H - $('toggle').getBoundingClientRect().top;
    // Fit the dish in the space the text leaves free. Wide screens have room beside the heading.
    const topPad = asp > 1 ? H * .07 : head + 12, free = clamp((H - topPad - foot - 12) / H, .3, 1), mid = (foot - topPad) / H;
    const tall = cam.top * Math.cos(cam.pitch) + 2.9 * Math.sin(cam.pitch) + .35, side = cam.open * (Math.max(0, ...labels.map(l => l.w)) + 26) * 2 / W, wide = 2.1 * cam.radius / Math.max(.4, 1 - side);
    dist = Math.max(tall / 2 / FOV / free, wide / 2 / (FOV * asp)) * cam.zoom + 1.2;
    const cp = Math.cos(cam.pitch), t = [0, cam.top * .5, 0];
    Z = [-Math.sin(cam.yaw) * cp, -Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp];
    eye = t.map((c, i) => c - Z[i] * dist); eye[1] = Math.max(.15, eye[1]);
    X = cross(Z, [0, 1, 0]); const l = Math.hypot(...X); X = X.map(c => c / l); Y = cross(X, Z);
    lens = [FOV * asp, FOV, mid];
    const fx = 1 / lens[0], fy = 1 / lens[1], n = .1, f = 60, A = (f + n) / (f - n), B = -2 * f * n / (f - n), tx = -dot(X, eye), ty = -dot(Y, eye), tz = -dot(Z, eye);
    VP = new Float32Array(16);
    for (let i = 0; i < 3; i++) { VP[i * 4] = X[i] * fx; VP[i * 4 + 1] = Y[i] * fy + Z[i] * mid; VP[i * 4 + 2] = Z[i] * A; VP[i * 4 + 3] = Z[i]; }
    VP[12] = tx * fx; VP[13] = ty * fy + tz * mid; VP[14] = tz * A + B; VP[15] = tz;
  }
  const project = p => { const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return [((VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12]) / w + 1) * W / 2, (1 - (VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]) / w) * H / 2]; };
  function touchTable(px, py) {
    const a = (px / W * 2 - 1) * lens[0], b = (1 - py / H * 2 - lens[2]) * lens[1], d = Z.map((c, i) => c + X[i] * a + Y[i] * b);
    if (d[1] < -.01) { const k = -eye[1] / d[1]; ripple(eye[0] + d[0] * k, eye[2] + d[2] * k); }
  }

  // ---- input: drag to turn, pinch or wheel to zoom, tap for ripples ----
  const ptr = new Map(); let moved = 0, pinch = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; else moved = 99; pinch = 0; });
  canvas.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; idle = 0;
    if (ptr.size === 1) { moved += Math.abs(dx) + Math.abs(dy); cam.vy = -dx * .006; cam.vp = dy * .004; cam.yaw += cam.vy; cam.pitch += cam.vp; }
    else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.zoom = clamp(cam.zoom * pinch / d, .55, 1.4); pinch = d; }
  });
  const up = e => { if (ptr.delete(e.pointerId) && e.type === 'pointerup' && moved < 8) { touchTable(e.clientX, e.clientY); cam.vy = cam.vp = 0; } pinch = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); cam.zoom = clamp(cam.zoom * Math.exp(e.deltaY * .001), .55, 1.4); }, { passive: false });
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }[e.key]; if (k) { cam.yaw += k[0]; cam.pitch += k[1]; idle = 0; e.preventDefault(); } });

  // ---- loop ----
  let last = 0, T = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; T += calm.matches ? 0 : dt; idle += dt;
    const want = { dish, apart };
    if (!next && !same(want, shown)) {
      next = want; m = 0; span = calm.matches ? .01 : next.dish === shown.dish ? 1.5 : 2.4;
      bindFood(get(shown.dish).buf[+shown.apart], get(next.dish).buf[+next.apart]);
      last = performance.now();
      if (!calm.matches) ripple(0, 0);
    }
    if (next) { m = Math.min(1, m + dt / span); }
    const goal = next || shown, swirl = next && next.dish !== shown.dish && !calm.matches ? 1 : 0, k = calm.matches ? 1 : 1 - Math.exp(-dt * 3);
    cam.top += (get(goal.dish).height[+goal.apart] - cam.top) * k; cam.radius += (get(goal.dish).radius - cam.radius) * k; cam.grain += (get(goal.dish).grain - cam.grain) * k; cam.open += (goal.apart - cam.open) * k; warm += (DISHES[goal.dish].warm * !goal.apart - warm) * k;
    if (!ptr.size) { cam.yaw += cam.vy; cam.pitch += cam.vp; const f = Math.exp(-dt * 5); cam.vy *= f; cam.vp *= f; if (idle > 1.5 && !calm.matches) cam.yaw += dt * .12; }
    cam.pitch = clamp(cam.pitch, .1, 1.35);
    for (let i = 2; i < 18; i += 3) if (rip[i] >= 0) { rip[i] += dt; if (rip[i] > 5) rip[i] = -1; }
    aim();

    const px = H * dpr / 2 / FOV, set = ({ p, u }) => { gl.useProgram(p); gl.uniform3fv(u.uRip, rip); gl.uniform3fv(u.uEye, eye); if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, VP); if (u.uT) gl.uniform1f(u.uT, T); return u; };
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    let u = set(tableP); gl.uniform3fv(u.uX, X); gl.uniform3fv(u.uY, Y); gl.uniform3fv(u.uZ, Z); gl.uniform3fv(u.uLens, lens); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST);
    const food = mirror => { u = set(foodP); gl.uniform1f(u.uM, next ? m : 0); gl.uniform1f(u.uSwirl, swirl); gl.uniform1f(u.uPx, px * cam.grain * 1.5); gl.uniform1f(u.uMirror, mirror); gl.bindVertexArray(foodVAO); gl.drawArrays(gl.POINTS, 0, N); };
    food(1); gl.clear(gl.DEPTH_BUFFER_BIT); food(0);
    gl.depthMask(false); u = set(dustP); gl.uniform1f(u.uPx, px * .022); gl.uniform1f(u.uSteam, 0); gl.bindVertexArray(dustV); gl.drawArrays(gl.POINTS, 0, DUST);
    if (warm > .02 && !calm.matches) { gl.uniform1f(u.uSteam, warm); gl.uniform1f(u.uTop, cam.top); gl.bindVertexArray(steamV); gl.drawArrays(gl.POINTS, 0, STEAM); }
    gl.depthMask(true);

    // Labels stand clear of the dish on both sides, each with a line back to its ingredient.
    if (goal.apart && labelsFor !== goal.dish) setLabels(goal.dish);
    const show = goal.apart && labelsFor === goal.dish && (!next || m > .75), ys = { 1: 1e9, '-1': 1e9 };
    labels.slice().sort((a, b) => a.at[1] - b.at[1]).forEach(l => {
      if (!show) { l.el.style.opacity = l.on = 0; return; }
      // An off-centre ingredient is labelled on the side it is on; it changes over while hidden.
      const off = dot(X, l.at), want = Math.abs(off) > .18 ? Math.sign(off) : l.side;
      if (!l.on) l.side = want;
      l.on = want === l.side ? Math.min(1, l.on + dt * 4) : Math.max(0, l.on - dt * 4);
      const edge = project(l.at.map((c, i) => c + X[i] * l.r * l.side)), rim = project(X.map((c, i) => c * cam.radius * 1.04 * l.side + (i === 1 ? l.at[1] : 0)));
      const y = Math.min(edge[1], ys[l.side] - l.h / 2 - 2); ys[l.side] = y - l.h / 2;
      const out = l.side > 0 ? Math.max(rim[0], edge[0]) + 14 : Math.min(rim[0], edge[0]) - 14 - l.w, left = clamp(out, 6, W - l.w - 6);
      l.el.className = 'label ' + (l.side > 0 ? 'r' : 'l');
      l.el.style.setProperty('--reach', Math.max(8, l.side > 0 ? left - 6 - edge[0] : edge[0] - left - l.w - 6).toFixed(1) + 'px');
      l.el.style.opacity = l.on > .02 && want === l.side ? 1 : 0; l.el.style.transform = `translate(${left.toFixed(1)}px,${(y - l.h / 2).toFixed(1)}px)`;
    });
    if (next && m >= 1) { shown = next; next = null; const b = get(shown.dish).buf[+shown.apart]; bindFood(b, b); }
  }
  requestAnimationFrame(frame);

  // Prepare the other dishes while nothing is happening.
  const later = window.requestIdleCallback || (f => setTimeout(f, 200));
  (function warmUp() { const i = DISHES.findIndex((_, j) => !made[j]); if (i >= 0) later(() => { if (next) return setTimeout(warmUp, 500); get(i); const v = shown; if (!next) bindFood(get(v.dish).buf[+v.apart], get(v.dish).buf[+v.apart]); warmUp(); }); })();
})();
