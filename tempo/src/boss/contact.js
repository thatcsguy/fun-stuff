// The fight's view: soft dark patches on the floor under the boss and the standing towers, so that he stands over the stone and not in front of it.
// The shards neither cast nor receive the scene's shadows (material.js), so these are drawn from the hit volumes: every capsule laid flat on the floor, the wider and fainter the higher it is, and
// moved a little away from the arena's overhead light. `k` is how much of it shows: Quorum.fight (the game sets it: 0 in an authored shot) and less as he dies.
import * as THREE from 'three';
import { Fn, uniform, uniformArray, vec2, float, positionLocal, dot, length, saturate, smoothstep } from 'three/tsl';

const N = 16, SIZE = 17, AWAY = [0.42, 0.9];        // capsules at most; half the side of the sheet that follows him, m (the boss's own); the way the shadows fall, on the floor
export const SHADE = { body: 0.8, tower: 0.62, lean: 0.16 };      // how dark at the darkest, and how far a shadow falls per metre of height

const sheet = (geo, opacity, name) => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x000000 }); m.opacityNode = opacity; m.fog = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
  const mesh = new THREE.Mesh(geo, m); mesh.name = name; mesh.position.y = 0.04; mesh.visible = false; mesh.renderOrder = 0; mesh.frustumCulled = false; return mesh;
};
const toSegment = (p, a, b) => { const ab = b.sub(a), t = saturate(dot(p.sub(a), ab).div(dot(ab, ab).max(1e-4))); return length(p.sub(a).sub(ab.mul(t))); };

export function createContact(towers, towerR) {
  const seg = Array.from({ length: N }, () => new THREE.Vector4()), par = Array.from({ length: N }, () => new THREE.Vector4()), S = uniformArray(seg), P = uniformArray(par), k = uniform(0);
  const body = sheet(new THREE.PlaneGeometry(SIZE * 2, SIZE * 2).rotateX(-Math.PI / 2), Fn(() => {
    const p = positionLocal.xz, open = float(1).toVar();
    for (let i = 0; i < N; i++) { const s = S.element(i), q = P.element(i); open.mulAssign(smoothstep(q.x.sub(q.y), q.x.add(q.y), toSegment(p, s.xy, s.zw)).oneMinus().mul(q.z).oneMinus()); }
    return open.oneMinus().min(1).mul(k).mul(SHADE.body);
  })(), 'quorum:contact');
  const geo = new THREE.PlaneGeometry(towerR * 6, towerR * 6).rotateX(-Math.PI / 2), feet = towers.map(() => {
    const u = uniform(0), p = positionLocal.xz, d = toSegment(p, vec2(0, 0), vec2(AWAY[0], AWAY[1]).mul(towerR * 0.9));
    const mesh = sheet(geo, smoothstep(towerR * 0.75, towerR * 1.75, d).oneMinus().mul(u), 'quorum:contact-tower'); mesh.userData.k = u; return mesh;
  });
  return {
    meshes: [body, ...feet], warm: false,      // warm: drawn although nothing shows (opacity 0), while the game loads, so that no pipeline is built when the first tower lands
    update(show, alive, at, vols) {
      const kb = show * alive; k.value = kb; body.visible = this.warm || kb > 0.01; body.position.x = at.x; body.position.z = at.z;
      if (body.visible) for (let i = 0, j = 0; i < N; i++, j++) {
        while (j < vols.length && vols[j].weak) j++; const v = vols[j], q = par[i]; if (!v) { q.set(1, 1, 0, 0); continue; }
        const f = (o) => [o.x - at.x + AWAY[0] * SHADE.lean * Math.max(0, o.y), o.z - at.z + AWAY[1] * SHADE.lean * Math.max(0, o.y)], a = f(v.a), b = f(v.b), h = Math.max(0, Math.min(v.a.y, v.b.y) - v.radius);
        seg[i].set(a[0], a[1], b[0], b[1]); q.set(v.radius, 0.35 * v.radius + 0.3 + 0.16 * h, 1 / (1 + 0.06 * h), 0);
      }
      seg[N - 1].set(1, 2, 1, 2); par[N - 1].set(3.4, 3, 0.5, 0);      // the swarm round him, as one broad dim patch
      feet.forEach((m, i) => { const s = towers[i], u = s.state === 'standing' || s.state === 'loose' ? show * SHADE.tower * s.upright * Math.max(0, 1 - s.dissolve) : 0; m.userData.k.value = u; m.visible = this.warm || u > 0.01; if (m.visible) { m.position.x = s.pos.x; m.position.z = s.pos.z; m.scale.setScalar(s.k); } });
    },
    dispose() { for (const m of [body, ...feet]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
