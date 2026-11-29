import * as THREE from 'three';
import { ISLAND_RADIUS } from './types';

export interface HousePad {
  name: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  kind: 'clocktower' | 'multi' | 'villa' | 'hut' | 'watchtower' | 'depot';
}

export const HOUSE_PADS: HousePad[] = [
  { name: 'CLOCK TOWER', x: 0, z: 0, radius: 15, height: 3.4, kind: 'clocktower' },
  { name: 'PEAK', x: -56, z: -44, radius: 13, height: 2.2, kind: 'multi' },
  { name: 'FACTORY', x: 58, z: -46, radius: 12, height: 2.1, kind: 'depot' },
  { name: 'POCHINOK', x: -60, z: 52, radius: 11, height: 2.0, kind: 'villa' },
  { name: 'BIMASAKTI', x: 52, z: 54, radius: 12, height: 2.3, kind: 'multi' },
  { name: 'SHIPYARD', x: 6, z: -92, radius: 10, height: 1.5, kind: 'watchtower' },
  { name: 'OBSERVATORY', x: -92, z: 6, radius: 10, height: 1.6, kind: 'hut' },
  { name: 'MARS ELECTRIC', x: 94, z: 4, radius: 10, height: 1.6, kind: 'watchtower' },
];

const ROAD_SEGMENTS: Array<[number, number, number, number]> = [
  [0, 0, -56, -44],
  [0, 0, 58, -46],
  [0, 0, -60, 52],
  [0, 0, 52, 54],
  [0, 0, 6, -92],
  [-56, -44, -92, 6],
  [58, -46, 94, 4],
];

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): { dist: number; t: number } {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return { dist: Math.hypot(px - cx, pz - cz), t };
}

function roadInfoAt(x: number, z: number): { dist: number; t: number } {
  let bestDist = 999;
  let bestT = 0;
  for (const [ax, az, bx, bz] of ROAD_SEGMENTS) {
    const res = distToSegment(x, z, ax, az, bx, bz);
    if (res.dist < bestDist) {
      bestDist = res.dist;
      bestT = res.t;
    }
  }
  return { dist: bestDist, t: bestT };
}

function rawIslandHeight(x: number, z: number): number {
  const r = Math.sqrt(x * x + z * z);
  const normR = r / ISLAND_RADIUS;

  let base = 0;
  if (normR < 0.78) {
    base = 2.8 * Math.cos((normR / 0.78) * (Math.PI * 0.48));
  } else if (normR < 1.06) {
    const t = (normR - 0.78) / 0.28;
    base = 0.2 * (1 - t) - 2.9 * t * t;
  } else {
    base = -3.4;
  }

  const hills =
    Math.sin(x * 0.038 + 0.5) * Math.cos(z * 0.036 - 0.3) * 2.1 +
    Math.sin((x + z) * 0.022) * 1.15 +
    Math.cos(x * 0.075 - z * 0.07) * 0.5;

  const hillWeight = Math.max(0, 1 - Math.pow(normR / 0.92, 2));
  return Math.max(-3.6, base + hills * hillWeight);
}

for (const pad of HOUSE_PADS) {
  pad.height = Math.max(0.95, rawIslandHeight(pad.x, pad.z));
}

export function groundHeightAt(x: number, z: number): number {
  let h = rawIslandHeight(x, z);

  for (const pad of HOUSE_PADS) {
    const dx = x - pad.x;
    const dz = z - pad.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < pad.radius) {
      return pad.height;
    }
    const blendSpan = 5.5;
    if (dist < pad.radius + blendSpan) {
      const t = (dist - pad.radius) / blendSpan;
      const smooth = t * t * (3 - 2 * t);
      h = pad.height * (1 - smooth) + h * smooth;
    }
  }
  return h;
}

function createGroundDetailTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, 512, 512);

  let s = 987654;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Organic turf / soil / grain variation for real ground depth
  for (let i = 0; i < 4200; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const r = 1 + rnd() * 3.5;
    const shade = 205 + Math.floor(rnd() * 48);
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.35)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 1600; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const len = 3 + rnd() * 6;
    ctx.strokeStyle = rnd() > 0.5 ? 'rgba(180,190,175,0.28)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 4, y - len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(38, 38);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createIslandMesh(maxAnisotropy = 4): THREE.Mesh {
  const size = ISLAND_RADIUS * 2.55;
  const segs = 160;
  const geom = new THREE.PlaneGeometry(size, size, segs, segs);
  geom.rotateX(-Math.PI / 2);

  const pos = geom.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    const r = Math.sqrt(x * x + z * z);
    const noise = Math.sin(x * 0.17) * Math.cos(z * 0.17) * 0.04;
    const road = roadInfoAt(x, z);

    if (y < -0.25) {
      c.setHex(0xb89c6c);
    } else if (y < 0.78 || r > ISLAND_RADIUS * 0.8) {
      c.setHex(0xe8d098).offsetHSL(0, 0, noise * 0.35);
    } else if (road.dist < 2.5 && y > 0.7) {
      // Bermuda Paved Asphalt Road + center dashed yellow line
      if (road.dist < 0.25 && Math.sin(road.t * 44) > 0.1) {
        c.setHex(0xeab308);
      } else {
        c.setHex(0x334155).offsetHSL(0, 0, noise * 0.25);
      }
    } else if (road.dist < 3.6 && y > 0.7) {
      c.setHex(0x8b7d65);
    } else if (y > 4.4) {
      c.setHex(0x3f6e33).offsetHSL(0, 0, noise);
    } else {
      c.setHex(0x4d8c3b).offsetHSL(noise * 0.12, 0, noise * 0.45);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();

  const detailTex = createGroundDetailTexture(maxAnisotropy);
  const mat = new THREE.MeshStandardMaterial({
    map: detailTex,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: false,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.receiveShadow = true;
  mesh.name = 'island_terrain';
  return mesh;
}

export function createSkyDomeMesh(): THREE.Mesh {
  const skyGeo = new THREE.SphereGeometry(460, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      sunDir: { value: new THREE.Vector3(85, 130, 65).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 horizon = vec3(0.76, 0.91, 0.99);
        vec3 midSky = vec3(0.32, 0.68, 0.94);
        vec3 zenith = vec3(0.11, 0.36, 0.72);
        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.25, h));
        col = mix(col, zenith, smoothstep(0.22, 0.88, h));
        float sunDot = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.93, 0.75) * pow(sunDot, 220.0) * 1.4;
        col += vec3(1.0, 0.85, 0.62) * pow(sunDot, 16.0) * 0.24;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.renderOrder = -1;
  return mesh;
}

export function createWaterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#0284c7');
  grad.addColorStop(0.5, '#0ea5e9');
  grad.addColorStop(1, '#0369a1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.34)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 28) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wave = Math.sin((x / 256) * Math.PI * 4 + y * 0.14) * 5;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(26, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWaterBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 42; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const r = 18 + (i % 5) * 8;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(30, 30);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createZoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(37, 99, 235, 0.06)');
  grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.25)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(186, 230, 253, 0.5)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 16; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(22, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
