// three-vrm's spring bone classes, as the outfit's preview takes them (./preview.js `spring`): the same ones that play
// an item's own springs wherever it is worn. Kept apart so the preview's plain parts load in Node without the engine.
export {
  VRMSpringBoneManager as Manager, VRMSpringBoneJoint as Joint, VRMSpringBoneCollider as Collider, VRMSpringBoneColliderShapeCapsule as Capsule,
} from '@vrmxg/three-vrm';
