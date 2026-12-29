import * as THREE from 'three';
import type { Placed } from './city';
import type { ModelDef } from './landmarks';

function disposeModel(scene: THREE.Object3D): void {
  const resources = new Set<{ dispose(): void }>();
  const bitmaps = new Set<ImageBitmap>();
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    resources.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      resources.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) {
        resources.add(value);
        if (value.image instanceof ImageBitmap) bitmaps.add(value.image);
      }
    }
  });
  for (const resource of resources) resource.dispose();
  for (const bitmap of bitmaps) bitmap.close();
}

export function placeAsset(parent: THREE.Group, model: Placed, asset: NonNullable<ModelDef['glb']>, shadows: boolean) {
  const anchor = new THREE.Group();
  anchor.position.set(model.x, 0, model.z);
  anchor.rotation.y = model.rot;
  anchor.visible = false;
  parent.add(anchor);

  const fallback = new THREE.Mesh(
    new THREE.BoxGeometry(model.def.w, asset.height, model.def.d),
    new THREE.MeshStandardMaterial({ color: 0xbab0a0 }),
  );
  fallback.position.y = asset.height / 2;
  anchor.add(fallback);

  const urls = [asset.url, ...(asset.lod ?? [])];
  const loaded = new Map<number, THREE.Object3D>();
  const requested = new Set<number>();
  let desired = 0, disposed = false;
  const showLevel = (): void => {
    const order = desired === 0 ? [0, 1, 2] : desired === 1 ? [1, 2, 0] : [2, 1, 0];
    const visible = order.find((level) => loaded.has(level));
    fallback.visible = visible === undefined;
    for (const [level, scene] of loaded) scene.visible = level === visible;
  };
  return {
    update(x: number, z: number, range: number): void {
      const distance = Math.hypot(x - model.x, z - model.z);
      anchor.visible = distance < range;
      if (!anchor.visible) return;
      const level = !asset.lod || distance < (shadows ? 110 : 75) ? 0 : distance < (shadows ? 260 : 190) ? 1 : 2;
      if (desired !== level) { desired = level; showLevel(); }
      if (requested.has(level)) return;
      requested.add(level);
      const url = urls[level];
      void import('three/addons/loaders/GLTFLoader.js').then(async ({ GLTFLoader }) => {
        if (disposed) return;
        const { scene } = await new GLTFLoader().loadAsync(url);
        if (disposed) { disposeModel(scene); return; }
        scene.name = url.split('/').at(-1) ?? '';
        scene.scale.x = asset.scaleX ?? 1;
        scene.traverse((object) => {
          if (object instanceof THREE.Mesh) object.castShadow = object.receiveShadow = shadows && level < 2;
        });
        loaded.set(level, scene);
        anchor.add(scene);
        showLevel();
      }).catch((error: unknown) => console.warn(`Could not load ${url}`, error));
    },
    dispose(): void {
      disposed = true;
      anchor.removeFromParent();
      disposeModel(anchor);
    },
  };
}
