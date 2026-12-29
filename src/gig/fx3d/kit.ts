// Building blocks for the Gig themes' 3D scenes (three.js, drawn in fx3d/sceneWorker.ts). Everything here is
// chosen to be cheap on a laptop: instanced shapes, light drawn as soft textures and cones instead of real
// bloom, floors that shine by drawing the scene upside down under them, particles moved on the GPU.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, CustomBlending, DoubleSide, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor,
  PlaneGeometry, PMREMGenerator, Points, Quaternion, Scene, ShaderMaterial, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { BufferGeometry as Geometry, Material, MeshStandardMaterialParameters, Object3D, WebGLRenderer } from 'three'

/** The same "random" numbers every time, so a scene always looks as it was composed. */
export function seeded(seed: number) {
  let a = seed
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return (lo = 0, hi = 1) => lo + next() * (hi - lo)
}

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
/** Smooth hills, -1 to 1. */
export function noise(x: number, y: number): number {
  let v = 0
  let a = 0.55
  for (let o = 0; o < 4; o++) {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const fx = x - ix
    const fy = y - iy
    const u = fx * fx * (3 - 2 * fx)
    const w = fy * fy * (3 - 2 * fy)
    v += a * ((hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u) * (1 - w) + (hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u) * w)
    x = x * 2.03 + 7.1
    y = y * 2.03 + 3.7
    a *= 0.5
  }
  return v * 2 - 1
}

export const std = (color: string, p: MeshStandardMaterialParameters = {}) => new MeshStandardMaterial({ color, roughness: 0.6, ...p })
export const flat = (color: string, k = 1) => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), toneMapped: false })
export const mesh = (g: Geometry, m: Material, x = 0, y = 0, z = 0) => {
  const o = new Mesh(g, m)
  o.position.set(x, y, z)
  return o
}

export interface Put {
  x: number
  y: number
  z: number
  s?: number
  sy?: number
  ry?: number
  color?: string
}
/** Many copies of one shape in one draw call. */
export function many(g: Geometry, m: Material, at: Put[]) {
  const o = new InstancedMesh(g, m, at.length)
  const mat = new Matrix4()
  const q = new Quaternion()
  const up = new Vector3(0, 1, 0)
  at.forEach((p, i) => {
    const s = p.s ?? 1
    o.setMatrixAt(i, mat.compose(new Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.ry ?? 0), new Vector3(s, s * (p.sy ?? 1), s)))
    if (p.color) o.setColorAt(i, new Color(p.color))
  })
  o.frustumCulled = false
  return o
}

/** Joins the still parts of an object into one shape per material: a hundred small draws become a handful.
 *  Instanced shapes keep their own draw. */
export function bake(root: Object3D): Group {
  const out = new Group()
  const byLook = new Map<string, { m: Material; g: Geometry[] }>()
  root.updateMatrixWorld(true)
  root.traverse((o) => {
    if (o instanceof InstancedMesh) {
      const c = o.clone()
      o.matrixWorld.decompose(c.position, c.quaternion, c.scale)
      out.add(c)
      return
    }
    if (!(o instanceof Mesh)) return
    const m = o.material as MeshStandardMaterial
    const look = [m.type, m.color?.getHexString(), Math.max(m.color?.r ?? 0, m.color?.g ?? 0, m.color?.b ?? 0).toFixed(3), m.roughness, m.metalness, m.side, m.flatShading, m.toneMapped].join()
    const src = o.geometry as Geometry
    const g = src.index ? src.toNonIndexed() : src.clone()
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    g.applyMatrix4(o.matrixWorld)
    const at = byLook.get(look) ?? { m, g: [] }
    at.g.push(g)
    byLook.set(look, at)
  })
  for (const { m, g } of byLook.values()) out.add(new Mesh(mergeGeometries(g), m))
  return out
}

/** Ground raised by `height(x, z)`, facing up. */
export function terrain(w: number, d: number, nx: number, nz: number, height: (x: number, z: number) => number, x0 = 0, z0 = 0) {
  const g = new PlaneGeometry(w, d, nx, nz)
  g.rotateX(-Math.PI / 2)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + x0, height(p.getX(i) + x0, p.getZ(i) + z0), p.getZ(i) + z0)
  g.computeVertexNormals()
  return g
}

/** What shiny things reflect: a dark room with these lamps ([colour, strength, x, y, z, width, height]). */
export function reflections(renderer: WebGLRenderer, scene: Scene, base: string, lamps: [string, number, number, number, number, number, number][]) {
  const room = new Scene()
  room.background = new Color(base)
  for (const [c, k, x, y, z, w, h] of lamps) {
    const q = mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(c).multiplyScalar(k), side: DoubleSide }), x, y, z)
    q.lookAt(0, 0, 0)
    room.add(q)
  }
  const pm = new PMREMGenerator(renderer)
  scene.environment = pm.fromScene(room, 0.03).texture
  pm.dispose()
}

/** Soft discs of light in one draw call: lamps, flares, spots on a floor (`facing` false lies flat). */
export function discs(n: number, facing = true, fragment = 'a = pow(max(0., 1. - d), 2.2) + smoothstep(.22, .1, d) * .8;') {
  const g = new InstancedBufferGeometry()
  const plane = new PlaneGeometry(1, 1)
  g.index = plane.index
  g.setAttribute('position', plane.getAttribute('position'))
  g.setAttribute('uv', plane.getAttribute('uv'))
  const pos = new InstancedBufferAttribute(new Float32Array(n * 4), 4)
  const col = new InstancedBufferAttribute(new Float32Array(n * 4), 4)
  g.setAttribute('iPos', pos)
  g.setAttribute('iCol', col)
  g.instanceCount = n
  const mat = new ShaderMaterial({
    uniforms: { uAdd: { value: 1 }, uK: { value: 1 } },
    vertexShader: `attribute vec4 iPos; attribute vec4 iCol; varying vec2 vUv; varying vec4 vCol; varying float vFar;
      void main() { vUv = uv * 2. - 1.; vCol = iCol;
        vec4 mv = ${facing ? 'modelViewMatrix * vec4(iPos.xyz, 1.) + vec4(position.xy * iPos.w, 0., 0.)' : 'modelViewMatrix * vec4(iPos.xyz + vec3(position.x, 0., -position.y) * iPos.w, 1.)'};
        vFar = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uAdd, uK; varying vec2 vUv; varying vec4 vCol; varying float vFar;
      void main() { float d = length(vUv); float a = 0.; vec3 col = vCol.rgb; ${fragment}
        a *= vCol.a * uK; if (a < .003) discard; gl_FragColor = vec4(col * a, a * (1. - uAdd));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, side: DoubleSide,
  })
  const o = new Mesh(g, mat)
  o.frustumCulled = false
  o.renderOrder = 5
  const c = new Color()
  return {
    mesh: o, mat, pos, col,
    set(i: number, x: number, y: number, z: number, size: number, color: string | Color, a: number) {
      pos.setXYZW(i, x, y, z, size)
      c.set(color)
      col.setXYZW(i, c.r, c.g, c.b, a)
      pos.needsUpdate = col.needsUpdate = true
    },
    alpha(i: number, a: number) {
      col.setW(i, a)
      col.needsUpdate = true
    },
  }
}

/** A beam of light through haze: a cone from its origin down (-y), soft at the edges and fading with length. */
export function beam(color: string, length: number, radius: number, strength = 0.5) {
  const g = new ConeGeometry(radius, length, 40, 1, true)
  g.translate(0, -length / 2, 0)
  const mat = new ShaderMaterial({
    uniforms: { uC: { value: new Color(color) }, uK: { value: strength } },
    vertexShader: `varying float vY, vH; varying vec3 vN, vV; void main() { vH = (modelMatrix * vec4(position, 1.)).y; vY = -position.y / ${length.toFixed(2)}; vec4 mv = modelViewMatrix * vec4(position, 1.);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uK; varying float vY, vH; varying vec3 vN, vV; void main() {
      float a = pow(abs(dot(normalize(vN), normalize(vV))), 2.6) * pow(1. - vY, 1.3) * smoothstep(0., .03, vY) * smoothstep(0., 1.8, abs(vH)); gl_FragColor = vec4(uC * a * uK, 1.);
      #include <colorspace_fragment>
    }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  })
  const o = new Mesh(g, mat)
  o.renderOrder = 4
  return { mesh: o, k: mat.uniforms.uK as { value: number }, color: mat.uniforms.uC.value as Color }
}

/** Dust, snow, embers, stars: points that drift through a box and come back in on the other side. */
export function particles(n: number, r: ReturnType<typeof seeded>, o: { box: [number, number, number]; at?: [number, number, number]; v: [number, number, number]; size: number; color: string; a: number; sway?: number; twinkle?: number; colors?: string[] }) {
  const g = new BufferGeometry()
  const p = new Float32Array(n * 3)
  const c = new Float32Array(n * 3)
  const s = new Float32Array(n)
  const col = new Color()
  for (let i = 0; i < n; i++) {
    p.set([r(0, o.box[0]), r(0, o.box[1]), r(0, o.box[2])], i * 3)
    col.set(o.colors ? o.colors[Math.floor(r(0, o.colors.length))] : o.color)
    c.set([col.r, col.g, col.b], i * 3)
    s[i] = r(0.45, 1.4)
  }
  g.setAttribute('position', new BufferAttribute(p, 3))
  g.setAttribute('aCol', new BufferAttribute(c, 3))
  g.setAttribute('aS', new BufferAttribute(s, 1))
  const at = o.at ?? [0, 0, 0]
  const mat = new ShaderMaterial({
    uniforms: { uT: { value: 0 }, uPx: { value: 1 }, uK: { value: o.a }, uBox: { value: new Vector3(...o.box) }, uV: { value: new Vector3(...o.v) }, uAt: { value: new Vector3(at[0] - o.box[0] / 2, at[1], at[2] - o.box[2] / 2) } },
    vertexShader: `uniform float uT, uPx; uniform vec3 uBox, uV, uAt; attribute vec3 aCol; attribute float aS; varying vec3 vC; varying float vA;
      void main() { float k = position.x * 9.1 + position.z * 3.3; vec3 p = position + uV * uT * (.6 + .5 * aS); p.xz += ${(o.sway ?? 0).toFixed(2)} * vec2(sin(uT * .7 + k), cos(uT * .5 + k));
        p = mod(p, uBox) + uAt; vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        vC = aCol; vA = ${o.twinkle ? `mix(1., .5 + .5 * sin(uT * (1. + aS * 2.) + k), ${o.twinkle.toFixed(2)})` : '1.'} * smoothstep(.3, 1.5, -mv.z);
        gl_PointSize = clamp(uPx * ${o.size.toFixed(3)} * aS / max(.3, -mv.z), 1., 60.); }`,
    fragmentShader: `uniform float uK; varying vec3 vC; varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .2, d) * vA * uK; gl_FragColor = vec4(vC * a, 1.);
      #include <colorspace_fragment>
    }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  })
  const o3 = new Points(g, mat)
  o3.frustumCulled = false
  o3.renderOrder = 6
  return { mesh: o3, k: mat.uniforms.uK as { value: number }, mat }
}

/** A polished floor at y = 0: the objects drawn upside down below a floor you can partly see through. */
export function shinyFloor(scene: Scene, objects: Object3D[], color: string, opacity: number, size = 80) {
  const under = new Group()
  for (const o of objects) under.add(o.clone())
  under.scale.y = -1
  // Lights have to be drawn before the floor that covers them.
  under.traverse((o) => (o.renderOrder = 0))
  const f = mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ color, transparent: true, opacity }))
  f.rotation.x = -Math.PI / 2
  f.renderOrder = 1
  scene.add(under, f)
  return { under, floor: f }
}
