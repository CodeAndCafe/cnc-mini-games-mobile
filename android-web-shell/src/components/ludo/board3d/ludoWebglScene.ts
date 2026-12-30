import { getActiveHorsePose, type LudoVisualTimeline } from '../ludoAnimations';
import {
  computeBoardMetrics,
  getHorseFacingYaw,
  getTrackCellCoord,
  LUDO_BOARD_THEMES,
  LUDO_HOME_COORDS,
  LUDO_SEAT_VISUALS,
  resolveHorseCanvasPoint,
  resolvePathPointCanvas,
  type LudoBoardMetrics,
} from '../ludoBoardLayout';
import { LUDO_SEAT_ORDER, LUDO_SEAT_START, type LudoGameState } from '../ludoTypes';
import {
  computeLudoAtlasSignature,
  createLudoDiceAtlasCanvas,
  LUDO_ATLAS_SIZE,
  renderLudoBoardAtlas,
} from './ludoBoardAtlas';
import {
  buildLudoOrbitViewProj,
  createHorseCollarMesh,
  createLudoBoardTopMesh,
  createLudoBoxMesh,
  createLudoCrownMesh,
  createLudoCylinderMesh,
  createLudoDiceCubeMesh,
  createLudoOrbitScratch,
  createLudoRingMesh,
  createLudoStairTopsMesh,
  createSculptedHorseMesh,
  hexToRgba,
  LUDO_INSTANCED_FS,
  LUDO_INSTANCED_VS,
  LUDO_TEXTURED_FS,
  LUDO_TEXTURED_VS,
  mat4EulerTRS,
  mat4Identity,
  type LudoMeshData,
  type LudoOrbitCamera,
} from './ludoWebglGeometry';

interface GpuMesh {
  vao: WebGLVertexArrayObject;
  vboPos: WebGLBuffer;
  vboNorm: WebGLBuffer;
  vboUv: WebGLBuffer;
  ibo: WebGLBuffer;
  instVbo?: WebGLBuffer;
  indexCount: number;
}

const MAX_INSTANCES = 196;
const INSTANCE_STRIDE_FLOATS = 11; // pos3 + rotY1 + scale3 + color4
const BOARD_WORLD_HALF = 5.0;

export function canvasToWorldXZ(x: number, y: number, metrics: LudoBoardMetrics): { x: number; z: number } {
  const u = x / Math.max(1, metrics.size);
  const v = y / Math.max(1, metrics.size);
  return {
    x: (u - 0.5) * (BOARD_WORLD_HALF * 2),
    z: (v - 0.5) * (BOARD_WORLD_HALF * 2),
  };
}

export function worldXZToCanvas(wx: number, wz: number, metrics: LudoBoardMetrics): { x: number; y: number } {
  return {
    x: (wx / (BOARD_WORLD_HALF * 2) + 0.5) * metrics.size,
    y: (wz / (BOARD_WORLD_HALF * 2) + 0.5) * metrics.size,
  };
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function createGpuMesh(gl: WebGL2RenderingContext, mesh: LudoMeshData, instanced: boolean): GpuMesh | null {
  const vao = gl.createVertexArray();
  const vboPos = gl.createBuffer();
  const vboNorm = gl.createBuffer();
  const vboUv = gl.createBuffer();
  const ibo = gl.createBuffer();
  if (!vao || !vboPos || !vboNorm || !vboUv || !ibo) return null;

  gl.bindVertexArray(vao);

  gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, vboNorm);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, vboUv);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

  let instVbo: WebGLBuffer | undefined;
  if (instanced) {
    const buf = gl.createBuffer();
    if (buf) {
      instVbo = buf;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, MAX_INSTANCES * INSTANCE_STRIDE_FLOATS * 4, gl.DYNAMIC_DRAW);
      const stride = INSTANCE_STRIDE_FLOATS * 4;
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 0);
      gl.vertexAttribDivisor(3, 1);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 3, gl.FLOAT, false, stride, 16);
      gl.vertexAttribDivisor(4, 1);
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 4, gl.FLOAT, false, stride, 28);
      gl.vertexAttribDivisor(5, 1);
    }
  }

  gl.bindVertexArray(null);
  return { vao, vboPos, vboNorm, vboUv, ibo, instVbo, indexCount: mesh.indices.length };
}

function createGlTexture(gl: WebGL2RenderingContext, src: TexImageSource | null, mipmap: boolean): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (src) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    if (mipmap) gl.generateMipmap(gl.TEXTURE_2D);
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

function dieRotationForValue(v: number): [number, number] {
  switch (v) {
    case 1: return [0, 0];
    case 6: return [Math.PI, 0];
    case 2: return [-Math.PI * 0.5, 0];
    case 5: return [Math.PI * 0.5, 0];
    case 3: return [0, Math.PI * 0.5];
    case 4: return [0, -Math.PI * 0.5];
    default: return [0, 0];
  }
}

export class LudoWebglScene {
  private gl: WebGL2RenderingContext;
  private texProg: WebGLProgram;
  private instProg: WebGLProgram;
  private boardTop: GpuMesh;
  private stairTopsMesh: GpuMesh;
  private boxMesh: GpuMesh;
  private cylMesh: GpuMesh;
  private ringMesh: GpuMesh;
  private diceMesh: GpuMesh;
  private horseMesh: GpuMesh;
  private collarMesh: GpuMesh;
  private crownMesh: GpuMesh;
  private boardTex: WebGLTexture;
  private diceTex: WebGLTexture;
  private atlasCanvas: HTMLCanvasElement | null = null;
  private atlasSig = '';

  private uTexVP: WebGLUniformLocation | null;
  private uTexModel: WebGLUniformLocation | null;
  private uTexSampler: WebGLUniformLocation | null;
  private uTexTint: WebGLUniformLocation | null;
  private uInstVP: WebGLUniformLocation | null;
  private uInstCamPos: WebGLUniformLocation | null;

  private orbitScratch = createLudoOrbitScratch();
  private identityMat = mat4Identity();
  private dieMat = new Float32Array(16);
  private instBuf = new Float32Array(MAX_INSTANCES * INSTANCE_STRIDE_FLOATS);
  private instCount = 0;

  static create(canvas: HTMLCanvasElement): LudoWebglScene | null {
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      powerPreference: 'default',
    });
    if (!gl || typeof gl.createShader !== 'function' || typeof gl.createVertexArray !== 'function') {
      return null;
    }
    try {
      return new LudoWebglScene(gl);
    } catch {
      return null;
    }
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const texProg = linkProgram(gl, LUDO_TEXTURED_VS, LUDO_TEXTURED_FS);
    const instProg = linkProgram(gl, LUDO_INSTANCED_VS, LUDO_INSTANCED_FS);
    if (!texProg || !instProg) throw new Error('ludo_webgl_shader_failed');
    this.texProg = texProg;
    this.instProg = instProg;

    const boardTop = createGpuMesh(gl, createLudoBoardTopMesh(), false);
    const stairTopsMesh = createGpuMesh(
      gl,
      createLudoStairTopsMesh(
        LUDO_SEAT_ORDER.map((s) => LUDO_HOME_COORDS[s]),
        LUDO_ATLAS_SIZE,
      ),
      false,
    );
    const boxMesh = createGpuMesh(gl, createLudoBoxMesh(), true);
    const cylMesh = createGpuMesh(gl, createLudoCylinderMesh(18), true);
    const ringMesh = createGpuMesh(gl, createLudoRingMesh(0.7, 1.0, 26), true);
    const diceMesh = createGpuMesh(gl, createLudoDiceCubeMesh(), false);
    const horseMesh = createGpuMesh(gl, createSculptedHorseMesh(), true);
    const collarMesh = createGpuMesh(gl, createHorseCollarMesh(), true);
    const crownMesh = createGpuMesh(gl, createLudoCrownMesh(), true);
    const boardTex = createGlTexture(gl, null, true);
    const diceTex = createGlTexture(gl, createLudoDiceAtlasCanvas(), false);
    if (
      !boardTop || !stairTopsMesh || !boxMesh || !cylMesh || !ringMesh || !diceMesh ||
      !horseMesh || !collarMesh || !crownMesh || !boardTex || !diceTex
    ) {
      throw new Error('ludo_webgl_mesh_failed');
    }

    this.boardTop = boardTop;
    this.stairTopsMesh = stairTopsMesh;
    this.boxMesh = boxMesh;
    this.cylMesh = cylMesh;
    this.ringMesh = ringMesh;
    this.diceMesh = diceMesh;
    this.horseMesh = horseMesh;
    this.collarMesh = collarMesh;
    this.crownMesh = crownMesh;
    this.boardTex = boardTex;
    this.diceTex = diceTex;

    this.uTexVP = gl.getUniformLocation(texProg, 'uViewProj');
    this.uTexModel = gl.getUniformLocation(texProg, 'uModel');
    this.uTexSampler = gl.getUniformLocation(texProg, 'uTex');
    this.uTexTint = gl.getUniformLocation(texProg, 'uTint');
    this.uInstVP = gl.getUniformLocation(instProg, 'uViewProj');
    this.uInstCamPos = gl.getUniformLocation(instProg, 'uCamPos');
  }

  private pushInst(
    x: number,
    y: number,
    z: number,
    rotY: number,
    sx: number,
    sy: number,
    sz: number,
    rgba: [number, number, number, number],
  ): void {
    if (this.instCount >= MAX_INSTANCES) return;
    const o = this.instCount * INSTANCE_STRIDE_FLOATS;
    this.instBuf[o] = x;
    this.instBuf[o + 1] = y;
    this.instBuf[o + 2] = z;
    this.instBuf[o + 3] = rotY;
    this.instBuf[o + 4] = sx;
    this.instBuf[o + 5] = sy;
    this.instBuf[o + 6] = sz;
    this.instBuf[o + 7] = rgba[0];
    this.instBuf[o + 8] = rgba[1];
    this.instBuf[o + 9] = rgba[2];
    this.instBuf[o + 10] = rgba[3];
    this.instCount += 1;
  }

  private flushInst(mesh: GpuMesh): void {
    if (this.instCount === 0 || !mesh.instVbo) return;
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instBuf.subarray(0, this.instCount * INSTANCE_STRIDE_FLOATS));
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, this.instCount);
    this.instCount = 0;
  }

  private ensureAtlas(state: LudoGameState, localActorId: string): void {
    const sig = computeLudoAtlasSignature(state, localActorId);
    if (sig === this.atlasSig) return;
    const canvas = renderLudoBoardAtlas(state, localActorId, this.atlasCanvas);
    if (!canvas) return;
    this.atlasCanvas = canvas;
    this.atlasSig = sig;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.boardTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  render(
    width: number,
    height: number,
    cam: LudoOrbitCamera,
    state: LudoGameState,
    timeline: LudoVisualTimeline,
    localActorId: string,
    selectedMoveId: string | null,
    hoveredHorseIndex: number | null,
    reducedMotion: boolean,
  ): void {
    const gl = this.gl;
    const metrics = computeBoardMetrics(LUDO_ATLAS_SIZE, LUDO_ATLAS_SIZE);
    const palette = LUDO_BOARD_THEMES[state.boardTheme] ?? LUDO_BOARD_THEMES.royal_wood;
    const cellWorld = (metrics.cellSize / LUDO_ATLAS_SIZE) * (BOARD_WORLD_HALF * 2);

    this.ensureAtlas(state, localActorId);

    const bgRgba = hexToRgba(palette.frameOuter, 1);
    gl.viewport(0, 0, width, height);
    gl.clearColor(bgRgba[0] * 0.55, bgRgba[1] * 0.55, bgRgba[2] * 0.55, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const aspect = width / Math.max(1, height);
    const orbit = buildLudoOrbitViewProj(cam, aspect, this.orbitScratch);
    const vp = orbit.viewProj;

    // 1. Textured 1024px Canonical Vietnamese Board Surface + Elevated 1..6 Stair Top Numerals
    gl.useProgram(this.texProg);
    gl.uniformMatrix4fv(this.uTexVP, false, vp);
    gl.uniformMatrix4fv(this.uTexModel, false, this.identityMat);
    gl.uniform4f(this.uTexTint, 1, 1, 1, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.boardTex);
    gl.uniform1i(this.uTexSampler, 0);
    gl.bindVertexArray(this.boardTop.vao);
    gl.drawElements(gl.TRIANGLES, this.boardTop.indexCount, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(this.stairTopsMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.stairTopsMesh.indexCount, gl.UNSIGNED_SHORT, 0);

    // 2. Instanced 3D Architecture (Wooden Plinth, Brass Trim, 3D Stepped Home Stairs 1..6)
    gl.useProgram(this.instProg);
    gl.uniformMatrix4fv(this.uInstVP, false, vp);
    gl.uniform3f(this.uInstCamPos, orbit.eye[0], orbit.eye[1], orbit.eye[2]);

    // Beveled mahogany wooden plinth + brass border inlay
    this.pushInst(0, -0.26, 0, 0, 10.42, 0.5, 10.42, hexToRgba(palette.frameInner, 1));
    this.pushInst(0, -0.46, 0, 0, 10.72, 0.22, 10.72, hexToRgba(palette.frameOuter, 1));
    const brass = hexToRgba(palette.frameTrim, 1);
    this.pushInst(0, -0.02, -5.18, 0, 10.46, 0.08, 0.1, brass);
    this.pushInst(0, -0.02, 5.18, 0, 10.46, 0.08, 0.1, brass);
    this.pushInst(-5.18, -0.02, 0, 0, 0.1, 0.08, 10.46, brass);
    this.pushInst(5.18, -0.02, 0, 0, 0.1, 0.08, 10.46, brass);

    // 3D Stepped Home Staircases (1 -> 6 ascending toward center courtyard!)
    for (const seat of LUDO_SEAT_ORDER) {
      const vis = LUDO_SEAT_VISUALS[seat];
      const baseCol = hexToRgba(vis.fill, 0.94);
      const coords = LUDO_HOME_COORDS[seat];
      for (let idx = 0; idx < coords.length; idx += 1) {
        const rank = idx + 1;
        const c = coords[idx];
        const cx = metrics.pad + (c.col + 0.5) * metrics.cellSize;
        const cy = metrics.pad + (c.row + 0.5) * metrics.cellSize;
        const wpt = canvasToWorldXZ(cx, cy, metrics);
        const stairH = 0.045 + rank * 0.036;
        const flash = timeline.stairFlashes.find((f) => f.seatColor === seat && f.homeRank === rank);
        const col: [number, number, number, number] = flash
          ? [0.99, 0.92, 0.52, 1]
          : baseCol;
        this.pushInst(wpt.x, stairH * 0.5, wpt.z, 0, cellWorld * 0.88, stairH, cellWorld * 0.88, col);
      }
    }

    // 3D Particles (spark cubes on capture/crown/bonus)
    for (const pt of timeline.particles) {
      if (pt.shape === 'ring') continue;
      const wpt = canvasToWorldXZ(pt.x, pt.y, metrics);
      const rise = Math.max(0.08, (1 - pt.life / Math.max(0.05, pt.maxLife)) * 1.15);
      const sz = Math.max(0.07, (pt.size / LUDO_ATLAS_SIZE) * 14);
      this.pushInst(wpt.x, rise, wpt.z, pt.rotation, sz, sz, sz, hexToRgba(pt.color, pt.alpha));
    }
    this.flushInst(this.boxMesh);

    // 3. Central Trophy Courtyard Pedestal & AO Contact Shadows for all horses
    this.pushInst(0, 0.0, 0, 0, cellWorld * 1.55, 0.06, cellWorld * 1.55, hexToRgba(palette.centerBg, 0.95));
    this.pushInst(0, 0.06, 0, 0, cellWorld * 1.25, 0.03, cellWorld * 1.25, hexToRgba(palette.centerRing, 0.82));

    const localPlayer = state.players.find((p) => p.id === localActorId);
    const isMySelecting =
      state.phase === 'selecting' && state.currentPlayerId === localActorId && Boolean(localPlayer);
    const movableSet = new Set(isMySelecting ? state.legalMoves.map((m) => m.horseIndex) : []);

    const tileGroups = new Map<string, string[]>();
    for (const p of state.players) {
      for (const h of p.horses) {
        if (h.zone === 'track') {
          const key = `t_${h.trackPos}`;
          const list = tileGroups.get(key) ?? [];
          list.push(`${p.id}_${h.index}`);
          tileGroups.set(key, list);
        }
      }
    }

    interface HorseRenderEntry {
      wx: number;
      wy: number;
      wz: number;
      yaw: number;
      sx: number;
      sy: number;
      sz: number;
      color: [number, number, number, number];
      movable: boolean;
      selected: boolean;
      locked: boolean;
      shielded: boolean;
      baseGroundY: number;
      seatGlow: [number, number, number, number];
    }
    const horses: HorseRenderEntry[] = [];
    const horseScale = cellWorld * 0.92;

    for (const p of state.players) {
      const vis = LUDO_SEAT_VISUALS[p.seatColor];
      const rgba = hexToRgba(vis.fill, 1);
      const glowRgba = hexToRgba(vis.light, 0.92);
      for (const h of p.horses) {
        const animPose = getActiveHorsePose(timeline, p.id, h.index, metrics);
        const isMovable = isMySelecting && p.id === localActorId && movableSet.has(h.index);
        const isSelected =
          isMovable &&
          (hoveredHorseIndex === h.index ||
            state.legalMoves.some((m) => m.id === selectedMoveId && m.horseIndex === h.index));
        const yaw = getHorseFacingYaw(h, p.seatColor);

        if (animPose) {
          const wpt = canvasToWorldXZ(animPose.x, animPose.y, metrics);
          const liftWorld = (animPose.liftZ / metrics.cellSize) * cellWorld * 1.1;
          horses.push({
            wx: wpt.x,
            wy: liftWorld,
            wz: wpt.z,
            yaw: yaw + animPose.rotation,
            sx: horseScale * animPose.scaleX,
            sy: horseScale * animPose.scaleY,
            sz: horseScale * animPose.scaleX,
            color: rgba,
            movable: false,
            selected: false,
            locked: h.locked,
            shielded: h.shielded,
            baseGroundY: 0.01,
            seatGlow: glowRgba,
          });
          this.pushInst(wpt.x, 0.01, wpt.z, 0, cellWorld * 0.62, 0.01, cellWorld * 0.62, [0.02, 0.04, 0.09, 0.46]);
          continue;
        }

        const gKey = h.zone === 'track' ? `t_${h.trackPos}` : '';
        const group = gKey ? tileGroups.get(gKey) : undefined;
        const idxInGroup = group ? Math.max(0, group.indexOf(`${p.id}_${h.index}`)) : 0;
        const pt = resolveHorseCanvasPoint(h, p.seatColor, metrics, idxInGroup, group?.length ?? 1);
        const wpt = canvasToWorldXZ(pt.x, pt.y, metrics);
        const stairY = h.zone === 'home' ? 0.045 + h.homeRank * 0.036 : 0.008;
        const idleBob = reducedMotion
          ? 0
          : isMovable
            ? Math.abs(Math.sin(timeline.clockSec * 5.2 + h.index)) * 0.16
            : Math.sin(timeline.clockSec * 2.4 + h.index * 1.3 + p.seatIndex) * 0.012;

        horses.push({
          wx: wpt.x,
          wy: stairY + Math.max(0, idleBob),
          wz: wpt.z,
          yaw,
          sx: horseScale,
          sy: horseScale,
          sz: horseScale,
          color: rgba,
          movable: isMovable,
          selected: isSelected,
          locked: h.locked,
          shielded: h.shielded,
          baseGroundY: stairY + 0.006,
          seatGlow: glowRgba,
        });
        this.pushInst(wpt.x, stairY + 0.004, wpt.z, 0, cellWorld * 0.66, 0.01, cellWorld * 0.66, [0.02, 0.04, 0.09, 0.42]);
      }
    }
    this.flushInst(this.cylMesh);

    // 4. 3D Embossed Bold Spawn Pads + Movable Halos + Target Beacons + Shockwave Rings
    for (const seat of LUDO_SEAT_ORDER) {
      const c = getTrackCellCoord(LUDO_SEAT_START[seat]);
      const wpt = canvasToWorldXZ(
        metrics.pad + (c.col + 0.5) * metrics.cellSize,
        metrics.pad + (c.row + 0.5) * metrics.cellSize,
        metrics,
      );
      this.pushInst(wpt.x, 0.018, wpt.z, 0, cellWorld * 0.45, 1, cellWorld * 0.45, hexToRgba(LUDO_SEAT_VISUALS[seat].fill, 0.92));
    }

    if (state.phase === 'rolling' && state.currentPlayerId === localActorId) {
      const pulse = 1 + 0.12 * Math.sin(timeline.clockSec * 5.2);
      this.pushInst(0, 0.095, 0, 0, cellWorld * 0.88 * pulse, 1, cellWorld * 0.88 * pulse, [0.99, 0.88, 0.3, 0.9]);
    }

    if (isMySelecting && localPlayer) {
      const preview =
        state.legalMoves.find((m) => m.id === selectedMoveId) ??
        (hoveredHorseIndex !== null
          ? state.legalMoves.find((m) => m.horseIndex === hoveredHorseIndex)
          : undefined) ??
        (state.legalMoves.length === 1 ? state.legalMoves[0] : undefined);
      if (preview && preview.path.length > 0) {
        const pulse = 0.9 + 0.18 * Math.sin(timeline.clockSec * 7);
        // Pulsing crimson 3D target rings over EVERY pass-through sweep victim along the path!
        if (preview.captureTargets && preview.captureTargets.length > 0) {
          for (const ct of preview.captureTargets) {
            const cPt = resolvePathPointCanvas(
              { zone: 'track', trackPos: ct.trackPos },
              metrics,
              localPlayer.seatColor,
            );
            const wCap = canvasToWorldXZ(cPt.x, cPt.y, metrics);
            this.pushInst(
              wCap.x,
              0.032,
              wCap.z,
              0,
              cellWorld * 0.58 * pulse,
              1,
              cellWorld * 0.58 * pulse,
              [0.95, 0.14, 0.3, 0.96],
            );
          }
        }
        const destNode = preview.path[preview.path.length - 1];
        const destPt = resolvePathPointCanvas(destNode, metrics, localPlayer.seatColor, preview.horseIndex);
        const wDest = canvasToWorldXZ(destPt.x, destPt.y, metrics);
        const destY = destNode.zone === 'home' && destNode.homeRank ? 0.055 + destNode.homeRank * 0.036 : 0.025;
        const bCol: [number, number, number, number] = preview.willCapture
          ? [0.94, 0.18, 0.32, 0.95]
          : preview.willCrown
            ? [0.96, 0.78, 0.12, 0.95]
            : [0.06, 0.82, 0.54, 0.95];
        this.pushInst(wDest.x, destY, wDest.z, 0, cellWorld * 0.56 * pulse, 1, cellWorld * 0.56 * pulse, bCol);
      }
    }

    for (const h of horses) {
      if (h.movable) {
        const pulse = 0.92 + 0.15 * Math.sin(timeline.clockSec * 6.2);
        const col: [number, number, number, number] = h.selected ? [0.99, 0.93, 0.45, 0.98] : h.seatGlow;
        this.pushInst(h.wx, h.baseGroundY + 0.01, h.wz, 0, cellWorld * 0.54 * pulse, 1, cellWorld * 0.54 * pulse, col);
      }
      if (h.shielded) {
        this.pushInst(h.wx, h.wy + 0.32, h.wz, 0, cellWorld * 0.48, 1, cellWorld * 0.48, [0.14, 0.84, 0.94, 0.92]);
      }
    }
    for (const pt of timeline.particles) {
      if (pt.shape !== 'ring') continue;
      const wpt = canvasToWorldXZ(pt.x, pt.y, metrics);
      const expand = 0.4 + (pt.life / Math.max(0.05, pt.maxLife)) * 1.4;
      this.pushInst(wpt.x, 0.04, wpt.z, 0, expand, 1, expand, hexToRgba(pt.color, pt.alpha));
    }
    this.flushInst(this.ringMesh);

    // 5. Sculpted 3D Chess-Knight Horse Figurines!
    for (const h of horses) {
      this.pushInst(h.wx, h.wy, h.wz, h.yaw, h.sx, h.sy, h.sz, h.color);
    }
    this.flushInst(this.horseMesh);

    // 6. Metallic Gold Collar Rings around each 3D Horse Pedestal
    const goldCollar: [number, number, number, number] = [0.95, 0.78, 0.22, 1];
    for (const h of horses) {
      this.pushInst(h.wx, h.wy, h.wz, h.yaw, h.sx, h.sy, h.sz, goldCollar);
    }
    this.flushInst(this.collarMesh);

    // 7. Royal Golden Crowns above locked horses (steps 3..6)
    const crownBob = Math.sin(timeline.clockSec * 4.2) * 0.05;
    for (const h of horses) {
      if (!h.locked) continue;
      this.pushInst(
        h.wx,
        h.wy + h.sy * 1.28 + crownBob,
        h.wz,
        timeline.clockSec * 1.4,
        h.sx * 0.95,
        h.sy * 0.95,
        h.sz * 0.95,
        [0.98, 0.84, 0.18, 1],
      );
    }
    this.flushInst(this.crownMesh);

    // 8. 3D Tumbling Ivory Dice over the Center Courtyard
    const diceAnim = timeline.activeDice;
    const diceVals = diceAnim ? diceAnim.displayDice : state.dice;
    if (diceVals.length > 0) {
      gl.useProgram(this.texProg);
      gl.uniformMatrix4fv(this.uTexVP, false, vp);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.diceTex);
      gl.uniform1i(this.uTexSampler, 0);
      gl.bindVertexArray(this.diceMesh.vao);

      const dieSize = cellWorld * 0.84;
      const gap = diceVals.length === 2 ? dieSize * 0.76 : 0;
      const isSpecial = diceAnim ? diceAnim.isDouble || diceAnim.isOneSix : false;

      for (let i = 0; i < diceVals.length; i += 1) {
        const [rxTarget, rzTarget] = dieRotationForValue(diceVals[i]);
        let dx = diceVals.length === 2 ? (i === 0 ? -gap : gap) : 0;
        let dy = 0.09 + dieSize * 0.5;
        let rx = rxTarget;
        let ry = i === 0 ? 0.18 : -0.22;
        let rz = rzTarget;

        if (diceAnim) {
          const t = Math.min(1, diceAnim.elapsed / Math.max(0.01, diceAnim.duration));
          const decay = Math.pow(1 - t, 1.35);
          dy += Math.abs(Math.sin(t * Math.PI * 3)) * decay * 1.9;
          dx += (1 - t) * (i === 0 ? -0.55 : 0.55);
          rx += (1 - t) * Math.PI * 4.5;
          ry += (1 - t) * Math.PI * (i === 0 ? 3.5 : -3.5);
          rz += (1 - t) * Math.PI * 2.5;
        }

        const used = !diceAnim && state.diceUsed[i];
        mat4EulerTRS(dx, dy, 0, rx, ry, rz, dieSize, dieSize, dieSize, this.dieMat);
        gl.uniformMatrix4fv(this.uTexModel, false, this.dieMat);
        if (isSpecial) gl.uniform4f(this.uTexTint, 1.0, 0.94, 0.65, 1.0);
        else if (used) gl.uniform4f(this.uTexTint, 0.72, 0.75, 0.82, 0.7);
        else gl.uniform4f(this.uTexTint, 1, 1, 1, 1);
        gl.drawElements(gl.TRIANGLES, this.diceMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      }
    }

    gl.bindVertexArray(null);
  }

  dispose(): void {
    const gl = this.gl;
    const meshes = [
      this.boardTop, this.stairTopsMesh, this.boxMesh, this.cylMesh, this.ringMesh,
      this.diceMesh, this.horseMesh, this.collarMesh, this.crownMesh,
    ];
    for (const m of meshes) {
      gl.deleteVertexArray(m.vao);
      gl.deleteBuffer(m.vboPos);
      gl.deleteBuffer(m.vboNorm);
      gl.deleteBuffer(m.vboUv);
      gl.deleteBuffer(m.ibo);
      if (m.instVbo) gl.deleteBuffer(m.instVbo);
    }
    gl.deleteTexture(this.boardTex);
    gl.deleteTexture(this.diceTex);
    gl.deleteProgram(this.texProg);
    gl.deleteProgram(this.instProg);
  }
}
