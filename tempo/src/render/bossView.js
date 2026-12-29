// The boss's picture. The rules (game/boss.js) know nothing about meshes: they hold a view and talk to it through this interface, so
// a new boss is a new function of the same shape, passed to createBoss(world, makeView).
//
//   makeView(world) -> {
//     root         Object3D, already added to world.scene
//     height       metres to the top: the camera makes room for it near the boss
//     bodyRadius   metres, the widest part (arms included). What is solid is CFG.boss.radius
//     name         optional: the name over the health bar
//     towers       optional { radius, height, max }: the view draws the fallen towers itself (at most max standing), hazards.js then draws none
//     ownHalo      optional: it has its own circle behind it, so no rune circle is drawn there
//     next({ seconds })      optional: after its death it gets up as the second boss (game/ending.js). Returns { t 0 to 1, seconds, done }, or null: then the card comes without it
//     createShafts(tex)      optional: returns a node of light added to the scene colour before bloom
//     lowLimbs(out, height)  optional: adds a circle { x, z, r } to `out` for each limb resting lower than `height` metres: solid while the boss does nothing
//     volumes(out)           optional: adds the capsules { a, b, radius } its body is made of, in world metres: what the cursor can be on. Left out, it is a column
//     update(dt, boss, viewDt)   every frame, in world time (0 in a hit-stop; viewDt keeps moving slowly in the Last Light cinematic). Read boss.pos, boss.yaw (0 faces +Z), boss.state
//                            ('idle' | 'cast' | 'recover' | 'return' | 'stunned' | 'dead'), boss.cast ({ id, def, t, telegraphEnd, fired }), boss.counterable,
//                            boss.check, boss.hp / boss.maxHp, boss.targeted (the cursor is on it: show it, quietly). The view never changes them.
//     event(name, data)      the moment something starts:
//                            'cast' { id, def, telegraph, telegraphEnd, end, target }   the attack lands telegraphEnd seconds from now
//                            'hazard' { id, def, hazard, at }   one shape was put on the floor; it hits `at` seconds into the cast (hazard.x, z, yaw, spots)
//                            'sink' { x, z }   the pillar standing there goes
//                            'charge:...'   the steps of the charge at a tower: docs/notes/charge-hooks.md
//                            'enrage:raise' { seconds }   the giant tower stands, but for its top, so many seconds from now; doom(out) says how large it is and where
//                            'enrage:finish' { the times of doomFinish in boss/doom.js }   the fight is lost: his body goes into the tower and it falls   'enrage:end'   at once to what is left of it
//                            'fire' { id, def }   'cancel' { id }   'hit' { damage, big, tempoBreak }   'stun' { seconds, why }   'recover'   'dead'   'wake' { seconds }   'woken'   'reset'
//     hitPoint(from, out, y)   optional: where a blow struck from `from` lands on the surface. Return out, or nothing for the default cylinder
//     beamOrigin(yaw, out)     optional: where the sweeping beam leaves the body. Return out, or nothing for the default (1.6 m up at the front)
//   }
//
// How the boss stands in each attack is def.pose in patterns.js: point, swing, stomp, raise, beam, slam, charge.
// Below: the greybox stand-in, a 10 m figure of boxes.
import * as THREE from 'three';

const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

export function createBossView(world) {
  const root = new THREE.Group(); root.name = 'Boss(stand-in)'; world.scene.add(root);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x6a7080, roughness: 0.5, metalness: 0.6, emissive: 0x000000 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.6, metalness: 0.5, emissive: 0x000000 });
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.4, 0.3) });
  const haloMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.19, 0.05), transparent: true, opacity: 0.9 });
  const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };

  const body = new THREE.Group(); root.add(body);                                              // leans and kneels
  add(body, new THREE.CylinderGeometry(1.5, 2.3, 4.2, 10), darkMat, 0, 2.1, 0);                // base
  const torso = new THREE.Group(); torso.position.y = 4.2; body.add(torso);
  add(torso, new THREE.BoxGeometry(4.4, 3.2, 2.6), bodyMat, 0, 1.7, 0);                        // chest
  add(torso, new THREE.BoxGeometry(3.0, 1.0, 2.0), darkMat, 0, -0.1, 0);                       // waist
  const core = add(torso, new THREE.SphereGeometry(0.62, 20, 14), coreMat, 0, 1.7, 1.25); core.castShadow = false; // the front
  add(torso, new THREE.BoxGeometry(1.5, 1.4, 1.5), bodyMat, 0, 4.2, 0.1);                      // head
  const visor = add(torso, new THREE.BoxGeometry(1.2, 0.22, 0.2), coreMat, 0, 4.3, 0.85); visor.castShadow = false;
  add(torso, new THREE.BoxGeometry(0.5, 1.6, 0.5), darkMat, 0.9, 5.1, -0.3); add(torso, new THREE.BoxGeometry(0.5, 1.6, 0.5), darkMat, -0.9, 5.1, -0.3); // horns: 10 m to the tips
  const arm = (side) => {
    const g = new THREE.Group(); g.position.set(side * 3.0, 2.9, 0); torso.add(g);
    add(g, new THREE.SphereGeometry(1.0, 14, 10), darkMat, 0, 0, 0);
    add(g, new THREE.BoxGeometry(1.1, 2.6, 1.1), bodyMat, 0, -1.5, 0);
    add(g, new THREE.BoxGeometry(1.4, 2.6, 1.4), darkMat, 0, -4.0, 0);
    return g;
  };
  const armL = arm(1), armR = arm(-1);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.07, 6, 90), haloMat); halo.position.set(0, 7.6, -2.2); root.add(halo);
  const halo2 = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.05, 6, 70), haloMat); halo2.position.set(0, 7.6, -2.3); root.add(halo2);
  const light = new THREE.PointLight(0xff7a2a, 9, 40, 1.6); light.position.set(0, 6, 3.2); root.add(light);

  const P = { aL: 0, aR: 0, zL: 0, zR: 0, lean: 0, kneel: 0 };
  let flash = 0, aimed = 0, counterGlow = 0, checkGlow = 0;

  function event(name, data) {
    if (name === 'hit') flash = Math.max(flash, data.big ? 1 : 0.6);
    else if (name === 'reset') { flash = 0; body.rotation.set(0, 0, 0); body.position.y = 0; root.visible = true; }
  }

  function update(dt, boss) {
    let tL = 0, tR = 0, zL = 0.12, zR = -0.12, lean = 0, kneel = 0, coreHeat = 1;
    if (boss.state === 'cast') {
      const c = boss.cast, def = c.def, u = Math.min(1, c.t / def.telegraph), after = Math.max(0, c.t - c.telegraphEnd), snap = Math.min(1, after / 0.12);
      switch (def.pose) {
        case 'point': tR = -1.5 * u; lean = 0.05; break;
        case 'swing': tL = -2.4 * u + 2.6 * snap; tR = -2.4 * u + 2.6 * snap; zL = 0.5 * u; zR = 0.5 * u; lean = -0.12 * u + 0.3 * snap; break;
        case 'stomp': tL = tR = -2.9 * u + 3.2 * snap; kneel = 0.5 * snap - 0.2 * u; lean = 0.2 * snap; break;
        case 'raise': tL = tR = -3.0 * u; zL = 0.3; zR = -0.3; lean = -0.1 * u; break;
        case 'beam': zL = 1.15 * u; zR = -1.15 * u; tL = tR = -0.5 * u; lean = 0.1; coreHeat = 1 + 3 * u; break;
        case 'slam': tL = tR = -3.0 * u + 4.3 * snap; lean = -0.2 * u + 0.5 * snap; break;
        case 'charge': zL = 1.0 * u - 0.6 * snap; zR = -1.0 * u + 0.6 * snap; tL = tR = -1.3 * u + 1.6 * snap; lean = -0.18 * u + 0.4 * snap; coreHeat = 1 + 4 * u; break;
      }
    } else if (boss.state === 'stunned') { lean = 0.42; kneel = 1.1; tL = tR = 0.25; coreHeat = 0.25; }
    else if (boss.state === 'dead') { lean = 1.2; kneel = 3.2; coreHeat = 0.02; tL = tR = 0.4; }
    root.position.copy(boss.pos); root.rotation.y = boss.yaw;

    const r = boss.state === 'cast' ? 16 : 6;
    P.aL = damp(P.aL, tL, r, dt); P.aR = damp(P.aR, tR, r, dt); P.zL = damp(P.zL, zL, 8, dt); P.zR = damp(P.zR, zR, 8, dt); P.lean = damp(P.lean, lean, r * 0.6, dt); P.kneel = damp(P.kneel, kneel, 5, dt);
    armL.rotation.set(P.aL, 0, P.zL); armR.rotation.set(P.aR, 0, P.zR);
    torso.rotation.x = P.lean; body.position.y = -P.kneel; torso.position.y = 4.2 + Math.sin(world.time.now * 1.3) * 0.06;
    halo.rotation.z += dt * 0.25; halo2.rotation.z -= dt * 0.4;

    // colours: blue while counterable, violet during a stagger check, white flash when hit, dim when stunned
    counterGlow = damp(counterGlow, boss.counterable ? 1 : 0, 14, dt); checkGlow = damp(checkGlow, boss.check ? 1 : 0, 6, dt); aimed = damp(aimed, boss.targeted ? 0.035 : 0, 16, dt); flash = Math.max(0, flash - dt * 5);
    const pulse = 0.75 + 0.25 * Math.sin(world.time.now * 18), g = counterGlow, k = checkGlow * (1 - g), w = 1 - g - k, f = flash;
    coreMat.color.setRGB((2.1 * w + 0.3 * g + 1.5 * k) * coreHeat + f * 1.5, (0.9 * w + 1.4 * g * pulse + 0.45 * k) * coreHeat + f * 1.5, (0.2 * w + 6 * g * pulse + 3.2 * k) * coreHeat + f * 1.5);
    bodyMat.emissive.setRGB(aimed + f * 0.05 + g * 0.05 * pulse + k * 0.08, aimed + f * 0.05 + g * 0.1 * pulse + k * 0.03, aimed + f * 0.055 + g * 0.4 * pulse + k * 0.2); darkMat.emissive.copy(bodyMat.emissive).multiplyScalar(0.6);
    light.color.setRGB(1 * w + 0.2 * g + 0.6 * k, 0.48 * w + 0.5 * g + 0.3 * k, 0.16 * w + 1 * g + 1 * k); light.intensity = 9 * coreHeat * (1 + g * 2);
    haloMat.opacity = boss.state === 'stunned' || boss.state === 'dead' ? 0.15 : 0.9;
  }

  return { root, height: 10, bodyRadius: 4.1, update, event };
}
