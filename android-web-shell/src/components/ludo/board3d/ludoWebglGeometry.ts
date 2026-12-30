export interface LudoMeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
}

export interface LudoOrbitCamera {
  yaw: number;
  pitch: number;
  dist: number;
  targetX: number;
  targetZ: number;
}

export interface LudoOrbitScratch {
  proj: Float32Array;
  view: Float32Array;
  viewProj: Float32Array;
  eye: [number, number, number];
}

export function createLudoOrbitScratch(): LudoOrbitScratch {
  return {
    proj: new Float32Array(16),
    view: new Float32Array(16),
    viewProj: new Float32Array(16),
    eye: [0, 12, 10],
  };
}

export function mat4Identity(): Float32Array {
  const m = new Float32Array(16);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

export function mat4Multiply(
  a: Float32Array,
  b: Float32Array,
  out: Float32Array = new Float32Array(16),
): Float32Array {
  for (let col = 0; col < 4; col += 1) {
    const b0 = b[col * 4];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function mat4Perspective(
  fovRad: number,
  aspect: number,
  near: number,
  far: number,
  out: Float32Array = new Float32Array(16),
): Float32Array {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(0.1, aspect);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4LookAt(
  ex: number,
  ey: number,
  ez: number,
  tx: number,
  ty: number,
  tz: number,
  out: Float32Array = new Float32Array(16),
): Float32Array {
  let zx = ex - tx;
  let zy = ey - ty;
  let zz = ez - tz;
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len;
  zy /= len;
  zz /= len;

  let xx = zz;
  let xy = 0;
  let xz = -zx;
  len = Math.hypot(xx, xy, xz);
  if (len < 1e-5) {
    xx = 1;
    xy = 0;
    xz = 0;
  } else {
    xx /= len;
    xz /= len;
  }

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1;
  return out;
}

export function mat4EulerTRS(
  tx: number,
  ty: number,
  tz: number,
  rx: number,
  ry: number,
  rz: number,
  sx: number,
  sy: number,
  sz: number,
  out: Float32Array = new Float32Array(16),
): Float32Array {
  const cx = Math.cos(rx);
  const snx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sny = Math.sin(ry);
  const cz = Math.cos(rz);
  const snz = Math.sin(rz);

  out[0] = (cy * cz + sny * snx * snz) * sx;
  out[1] = cx * snz * sx;
  out[2] = (-sny * cz + cy * snx * snz) * sx;
  out[3] = 0;

  out[4] = (-cy * snz + sny * snx * cz) * sy;
  out[5] = cx * cz * sy;
  out[6] = (sny * snz + cy * snx * cz) * sy;
  out[7] = 0;

  out[8] = sny * cx * sz;
  out[9] = -snx * sz;
  out[10] = cy * cx * sz;
  out[11] = 0;

  out[12] = tx;
  out[13] = ty;
  out[14] = tz;
  out[15] = 1;
  return out;
}

export function buildLudoOrbitViewProj(
  cam: LudoOrbitCamera,
  aspect: number,
  scratch: LudoOrbitScratch,
): LudoOrbitScratch {
  const safeAspect = Math.max(0.4, aspect);
  // Compensate portrait viewport aspect < 1 so the entire 10x10 board fits cleanly edge-to-edge
  const aspectComp = safeAspect < 1 ? 1 / Math.max(0.62, safeAspect) : 1;
  const effDist = cam.dist * (1 + (aspectComp - 1) * 0.42);
  const horiz = effDist * Math.cos(cam.pitch);
  const ex = cam.targetX + Math.sin(cam.yaw) * horiz;
  const ey = effDist * Math.sin(cam.pitch);
  const ez = cam.targetZ + Math.cos(cam.yaw) * horiz;

  scratch.eye[0] = ex;
  scratch.eye[1] = ey;
  scratch.eye[2] = ez;
  mat4Perspective((42 * Math.PI) / 180, safeAspect, 0.5, 90, scratch.proj);
  mat4LookAt(ex, ey, ez, cam.targetX, 0.1, cam.targetZ, scratch.view);
  mat4Multiply(scratch.proj, scratch.view, scratch.viewProj);
  return scratch;
}

/** Unprojects pointer NDC [-1, 1] onto the horizontal y = planeY board plane for 3D tap picking. */
export function unprojectLudoRayToBoardPlane(
  ndcX: number,
  ndcY: number,
  cam: LudoOrbitCamera,
  aspect: number,
  planeY = 0,
): { x: number; z: number } | null {
  const safeAspect = Math.max(0.4, aspect);
  const aspectComp = safeAspect < 1 ? 1 / Math.max(0.62, safeAspect) : 1;
  const effDist = cam.dist * (1 + (aspectComp - 1) * 0.42);
  const horiz = effDist * Math.cos(cam.pitch);
  const ex = cam.targetX + Math.sin(cam.yaw) * horiz;
  const ey = effDist * Math.sin(cam.pitch);
  const ez = cam.targetZ + Math.cos(cam.yaw) * horiz;

  let fx = cam.targetX - ex;
  let fy = 0.1 - ey;
  let fz = cam.targetZ - ez;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen;
  fy /= fLen;
  fz /= fLen;

  let rx = -fz;
  let ry = 0;
  let rz = fx;
  const rLen = Math.hypot(rx, rz) || 1;
  rx /= rLen;
  rz /= rLen;

  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  const tanHalf = Math.tan(((42 * Math.PI) / 180) * 0.5);
  const dx = fx + rx * ndcX * tanHalf * safeAspect + ux * ndcY * tanHalf;
  const dy = fy + ry * ndcX * tanHalf * safeAspect + uy * ndcY * tanHalf;
  const dz = fz + rz * ndcX * tanHalf * safeAspect + uz * ndcY * tanHalf;

  if (Math.abs(dy) < 1e-5) return null;
  const t = (planeY - ey) / dy;
  if (t <= 0) return null;
  return { x: ex + dx * t, z: ez + dz * t };
}

export function hexToRgba(hex: string, alpha = 1): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean;
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n)) return [1, 1, 1, alpha];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha];
}

export function createLudoBoardTopMesh(): LudoMeshData {
  const s = 5.0;
  return {
    positions: new Float32Array([-s, 0, -s, s, 0, -s, s, 0, s, -s, 0, s]),
    normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint16Array([0, 2, 1, 0, 3, 2]),
  };
}

/**
 * Builds 24 elevated textured quads sampling each home stair cell's exact UV rect from the
 * 1024px canonical board atlas so crisp 1 -> 2 -> 3 -> 4 -> 5 -> 6 numerals stay razor-sharp
 * on top of every ascending 3D staircase block.
 */
export function createLudoStairTopsMesh(
  homeCoords: ReadonlyArray<ReadonlyArray<{ col: number; row: number }>>,
  atlasSize = 1024,
): LudoMeshData {
  const pad = Math.round(atlasSize * 0.032);
  const boardSize = atlasSize - pad * 2;
  const cellSize = boardSize / 15;
  const insetPx = 1.6;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (const lane of homeCoords) {
    for (let i = 0; i < lane.length; i += 1) {
      const rank = i + 1;
      const c = lane[i];
      const u0 = (pad + c.col * cellSize + insetPx) / atlasSize;
      const u1 = (pad + (c.col + 1) * cellSize - insetPx) / atlasSize;
      const v0 = (pad + c.row * cellSize + insetPx) / atlasSize;
      const v1 = (pad + (c.row + 1) * cellSize - insetPx) / atlasSize;
      const x0 = (u0 - 0.5) * 10;
      const x1 = (u1 - 0.5) * 10;
      const z0 = (v0 - 0.5) * 10;
      const z1 = (v1 - 0.5) * 10;
      const y = 0.045 + rank * 0.036 + 0.004;

      const base = pos.length / 3;
      pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
      norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(idx),
  };
}

export function createLudoBoxMesh(): LudoMeshData {
  const h = 0.5;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const faces: Array<{ n: [number, number, number]; v: Array<[number, number, number]> }> = [
    { n: [0, 1, 0], v: [[-h, h, -h], [-h, h, h], [h, h, h], [h, h, -h]] },
    { n: [0, -1, 0], v: [[-h, -h, h], [-h, -h, -h], [h, -h, -h], [h, -h, h]] },
    { n: [0, 0, 1], v: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]] },
    { n: [0, 0, -1], v: [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]] },
    { n: [1, 0, 0], v: [[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]] },
    { n: [-1, 0, 0], v: [[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]] },
  ];
  faces.forEach((f, fi) => {
    const base = fi * 4;
    for (const vert of f.v) {
      pos.push(vert[0], vert[1], vert[2]);
      norm.push(f.n[0], f.n[1], f.n[2]);
    }
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(idx),
  };
}

export function createLudoDiceCubeMesh(): LudoMeshData {
  const h = 0.5;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  // Panel order: +Y=1, -Y=6, +Z=2, -Z=5, +X=3, -X=4
  const faces: Array<{ panel: number; n: [number, number, number]; v: Array<[number, number, number]> }> = [
    { panel: 0, n: [0, 1, 0], v: [[-h, h, -h], [-h, h, h], [h, h, h], [h, h, -h]] },
    { panel: 5, n: [0, -1, 0], v: [[-h, -h, h], [-h, -h, -h], [h, -h, -h], [h, -h, h]] },
    { panel: 1, n: [0, 0, 1], v: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]] },
    { panel: 4, n: [0, 0, -1], v: [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]] },
    { panel: 2, n: [1, 0, 0], v: [[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]] },
    { panel: 3, n: [-1, 0, 0], v: [[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]] },
  ];
  faces.forEach((f, fi) => {
    const base = fi * 4;
    const u0 = f.panel / 6 + 0.004;
    const u1 = (f.panel + 1) / 6 - 0.004;
    for (const vert of f.v) {
      pos.push(vert[0], vert[1], vert[2]);
      norm.push(f.n[0], f.n[1], f.n[2]);
    }
    uv.push(u0, 1, u1, 1, u1, 0, u0, 0);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(idx),
  };
}

export function createLudoCylinderMesh(segs = 18): LudoMeshData {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    pos.push(c * 0.5, 0, s * 0.5, c * 0.5, 1, s * 0.5);
    norm.push(c, 0, s, c, 0, s);
    uv.push(i / segs, 0, i / segs, 1);
  }
  for (let i = 0; i < segs; i += 1) {
    const b = i * 2;
    idx.push(b, b + 2, b + 3, b, b + 3, b + 1);
  }
  const topCenter = pos.length / 3;
  pos.push(0, 1, 0);
  norm.push(0, 1, 0);
  uv.push(0.5, 0.5);
  for (let i = 0; i <= segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    pos.push(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5);
    norm.push(0, 1, 0);
    uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
  }
  for (let i = 0; i < segs; i += 1) {
    idx.push(topCenter, topCenter + 1 + i + 1, topCenter + 1 + i);
  }
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(idx),
  };
}

export function createLudoRingMesh(innerR = 0.68, outerR = 1.0, segs = 28): LudoMeshData {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    pos.push(c * innerR, 0, s * innerR, c * outerR, 0, s * outerR);
    norm.push(0, 1, 0, 0, 1, 0);
    uv.push(i / segs, 0, i / segs, 1);
  }
  for (let i = 0; i < segs; i += 1) {
    const b = i * 2;
    idx.push(b, b + 1, b + 3, b, b + 3, b + 2);
  }
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(idx),
  };
}

/**
 * Helper to append an elliptical lofted tube (with capped ends) into shared mesh buffers.
 */
function appendLoftedSlices(
  pos: number[],
  norm: number[],
  uv: number[],
  idx: number[],
  slices: ReadonlyArray<{ cx: number; cy: number; rx: number; rz: number; tilt?: number }>,
  segs: number,
  capEnds = true,
): void {
  const ringStride = segs + 1;
  const startVert = pos.length / 3;

  for (let s = 0; s < slices.length; s += 1) {
    const sl = slices[s];
    const tilt = sl.tilt ?? 0;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    for (let i = 0; i <= segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const lx = ca * sl.rx;
      const lz = sa * sl.rz;
      const vx = sl.cx + lx * ct;
      const vy = sl.cy + lx * st;
      const vz = lz;
      pos.push(vx, vy, vz);
      let nx = ca * ct;
      let ny = ca * st + 0.14;
      let nz = sa;
      const nl = Math.hypot(nx, ny, nz) || 1;
      norm.push(nx / nl, ny / nl, nz / nl);
      uv.push(i / segs, s / Math.max(1, slices.length - 1));
    }
  }

  for (let s = 0; s < slices.length - 1; s += 1) {
    for (let i = 0; i < segs; i += 1) {
      const a = startVert + s * ringStride + i;
      const b = a + 1;
      const c = a + ringStride;
      const d = c + 1;
      idx.push(a, c, d, a, d, b);
    }
  }

  if (capEnds && slices.length >= 2) {
    const last = slices[slices.length - 1];
    const capC = pos.length / 3;
    pos.push(last.cx, last.cy, 0);
    norm.push(0, 1, 0);
    uv.push(0.5, 0.5);
    const lastRing = startVert + (slices.length - 1) * ringStride;
    for (let i = 0; i < segs; i += 1) {
      idx.push(capC, lastRing + i, lastRing + i + 1);
    }
  }
}

/**
 * Genuine Multi-Part Procedural 3D Staunton Chess-Knight Horse Mesh (facing +X).
 * Combines: turned tiered pedestal + muscular arched stallion neck + sculpted head & tapered
 * muzzle + twin pointed ears + sweeping dorsal mane crest.
 */
export function createSculptedHorseMesh(): LudoMeshData {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  // 1. Turned Tiered Staunton Pedestal Base (y = 0 .. 0.36)
  appendLoftedSlices(
    pos,
    norm,
    uv,
    idx,
    [
      { cx: 0, cy: 0.0, rx: 0.44, rz: 0.44 },
      { cx: 0, cy: 0.08, rx: 0.45, rz: 0.45 },
      { cx: 0, cy: 0.14, rx: 0.37, rz: 0.37 },
      { cx: 0, cy: 0.22, rx: 0.27, rz: 0.27 },
      { cx: 0, cy: 0.28, rx: 0.31, rz: 0.31 },
      { cx: 0, cy: 0.35, rx: 0.25, rz: 0.24 },
    ],
    14,
    true,
  );

  // 2. Arched Stallion Chest & Sweeping Neck (y = 0.34 .. 1.06)
  appendLoftedSlices(
    pos,
    norm,
    uv,
    idx,
    [
      { cx: 0.0, cy: 0.34, rx: 0.26, rz: 0.22 },
      { cx: 0.04, cy: 0.48, rx: 0.27, rz: 0.2 },
      { cx: 0.03, cy: 0.64, rx: 0.24, rz: 0.18 },
      { cx: -0.02, cy: 0.8, rx: 0.22, rz: 0.16 },
      { cx: -0.04, cy: 0.94, rx: 0.2, rz: 0.15 },
      { cx: 0.02, cy: 1.05, rx: 0.17, rz: 0.14 },
    ],
    12,
    true,
  );

  // 3. Sculpted Head & Tapered Muzzle extending forward toward +X (y = 0.84 .. 1.04)
  appendLoftedSlices(
    pos,
    norm,
    uv,
    idx,
    [
      { cx: -0.02, cy: 0.97, rx: 0.16, rz: 0.15, tilt: -0.35 },
      { cx: 0.14, cy: 0.95, rx: 0.15, rz: 0.13, tilt: -0.45 },
      { cx: 0.3, cy: 0.89, rx: 0.12, rz: 0.1, tilt: -0.5 },
      { cx: 0.44, cy: 0.82, rx: 0.085, rz: 0.075, tilt: -0.55 },
      { cx: 0.49, cy: 0.79, rx: 0.055, rz: 0.055, tilt: -0.55 },
    ],
    10,
    true,
  );

  // 4. Sweeping Sculpted Mane Crest running down the back (-X side) of the neck
  appendLoftedSlices(
    pos,
    norm,
    uv,
    idx,
    [
      { cx: -0.22, cy: 0.38, rx: 0.09, rz: 0.05 },
      { cx: -0.26, cy: 0.56, rx: 0.11, rz: 0.055 },
      { cx: -0.25, cy: 0.74, rx: 0.11, rz: 0.055 },
      { cx: -0.21, cy: 0.92, rx: 0.1, rz: 0.05 },
      { cx: -0.1, cy: 1.06, rx: 0.07, rz: 0.04 },
    ],
    8,
    true,
  );

  // 5. Twin Alert Pointed Ears atop crown (left & right Z offsets)
  for (const zSign of [-1, 1]) {
    const baseV = pos.length / 3;
    const zOff = zSign * 0.085;
    const earVerts: Array<[number, number, number]> = [
      [-0.04, 1.02, zOff - 0.035],
      [0.06, 1.02, zOff],
      [-0.04, 1.02, zOff + 0.035],
      [0.0, 1.24, zOff * 1.15],
    ];
    for (const ev of earVerts) {
      pos.push(ev[0], ev[1], ev[2]);
      norm.push(0.2, 0.85, zSign * 0.45);
      uv.push(0.5, 0.5);
    }
    idx.push(
      baseV, baseV + 1, baseV + 3,
      baseV + 1, baseV + 2, baseV + 3,
      baseV + 2, baseV, baseV + 3,
    );
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(idx),
  };
}

/** Metallic gold collar torus-band seated around the pedestal waist of each 3D horse. */
export function createHorseCollarMesh(): LudoMeshData {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  appendLoftedSlices(
    pos,
    norm,
    uv,
    idx,
    [
      { cx: 0, cy: 0.25, rx: 0.3, rz: 0.3 },
      { cx: 0, cy: 0.28, rx: 0.34, rz: 0.34 },
      { cx: 0, cy: 0.31, rx: 0.3, rz: 0.3 },
    ],
    16,
    false,
  );
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(idx),
  };
}

/** Royal golden crown mesh floating over locked horses on home steps 3..6. */
export function createLudoCrownMesh(): LudoMeshData {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const spikes = 6;
  const rBase = 0.22;
  const rTip = 0.26;
  for (let i = 0; i < spikes; i += 1) {
    const a0 = (i / spikes) * Math.PI * 2;
    const a1 = ((i + 0.5) / spikes) * Math.PI * 2;
    const a2 = ((i + 1) / spikes) * Math.PI * 2;
    const b = pos.length / 3;
    pos.push(
      Math.cos(a0) * rBase, 0, Math.sin(a0) * rBase,
      Math.cos(a2) * rBase, 0, Math.sin(a2) * rBase,
      Math.cos(a1) * rTip, 0.24, Math.sin(a1) * rTip,
    );
    const nx = Math.cos(a1);
    const nz = Math.sin(a1);
    norm.push(nx, 0.45, nz, nx, 0.45, nz, nx, 0.6, nz);
    uv.push(0, 0, 1, 0, 0.5, 1);
    idx.push(b, b + 1, b + 2);
  }
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(idx),
  };
}

export const LUDO_TEXTURED_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;
uniform mat4 uViewProj;
uniform mat4 uModel;
out vec3 vNorm;
out vec2 vUv;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vNorm = normalize(mat3(uModel) * aNorm);
  vUv = aUv;
  gl_Position = uViewProj * wp;
}`;

export const LUDO_TEXTURED_FS = `#version 300 es
precision highp float;
in vec3 vNorm;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec4 uTint;
out vec4 outColor;
void main() {
  vec4 tex = texture(uTex, vUv) * uTint;
  vec3 n = normalize(vNorm);
  vec3 keyDir = normalize(vec3(0.45, 0.85, 0.35));
  float diff = max(dot(n, keyDir), 0.0);
  float hemi = 0.72 + 0.28 * n.y;
  float light = clamp(hemi * 0.66 + diff * 0.46, 0.42, 1.12);
  outColor = vec4(tex.rgb * light, tex.a);
}`;

export const LUDO_INSTANCED_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 3) in vec4 aInstPosRot;
layout(location = 4) in vec3 aInstScale;
layout(location = 5) in vec4 aInstColor;
uniform mat4 uViewProj;
out vec3 vWorldPos;
out vec3 vNorm;
out vec4 vColor;
void main() {
  float c = cos(aInstPosRot.w);
  float s = sin(aInstPosRot.w);
  vec3 sp = aPos * aInstScale;
  vec3 rp = vec3(sp.x * c + sp.z * s, sp.y, -sp.x * s + sp.z * c);
  vec3 wp = rp + aInstPosRot.xyz;
  vec3 rn = vec3(aNorm.x * c + aNorm.z * s, aNorm.y, -aNorm.x * s + aNorm.z * c);
  vWorldPos = wp;
  vNorm = normalize(rn);
  vColor = aInstColor;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

export const LUDO_INSTANCED_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNorm;
in vec4 vColor;
uniform vec3 uCamPos;
out vec4 outColor;
void main() {
  vec3 n = normalize(vNorm);
  vec3 v = normalize(uCamPos - vWorldPos);
  vec3 keyDir = normalize(vec3(0.45, 0.88, 0.42));
  vec3 fillDir = normalize(vec3(-0.6, 0.5, -0.5));
  float diff = max(dot(n, keyDir), 0.0);
  float fill = max(dot(n, fillDir), 0.0);
  vec3 halfV = normalize(keyDir + v);
  float spec = pow(max(dot(n, halfV), 0.0), 34.0) * 0.44;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 2.8) * 0.22;
  float hemi = 0.44 + 0.24 * max(n.y, -0.2);
  vec3 col = vColor.rgb * (hemi + diff * 0.62 + fill * 0.22) + vec3(spec + rim * 0.65);
  outColor = vec4(col, vColor.a);
}`;
