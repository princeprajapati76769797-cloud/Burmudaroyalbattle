import * as THREE from 'three';
import { ColliderBox, LootType, WeaponId } from './types';

export interface WalkableSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y0: number;
  y1: number;
  rampAxis?: 'x' | 'z';
}

function createStuccoTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e7dfd0';
  ctx.fillRect(0, 0, 256, 256);

  let s = 1337;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 1800; i++) {
    const shade = 205 + Math.floor(rnd() * 44);
    ctx.fillStyle = `rgba(${shade},${shade - 6},${shade - 15},0.34)`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 4, 2 + rnd() * 4);
  }
  ctx.strokeStyle = 'rgba(130,115,95,0.16)';
  ctx.lineWidth = 1;
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9a6b43';
  ctx.fillRect(0, 0, 256, 256);

  let s = 7719;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 240; i++) {
    const y = rnd() * 256;
    const h = 1 + rnd() * 3;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(62,38,18,0.28)' : 'rgba(195,148,104,0.22)';
    ctx.fillRect(0, y, 256, h);
  }
  ctx.strokeStyle = 'rgba(42,24,10,0.45)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClockDialTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 256);

  // Illuminated cream clock face
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 118);
  grad.addColorStop(0, '#fffbeb');
  grad.addColorStop(0.85, '#fef3c7');
  grad.addColorStop(1, '#d97706');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 110, 0, Math.PI * 2);
  ctx.stroke();

  // Hour ticks
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(ang);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-3.5, -100, 7, 18);
    ctx.restore();
  }

  // Clock hands (10:10 iconic pose)
  ctx.strokeStyle = '#0f172a';
  ctx.lineCap = 'round';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(78, 86);
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(188, 76);
  ctx.stroke();

  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.arc(128, 128, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const STUCCO_TEX = createStuccoTex();
const WOOD_TEX = createWoodTex();
const CLOCK_DIAL_TEX = createClockDialTex();

const MAT = {
  woodDark: new THREE.MeshStandardMaterial({ map: WOOD_TEX, color: 0x7c4f2b, roughness: 0.84, metalness: 0.05 }),
  woodLight: new THREE.MeshStandardMaterial({ map: WOOD_TEX, color: 0xba8759, roughness: 0.78, metalness: 0.04 }),
  woodTrim: new THREE.MeshStandardMaterial({ color: 0x452814, roughness: 0.88, metalness: 0.06 }),
  stoneWall: new THREE.MeshStandardMaterial({ map: STUCCO_TEX, color: 0xefe9dd, roughness: 0.88, metalness: 0.03 }),
  stoneWarm: new THREE.MeshStandardMaterial({ map: STUCCO_TEX, color: 0xd9cbb8, roughness: 0.9, metalness: 0.03 }),
  concrete: new THREE.MeshStandardMaterial({ map: STUCCO_TEX, color: 0x94a3b8, roughness: 0.86, metalness: 0.1 }),
  roofTerra: new THREE.MeshStandardMaterial({ color: 0xb93815, roughness: 0.65, metalness: 0.14 }),
  roofTeal: new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.58, metalness: 0.2 }),
  roofGold: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.55 }),
  steelDark: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.68 }),
  windowGlass: new THREE.MeshStandardMaterial({ color: 0x0f2942, roughness: 0.12, metalness: 0.85, envMapIntensity: 1.4 }),
  clockDial: new THREE.MeshStandardMaterial({ map: CLOCK_DIAL_TEX, emissive: 0xfef3c7, emissiveMap: CLOCK_DIAL_TEX, emissiveIntensity: 0.35, roughness: 0.4 }),
  rockBase: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, metalness: 0.05 }),
  rockMoss: new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.85, metalness: 0.03 }),
  palmTrunk: new THREE.MeshStandardMaterial({ map: WOOD_TEX, color: 0x855836, roughness: 0.9, metalness: 0.02 }),
  palmLeaf: new THREE.MeshStandardMaterial({ color: 0x2f8539, roughness: 0.68, metalness: 0.04, side: THREE.DoubleSide }),
  coconut: new THREE.MeshStandardMaterial({ color: 0x452715, roughness: 0.7, metalness: 0.05 }),
  metalGun: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.28, metalness: 0.88 }),
  metalTrim: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.92 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xe6b07e, roughness: 0.64, metalness: 0.02 }),
  hairDark: new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.76, metalness: 0.08 }),
  pants: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8, metalness: 0.08 }),
  boots: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.22 }),
  glove: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.62, metalness: 0.14 }),
  visor: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.14, metalness: 0.85 }),
  goldAccent: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.26, metalness: 0.78 }),
  crimsonAccent: new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 0.25, roughness: 0.35, metalness: 0.4 }),
  muzzleFlash: new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  cloud: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.0 }),
  glooIce: new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.32,
    roughness: 0.16,
    metalness: 0.12,
    clearcoat: 0.95,
    transparent: true,
    opacity: 0.88,
  }),
  glooFrame: new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.4,
    roughness: 0.25,
    metalness: 0.5,
  }),
};

export function freezeStaticGroup(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    obj.matrixAutoUpdate = false;
  });
}

// Shared reusable geometries to eliminate redundant allocations across 100+ world props
const SHARED_ROCK_GEO = new THREE.IcosahedronGeometry(1, 1);
const SHARED_MOSS_GEO = new THREE.SphereGeometry(1, 8, 6);
const SHARED_FROND_GEO = new THREE.ConeGeometry(0.65, 3.2, 5);
const SHARED_NUT_GEO = new THREE.SphereGeometry(0.2, 8, 6);
const SHARED_LOOT_RING_GEO = new THREE.RingGeometry(0.55, 0.78, 16);
const SHARED_LOOT_BOX_GEO = new THREE.BoxGeometry(0.75, 0.48, 0.56);
const SHARED_LOOT_STRIP_GEO = new THREE.BoxGeometry(0.8, 0.12, 0.6);
const SHARED_GLOO_PANEL_GEO = new THREE.BoxGeometry(0.95, 2.25, 0.38);
const SHARED_GLOO_CAP_GEO = new THREE.BoxGeometry(1.0, 0.22, 0.44);

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponMeshes: Record<WeaponId, THREE.Group>;
  armorVest: THREE.Mesh;
  helmetMesh: THREE.Mesh;
  alokGear: THREE.Group;
  chronoGear: THREE.Group;
  skylerGear: THREE.Group;
  kellyGear: THREE.Group;
  shirtMat: THREE.MeshStandardMaterial;
  helmetMat: THREE.MeshStandardMaterial;
  muzzlePoint: THREE.Object3D;
  muzzleFlashMesh: THREE.Mesh;
}

function createWeaponMesh(id: WeaponId): THREE.Group {
  const g = new THREE.Group();

  if (id === 'ar') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.115, 0.58), MAT.metalGun);
    const handguard = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.26, 10), MAT.steelDark);
    handguard.rotation.x = Math.PI / 2;
    handguard.position.set(0, 0.015, 0.28);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 10), MAT.metalTrim);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.48);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.21, 0.085), MAT.woodTrim);
    mag.position.set(0, -0.13, 0.09);
    mag.rotation.x = 0.24;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.24), MAT.metalGun);
    stock.position.set(0, -0.01, -0.36);
    g.add(body, handguard, barrel, mag, stock);

    const attScope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.24, 12), MAT.metalTrim);
    attScope.rotation.x = Math.PI / 2;
    attScope.position.set(0, 0.1, 0.04);
    attScope.name = 'att_scope';
    attScope.visible = false;

    const attSupp = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.26, 12), MAT.metalGun);
    attSupp.rotation.x = Math.PI / 2;
    attSupp.position.set(0, 0.02, 0.74);
    attSupp.name = 'att_suppressor';
    attSupp.visible = false;

    const attMag = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.3, 0.11), MAT.metalTrim);
    attMag.position.set(0, -0.19, 0.1);
    attMag.rotation.x = 0.28;
    attMag.name = 'att_ext_mag';
    attMag.visible = false;

    g.add(attScope, attSupp, attMag);
  } else if (id === 'smg') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.1, 0.44), MAT.metalGun);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 10), MAT.metalTrim);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.33);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.28, 0.06), MAT.roofTerra);
    mag.position.set(0, -0.16, 0.1);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.2), MAT.steelDark);
    stock.position.set(0, 0.01, -0.29);
    g.add(body, barrel, mag, stock);

    const attScope = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.14), MAT.visor);
    attScope.position.set(0, 0.085, 0.02);
    attScope.name = 'att_scope';
    attScope.visible = false;

    const attSupp = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 12), MAT.metalGun);
    attSupp.rotation.x = Math.PI / 2;
    attSupp.position.set(0, 0.02, 0.56);
    attSupp.name = 'att_suppressor';
    attSupp.visible = false;

    const attMag = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.38, 0.078), MAT.metalTrim);
    attMag.position.set(0, -0.21, 0.1);
    attMag.name = 'att_ext_mag';
    attMag.visible = false;

    g.add(attScope, attSupp, attMag);
  } else if (id === 'shotgun') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.46), MAT.metalGun);
    const barrel1 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.54, 10), MAT.metalTrim);
    barrel1.rotation.x = Math.PI / 2;
    barrel1.position.set(-0.02, 0.032, 0.42);
    const barrel2 = barrel1.clone();
    barrel2.position.x = 0.02;
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, 0.24), MAT.roofTerra);
    pump.position.set(0, -0.04, 0.32);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.24), MAT.woodDark);
    stock.position.set(0, -0.04, -0.3);
    g.add(body, barrel1, barrel2, pump, stock);

    const attScope = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.15), MAT.metalTrim);
    attScope.position.set(0, 0.09, 0.02);
    attScope.name = 'att_scope';
    attScope.visible = false;

    const attSupp = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 12), MAT.metalGun);
    attSupp.rotation.x = Math.PI / 2;
    attSupp.position.set(0, 0.03, 0.76);
    attSupp.name = 'att_suppressor';
    attSupp.visible = false;

    const attMag = new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12);
    const magMesh = new THREE.Mesh(attMag, MAT.metalTrim);
    magMesh.rotation.z = Math.PI / 2;
    magMesh.position.set(0, -0.11, 0.08);
    magMesh.name = 'att_ext_mag';
    magMesh.visible = false;

    g.add(attScope, attSupp, magMesh);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.68), MAT.roofTeal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.76, 12), MAT.metalGun);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.64);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.34, 12), MAT.metalTrim);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.11, 0.06);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.115, 0.28), MAT.metalGun);
    stock.position.set(0, -0.02, -0.4);
    g.add(body, barrel, scope, stock);

    const attScope = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.18, 12), MAT.visor);
    attScope.rotation.x = Math.PI / 2;
    attScope.position.set(0, 0.12, 0.22);
    attScope.name = 'att_scope';
    attScope.visible = false;

    const attSupp = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.3, 12), MAT.metalGun);
    attSupp.rotation.x = Math.PI / 2;
    attSupp.position.set(0, 0.02, 1.06);
    attSupp.name = 'att_suppressor';
    attSupp.visible = false;

    const attMag = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.22, 0.12), MAT.metalTrim);
    attMag.position.set(0, -0.15, 0.1);
    attMag.name = 'att_ext_mag';
    attMag.visible = false;

    g.add(attScope, attSupp, attMag);
  }
  return g;
}

export function createCharacterModel(shirtColor: number, helmetColor: number): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.62, metalness: 0.12 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.36, metalness: 0.45 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.52, metalness: 0.38 });

  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.78;
  bodyPivot.add(torsoGroup);

  // Realistic athletic sculpted upper torso + waist + belt
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.32, 6, 12), shirtMat);
  torso.scale.set(1.16, 1.0, 0.72);
  torso.position.y = 0.32;
  torso.castShadow = true;
  torsoGroup.add(torso);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 12), MAT.skin);
  collar.position.y = 0.62;
  torsoGroup.add(collar);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.08, 12), MAT.boots);
  belt.scale.set(1.1, 1, 0.75);
  belt.position.y = 0.08;
  torsoGroup.add(belt);

  const armorVest = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.4, 0.32), vestMat);
  armorVest.position.y = 0.35;
  armorVest.castShadow = true;
  torsoGroup.add(armorVest);

  // Tactical Lv.2 Backpack with side straps
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.15), MAT.woodTrim);
  pack.position.set(0, 0.34, -0.2);
  pack.castShadow = true;
  const packRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 10), MAT.steelDark);
  packRoll.rotation.z = Math.PI / 2;
  packRoll.position.set(0, 0.54, -0.2);
  torsoGroup.add(pack, packRoll);

  // Unique Hero Gear Groups
  const alokGear = new THREE.Group();
  const alokTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.3), MAT.goldAccent);
  alokTrimL.position.set(-0.21, 0.56, 0);
  const alokTrimR = alokTrimL.clone();
  alokTrimR.position.x = 0.21;
  alokGear.add(alokTrimL, alokTrimR);
  torsoGroup.add(alokGear);

  const chronoGear = new THREE.Group();
  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 14), MAT.visor);
  chestCore.rotation.x = Math.PI / 2;
  chestCore.position.set(0, 0.4, 0.16);
  const padL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), MAT.visor);
  padL.position.set(-0.27, 0.55, 0);
  const padR = padL.clone();
  padR.position.x = 0.27;
  chronoGear.add(chestCore, padL, padR);
  chronoGear.visible = false;
  torsoGroup.add(chronoGear);

  const skylerGear = new THREE.Group();
  const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 0.05), MAT.crimsonAccent);
  lapelL.position.set(-0.1, 0.35, 0.155);
  lapelL.rotation.z = -0.14;
  const lapelR = lapelL.clone();
  lapelR.position.x = 0.1;
  lapelR.rotation.z = 0.14;
  skylerGear.add(lapelL, lapelR);
  skylerGear.visible = false;
  torsoGroup.add(skylerGear);

  const kellyGear = new THREE.Group();
  const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.22), MAT.goldAccent);
  stripeL.position.set(-0.22, 0.36, 0);
  const stripeR = stripeL.clone();
  stripeR.position.x = 0.22;
  const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.09, 10), MAT.goldAccent);
  scarf.position.y = 0.59;
  kellyGear.add(stripeL, stripeR, scarf);
  kellyGear.visible = false;
  torsoGroup.add(kellyGear);

  // Articulated Sculpted Human Head
  const head = new THREE.Group();
  head.position.y = 0.79;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), MAT.skin);
  skull.scale.set(0.92, 1.08, 0.96);
  skull.castShadow = true;

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), MAT.hairDark);
  hair.position.y = 0.025;
  hair.rotation.x = -0.18;

  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.052, 0.06), MAT.boots);
  shades.position.set(0, 0.025, 0.14);

  const helmetMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat
  );
  helmetMesh.position.y = 0.04;
  helmetMesh.castShadow = true;

  // Alok DJ Headphones on Head
  const djBand = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 16, Math.PI), MAT.goldAccent);
  djBand.position.y = 0.05;
  const djEarL = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.045, 12), MAT.goldAccent);
  djEarL.rotation.z = Math.PI / 2;
  djEarL.position.set(-0.18, 0.02, 0);
  const djEarR = djEarL.clone();
  djEarR.position.x = 0.18;
  const headAlok = new THREE.Group();
  headAlok.add(djBand, djEarL, djEarR);
  alokGear.add(headAlok);

  // Chrono Cyber Visor
  const cyberVisor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.08), MAT.visor);
  cyberVisor.position.set(0, 0.03, 0.15);
  chronoGear.add(cyberVisor);

  head.add(skull, hair, shades, helmetMesh);
  torsoGroup.add(head);

  // Articulated Human Arms + Gloved Hands
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.31, 0.54, 0.02);
  const lSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.34, 4, 8), shirtMat);
  lSleeve.position.y = -0.19;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), MAT.glove);
  lHand.position.y = -0.41;
  leftArm.add(lSleeve, lHand);
  torsoGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.31, 0.54, 0.02);
  const rSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.34, 4, 8), shirtMat);
  rSleeve.position.y = -0.19;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), MAT.glove);
  rHand.position.y = -0.41;
  rightArm.add(rSleeve, rHand);

  const weaponHolder = new THREE.Group();
  weaponHolder.position.set(-0.08, -0.36, 0.24);
  weaponHolder.rotation.x = Math.PI * 0.48;
  rightArm.add(weaponHolder);

  const weaponMeshes: Record<WeaponId, THREE.Group> = {
    ar: createWeaponMesh('ar'),
    smg: createWeaponMesh('smg'),
    shotgun: createWeaponMesh('shotgun'),
    sniper: createWeaponMesh('sniper'),
  };
  weaponHolder.add(weaponMeshes.ar, weaponMeshes.smg, weaponMeshes.shotgun, weaponMeshes.sniper);
  weaponMeshes.smg.visible = false;
  weaponMeshes.shotgun.visible = false;
  weaponMeshes.sniper.visible = false;

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.03, 0.85);
  weaponHolder.add(muzzlePoint);

  const muzzleFlashMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), MAT.muzzleFlash);
  muzzleFlashMesh.scale.set(0.85, 0.85, 1.85);
  muzzleFlashMesh.visible = false;
  muzzlePoint.add(muzzleFlashMesh);

  rightArm.rotation.x = -Math.PI * 0.48;
  leftArm.rotation.x = -Math.PI * 0.35;
  leftArm.rotation.z = 0.22;
  torsoGroup.add(rightArm);

  // Articulated Legs + Knee Pads + Combat Boots
  const buildLeg = (sideX: number) => {
    const leg = new THREE.Group();
    leg.position.set(sideX, 0.76, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.42, 4, 8), MAT.pants);
    thigh.position.y = -0.29;
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.18), MAT.steelDark);
    knee.position.set(0, -0.34, 0.02);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.26), MAT.boots);
    boot.position.set(0, -0.68, 0.03);
    leg.add(thigh, knee, boot);
    bodyPivot.add(leg);
    return leg;
  };

  const leftLeg = buildLeg(-0.13);
  const rightLeg = buildLeg(0.13);

  return {
    root,
    bodyPivot,
    torsoGroup,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponMeshes,
    armorVest,
    helmetMesh,
    alokGear,
    chronoGear,
    skylerGear,
    kellyGear,
    shirtMat,
    helmetMat,
    muzzlePoint,
    muzzleFlashMesh,
  };
}

export function createParachuteModel(): THREE.Group {
  const g = new THREE.Group();
  const canopyMat1 = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.56, metalness: 0.06, side: THREE.DoubleSide });
  const canopyMat2 = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.56, metalness: 0.06, side: THREE.DoubleSide });

  for (let i = -3; i <= 3; i++) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 2.5), i % 2 === 0 ? canopyMat1 : canopyMat2);
    const angle = i * 0.2;
    panel.position.set(Math.sin(angle) * 2.35, 3.65 + Math.cos(angle) * 0.5, 0);
    panel.rotation.z = -angle;
    panel.castShadow = true;
    g.add(panel);
  }

  const cordMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  const cordOffsets = [
    [-1.6, -0.85],
    [1.6, -0.85],
    [-1.6, 0.85],
    [1.6, 0.85],
  ];
  for (const [cx, cz] of cordOffsets) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.55, 6), cordMat);
    cord.position.set(cx * 0.65, 2.45, cz * 0.65);
    cord.rotation.z = cx * 0.24;
    cord.rotation.x = -cz * 0.24;
    g.add(cord);
  }
  return g;
}

export function createAirplaneModel(): { group: THREE.Group; props: THREE.Group[] } {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.36, metalness: 0.62 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.35 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.7, 13.5, 16), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.55, 3.4, 16), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 8.4;
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.8, 1.8), MAT.visor);
  cockpit.position.set(0, 0.9, 6.4);
  group.add(nose, cockpit);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.42, 11.2), stripeMat);
  stripe.position.y = 0.1;
  group.add(stripe);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.28, 3.2), hullMat);
  wing.position.set(0, 1.25, 1.0);
  const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 2.6), stripeMat);
  wingTipL.position.set(-9.4, 1.25, 0.8);
  const wingTipR = wingTipL.clone();
  wingTipR.position.x = 9.4;
  group.add(wing, wingTipL, wingTipR);

  const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 2.4), stripeMat);
  vTail.position.set(0, 2.7, -5.8);
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.24, 1.6), hullMat);
  hTail.position.set(0, 4.3, -6.0);
  group.add(vTail, hTail);

  const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 3.0), MAT.steelDark);
  ramp.position.set(0, -1.25, -7.2);
  ramp.rotation.x = 0.38;
  group.add(ramp);

  const props: THREE.Group[] = [];
  for (const px of [-4.2, 4.2]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 2.2, 10), MAT.steelDark);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(px, 0.9, 2.2);
    group.add(nacelle);

    const prop = new THREE.Group();
    prop.position.set(px, 0.9, 3.35);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.22, 0.08), MAT.metalTrim);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.3, 0.08), MAT.metalTrim);
    prop.add(blade1, blade2);
    group.add(prop);
    props.push(prop);
  }
  return { group, props };
}

function transformBoxCollider(
  wx: number, wy: number, wz: number, yaw: number,
  lx: number, ly: number, lz: number,
  sx: number, sy: number, sz: number
): ColliderBox {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const cx = wx + lx * cos + lz * sin;
  const cz = wz - lx * sin + lz * cos;
  const halfX = (Math.abs(sx * cos) + Math.abs(sz * sin)) * 0.5;
  const halfZ = (Math.abs(sx * sin) + Math.abs(sz * cos)) * 0.5;
  return {
    minX: cx - halfX,
    maxX: cx + halfX,
    minY: wy + ly - sy * 0.5,
    maxY: wy + ly + sy * 0.5,
    minZ: cz - halfZ,
    maxZ: cz + halfZ,
    cx,
    cz,
    halfSpan: Math.hypot(halfX, halfZ),
    blocksBullets: true,
    blocksMovement: true,
  };
}

function transformWalkable(
  wx: number, wy: number, wz: number, yaw: number,
  lx: number, lz: number, sx: number, sz: number,
  lowY: number, highY: number, localRiseDirZ = 0
): WalkableSurface {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const cx = wx + lx * cos + lz * sin;
  const cz = wz - lx * sin + lz * cos;
  const halfX = (Math.abs(sx * cos) + Math.abs(sz * sin)) * 0.5;
  const halfZ = (Math.abs(sx * sin) + Math.abs(sz * cos)) * 0.5;

  if (localRiseDirZ === 0 || lowY === highY) {
    return {
      minX: cx - halfX,
      maxX: cx + halfX,
      minZ: cz - halfZ,
      maxZ: cz + halfZ,
      y0: wy + lowY,
      y1: wy + lowY,
    };
  }

  const dirX = localRiseDirZ * sin;
  const dirZ = localRiseDirZ * cos;
  if (Math.abs(dirX) >= Math.abs(dirZ)) {
    return {
      minX: cx - halfX,
      maxX: cx + halfX,
      minZ: cz - halfZ,
      maxZ: cz + halfZ,
      y0: wy + (dirX > 0 ? lowY : highY),
      y1: wy + (dirX > 0 ? highY : lowY),
      rampAxis: 'x',
    };
  }
  return {
    minX: cx - halfX,
    maxX: cx + halfX,
    minZ: cz - halfZ,
    maxZ: cz + halfZ,
    y0: wy + (dirZ > 0 ? lowY : highY),
    y1: wy + (dirZ > 0 ? highY : lowY),
    rampAxis: 'z',
  };
}

function addFramedWindow(group: THREE.Group, lx: number, ly: number, lz: number, rotY = 0, w = 1.6, h = 1.2): void {
  const wg = new THREE.Group();
  wg.position.set(lx, ly, lz);
  wg.rotation.y = rotY;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.14), MAT.woodDark);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), MAT.windowGlass);
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.2), MAT.woodTrim);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.2), MAT.woodTrim);
  wg.add(frame, glass, mullionV, mullionH);
  group.add(wg);
}

export function createClockTowerModel(
  wx: number, wy: number, wz: number, yaw: number
): { group: THREE.Group; colliders: ColliderBox[]; walkables: WalkableSurface[] } {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  group.rotation.y = yaw;

  const w = 11.4;
  const d = 9.4;
  const h1 = 3.6;
  const colliders: ColliderBox[] = [];
  const walkables: WalkableSurface[] = [];

  const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.42, d + 1.8), MAT.concrete);
  slab.position.y = 0.21;
  slab.receiveShadow = true;
  slab.castShadow = true;
  group.add(slab);

  const addWall = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, mat = MAT.stoneWall) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(lx, ly, lz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    colliders.push(transformBoxCollider(wx, wy, wz, yaw, lx, ly, lz, sx, sy, sz));
  };

  // Ground manor hall (front archway + left/right wings)
  addWall(0, 0.42 + h1 / 2, -d / 2, w, h1, 0.48);
  addWall(-w / 2, 0.42 + h1 / 2, 0, 0.48, h1, d);
  addWall(w / 2, 0.42 + h1 / 2, 0, 0.48, h1, d);
  const segW = (w - 3.2) / 2;
  addWall(-(w / 2 - segW / 2), 0.42 + h1 / 2, d / 2, segW, h1, 0.48);
  addWall(w / 2 - segW / 2, 0.42 + h1 / 2, d / 2, segW, h1, 0.48);

  // Manor framed windows
  addFramedWindow(group, -3.2, 2.3, d / 2 + 0.24, 0, 1.5, 1.3);
  addFramedWindow(group, 3.2, 2.3, d / 2 + 0.24, 0, 1.5, 1.3);
  addFramedWindow(group, -w / 2 - 0.24, 2.3, 0, Math.PI / 2, 1.8, 1.3);
  addFramedWindow(group, w / 2 + 0.24, 2.3, 0, Math.PI / 2, 1.8, 1.3);

  // Walkable 2nd-floor balcony deck (pad.height + 4.02 — matches Lobby hero stance!)
  const deckY = 0.42 + h1;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(w + 2.6, 0.36, d + 1.4), MAT.concrete);
  deck.position.set(0.7, deckY - 0.18, 0.2);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);
  walkables.push(transformWalkable(wx, wy, wz, yaw, 0.7, 0.2, w + 2.6, d + 1.4, deckY, deckY));

  // Parapet railing around 2nd-floor terrace
  addWall(0.7, deckY + 0.5, d / 2 + 0.75, w + 2.4, 1.0, 0.28, MAT.stoneWarm);
  addWall(-w / 2 - 0.45, deckY + 0.5, 0.2, 0.28, 1.0, d + 1.0, MAT.stoneWarm);

  // Iconic Clock Spire rising from rear-left corner (-2.2, -1.6) so hero in front (+1.1, +1.1) is framed majestically
  const spireX = -2.2;
  const spireZ = -1.7;
  const spireH = 9.2;
  const spire = new THREE.Mesh(new THREE.BoxGeometry(3.8, spireH, 3.8), MAT.stoneWarm);
  spire.position.set(spireX, deckY + spireH / 2, spireZ);
  spire.castShadow = true;
  spire.receiveShadow = true;
  group.add(spire);
  colliders.push(transformBoxCollider(wx, wy, wz, yaw, spireX, deckY + spireH / 2, spireZ, 3.8, spireH, 3.8));

  // 4 Illuminated Clock Faces
  const clockY = deckY + spireH - 1.8;
  const dialGeo = new THREE.CircleGeometry(1.25, 24);
  const dialOffsets: Array<[number, number, number]> = [
    [0, 1.94, 0],
    [0, -1.94, Math.PI],
    [1.94, 0, Math.PI / 2],
    [-1.94, 0, -Math.PI / 2],
  ];
  for (const [ox, oz, ry] of dialOffsets) {
    const face = new THREE.Mesh(dialGeo, MAT.clockDial);
    face.position.set(spireX + ox, clockY, spireZ + oz);
    face.rotation.y = ry;
    group.add(face);
  }

  // Spire Pyramidal Roof + Golden Lightning Finial
  const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 3.4, 4), MAT.roofTerra);
  spireRoof.rotation.y = Math.PI / 4;
  spireRoof.position.set(spireX, deckY + spireH + 1.7, spireZ);
  spireRoof.castShadow = true;
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 1.8, 8), MAT.roofGold);
  finial.position.set(spireX, deckY + spireH + 4.0, spireZ);
  group.add(spireRoof, finial);

  // Exterior Stair Ramp up to the 2nd floor terrace on right side
  const stairLen = 5.6;
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.3, Math.hypot(stairLen, deckY)), MAT.woodDark);
  rampMesh.position.set(w / 2 + 1.2, deckY / 2, 0.4);
  rampMesh.rotation.x = Math.atan2(deckY, stairLen);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  group.add(rampMesh);
  walkables.push(transformWalkable(wx, wy, wz, yaw, w / 2 + 1.2, 0.4, 1.85, stairLen, 0, deckY, -1));

  return { group, colliders, walkables };
}

export function createMultiStoryBuildingModel(
  wx: number, wy: number, wz: number, yaw: number
): { group: THREE.Group; colliders: ColliderBox[]; walkables: WalkableSurface[] } {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  group.rotation.y = yaw;

  const w = 9.4;
  const d = 8.4;
  const h1 = 3.4;
  const h2 = 3.1;
  const wallT = 0.44;
  const colliders: ColliderBox[] = [];
  const walkables: WalkableSurface[] = [];

  const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.4, d + 1.6), MAT.concrete);
  slab.position.y = 0.2;
  slab.receiveShadow = true;
  slab.castShadow = true;
  group.add(slab);

  const addWall = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, mat = MAT.stoneWall) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(lx, ly, lz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    colliders.push(transformBoxCollider(wx, wy, wz, yaw, lx, ly, lz, sx, sy, sz));
  };

  addWall(0, 0.4 + h1 / 2, -d / 2, w, h1, wallT);
  addWall(-w / 2, 0.4 + h1 / 2, 0, wallT, h1, d);
  addWall(w / 2, 0.4 + h1 / 2, 0, wallT, h1, d);
  const segW = (w - 2.6) / 2;
  addWall(-(w / 2 - segW / 2), 0.4 + h1 / 2, d / 2, segW, h1, wallT);
  addWall(w / 2 - segW / 2, 0.4 + h1 / 2, d / 2, segW, h1, wallT);

  addFramedWindow(group, -2.8, 2.2, d / 2 + 0.22, 0);
  addFramedWindow(group, 2.8, 2.2, d / 2 + 0.22, 0);
  addFramedWindow(group, -w / 2 - 0.22, 2.2, 0, Math.PI / 2);

  const deckY = 0.4 + h1;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(w + 2.6, 0.35, d + 0.8), MAT.concrete);
  deck.position.set(0.9, deckY + 0.175, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);
  walkables.push(transformWalkable(wx, wy, wz, yaw, 0.9, 0, w + 2.6, d + 0.8, deckY + 0.35, deckY + 0.35));

  addWall(-1.2, deckY + 0.35 + h2 / 2, -d / 2 + 0.2, w * 0.66, h2, wallT, MAT.stoneWarm);
  addWall(-w / 2 + 0.2, deckY + 0.35 + h2 / 2, -1.0, wallT, h2, d * 0.7, MAT.stoneWarm);
  addWall(0.9, deckY + 0.35 + 0.55, d / 2 + 0.2, w + 2.2, 1.1, 0.3, MAT.stoneWarm);
  addWall(w / 2 + 2.0, deckY + 0.35 + 0.55, 0.8, 0.3, 1.1, d - 1.6, MAT.stoneWarm);

  const stairLen = 5.4;
  const stairRise = deckY + 0.35;
  const stairAngle = Math.atan2(stairRise, stairLen);
  const rampMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.3, Math.hypot(stairLen, stairRise)),
    MAT.woodDark
  );
  rampMesh.position.set(w / 2 + 1.1, stairRise / 2, 0.2);
  rampMesh.rotation.x = stairAngle;
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  group.add(rampMesh);
  walkables.push(transformWalkable(wx, wy, wz, yaw, w / 2 + 1.1, 0.2, 1.75, stairLen, 0, stairRise, -1));

  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.2, 4), MAT.roofTerra);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(-1.3, deckY + 0.35 + h2 + 1.05, -0.9);
  roof.castShadow = true;
  group.add(roof);

  return { group, colliders, walkables };
}

export function createWatchtowerModel(
  wx: number, wy: number, wz: number, yaw: number
): { group: THREE.Group; colliders: ColliderBox[]; walkables: WalkableSurface[] } {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  group.rotation.y = yaw;

  const deckH = 3.2;
  const size = 4.2;
  const colliders: ColliderBox[] = [];
  const walkables: WalkableSurface[] = [];

  for (const px of [-size / 2 + 0.2, size / 2 - 0.2]) {
    for (const pz of [-size / 2 + 0.2, size / 2 - 0.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, deckH + 2.6, 0.28), MAT.woodDark);
      post.position.set(px, (deckH + 2.6) / 2, pz);
      post.castShadow = true;
      group.add(post);
    }
  }

  const deck = new THREE.Mesh(new THREE.BoxGeometry(size, 0.3, size), MAT.woodLight);
  deck.position.y = deckH;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);
  walkables.push(transformWalkable(wx, wy, wz, yaw, 0, 0, size, size, deckH + 0.15, deckH + 0.15));

  const addRail = (lx: number, lz: number, sx: number, sz: number) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.95, sz), MAT.woodTrim);
    r.position.set(lx, deckH + 0.62, lz);
    r.castShadow = true;
    group.add(r);
    colliders.push(transformBoxCollider(wx, wy, wz, yaw, lx, deckH + 0.62, lz, sx, 0.95, sz));
  };
  addRail(0, size / 2 - 0.15, size, 0.25);
  addRail(-size / 2 + 0.15, 0, 0.25, size);
  addRail(size / 2 - 0.15, 0, 0.25, size);

  const rampLen = 4.6;
  const rampMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.24, Math.hypot(rampLen, deckH)),
    MAT.woodDark
  );
  rampMesh.position.set(0, deckH / 2, -size / 2 - rampLen / 2 + 0.2);
  rampMesh.rotation.x = -Math.atan2(deckH, rampLen);
  rampMesh.castShadow = true;
  group.add(rampMesh);
  walkables.push(transformWalkable(wx, wy, wz, yaw, 0, -size / 2 - rampLen / 2 + 0.2, 1.5, rampLen, 0, deckH + 0.15, 1));

  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.6, 4), MAT.roofTeal);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = deckH + 3.1;
  roof.castShadow = true;
  group.add(roof);

  return { group, colliders, walkables };
}

export function createShippingContainerModel(
  wx: number, wy: number, wz: number, yaw: number, colorHex: number
): { group: THREE.Group; collider: ColliderBox; walkable: WalkableSurface } {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  group.rotation.y = yaw;

  const w = 2.6;
  const h = 2.65;
  const d = 6.2;

  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.46, metalness: 0.52 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  for (let z = -2.4; z <= 2.4; z += 0.8) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h - 0.25, 0.16), bodyMat);
    rib.position.set(0, h / 2, z);
    group.add(rib);
  }

  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.18, d + 0.12), MAT.steelDark);
  roofTrim.position.y = h - 0.05;
  group.add(roofTrim);

  return {
    group,
    collider: transformBoxCollider(wx, wy, wz, yaw, 0, h / 2, 0, w + 0.1, h, d + 0.1),
    walkable: transformWalkable(wx, wy, wz, yaw, 0, 0, w, d, h, h),
  };
}

export function createHouseModel(
  wx: number,
  wy: number,
  wz: number,
  yaw: number,
  variant: 'tower' | 'villa' | 'hut'
): { group: THREE.Group; colliders: ColliderBox[] } {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  group.rotation.y = yaw;

  const w = variant === 'tower' ? 9.5 : variant === 'villa' ? 8.4 : 6.8;
  const d = variant === 'tower' ? 9.5 : variant === 'villa' ? 7.6 : 6.2;
  const h = variant === 'tower' ? 4.4 : 3.5;

  const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.4, d + 1.4), MAT.concrete);
  slab.position.y = 0.2;
  slab.receiveShadow = true;
  slab.castShadow = true;
  group.add(slab);

  const wallThick = 0.45;
  const localWalls: Array<{ lx: number; lz: number; sx: number; sz: number; sy: number; ly: number }> = [];

  localWalls.push({ lx: 0, lz: -d / 2, sx: w, sz: wallThick, sy: h, ly: 0.4 + h / 2 });
  localWalls.push({ lx: -w / 2, lz: 0, sx: wallThick, sz: d, sy: h, ly: 0.4 + h / 2 });
  localWalls.push({ lx: w / 2, lz: 0, sx: wallThick, sz: d, sy: h, ly: 0.4 + h / 2 });
  const segW = (w - 2.6) / 2;
  localWalls.push({ lx: -(w / 2 - segW / 2), lz: d / 2, sx: segW, sz: wallThick, sy: h, ly: 0.4 + h / 2 });
  localWalls.push({ lx: w / 2 - segW / 2, lz: d / 2, sx: segW, sz: wallThick, sy: h, ly: 0.4 + h / 2 });

  for (const wl of localWalls) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(wl.sx, wl.sy, wl.sz), MAT.stoneWall);
    mesh.position.set(wl.lx, wl.ly, wl.lz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  addFramedWindow(group, -w * 0.28, 2.2, d / 2 + 0.22, 0, 1.3, 1.0);
  addFramedWindow(group, w * 0.28, 2.2, d / 2 + 0.22, 0, 1.3, 1.0);
  addFramedWindow(group, -w / 2 - 0.22, 2.2, 0, Math.PI / 2, 1.5, 1.0);
  addFramedWindow(group, w / 2 + 0.22, 2.2, 0, Math.PI / 2, 1.5, 1.0);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, wallThick + 0.1), MAT.woodDark);
  lintel.position.set(0, 0.4 + h - 0.28, d / 2);
  group.add(lintel);

  for (const px of [-1.45, 1.45]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, h, 0.24), MAT.woodDark);
    post.position.set(px, 0.4 + h / 2, d / 2 + 0.7);
    post.castShadow = true;
    group.add(post);
  }

  const roofMat = variant === 'villa' ? MAT.roofTeal : MAT.roofTerra;
  const roofSlope = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, variant === 'tower' ? 3.2 : 2.1, 4), roofMat);
  roofSlope.rotation.y = Math.PI / 4;
  roofSlope.position.y = 0.4 + h + (variant === 'tower' ? 1.55 : 1.0);
  roofSlope.castShadow = true;
  roofSlope.receiveShadow = true;
  group.add(roofSlope);

  const colliders: ColliderBox[] = localWalls.map((wl) =>
    transformBoxCollider(wx, wy, wz, yaw, wl.lx, wl.ly, wl.lz, wl.sx, wl.sy, wl.sz)
  );

  return { group, colliders };
}

export function createCrateModel(wx: number, wy: number, wz: number, size = 1.65, yaw = 0): { group: THREE.Group; collider: ColliderBox } {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  group.rotation.y = yaw;

  const core = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), MAT.woodLight);
  core.position.y = size / 2;
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  const ribH = size * 0.14;
  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(size + 0.08, ribH, size + 0.08), MAT.woodDark);
  topFrame.position.y = size - ribH / 2;
  const botFrame = new THREE.Mesh(new THREE.BoxGeometry(size + 0.08, ribH, size + 0.08), MAT.woodDark);
  botFrame.position.y = ribH / 2;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(size + 0.06, size * 0.14, size * 1.15), MAT.woodTrim);
  cross.position.y = size / 2;
  cross.rotation.z = Math.PI / 4;
  group.add(topFrame, botFrame, cross);

  const half = size * 0.58;
  return {
    group,
    collider: {
      minX: wx - half,
      maxX: wx + half,
      minY: wy,
      maxY: wy + size,
      minZ: wz - half,
      maxZ: wz + half,
      cx: wx,
      cz: wz,
      halfSpan: half * 1.45,
      blocksBullets: true,
      blocksMovement: true,
    },
  };
}

export function createRockClusterModel(wx: number, wy: number, wz: number, scale = 1): { group: THREE.Group; radius: number; maxY: number } {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  const mainR = 1.5 * scale;
  const main = new THREE.Mesh(SHARED_ROCK_GEO, MAT.rockBase);
  main.position.y = mainR * 0.52;
  main.scale.set(mainR * 1.2, mainR * 0.82, mainR * 1.0);
  main.rotation.set(0.2, scale * 2.1, 0.1);
  main.castShadow = true;
  main.receiveShadow = true;

  const side = new THREE.Mesh(SHARED_ROCK_GEO, MAT.rockBase);
  side.position.set(mainR * 0.72, mainR * 0.34, mainR * 0.3);
  side.scale.set(mainR * 0.74, mainR * 0.51, mainR * 0.65);
  side.receiveShadow = true;

  const moss = new THREE.Mesh(SHARED_MOSS_GEO, MAT.rockMoss);
  moss.position.set(-mainR * 0.4, mainR * 0.78, -mainR * 0.22);
  moss.scale.set(mainR * 0.6, mainR * 0.19, mainR * 0.55);

  group.add(main, side, moss);
  return { group, radius: mainR * 1.12, maxY: wy + mainR * 1.4 };
}

export function createPalmTreeModel(wx: number, wy: number, wz: number, scale = 1): { group: THREE.Group; trunkRadius: number } {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  group.rotation.y = (wx * 0.7 + wz * 1.3) % (Math.PI * 2);

  let curY = 0;
  let curX = 0;
  const segH = 1.55 * scale;
  for (let i = 0; i < 4; i++) {
    const rBot = (0.34 - i * 0.045) * scale;
    const rTop = (0.29 - i * 0.045) * scale;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 8), MAT.palmTrunk);
    const lean = i * 0.1;
    seg.position.set(curX + Math.sin(lean) * 0.22, curY + segH * 0.48, 0);
    seg.rotation.z = -lean;
    if (i < 2) seg.castShadow = true;
    group.add(seg);
    curY += segH * 0.92;
    curX += Math.sin(lean) * 0.42;
  }

  const crown = new THREE.Group();
  crown.position.set(curX, curY, 0);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = angle;
    const frond = new THREE.Mesh(SHARED_FROND_GEO, MAT.palmLeaf);
    frond.scale.set(scale, scale, 0.2 * scale);
    frond.rotation.z = -Math.PI * 0.38;
    frond.position.set(1.4 * scale, -0.15 * scale, 0);
    frondPivot.add(frond);
    crown.add(frondPivot);
  }

  for (let i = 0; i < 3; i++) {
    const nut = new THREE.Mesh(SHARED_NUT_GEO, MAT.coconut);
    nut.scale.setScalar(scale);
    nut.position.set(Math.cos(i * 2.1) * 0.25 * scale, -0.25 * scale, Math.sin(i * 2.1) * 0.25 * scale);
    crown.add(nut);
  }

  group.add(crown);
  return { group, trunkRadius: 0.4 * scale };
}

export function createCloudClusterModel(): THREE.Group {
  const g = new THREE.Group();
  const puffs: Array<[number, number, number, number]> = [
    [0, 0, 0, 3.8],
    [3.2, -0.5, 0.6, 2.9],
    [-3.1, -0.4, -0.4, 3.1],
    [1.2, 0.9, -1.2, 2.5],
  ];
  for (const [x, y, z, r] of puffs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), MAT.cloud);
    m.position.set(x, y, z);
    m.scale.set(1.3, 0.55, 1.0);
    g.add(m);
  }
  return g;
}

export function createVendingMachineModel(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.35, 0.95), MAT.steelDark);
  body.position.y = 1.18;
  body.castShadow = true;
  body.receiveShadow = true;

  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.15, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x38bdf8, emissiveIntensity: 0.85, roughness: 0.2 })
  );
  screen.position.set(0, 1.45, 0.48);

  const header = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.34, 1.0),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5, roughness: 0.3 })
  );
  header.position.y = 2.35;

  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.32, 0.1), MAT.boots);
  slot.position.set(0, 0.45, 0.48);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.45, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;

  g.add(body, screen, header, slot, ring);
  return g;
}

export function createJumpPadModel(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 0.28, 20), MAT.steelDark);
  base.position.y = 0.14;
  base.receiveShadow = true;

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.15, 0.18, 20),
    new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x22d3ee, emissiveIntensity: 0.95, roughness: 0.25 })
  );
  pad.position.y = 0.3;

  const rim = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 1.8, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.06;

  g.add(base, pad, rim);
  return g;
}

export function createDeathBoxModel(): THREE.Group {
  const g = new THREE.Group();
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.75), MAT.woodDark);
  crate.position.y = 0.325;
  crate.castShadow = true;
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.14, 0.8),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.65 })
  );
  trim.position.y = 0.5;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.22, 10, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.y = 5.2;
  g.add(crate, trim, beam);
  return g;
}

export function createLootBoxModel(type: LootType): THREE.Group {
  const g = new THREE.Group();

  if (type === 'mushroom') {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.65, 16),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.36, 10), MAT.stoneWarm);
    stem.position.y = 0.18;
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.75,
      roughness: 0.35,
    });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
    cap.position.y = 0.34;
    cap.name = 'loot_float';
    g.userData.floatMesh = cap;
    g.add(ring, stem, cap);
    return g;
  }

  if (type === 'coins') {
    const ring = new THREE.Mesh(
      SHARED_LOOT_RING_GEO,
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.85,
    });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.09, 14), coinMat);
    coin.rotation.x = Math.PI / 2;
    coin.position.y = 0.65;
    coin.name = 'loot_float';
    g.userData.floatMesh = coin;
    g.add(ring, coin);
    return g;
  }

  const colorMap: Record<LootType, number> = {
    ar: 0xf59e0b,
    smg: 0xec4899,
    shotgun: 0xef4444,
    sniper: 0x38bdf8,
    medkit: 0x22c55e,
    inhaler: 0x34d399,
    gloo: 0x06b6d4,
    armor: 0xa855f7,
    helmet: 0x6366f1,
    coins: 0xfacc15,
    grenade: 0x84cc16,
    mushroom: 0xfacc15,
    airdrop: 0xef4444,
    scope: 0x818cf8,
    suppressor: 0x2dd4bf,
    ext_mag: 0xfbbf24,
  };
  const accent = colorMap[type];

  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.62 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.35,
  });

  const ring = new THREE.Mesh(
    SHARED_LOOT_RING_GEO,
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.74, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);

  const box = new THREE.Mesh(SHARED_LOOT_BOX_GEO, baseMat);
  box.position.y = 0.28;
  g.add(box);

  const strip = new THREE.Mesh(SHARED_LOOT_STRIP_GEO, glowMat);
  strip.position.y = 0.36;
  g.add(strip);

  const iconGeom =
    type === 'medkit' || type === 'inhaler'
      ? new THREE.BoxGeometry(0.36, 0.36, 0.14)
      : type === 'helmet'
        ? new THREE.SphereGeometry(0.24, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.6)
        : type === 'grenade'
          ? new THREE.SphereGeometry(0.22, 8, 6)
          : type === 'scope'
            ? new THREE.CylinderGeometry(0.14, 0.18, 0.42, 10)
            : type === 'suppressor'
              ? new THREE.CylinderGeometry(0.1, 0.1, 0.48, 10)
              : type === 'ext_mag'
                ? new THREE.BoxGeometry(0.18, 0.42, 0.24)
                : new THREE.OctahedronGeometry(0.28, 0);
  const icon = new THREE.Mesh(iconGeom, glowMat);
  if (type === 'scope' || type === 'suppressor') {
    icon.rotation.z = Math.PI / 3;
  }
  icon.position.y = 1.05;
  icon.name = 'loot_float';
  g.userData.floatMesh = icon;
  g.add(icon);

  return g;
}

export function createAirdropModel(): { group: THREE.Group; chute: THREE.Group; smoke: THREE.Mesh } {
  const group = new THREE.Group();
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.38 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.6 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.35, 1.5), crateMat);
  body.position.y = 0.68;
  body.castShadow = true;
  body.receiveShadow = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.26, 1.58), trimMat);
  band.position.y = 0.72;
  group.add(body, band);

  const smoke = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.55, 36, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
  );
  smoke.position.y = 18;
  group.add(smoke);

  const chute = createParachuteModel();
  chute.scale.setScalar(1.25);
  chute.position.y = 0.8;
  group.add(chute);

  return { group, chute, smoke };
}

export function createGrenadeMesh(): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, emissive: 0x84cc16, emissiveIntensity: 0.35, roughness: 0.45 });
  return new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), mat);
}

export function createAlokAuraMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 5.0, 32),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.12;
  mesh.visible = false;
  return mesh;
}

export function createKellyDashMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.45, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.14;
  mesh.visible = false;
  return mesh;
}

export function createChronoDomeMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.3, 20, 14),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      wireframe: false,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  mesh.position.y = 1.1;
  mesh.visible = false;
  return mesh;
}

export function createGlooWallModel(): THREE.Group {
  const g = new THREE.Group();
  const panelCount = 5;
  const radius = 3.2;
  for (let i = 0; i < panelCount; i++) {
    const t = (i - (panelCount - 1) / 2) * 0.26;
    const panel = new THREE.Mesh(SHARED_GLOO_PANEL_GEO, MAT.glooIce);
    panel.position.set(Math.sin(t) * radius, 1.125, Math.cos(t) * radius - radius);
    panel.rotation.y = t;
    panel.castShadow = true;
    panel.receiveShadow = true;
    g.add(panel);

    const frostCap = new THREE.Mesh(SHARED_GLOO_CAP_GEO, MAT.glooFrame);
    frostCap.position.set(Math.sin(t) * radius, 2.25, Math.cos(t) * radius - radius);
    frostCap.rotation.y = t;
    g.add(frostCap);
  }
  return g;
}
