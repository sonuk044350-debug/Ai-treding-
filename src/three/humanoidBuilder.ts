import * as THREE from 'three';
import type { AgentProfile } from '../types/tradex.ts';

export type AgentExpression = 'neutral' | 'speaking' | 'bullish' | 'bearish' | 'analyzing';

export interface HumanoidRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  neckGroup: THREE.Group;
  torsoGroup: THREE.Group;
  jawGroup: THREE.Group;
  mouthGlow: THREE.Mesh;
  leftEyePivot: THREE.Group;
  rightEyePivot: THREE.Group;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  leftArmGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  chestCore: THREE.Mesh;
  haloRing?: THREE.Mesh;
  hitBox: THREE.Mesh;
  nameAnchor: THREE.Object3D;
  blinkTimer: number;
  nextBlinkAt: number;
  saccadeTimer: number;
  targetLookX: number;
  targetLookY: number;
  currentLookX: number;
  currentLookY: number;
  speechPhase: number;
}

export interface SharedHumanoidGeometries {
  chairBase: THREE.CylinderGeometry;
  chairPedestal: THREE.CylinderGeometry;
  chairSeat: THREE.BoxGeometry;
  chairBack: THREE.BoxGeometry;
  chairHeadrest: THREE.BoxGeometry;
  pelvis: THREE.BoxGeometry;
  thigh: THREE.CapsuleGeometry;
  shin: THREE.CapsuleGeometry;
  chest: THREE.CylinderGeometry;
  collar: THREE.TorusGeometry;
  shoulder: THREE.SphereGeometry;
  upperArm: THREE.CapsuleGeometry;
  foreArm: THREE.CapsuleGeometry;
  hand: THREE.BoxGeometry;
  neck: THREE.CylinderGeometry;
  cranium: THREE.SphereGeometry;
  faceMask: THREE.BoxGeometry;
  jaw: THREE.BoxGeometry;
  mouthBar: THREE.BoxGeometry;
  eyeSocket: THREE.CylinderGeometry;
  eyePupil: THREE.SphereGeometry;
  eyelid: THREE.BoxGeometry;
  brow: THREE.BoxGeometry;
  coreGem: THREE.OctahedronGeometry;
  pauldron: THREE.BoxGeometry;
  halo: THREE.TorusGeometry;
  hitBox: THREE.BoxGeometry;
}

export function createSharedGeometries(): SharedHumanoidGeometries {
  return {
    chairBase: new THREE.CylinderGeometry(0.36, 0.42, 0.06, 20),
    chairPedestal: new THREE.CylinderGeometry(0.07, 0.09, 0.42, 12),
    chairSeat: new THREE.BoxGeometry(0.62, 0.09, 0.56),
    chairBack: new THREE.BoxGeometry(0.56, 0.78, 0.09),
    chairHeadrest: new THREE.BoxGeometry(0.34, 0.22, 0.08),
    pelvis: new THREE.BoxGeometry(0.42, 0.16, 0.28),
    thigh: new THREE.CapsuleGeometry(0.085, 0.34, 6, 12),
    shin: new THREE.CapsuleGeometry(0.07, 0.36, 6, 12),
    chest: new THREE.CylinderGeometry(0.24, 0.18, 0.48, 12),
    collar: new THREE.TorusGeometry(0.19, 0.032, 8, 20),
    shoulder: new THREE.SphereGeometry(0.095, 12, 12),
    upperArm: new THREE.CapsuleGeometry(0.058, 0.24, 6, 10),
    foreArm: new THREE.CapsuleGeometry(0.048, 0.22, 6, 10),
    hand: new THREE.BoxGeometry(0.07, 0.04, 0.1),
    neck: new THREE.CylinderGeometry(0.068, 0.082, 0.16, 12),
    cranium: new THREE.SphereGeometry(0.165, 18, 16),
    faceMask: new THREE.BoxGeometry(0.23, 0.2, 0.14),
    jaw: new THREE.BoxGeometry(0.17, 0.065, 0.13),
    mouthBar: new THREE.BoxGeometry(0.105, 0.02, 0.025),
    eyeSocket: new THREE.CylinderGeometry(0.032, 0.032, 0.03, 14),
    eyePupil: new THREE.SphereGeometry(0.019, 10, 10),
    eyelid: new THREE.BoxGeometry(0.065, 0.055, 0.035),
    brow: new THREE.BoxGeometry(0.075, 0.016, 0.028),
    coreGem: new THREE.OctahedronGeometry(0.055, 0),
    pauldron: new THREE.BoxGeometry(0.15, 0.08, 0.19),
    halo: new THREE.TorusGeometry(0.32, 0.014, 8, 32),
    hitBox: new THREE.BoxGeometry(0.95, 1.95, 0.95),
  };
}

export function buildHumanoidAgent(
  profile: AgentProfile,
  geos: SharedHumanoidGeometries,
  isMaster: boolean,
): HumanoidRig {
  const root = new THREE.Group();
  const scaleFactor = isMaster ? 1.14 : 1.0;
  root.scale.setScalar(scaleFactor);

  // Materials calibrated for distinct roughness/metalness contrast (>= 0.25 delta)
  const suitMat = new THREE.MeshStandardMaterial({
    color: profile.primaryColor,
    roughness: 0.62,
    metalness: 0.22,
  });

  const chassisMat = new THREE.MeshPhysicalMaterial({
    color: isMaster ? 0xe2e8f0 : 0x94a3b8,
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.6,
    clearcoatRoughness: 0.15,
  });

  const darkJointMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.48,
    metalness: 0.65,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: profile.accentColor,
    roughness: 0.26,
    metalness: 0.78,
  });

  const emissiveMat = new THREE.MeshStandardMaterial({
    color: profile.emissiveColor,
    emissive: new THREE.Color(profile.emissiveColor),
    emissiveIntensity: 1.75,
    roughness: 0.2,
    metalness: 0.1,
  });

  const chairMat = new THREE.MeshStandardMaterial({
    color: isMaster ? 0x1e293b : 0x111827,
    roughness: 0.55,
    metalness: 0.35,
  });

  // 1. Futuristic Executive Conference Chair (bottom-center grounded at y=0)
  const chairGroup = new THREE.Group();
  const base = new THREE.Mesh(geos.chairBase, chassisMat);
  base.position.y = 0.03;
  base.castShadow = true;
  base.receiveShadow = true;
  chairGroup.add(base);

  const pedestal = new THREE.Mesh(geos.chairPedestal, darkJointMat);
  pedestal.position.y = 0.24;
  chairGroup.add(pedestal);

  const seat = new THREE.Mesh(geos.chairSeat, chairMat);
  seat.position.set(0, 0.46, 0.02);
  seat.castShadow = true;
  seat.receiveShadow = true;
  chairGroup.add(seat);

  const back = new THREE.Mesh(geos.chairBack, chairMat);
  back.position.set(0, 0.88, -0.24);
  back.rotation.x = -0.08;
  back.castShadow = true;
  chairGroup.add(back);

  const headrest = new THREE.Mesh(geos.chairHeadrest, accentMat);
  headrest.position.set(0, 1.34, -0.28);
  chairGroup.add(headrest);

  root.add(chairGroup);

  // 2. Seated Pelvis & Legs
  const pelvis = new THREE.Mesh(geos.pelvis, suitMat);
  pelvis.position.set(0, 0.56, 0.02);
  pelvis.castShadow = true;
  root.add(pelvis);

  [-0.12, 0.12].forEach((xOffset) => {
    const thigh = new THREE.Mesh(geos.thigh, suitMat);
    thigh.position.set(xOffset, 0.54, 0.24);
    thigh.rotation.x = Math.PI / 2 - 0.12;
    thigh.castShadow = true;
    root.add(thigh);

    const shin = new THREE.Mesh(geos.shin, darkJointMat);
    shin.position.set(xOffset, 0.26, 0.41);
    shin.rotation.x = 0.08;
    root.add(shin);
  });

  // 3. Articulated Upper Torso + Unique Outfit Variations
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.64, 0.0);

  const chest = new THREE.Mesh(geos.chest, suitMat);
  chest.position.y = 0.26;
  chest.castShadow = true;
  torsoGroup.add(chest);

  const collar = new THREE.Mesh(geos.collar, accentMat);
  collar.position.set(0, 0.48, 0.02);
  collar.rotation.x = Math.PI / 2 + 0.15;
  torsoGroup.add(collar);

  // Unique outfit armor accents per agent outfitStyle
  if (profile.outfitStyle === 'armored' || profile.outfitStyle === 'sovereign') {
    [-0.27, 0.27].forEach((sx) => {
      const pauldron = new THREE.Mesh(geos.pauldron, profile.outfitStyle === 'sovereign' ? accentMat : chassisMat);
      pauldron.position.set(sx, 0.46, 0);
      pauldron.rotation.z = sx < 0 ? 0.28 : -0.28;
      pauldron.castShadow = true;
      torsoGroup.add(pauldron);
    });
  } else if (profile.outfitStyle === 'executive' || profile.outfitStyle === 'tactical') {
    // Lapel / tactical chest trim
    [-0.1, 0.1].forEach((lx) => {
      const trim = new THREE.Mesh(geos.brow, accentMat);
      trim.scale.set(1.3, 4.5, 1.1);
      trim.position.set(lx, 0.32, 0.21);
      trim.rotation.z = lx < 0 ? -0.35 : 0.35;
      torsoGroup.add(trim);
    });
  } else if (profile.outfitStyle === 'prism') {
    const prismPlate = new THREE.Mesh(geos.pauldron, accentMat);
    prismPlate.scale.set(1.2, 1.4, 0.4);
    prismPlate.position.set(0, 0.31, 0.19);
    torsoGroup.add(prismPlate);
  }

  // Glowing chest core reactor
  const chestCore = new THREE.Mesh(geos.coreGem, emissiveMat);
  chestCore.position.set(0, 0.31, 0.23);
  torsoGroup.add(chestCore);

  // 4. Articulated Arms (Resting over conference desk, gesturing when speaking)
  const buildArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.29, 0.43, 0.0);

    const shoulder = new THREE.Mesh(geos.shoulder, darkJointMat);
    armGroup.add(shoulder);

    const upper = new THREE.Mesh(geos.upperArm, suitMat);
    upper.position.set(side * 0.03, -0.15, 0.08);
    upper.rotation.x = -0.55;
    upper.rotation.z = side * 0.12;
    upper.castShadow = true;
    armGroup.add(upper);

    const forearm = new THREE.Mesh(geos.foreArm, chassisMat);
    forearm.position.set(side * 0.02, -0.26, 0.29);
    forearm.rotation.x = -1.25;
    forearm.castShadow = true;
    armGroup.add(forearm);

    const hand = new THREE.Mesh(geos.hand, darkJointMat);
    hand.position.set(side * 0.01, -0.22, 0.46);
    armGroup.add(hand);

    return armGroup;
  };

  const leftArmGroup = buildArm(-1);
  const rightArmGroup = buildArm(1);
  torsoGroup.add(leftArmGroup);
  torsoGroup.add(rightArmGroup);

  // 5. Neck & Lifelike Expressive Humanoid Head
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.52, 0.01);

  const neck = new THREE.Mesh(geos.neck, darkJointMat);
  neck.position.y = 0.06;
  neckGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.21, 0.02);

  // Cranium + sculpted facial mask
  const cranium = new THREE.Mesh(
    geos.cranium,
    profile.faceStyle === 'heavy_plate' ? suitMat : chassisMat,
  );
  cranium.scale.set(0.92, 1.08, 1.0);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const faceMask = new THREE.Mesh(
    geos.faceMask,
    profile.faceStyle === 'curved_brow' ? suitMat : darkJointMat,
  );
  faceMask.position.set(0, -0.01, 0.085);
  faceMask.scale.set(0.84, 0.92, 0.72);
  headGroup.add(faceMask);

  // Faceplate crest variations
  if (profile.faceStyle === 'sovereign_crown') {
    const crown = new THREE.Mesh(geos.brow, accentMat);
    crown.scale.set(2.2, 2.2, 1.5);
    crown.position.set(0, 0.16, 0.06);
    headGroup.add(crown);
  } else if (profile.faceStyle === 'visor') {
    const visorStrip = new THREE.Mesh(geos.brow, accentMat);
    visorStrip.scale.set(2.4, 1.2, 1.2);
    visorStrip.position.set(0, 0.06, 0.145);
    headGroup.add(visorStrip);
  }

  // Animated Eyes (Socket + Saccadic Pupil + Blinking Eyelid)
  const buildEye = (side: -1 | 1) => {
    const socket = new THREE.Mesh(geos.eyeSocket, darkJointMat);
    socket.rotation.x = Math.PI / 2;
    socket.position.set(side * 0.052, 0.025, 0.138);
    headGroup.add(socket);

    const eyePivot = new THREE.Group();
    eyePivot.position.set(side * 0.052, 0.025, 0.148);
    const pupil = new THREE.Mesh(geos.eyePupil, emissiveMat);
    eyePivot.add(pupil);
    headGroup.add(eyePivot);

    const eyelid = new THREE.Mesh(geos.eyelid, chassisMat);
    eyelid.position.set(side * 0.052, 0.052, 0.146);
    eyelid.scale.set(1, 0.1, 1);
    headGroup.add(eyelid);

    return { eyePivot, eyelid };
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);

  // Expressive Eyebrows
  const leftBrow = new THREE.Mesh(geos.brow, accentMat);
  leftBrow.position.set(-0.054, 0.068, 0.152);
  headGroup.add(leftBrow);

  const rightBrow = new THREE.Mesh(geos.brow, accentMat);
  rightBrow.position.set(0.054, 0.068, 0.152);
  headGroup.add(rightBrow);

  // Articulated Jaw + Lip-Sync Voice Bar
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.055, 0.045);

  const jaw = new THREE.Mesh(geos.jaw, chassisMat);
  jaw.position.set(0, -0.045, 0.055);
  jawGroup.add(jaw);

  const mouthGlow = new THREE.Mesh(geos.mouthBar, emissiveMat.clone());
  mouthGlow.position.set(0, -0.025, 0.118);
  jawGroup.add(mouthGlow);

  headGroup.add(jawGroup);

  // Optional Sovereign Neural Halo Ring behind Master AI
  let haloRing: THREE.Mesh | undefined;
  if (isMaster) {
    haloRing = new THREE.Mesh(geos.halo, emissiveMat);
    haloRing.position.set(0, 0.06, -0.14);
    headGroup.add(haloRing);
  }

  neckGroup.add(headGroup);
  torsoGroup.add(neckGroup);
  root.add(torsoGroup);

  // 6. Floating Nameplate Projection Anchor above seat
  const nameAnchor = new THREE.Object3D();
  nameAnchor.position.set(0, isMaster ? 1.98 : 1.85, 0);
  root.add(nameAnchor);

  // 7. Invisible Raycast Hitbox (Layer 1 for fast raycasting)
  const hitBox = new THREE.Mesh(
    geos.hitBox,
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitBox.position.set(0, 0.95, 0.05);
  hitBox.layers.set(1);
  hitBox.userData.agentId = profile.id;
  root.add(hitBox);

  return {
    root,
    headGroup,
    neckGroup,
    torsoGroup,
    jawGroup,
    mouthGlow,
    leftEyePivot: leftEye.eyePivot,
    rightEyePivot: rightEye.eyePivot,
    leftEyelid: leftEye.eyelid,
    rightEyelid: rightEye.eyelid,
    leftBrow,
    rightBrow,
    leftArmGroup,
    rightArmGroup,
    chestCore,
    haloRing,
    hitBox,
    nameAnchor,
    blinkTimer: Math.random() * 3,
    nextBlinkAt: 2.4 + Math.random() * 2.8,
    saccadeTimer: Math.random() * 2,
    targetLookX: 0,
    targetLookY: 0,
    currentLookX: 0,
    currentLookY: 0,
    speechPhase: Math.random() * Math.PI * 2,
  };
}

export function animateHumanoidRig(
  rig: HumanoidRig,
  dt: number,
  elapsed: number,
  isSpeaking: boolean,
  isSelected: boolean,
  voiceAmplitude: number,
  expression: AgentExpression,
  lookAtSpeakerOffset: number,
  indexOffset: number,
): void {
  // Subtle breathing & idle posture
  const breath = Math.sin(elapsed * 1.6 + indexOffset) * 0.012;
  rig.torsoGroup.position.y = 0.64 + breath;

  // Head subtle life-like sway & orientation toward speaker or camera
  const targetHeadYaw = isSpeaking
    ? Math.sin(elapsed * 2.4 + indexOffset) * 0.08
    : lookAtSpeakerOffset * 0.35 + Math.sin(elapsed * 0.55 + indexOffset) * 0.04;
  const targetHeadPitch = isSpeaking
    ? Math.sin(elapsed * 4.2) * 0.045 - 0.04
    : isSelected
      ? -0.05
      : Math.sin(elapsed * 0.4 + indexOffset) * 0.025;

  rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, targetHeadYaw, 6, dt);
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadPitch, 6, dt);

  // Saccadic Eye Movement
  rig.saccadeTimer += dt;
  if (rig.saccadeTimer > 1.4 + (indexOffset % 3) * 0.5) {
    rig.saccadeTimer = 0;
    rig.targetLookX = isSpeaking
      ? (Math.random() - 0.5) * 0.014
      : lookAtSpeakerOffset * 0.012 + (Math.random() - 0.5) * 0.008;
    rig.targetLookY = (Math.random() - 0.5) * 0.008;
  }
  rig.currentLookX = THREE.MathUtils.damp(rig.currentLookX, rig.targetLookX, 18, dt);
  rig.currentLookY = THREE.MathUtils.damp(rig.currentLookY, rig.targetLookY, 18, dt);
  rig.leftEyePivot.position.x = -0.052 + rig.currentLookX;
  rig.leftEyePivot.position.y = 0.025 + rig.currentLookY;
  rig.rightEyePivot.position.x = 0.052 + rig.currentLookX;
  rig.rightEyePivot.position.y = 0.025 + rig.currentLookY;

  // Natural Periodic Eye Blinking
  rig.blinkTimer += dt;
  let lidScaleY = 0.08;
  if (rig.blinkTimer >= rig.nextBlinkAt) {
    const blinkProgress = rig.blinkTimer - rig.nextBlinkAt;
    if (blinkProgress < 0.14) {
      lidScaleY = Math.sin((blinkProgress / 0.14) * Math.PI) * 1.15 + 0.08;
    } else {
      rig.blinkTimer = 0;
      rig.nextBlinkAt = 2.6 + Math.random() * 3.2;
    }
  }
  rig.leftEyelid.scale.y = lidScaleY;
  rig.rightEyelid.scale.y = lidScaleY;

  // Facial Expressions (Eyebrow tilts & height)
  let targetBrowTilt = 0;
  let targetBrowY = 0.068;
  if (expression === 'bullish') {
    targetBrowTilt = -0.14;
    targetBrowY = 0.074;
  } else if (expression === 'bearish' || expression === 'analyzing') {
    targetBrowTilt = 0.22;
    targetBrowY = 0.064;
  } else if (isSpeaking) {
    targetBrowTilt = Math.sin(elapsed * 3.5) * 0.08;
    targetBrowY = 0.072;
  }
  rig.leftBrow.rotation.z = THREE.MathUtils.damp(rig.leftBrow.rotation.z, targetBrowTilt, 10, dt);
  rig.rightBrow.rotation.z = THREE.MathUtils.damp(rig.rightBrow.rotation.z, -targetBrowTilt, 10, dt);
  rig.leftBrow.position.y = THREE.MathUtils.damp(rig.leftBrow.position.y, targetBrowY, 10, dt);
  rig.rightBrow.position.y = THREE.MathUtils.damp(rig.rightBrow.position.y, targetBrowY, 10, dt);

  // Realistic Lip-Sync Jaw & Mouth Glow Animation
  let targetJawOpen = 0;
  let mouthGlowScale = 0.55;
  let mouthIntensity = 0.9;
  if (isSpeaking) {
    rig.speechPhase += dt * 16;
    const harmonic =
      0.5 +
      0.3 * Math.sin(rig.speechPhase) +
      0.2 * Math.sin(rig.speechPhase * 1.9 + 0.7);
    const amp = THREE.MathUtils.clamp(voiceAmplitude > 0.05 ? voiceAmplitude : harmonic, 0.15, 1);
    targetJawOpen = amp * 0.24;
    mouthGlowScale = 0.7 + amp * 1.5;
    mouthIntensity = 1.6 + amp * 2.2;
  }
  rig.jawGroup.rotation.x = THREE.MathUtils.damp(rig.jawGroup.rotation.x, targetJawOpen, 22, dt);
  rig.mouthGlow.scale.y = THREE.MathUtils.damp(rig.mouthGlow.scale.y, mouthGlowScale, 20, dt);
  const mouthMat = rig.mouthGlow.material as THREE.MeshStandardMaterial;
  mouthMat.emissiveIntensity = THREE.MathUtils.damp(mouthMat.emissiveIntensity, mouthIntensity, 14, dt);

  // Hand & Arm Gestures while speaking
  const targetRightArmX = isSpeaking ? -0.32 + Math.sin(elapsed * 4.6) * 0.16 : 0;
  const targetLeftArmX = isSpeaking ? -0.18 + Math.cos(elapsed * 3.8) * 0.1 : 0;
  rig.rightArmGroup.rotation.x = THREE.MathUtils.damp(rig.rightArmGroup.rotation.x, targetRightArmX, 8, dt);
  rig.leftArmGroup.rotation.x = THREE.MathUtils.damp(rig.leftArmGroup.rotation.x, targetLeftArmX, 8, dt);

  // Core reactor & Sovereign Halo rotation
  rig.chestCore.rotation.y += dt * (isSpeaking ? 2.4 : 0.7);
  if (rig.haloRing) {
    rig.haloRing.rotation.z += dt * (isSpeaking ? 1.4 : 0.35);
  }
}
