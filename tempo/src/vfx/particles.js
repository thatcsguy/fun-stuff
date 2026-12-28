// GPU particle pools: TSL compute on WebGPURenderer.
//
// A pool is a ring buffer of `capacity` particles living entirely on the GPU.
//   - emit(opts): one small compute dispatch that initialises `count` particles
//     at the ring cursor from an emitter description (uniforms + hashed random).
//     Any number of emits per frame; each is its own dispatch.
//   - update(dt): one compute dispatch: gravity, drag,
//     flow-noise turbulence, integration, optional floor bounce.
//   - one instanced draw call renders it: billboards, velocity-stretched
//     sparks, or lit tumbling mesh chunks.
//
// Only the stretch of the ring in which something can still be alive is simulated and drawn: from the oldest emission that has not
// run out to the newest. It is one stretch, so one long-lived particle keeps everything emitted after it in. What drifts about for
// good (emit with ambient: true) therefore has a small ring of its own at the end of the same buffers.
//
// Per particle (5 x vec4 = 80 bytes): position+age, velocity+lifetime,
// start colour+start size, end colour+end size, drag/gravity/turbulence/seed.
import * as THREE from 'three';
import {
  Fn, If, uniform, storage, instancedArray, instanceIndex, vec2, vec3, vec4, float, uint, int, hash, sin, cos, mix, exp, normalize, cross, length,
  max, min, clamp, smoothstep, pow, sqrt, uv, positionGeometry, cameraPosition, cameraWorldMatrix, dot, abs, fract, saturate,
  viewportLinearDepth, linearDepth, cameraNear, cameraFar, vertexStage, select, cameraProjectionMatrix, screenSize, attribute, normalLocal, step } from 'three/tsl';
import { flowNoise, rotateAxis, noise, perp } from './tsl-util.js';

const MAXB = 8192; // particles initialised per spawn dispatch
const TAU = Math.PI * 2;
const _v = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3();

export const EMIT_DEFAULTS = {
  count: 1,
  shape: 'sphere',          // 'sphere' | 'ring' | 'line'
  position: null,           // Vector3: sphere/ring centre, line start
  positionPrev: null,       // Vector3: where the emitter was last frame (streams): particles are spread between
  position2: null,          // Vector3: line end
  axis: null,               // Vector3: ring normal (sphere: the "axial" direction). Default +Y
  ref: null,                // Vector3: ring angle 0 direction (perpendicular to axis). Default: any
  radius: [0, 0],           // [inner, outer] metres. sphere: shell range. ring: radial range. line: tube radius range
  arc: [0, TAU],            // ring: [start angle, arc length] radians, measured from ref around axis
  height: 0,                // ring: thickness along axis
  dir: null,                // Vector3: velocity cone direction. Default +Y
  spread: Math.PI,          // cone half-angle radians (PI = every direction)
  speed: [0, 0],            // [min, max] m/s along the cone direction
  speedPow: 1,              // >1 biases towards slow particles with a few fast ones
  radial: [0, 0],           // [min, max] m/s away from the centre / line
  tangent: [0, 0],          // [min, max] m/s around the axis
  axial: [0, 0],            // [min, max] m/s along the axis / line
  velocity: null,           // Vector3 added to every particle (inherit the emitter's velocity)
  life: [1, 1],             // [min, max] seconds
  size: [0.1, 0.1],         // [min, max] start size, metres
  sizeEnd: 1,               // end size as a multiple of start size
  color: [1, 1, 1],         // start colour, linear HDR (values above 1 bloom)
  colorEnd: null,           // end colour. Default = start colour
  colorVar: 0.3,            // random brightness variation, 0..1
  drag: 0,                  // 1/s exponential velocity damping
  gravity: 0,               // multiple of 9.81 m/s^2 downwards (negative floats up)
  turbulence: 0,            // m/s^2 flow-noise acceleration
  ambient: false,           // true: into the small ring for what is there all the time (see above), if the pool has one
  preAge: 0,                // seconds: particles get a random head start up to this (use the frame dt for streams)
};

export class ParticlePool {
  /**
   * @param {WebGPURenderer} renderer
   * @param {object} o  capacity (power of two), ambient (slots of the ring for ambient ones, a power of two; 0: none), kind 'billboard'|'stretch'|'mesh', blend 'add'|'premult', look 'glow'|'spark'|'smoke',
   *                    collide, floorY, soft (metres, 0 = off), turbFreq, turbSpeed, stretch (s), maxStretch (m), fadeIn, fadeOut, spin, geometry
   */
  constructor(renderer, o = {}) {
    this.renderer = renderer;
    const cap = this.capacity = THREE.MathUtils.ceilPowerOfTwo(o.capacity || 65536);
    this.kind = o.kind || 'billboard';
    this.opts = o;
    this.seed = 1; this.time = 0; this.used = 0; this.share = 1;      // share: of what is asked for that is emitted (core/quality.js)
    // two rings in the same buffers. emitted: how many ever; tail: the oldest of them that may still be alive; log: the emissions since then
    const amb = o.ambient ? THREE.MathUtils.ceilPowerOfTwo(o.ambient) : 0, ring = (base, size) => ({ base, size, emitted: 0, tail: 0, log: [], head: 0 });
    this.main = ring(0, cap); this.amb = amb ? ring(cap, amb) : null; const slots = this.slots = cap + amb;

    const posAge = this.posAge = instancedArray(slots, 'vec4');
    const velLife = this.velLife = instancedArray(slots, 'vec4');
    const colA = this.colA = instancedArray(slots, 'vec4');
    const colB = this.colB = instancedArray(slots, 'vec4');
    const par = this.par = instancedArray(slots, 'vec4');

    const U = this.U = {
      first: uniform(0, 'uint'), live: uniform(0, 'uint'), first2: uniform(0, 'uint'), live2: uniform(0, 'uint'),      // the stretches in use, of either ring
      base: uniform(0, 'uint'), mask: uniform(cap - 1, 'uint'), count: uniform(0, 'uint'), cursor: uniform(0, 'uint'), seed: uniform(0, 'uint'), shape: uniform(0, 'int'),
      pos: uniform(new THREE.Vector3()), posPrev: uniform(new THREE.Vector3()), pos2: uniform(new THREE.Vector3()),
      axis: uniform(new THREE.Vector3(0, 1, 0)), ref: uniform(new THREE.Vector3(1, 0, 0)), bit: uniform(new THREE.Vector3(0, 0, 1)),
      radius: uniform(new THREE.Vector2()), arc: uniform(new THREE.Vector2(0, TAU)), height: uniform(0),
      dir: uniform(new THREE.Vector3(0, 1, 0)), dirX: uniform(new THREE.Vector3(1, 0, 0)), dirY: uniform(new THREE.Vector3(0, 0, 1)), cosSpread: uniform(-1),
      speed: uniform(new THREE.Vector2()), speedPow: uniform(1), radial: uniform(new THREE.Vector2()), tangent: uniform(new THREE.Vector2()), axial: uniform(new THREE.Vector2()),
      velAdd: uniform(new THREE.Vector3()), life: uniform(new THREE.Vector2(1, 1)), size: uniform(new THREE.Vector2(0.1, 0.1)), sizeEnd: uniform(1),
      colA: uniform(new THREE.Vector3(1, 1, 1)), colB: uniform(new THREE.Vector3(1, 1, 1)), colVar: uniform(0.3),
      phys: uniform(new THREE.Vector3()), preAge: uniform(0),
      dt: uniform(1 / 60), time: uniform(0),
    };

    // ---- spawn ------------------------------------------------------------
    this.spawnNode = Fn(() => {
      const i = instanceIndex;
      If(i.lessThan(U.count), () => {
        const idx = U.base.add(U.cursor.add(i).bitAnd(U.mask));
        const seed = i.mul(uint(1664525)).add(U.seed.mul(uint(1013904223))).toVar();
        const r = (n) => hash(seed.add(uint(n * 7919 + 13)));
        const k = r(1); // 0 = where the emitter was last frame, 1 = where it is now
        const origin = mix(U.posPrev, U.pos, k);
        const pos = vec3(0).toVar(), radial = vec3(0, 1, 0).toVar(), axis = vec3(U.axis).toVar();
        If(U.shape.equal(int(0)), () => { // sphere shell
          const z = r(2).mul(2).sub(1), ph = r(3).mul(TAU), s = sqrt(z.mul(z).oneMinus());
          radial.assign(vec3(s.mul(cos(ph)), z, s.mul(sin(ph))));
          pos.assign(origin.add(radial.mul(mix(U.radius.x, U.radius.y, pow(r(4), 1 / 3)))));
        }).ElseIf(U.shape.equal(int(1)), () => { // ring / arc / disc
          const a = U.arc.x.add(r(2).mul(U.arc.y));
          radial.assign(U.ref.mul(cos(a)).add(U.bit.mul(sin(a))));
          pos.assign(origin.add(radial.mul(mix(U.radius.x, U.radius.y, sqrt(r(3))))).add(U.axis.mul(r(4).sub(0.5).mul(U.height))));
        }).Else(() => { // line / tube
          const a = r(2).mul(TAU);
          axis.assign(normalize(U.pos2.sub(U.pos)));
          radial.assign(U.ref.mul(cos(a)).add(U.bit.mul(sin(a))));
          pos.assign(mix(U.pos, U.pos2, r(3)).add(radial.mul(mix(U.radius.x, U.radius.y, sqrt(r(4))))));
        });
        const tangent = cross(axis, radial);
        const cosT = mix(U.cosSpread, 1, r(5)), sinT = sqrt(max(cosT.mul(cosT).oneMinus(), 0)), ph2 = r(6).mul(TAU);
        const cone = U.dir.mul(cosT).add(U.dirX.mul(cos(ph2)).add(U.dirY.mul(sin(ph2))).mul(sinT));
        const vel = cone.mul(mix(U.speed.x, U.speed.y, pow(r(7), U.speedPow)))
          .add(radial.mul(mix(U.radial.x, U.radial.y, r(8))))
          .add(tangent.mul(mix(U.tangent.x, U.tangent.y, r(9))))
          .add(axis.mul(mix(U.axial.x, U.axial.y, r(10))))
          .add(U.velAdd).toVar();
        const life = mix(U.life.x, U.life.y, r(11));
        const age = k.oneMinus().mul(U.preAge);
        const s0 = mix(U.size.x, U.size.y, r(12));
        const bright = mix(U.colVar.oneMinus(), U.colVar.add(1), r(13));
        posAge.element(idx).assign(vec4(pos.add(vel.mul(age)), age));
        velLife.element(idx).assign(vec4(vel, life));
        colA.element(idx).assign(vec4(U.colA.mul(bright), s0));
        colB.element(idx).assign(vec4(U.colB.mul(bright), s0.mul(U.sizeEnd)));
        par.element(idx).assign(vec4(U.phys, r(14)));
      });
    })().computeKernel();

    /** The n-th slot in use. */
    this.slot = (n) => { const a = U.first.add(n).bitAnd(uint(cap - 1)); return amb ? select(n.lessThan(U.live), a, U.first2.add(n.sub(U.live)).bitAnd(uint(amb - 1)).add(uint(cap))) : a; };

    // ---- simulate ---------------------------------------------------------
    const collide = !!o.collide, floorY = o.floorY || 0, turbFreq = o.turbFreq ?? 0.35, turbSpeed = o.turbSpeed ?? 0.5;
    this.updateNode = Fn(() => {
      const at = this.slot(instanceIndex).toVar(), pa = posAge.element(at), vl = velLife.element(at), pr = par.element(at);
      If(instanceIndex.lessThan(U.live.add(U.live2)).and(pa.w.lessThan(vl.w)), () => {
        const dt = U.dt, vel = vec3(vl.xyz).toVar(), pos = vec3(pa.xyz).toVar();
        vel.y.subAssign(pr.y.mul(9.81).mul(dt));
        If(pr.z.greaterThan(0.0001), () => { vel.addAssign(flowNoise(pos.mul(turbFreq).add(pr.w.mul(0.5)), U.time.mul(turbSpeed)).mul(pr.z.mul(dt))); });
        vel.mulAssign(exp(pr.x.negate().mul(dt)));
        pos.addAssign(vel.mul(dt));
        if (collide) {
          const rad = this.kind === 'mesh' ? colA.element(at).w.mul(0.35) : float(0.015);
          If(pos.y.lessThan(rad.add(floorY)).and(vel.y.lessThan(0)), () => {
            pos.y.assign(rad.add(floorY));
            const rest = mix(0.25, 0.55, pr.w); // bounciness varies per particle
            vel.assign(vel.mul(vec3(0.72, rest.negate(), 0.72)));
            If(vel.y.lessThan(0.6), () => { vel.y.assign(0); });
          });
        }
        posAge.element(at).assign(vec4(pos, pa.w.add(dt)));
        velLife.element(at).assign(vec4(vel, vl.w));
      });
    })().computeKernel();

    this.mesh = this.kind === 'mesh' ? this._buildMesh(o) : this._buildSprites(o);
    this.mesh.count = 1; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.name = 'vfx:' + (o.name || this.kind);
    this.mesh.castShadow = false; this.mesh.receiveShadow = false;
  }

  _attrs() {
    const at = this.slot(instanceIndex), read = (b) => storage(b.value, 'vec4', this.slots).toReadOnly().element(at);
    const pA = read(this.posAge), vL = read(this.velLife), cA = read(this.colA), cB = read(this.colB), pR = read(this.par);
    const t = saturate(pA.w.div(max(vL.w, 1e-4))), alive = select(pA.w.lessThan(vL.w), float(1), float(0));
    return { pA, vL, cA, cB, pR, t, alive };
  }

  _buildSprites(o) {
    const { pA, vL, cA, cB, pR, t, alive } = this._attrs();
    const look = o.look || 'glow', stretchT = o.stretch ?? 0.035, maxStretch = o.maxStretch ?? 2.5;
    const fadeIn = o.fadeIn ?? 0.04, fadeOut = o.fadeOut ?? 1.5, spin = o.spin ?? 0, colorCurve = o.colorCurve ?? 1;
    // never thinner than ~1.4 pixels: far sparks and embers stay visible and do not shimmer
    const pixel = length(cameraPosition.sub(pA.xyz)).mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));
    const size = max(mix(cA.w, cB.w, t), pixel.mul(o.minPixels ?? 1.4)).mul(alive);
    const mat = new THREE.MeshBasicNodeMaterial();
    mat.transparent = true; mat.depthWrite = false; mat.side = THREE.DoubleSide; mat.fog = false; mat.toneMapped = true; mat.forceSinglePass = true;      // else three draws both sides, one after the other: twice the work for the same picture of a flat card
    if (o.blend === 'premult') { mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.OneFactor; mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; } else mat.blending = THREE.AdditiveBlending;

    if (this.kind === 'stretch') {
      mat.positionNode = Fn(() => {
        const vel = vL.xyz, sp = length(vel);
        const len = clamp(sp.mul(stretchT), size, float(maxStretch));
        const along = vel.div(max(sp, 1e-4));
        const toCam = cameraPosition.sub(pA.xyz);
        const sideRaw = cross(along, toCam), sl = length(sideRaw);
        const side = select(sl.greaterThan(1e-4), sideRaw.div(max(sl, 1e-5)), vec3(1, 0, 0));
        // quad: x across, y along. y = +0.5 is the head.
        return pA.xyz.add(along.mul(positionGeometry.y.sub(0.5).mul(len).add(positionGeometry.y.mul(size)))).add(side.mul(positionGeometry.x.mul(size)));
      })();
    } else {
      mat.positionNode = Fn(() => {
        const a = pR.w.mul(TAU).add(pA.w.mul(spin).mul(pR.w.sub(0.5).mul(2)));
        const c = cos(a), s = sin(a), g = positionGeometry.xy;
        const corner = vec2(g.x.mul(c).sub(g.y.mul(s)), g.x.mul(s).add(g.y.mul(c))).mul(size);
        return pA.xyz.add(cameraWorldMatrix.mul(vec4(corner, 0, 0)).xyz);
      })();
    }

    const vT = vertexStage(t), vSeed = vertexStage(pR.w);
    const vCol = vertexStage(mix(cA.xyz, cB.xyz, t).mul(smoothstep(0, fadeIn, t)).mul(pow(t.oneMinus(), fadeOut)));
    let soft = float(1);
    if (o.soft) soft = saturate(viewportLinearDepth.sub(linearDepth()).mul(cameraFar.sub(cameraNear)).div(o.soft));

    if (look === 'spark') {
      mat.colorNode = Fn(() => {
        const x = abs(uv().x.sub(0.5)).mul(2), y = uv().y;
        const across = pow(x.oneMinus(), 2.5), tail = pow(y, 1.6).mul(smoothstep(1.0, 0.86, y));
        const core = exp(x.mul(x).mul(-14)).mul(smoothstep(0.35, 0.95, y)).mul(1.6); // white-hot centre line near the head
        return vec4(vCol.mul(across.mul(tail)).add(vCol.add(length(vCol).mul(0.18)).mul(core)).mul(soft), 1);
      })();
    } else if (look === 'smoke') {
      // premultiplied: hot colours (>1) read as fire, dark ones as smoke
      const vA = vertexStage(smoothstep(0, fadeIn, t).mul(pow(t.oneMinus(), fadeOut)));
      const vRaw = vertexStage(mix(cA.xyz, cB.xyz, pow(t, colorCurve)));
      mat.colorNode = Fn(() => {
        const p = uv().sub(0.5).mul(2), d = length(p);
        const n = noise(uv().mul(0.42).add(vec2(vSeed.mul(7.31), vSeed.mul(3.17))).add(vT.mul(0.08)));
        const body = smoothstep(1.0, 0.15, d.add(n.r.sub(0.5).mul(0.9))).mul(smoothstep(1.0, 0.72, d));     // ragged edge, always zero at the quad border
        const dens = body.mul(smoothstep(0.18, 0.7, n.g.add(d.oneMinus().mul(0.45))));   // eroded, billowy
        const a = saturate(dens.mul(vA).mul(soft));
        const shade = mix(0.4, 1.3, saturate(p.y.mul(0.5).add(0.5).add(n.b.sub(0.5).mul(0.9)))); // fake top light
        return vec4(vRaw.mul(shade).mul(a), a);
      })();
    } else { // glow
      mat.colorNode = Fn(() => {
        const d = length(uv().sub(0.5)).mul(2);
        const halo = pow(saturate(d.oneMinus()), 2.4).mul(0.55), core = exp(d.mul(d).mul(-22));
        const flick = sin(vSeed.mul(311).add(vT.mul(vSeed.mul(40).add(18)))).mul(0.25).add(0.85);
        return vec4(vCol.mul(halo.add(core)).mul(flick).mul(soft), 1);
      })();
    }
    return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  }

  _buildMesh(o) {
    // Tumbling chunks of dark rock / metal. Their edges glow in the particle's colour and cool over its life.
    const { pA, cA, cB, pR, t, alive } = this._attrs();
    const mat = new THREE.MeshStandardNodeMaterial({ color: o.color ?? 0x23252b, roughness: 0.62, metalness: 0.35, flatShading: true });
    const size = mix(cA.w, cB.w, t).mul(alive).mul(smoothstep(1.0, 0.9, t));
    mat.positionNode = Fn(() => {
      const s = pR.w, k = normalize(vec3(fract(s.mul(17.13)), fract(s.mul(71.7)), fract(s.mul(39.31))).sub(0.5).add(vec3(0.001, 0, 0)));
      const ang = s.mul(40).add(s.sub(0.5).mul(70).mul(exp(pA.w.mul(-0.8)).oneMinus()));     // spins fast at first, settles as it lands
      const squash = vec3(mix(0.55, 1.35, fract(s.mul(5.7))), mix(0.4, 1.1, fract(s.mul(9.1))), mix(0.7, 1.45, fract(s.mul(13.3))));
      return pA.xyz.add(rotateAxis(positionGeometry.mul(squash).mul(size), k, ang));
    })();
    const vSeed = vertexStage(pR.w), vHeat = vertexStage(pow(t.oneMinus(), 3.2)), vHot = vertexStage(cA.xyz);
    mat.colorNode = mix(vec3(0.06, 0.062, 0.07), vec3(0.2, 0.19, 0.18), vSeed);
    mat.roughnessNode = mix(float(0.45), float(0.85), fract(vSeed.mul(7.7)));
    // hashed in the vertex stage: the three corners of a face share one normal, so the value is constant across the face
    const vHotFace = vertexStage(step(0.6, fract(sin(dot(normalLocal, vec3(12.9898, 78.233, 37.719)).add(pR.w.mul(9))).mul(43758.5453))));
    mat.emissiveNode = Fn(() => {
      const bc = attribute('bary', 'vec3'), d = min(bc.x, min(bc.y, bc.z)).max(0); // under MSAA the barycentric goes below zero at triangle edges and exp(-42 d) blew out to white
      // A chunk is cold rock with a few freshly broken faces that are still molten. Which faces: a hash of the face normal.
      const hotFace = step(0.5, vHotFace);
      const n = noise(positionGeometry.xy.mul(0.8).add(positionGeometry.z.mul(0.55)).add(vSeed.mul(7.3)));
      const veins = pow(n.b, 2).mul(1.7).add(0.2);                                   // ridged: bright cracks across the broken face
      const inner = exp(d.mul(-9)).oneMinus().mul(0.75).add(0.25);                   // the rim of a broken face cools first
      const edge = exp(d.mul(-42)).mul(hotFace.mul(0.75).add(smoothstep(0.5, 0.7, n.r).mul(0.25)));    // thin bright rim, mostly on the hot faces
      const heat = vHeat.mul(fract(vSeed.mul(3.3)).mul(0.8).add(0.4));
      return vHot.mul(hotFace.mul(veins).mul(inner).mul(heat).mul(0.8).add(edge.mul(heat).mul(1.1)));
    })();
    return new THREE.Mesh(o.geometry || chunkGeometry(), mat);
  }

  /** Initialise `count` particles now. See EMIT_DEFAULTS. */
  emit(o) {
    let n = Math.floor(o.count ?? 1); if (n <= 0) return; if (this.share < 1) { n = n * this.share + (this.owed || 0); this.owed = n % 1; n = Math.floor(n); if (n <= 0) return; }
    const U = this.U, D = EMIT_DEFAULTS, g = (k) => (o[k] ?? D[k]);
    U.shape.value = o.shape === 'ring' ? 1 : o.shape === 'line' ? 2 : 0;
    if (o.position) U.pos.value.copy(o.position); else U.pos.value.set(0, 0, 0);
    U.posPrev.value.copy(o.positionPrev || U.pos.value);
    if (o.position2) U.pos2.value.copy(o.position2); else U.pos2.value.copy(U.pos.value).y += 1;
    // axis frame
    if (U.shape.value === 2) _v.copy(U.pos2.value).sub(U.pos.value).normalize(); else if (o.axis) _v.copy(o.axis).normalize(); else _v.set(0, 1, 0);
    U.axis.value.copy(_v);
    if (o.ref) { _x.copy(o.ref).addScaledVector(_v, -_v.dot(o.ref)).normalize(); } else perp(_v, _x);
    _y.crossVectors(_v, _x); U.ref.value.copy(_x); U.bit.value.copy(_y);
    const r = g('radius'); U.radius.value.set(r[0], r[1]);
    const a = g('arc'); U.arc.value.set(a[0], a[1]); U.height.value = g('height');
    // velocity cone frame
    if (o.dir) _v.copy(o.dir).normalize(); else _v.set(0, 1, 0);
    U.dir.value.copy(_v); perp(_v, _x); _y.crossVectors(_v, _x); U.dirX.value.copy(_x); U.dirY.value.copy(_y);
    U.cosSpread.value = Math.cos(Math.min(Math.PI, g('spread')));
    const s = g('speed'); U.speed.value.set(s[0], s[1]); U.speedPow.value = g('speedPow');
    const rd = g('radial'); U.radial.value.set(rd[0], rd[1]); const tg = g('tangent'); U.tangent.value.set(tg[0], tg[1]); const ax = g('axial'); U.axial.value.set(ax[0], ax[1]);
    if (o.velocity) U.velAdd.value.copy(o.velocity); else U.velAdd.value.set(0, 0, 0);
    const l = g('life'); U.life.value.set(l[0], l[1]); const z = g('size'); U.size.value.set(z[0], z[1]); U.sizeEnd.value = g('sizeEnd');
    setColor(U.colA.value, g('color')); setColor(U.colB.value, o.colorEnd ?? g('color')); U.colVar.value = g('colorVar');
    U.phys.value.set(g('drag'), g('gravity'), g('turbulence')); U.preAge.value = g('preAge');
    const R = (o.ambient && this.amb) || this.main, last = R.head < R.log.length ? R.log[R.log.length - 1] : null;
    if (last && last.a === l[0] && last.b === l[1] && this.time - last.t0 < 0.1) { last.n += n; last.t = this.time; } else R.log.push({ n, at: R.emitted, t0: this.time, t: this.time, a: l[0], b: l[1] });      // what a stream emits frame after frame is one entry for a tenth of a second
    U.base.value = R.base; U.mask.value = R.size - 1;
    while (n > 0) {
      const c = Math.min(n, MAXB);
      U.count.value = c; U.cursor.value = R.emitted & (R.size - 1); U.seed.value = this.seed++;
      this.renderer.compute(this.spawnNode, c);
      R.emitted += c; n -= c;
    }
    this._stretch();
  }

  /** What is in use now: lets go of the emissions at the old end that have run out. */
  _stretch() {
    const U = this.U, one = (R) => {
      const log = R.log; while (R.head < log.length && this.time - log[R.head].t > log[R.head].b + 0.1) R.head++;      // the age on the GPU is never less than this
      R.tail = Math.max(R.head < log.length ? log[R.head].at : R.emitted, R.emitted - R.size); if (R.head > 64) { log.splice(0, R.head); R.head = 0; }
      return R.emitted - R.tail;
    };
    U.live.value = one(this.main); U.first.value = this.main.tail & (this.main.size - 1); if (this.amb) { U.live2.value = one(this.amb); U.first2.value = this.amb.tail & (this.amb.size - 1); }
    const n = this.used = U.live.value + U.live2.value; this.mesh.count = Math.max(1, n); this.mesh.visible = n > 0; return n;
  }

  update(dt, time) {
    this.time = time; this.U.dt.value = dt; this.U.time.value = time;
    const n = this._stretch(); if (n > 0) this.renderer.compute(this.updateNode, n);
  }

  /** After every slot has been wiped (api.clear): begin at the first one again. */
  restart() { for (const R of [this.main, this.amb]) if (R) { R.emitted = R.tail = R.head = 0; R.log.length = 0; } this._stretch(); }
  get emitted() { return this.main.emitted + (this.amb ? this.amb.emitted : 0); }

  /** Estimated live particles (the exact number lives on the GPU). */
  alive() {
    let n = 0; const now = this.time;
    for (const R of [this.main, this.amb]) if (R) for (let i = R.head; i < R.log.length; i++) {
      const e = R.log[i], age = now - e.t;
      if (age < e.b) n += e.b > e.a ? e.n * Math.min(1, (e.b - age) / (e.b - e.a)) : e.n;
    }
    return Math.min(this.slots, Math.round(n));
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.spawnNode.dispose(); this.updateNode.dispose(); }
}

function setColor(v, c) { if (Array.isArray(c)) v.set(c[0], c[1], c[2]); else if (c.isColor) v.set(c.r, c.g, c.b); else v.copy(c); }

// A jagged low-poly rock, about 1 m across.
export function chunkGeometry() {
  const g = new THREE.IcosahedronGeometry(0.5, 0), p = g.attributes.position, seen = new Map();
  let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, 0.6 + rnd() * 0.75);
    const k = seen.get(key); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  // barycentric coordinates: the shader finds triangle edges with them (hot glowing edges)
  const bary = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) bary[i * 3 + (i % 3)] = 1;
  g.setAttribute('bary', new THREE.BufferAttribute(bary, 3));
  g.computeVertexNormals(); return g;
}

/** Stand-in used when the renderer has no WebGPU compute (WebGL2 fallback): same interface, draws nothing. */
export class NullPool {
  constructor() { this.capacity = 0; this.mesh = new THREE.Object3D(); this.mesh.name = 'vfx:nullpool'; }
  emit() {} update() {} alive() { return 0; } dispose() {}
}

/**
 * A continuous emitter: `rate` particles a second from a moving point, spread
 * along the path it travelled since the last frame so fast emitters leave no gaps.
 */
export class Stream {
  constructor(pool, opts) { this.pool = pool; this.opts = { ...opts }; this.rate = opts.rate ?? 100; this.acc = 0; this.prev = null; this.on = true; }
  update(dt) {
    if (!this.on) { this.prev = null; return; }
    this.acc += this.rate * dt; const n = Math.floor(this.acc); this.acc -= n;
    const o = this.opts;
    if (n > 0) { o.count = n; o.preAge = dt; o.positionPrev = this.prev || o.position; this.pool.emit(o); }
    if (o.position) (this.prev || (this.prev = new THREE.Vector3())).copy(o.position);
  }
}
