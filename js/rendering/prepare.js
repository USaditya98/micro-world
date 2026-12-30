// Gets the shaders of a scene ready before it is first drawn. The browser works on many of
// them at once, as long as nobody asks for one that is not finished.

// Things that share a material mostly share its shader too, so one of each kind is enough.
function oneOfEach(roots) {
  const seen = new Set(), few = [];
  for (const root of roots) root.traverse((object) => {
    if (!object.material || !(object.isMesh || object.isPoints || object.isLine || object.isSprite)) return;
    const { geometry } = object, painted = geometry?.attributes.color?.itemSize ?? 0;
    for (const material of [object.material].flat()) {
      const kind = `${material.uuid},${object.isInstancedMesh ? 1 : 0},${object.instanceColor ? 1 : 0},${object.receiveShadow ? 1 : 0},${object.isSkinnedMesh ? 1 : 0},${painted}`;
      if (seen.has(kind)) continue;
      seen.add(kind);
      few.push(object);
    }
  });
  return { traverse: (visit) => few.forEach(visit), traverseVisible() {} };
}

// mirror: { target, things, without } of a reflection, for which the same materials need other
// shaders: lamps that are left out of it change them too.
// things: only these, when the rest is ready already.
export async function prepareShaders(renderer, scene, camera, mirror = null, things = [scene]) {
  renderer.compile(oneOfEach(things), camera, scene);
  if (mirror) {
    const before = renderer.getRenderTarget();
    const hidden = mirror.without.filter((thing) => thing.visible);
    for (const thing of hidden) thing.visible = false;
    renderer.setRenderTarget(mirror.target);
    renderer.compile(oneOfEach(mirror.things), camera, scene);
    renderer.setRenderTarget(before);
    for (const thing of hidden) thing.visible = true;
  }
  while (renderer.info.programs.some((program) => !program.isReady())) await new Promise((done) => { setTimeout(done, 12); });
}
