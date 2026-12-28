/**
 * A little bunch of flowers wrapped in paper, to hold in front: bought at the flower shop, or a
 * present from a best friend, and given away to make someone's day.
 */
import * as THREE from "three";

let kit: {
  stem: THREE.CylinderGeometry; head: THREE.SphereGeometry; wrap: THREE.ConeGeometry;
  green: THREE.MeshStandardMaterial; paper: THREE.MeshStandardMaterial; petals: THREE.MeshStandardMaterial[];
} | null = null;

export function makeBouquet(): THREE.Group {
  kit ??= {
    stem: new THREE.CylinderGeometry(0.009, 0.009, 0.22, 5),
    head: new THREE.SphereGeometry(0.05, 10, 8),
    wrap: new THREE.ConeGeometry(0.075, 0.2, 12, 1, true),
    green: new THREE.MeshStandardMaterial({ color: 0x3f9b3a, roughness: 0.8 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xfff1c1, roughness: 0.7, side: THREE.DoubleSide }),
    petals: [0xff6b9d, 0xffd93d, 0xffffff, 0xb57cff, 0xff8a5c].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 })),
  };
  const k = kit;
  const g = new THREE.Group();
  g.userData.shared = true; // (clean-up leaves the shared parts alone)
  const wrap = new THREE.Mesh(k.wrap, k.paper);
  wrap.rotation.x = Math.PI; // (the point down in the hand, open at the top)
  g.add(wrap);
  [[0, 0.15, 0], [0.05, 0.13, 0.02], [-0.05, 0.13, 0.01], [0.02, 0.14, -0.05], [-0.02, 0.16, 0.045]].forEach((p, i) => {
    const stem = new THREE.Mesh(k.stem, k.green);
    stem.position.set(p[0] * 0.5, 0.04, p[2] * 0.5);
    const head = new THREE.Mesh(k.head, k.petals[i % k.petals.length]);
    head.position.set(p[0], p[1], p[2]);
    head.scale.set(1, 0.72, 1);
    g.add(stem, head);
  });
  g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return g;
}
