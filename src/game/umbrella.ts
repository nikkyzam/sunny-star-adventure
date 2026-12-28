/**
 * umbrella.ts — an umbrella for a villager to hold up in a rain shower (weather.ts, player.ts).
 * Its origin is where the hand holds it; the canopy stands up over the head from there.
 */
import * as THREE from "three";

/** An umbrella to hold up in the rain: eight panels, coloured and white by turns. */
export function makeUmbrella(color: number): THREE.Group {
  const g = new THREE.Group();
  const stick = new THREE.MeshStandardMaterial({ color: 0x3b2f2a, roughness: 0.5 });
  // the stick runs from a little below the hand (the hook) up to the top
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.8, 6), stick);
  shaft.position.y = 0.25;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.017, 6, 10, Math.PI), stick);
  hook.rotation.z = Math.PI;
  hook.position.set(0.055, -0.15, 0);
  const cone = new THREE.ConeGeometry(0.64, 0.28, 8, 1, true).toNonIndexed();
  const n = cone.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  const a = new THREE.Color(color), w = new THREE.Color(0xffffff);
  for (let i = 0; i < n; i++) {
    const c = Math.floor(i / 6) % 2 === 0 ? a : w; // (two triangles, six corners, to a panel)
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  cone.setAttribute("color", new THREE.BufferAttribute(col, 3));
  cone.computeVertexNormals();
  const canopy = new THREE.Mesh(cone, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, flatShading: true }));
  canopy.position.y = 0.6;
  canopy.castShadow = true;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), stick);
  tip.position.y = 0.6 + 0.16;
  g.add(shaft, hook, canopy, tip);
  g.userData.canopy = canopy;
  return g;
}
