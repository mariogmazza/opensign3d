// Out-of-plane transforms run after ordinary XY placement, yaw and width scale.
import * as THREE from 'three';

export function letterPlacementFlags(edit={}, {target='printer'}={}) {
  const enabled=target!=='laser';
  const tilted=enabled&&(Math.abs(edit.rotationX||0)>1e-6||Math.abs(edit.rotationY||0)>1e-6);
  const raised=enabled&&Math.abs(edit.dz||0)>1e-6;
  return {tilted,raised,nonplanar:tilted||raised};
}

/** Apply X pitch, then Y roll, around the XY center of the manufactured
 * letter at its nominal rear surface (Z=0). Finally offset along world Z.
 * Planar contours are intentionally unchanged for independent 2D layout.
 * Call only once on a freshly built design and before merging part geometry. */
export function applyLetterPlacement(design, edit={}, options={}) {
  const flags=letterPlacementFlags(edit,options);
  design.placement=flags;
  if(!flags.nonplanar||design.bounds.isEmpty()) return design;
  const pivot=design.bounds.getCenter(new THREE.Vector3());
  const rx=new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(edit.rotationX||0));
  const ry=new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(edit.rotationY||0));
  const matrix=new THREE.Matrix4().makeTranslation(pivot.x,pivot.y,edit.dz||0)
    .multiply(ry).multiply(rx).multiply(new THREE.Matrix4().makeTranslation(-pivot.x,-pivot.y,0));
  const meshes=new Set(Object.values(design.geometries).filter(Boolean));
  for(const geo of new Set([...meshes,design.glow].filter(Boolean))) {
    geo.applyMatrix4(matrix);
    geo.computeBoundingBox();
    if(geo.boundingSphere) geo.computeBoundingSphere();
  }
  design.bounds.makeEmpty();
  for(const geo of meshes) design.bounds.union(geo.boundingBox);
  return design;
}
