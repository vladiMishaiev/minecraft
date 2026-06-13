import * as THREE from 'three';
import { woodTexture } from './textures.js';

/**
 * A swinging villa door, hinged at one side.
 *
 *   hingeX, z   world hinge position (left edge of the doorway, on the wall plane)
 *   width       doorway width (panel extends +X from the hinge)
 *   height      doorway height
 *
 * The door starts closed (filling the opening) and swings outward (toward +Z)
 * ~90° when toggled. While closed it contributes solid colliders that block the
 * doorway; while open it blocks nothing so the player can walk through.
 */
export function createDoor(scene, { hingeX, z, width, height }) {
  const pivot = new THREE.Group();
  pivot.position.set(hingeX, 0, z);

  const mat   = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.7, metalness: 0.05 });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.16), mat);
  panel.position.set(width / 2, height / 2, 0);      // grow from the hinge
  panel.castShadow = panel.receiveShadow = true;
  pivot.add(panel);

  // Gold handle near the free edge
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.18, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.85, roughness: 0.25 })
  );
  handle.position.set(width - 0.28, height / 2, 0.16);
  pivot.add(handle);

  scene.add(pivot);

  const OPEN_ANGLE = -Math.PI / 2;   // swing outward (south)
  let closed = true;
  let anim   = 0;                    // eased 0 (closed) → 1 (open)

  // Solid circle colliders filling the doorway, used only while closed
  const colliders = [];
  for (let i = 0; i < width; i++)
    colliders.push({ position: new THREE.Vector3(hingeX + 0.5 + i, 0, z), radius: 0.55 });

  return {
    panel,                                   // raycast target for the toggle
    get closed() { return closed; },
    toggle() { closed = !closed; },
    activeColliders() { return closed ? colliders : []; },
    update(dt) {
      const target = closed ? 0 : 1;
      anim += (target - anim) * Math.min(1, dt * 8);   // smooth swing
      pivot.rotation.y = anim * OPEN_ANGLE;
    },
  };
}
