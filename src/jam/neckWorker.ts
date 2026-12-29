// The Jam tab's background: a guitar neck in a warm, dim room, in 3D (three.js), drawn in a worker on an
// OffscreenCanvas so the page and the audio never wait for it. The current chord's notes glow on the neck, the
// strings shake on each beat and on the notes you play.
// Kept light for a laptop: 30 frames a second, at most MAX_PIXELS, no shadow maps or full-screen effects (the
// glow is a texture, the reflections one small map made at the start), and it draws fewer pixels when frames
// come late.
import {
  AdditiveBlending, AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry,
  CustomBlending, DirectionalLight, DoubleSide, Fog, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Points, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, SpotLight, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { FRETS, SCALE_LEN, fretX, halfWidth, neckGlows, noteX, stringZ } from './neck'
import type { GlowKind, NeckMsg } from './neck'

const post = (m: unknown) => (self as unknown as Worker).postMessage(m)
const FPS = 30
const MAX_PIXELS = 1_700_000
const MIN_SCALE = 0.5
const NOTES = 6 * (FRETS + 1)

// The room by night (dark theme) and by day (light theme).
const NIGHT = { top: '#0f0d0a', mid: '#2b1d10', low: '#0c0a08', lamp: '#ffb45e', wood: '#ffffff', key: 5.2, fill: 0.25, env: 0.75, add: 1, bokeh: 0.4, dust: 0.75, beam: 0.16 }
const DAY = { top: '#f3ede2', mid: '#e9dcc4', low: '#efe8dc', lamp: '#fff3d6', wood: '#ffe2c0', key: 6.5, fill: 1.5, env: 1.3, add: 0, bokeh: 0.5, dust: 0.35, beam: 0.35 }
const GLOW: Record<GlowKind, [string, string]> = { root: ['#ff6a4d', '#d9452f'], tone: ['#ffb648', '#d98a12'], next: ['#3fe0b8', '#17856b'] }

let renderer: WebGLRenderer | null = null
let canvas: OffscreenCanvas
let W = 1
let H = 1
let DPR = 1
let scale = 1
let still = false
let light = false
let paused = false
let running = false
let focus = 0.6
let focusTo = 0.6
let level = 0
let levelTo = 0
let pulse = 0
let last = 0
let drawnAt = 0
let time = 0

const scene = new Scene()
const back = new Scene()
const camera = new PerspectiveCamera(34, 1, 0.1, 120)
const fog = new Fog('#1a130c', 11, 30)
scene.fog = fog

// ---- Textures, drawn once ---------------------------------------------------------------------------------
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

function paint(w: number, h: number, draw: (c: OffscreenCanvasRenderingContext2D) => void) {
  const o = new OffscreenCanvas(w, h)
  draw(o.getContext('2d')!)
  const t = new CanvasTexture(o)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Rosewood: long streaks along the neck, dark pores. */
const rosewood = () =>
  paint(2048, 256, (c) => {
    c.fillStyle = '#4a2b1c'
    c.fillRect(0, 0, 2048, 256)
    for (let i = 0; i < 420; i++) {
      const y = rnd(0, 256)
      c.strokeStyle = `rgba(${Math.random() < 0.6 ? '20,9,5' : '150,88,54'},${rnd(0.05, 0.28)})`
      c.lineWidth = rnd(0.5, 3.5)
      c.beginPath()
      c.moveTo(-10, y)
      c.bezierCurveTo(600, y + rnd(-16, 16), 1400, y + rnd(-16, 16), 2060, y + rnd(-10, 10))
      c.stroke()
    }
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = `rgba(10,4,2,${rnd(0.15, 0.5)})`
      c.fillRect(rnd(0, 2048), rnd(0, 256), rnd(6, 34), 1)
    }
  })

/** Figured maple for the neck and headstock. */
const maple = () =>
  paint(512, 128, (c) => {
    c.fillStyle = '#b9793a'
    c.fillRect(0, 0, 512, 128)
    for (let i = 0; i < 60; i++) {
      const g = c.createLinearGradient(0, 0, 0, 128)
      g.addColorStop(0, 'rgba(90,45,14,0)')
      g.addColorStop(0.5, `rgba(90,45,14,${rnd(0.05, 0.25)})`)
      g.addColorStop(1, 'rgba(90,45,14,0)')
      c.fillStyle = g
      c.fillRect(rnd(0, 512), 0, rnd(3, 14), 128)
    }
  })

// ---- Soft round lights: note glows and out-of-focus lamps -------------------------------------------------
/** Flat glowing discs, all in one draw call. uAdd 1 adds light (night); 0 lays colour over (day). */
function discs(n: number, facing: boolean, fragment: string) {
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
  const mesh = new Mesh(g, mat)
  mesh.frustumCulled = false
  return { mesh, mat, pos, col }
}

const glows = discs(
  NOTES,
  false,
  `float core = smoothstep(.3, .25, d); float halo = pow(max(0., 1. - d), 2.4);
   col = mix(col, vec3(1., .96, .88), core * .55 * smoothstep(.3, 0., d));
   a = max(core, halo * .62) * smoothstep(26., 12., vFar);`,
)
glows.mesh.renderOrder = 2
const bokeh = discs(
  46,
  true,
  `float edge = smoothstep(1., .8, d); a = edge * (.62 + .38 * smoothstep(.4, .85, d));`,
)

// ---- The room -----------------------------------------------------------------------------------------------
const sky = new ShaderMaterial({
  uniforms: { uTop: { value: new Color() }, uMid: { value: new Color() }, uLow: { value: new Color() }, uLamp: { value: new Color() }, uBeam: { value: 0.2 }, uT: { value: 0 }, uP: { value: 0 }, uF: { value: 0.6 }, uAsp: { value: 1.6 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy * 2., 1., 1.); }',
  fragmentShader: `uniform vec3 uTop, uMid, uLow, uLamp; uniform float uBeam, uT, uP, uF, uAsp; varying vec2 vUv;
    float beam(vec2 p, float x, float a, float w) { p.x -= x; float d = p.y + .12; float s = p.x * cos(a) - d * sin(a); float l = p.x * sin(a) + d * cos(a);
      return smoothstep(w * l + .02, 0., abs(s)) * smoothstep(1.25, .1, l) * step(0., l); }
    void main() { vec2 p = vec2(vUv.x, 1. - vUv.y); float y = p.y;
      vec3 c = mix(uTop, uMid, smoothstep(0., uF, y)); c = mix(c, uLow, smoothstep(uF, uF + .55, y));
      vec2 q = vec2(p.x * uAsp, y);
      float b = beam(q, .30 * uAsp, .30 + .05 * sin(uT * .13), .2) + beam(q, .62 * uAsp, -.18 + .06 * sin(uT * .1 + 2.), .16) + .8 * beam(q, .9 * uAsp, -.42 + .05 * sin(uT * .16 + 4.), .2);
      c = mix(c, uLamp, b * uBeam * (.75 + .5 * uP));
      float g = length(vec2((p.x - .72) * uAsp, (y - uF) * 1.7)); c = mix(c, uLamp, .2 * uBeam / .16 * .55 * exp(-g * g * 5.) * (.85 + .4 * uP));
      // A little noise so the soft gradients don't show bands.
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 200.;
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
  depthTest: false, depthWrite: false,
})
const skyMesh = new Mesh(new PlaneGeometry(1, 1), sky)
skyMesh.frustumCulled = false
skyMesh.renderOrder = -2
back.add(skyMesh, bokeh.mesh)
const lamps = Array.from({ length: 46 }, () => ({ x: rnd(-26, 12), y: rnd(-7, 9), z: rnd(-34, -15), s: rnd(0.4, 1.9), a: rnd(0.08, 0.55), w: rnd(0.15, 0.6), ph: rnd(0, 6.3), hue: Math.random() }))

const DUST = 90
const dustGeo = new BufferGeometry()
const dustPos = new Float32Array(DUST * 3)
for (let i = 0; i < DUST; i++) dustPos.set([rnd(0, 17), rnd(-1.5, 4.5), rnd(-5, 5)], i * 3)
dustGeo.setAttribute('position', new BufferAttribute(dustPos, 3))
const dustMat = new ShaderMaterial({
  uniforms: { uT: { value: 0 }, uC: { value: new Color() }, uK: { value: 0.7 }, uPx: { value: 1 } },
  vertexShader: `uniform float uT, uPx; varying float vA; void main() { vec3 p = position; float k = position.x * 7.3;
      p += vec3(sin(uT * .11 + k), sin(uT * .17 + k * 1.7), cos(uT * .13 + k * .6)) * .7;
      vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; vA = .35 + .65 * sin(uT * .6 + k) * sin(uT * .6 + k); gl_PointSize = uPx * (22. / max(1., -mv.z)); }`,
  fragmentShader: `uniform vec3 uC; uniform float uK; varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - d), 1.6) * vA * uK; gl_FragColor = vec4(uC, a);
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, blending: AdditiveBlending,
})
const dust = new Points(dustGeo, dustMat)
dust.frustumCulled = false
dust.renderOrder = 3

// ---- The neck -----------------------------------------------------------------------------------------------
const END = fretX(FRETS) + 0.35
const TOP = 0

/** A slab with the neck's taper: x from x0 to x1, its top at y, `round` pulls the lower edges in. */
function slab(x0: number, x1: number, y: number, thick: number, round = 1) {
  const g = new BoxGeometry(x1 - x0, thick, 2, 24, 1, 1)
  g.translate((x0 + x1) / 2, y - thick / 2, 0)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * halfWidth(Math.max(0, p.getX(i))) * (p.getY(i) < y - thick / 2 ? round : 1))
  g.computeVertexNormals()
  return g
}

const vibrate = Array.from({ length: 6 }, () => ({ amp: 0, from: 0, uAmp: { value: 0 }, uFrom: { value: 0 }, uPh: { value: 0 } }))
let woodMat: MeshStandardMaterial
let keyLight: SpotLight
let fill: AmbientLight
let rim: DirectionalLight
let front: DirectionalLight

function build() {
  const neck = new Group()
  woodMat = new MeshStandardMaterial({ map: rosewood(), roughness: 0.6, metalness: 0 })
  const mapleTex = maple()
  mapleTex.wrapS = RepeatWrapping
  const mapleMat = new MeshStandardMaterial({ map: mapleTex, roughness: 0.3 })
  neck.add(new Mesh(slab(0, END, TOP, 0.2), woodMat))
  neck.add(new Mesh(slab(-0.25, END + 3, TOP - 0.2, 0.75, 0.62), mapleMat))
  const steel = new MeshStandardMaterial({ color: '#d9d4ca', metalness: 1, roughness: 0.24 })
  const bone = new MeshStandardMaterial({ color: '#efe6d2', roughness: 0.4 })

  // Frets: one draw call. Each is a thin rounded bar across the board.
  const bar = new CylinderGeometry(0.052, 0.052, 1, 8)
  bar.rotateX(Math.PI / 2)
  const frets = new InstancedMesh(bar, steel, FRETS)
  const m = new Matrix4()
  for (let f = 1; f <= FRETS; f++) frets.setMatrixAt(f - 1, m.makeScale(1, 1, halfWidth(fretX(f)) * 2 - 0.03).setPosition(fretX(f), TOP + 0.012, 0))
  neck.add(frets)
  const nut = new Mesh(new BoxGeometry(0.17, 0.22, halfWidth(0) * 2), bone)
  nut.position.set(-0.085, TOP + 0.02, 0)
  neck.add(nut)

  // Pearl dots.
  const pearl = new MeshStandardMaterial({ color: '#8f8471', roughness: 0.3, metalness: 0.2 })
  const dot = new CylinderGeometry(0.15, 0.15, 0.02, 28)
  for (const f of [3, 5, 7, 9, 12, 15, 17, 19, 21])
    for (const z of f === 12 ? [-0.62, 0.62] : [0]) {
      const d = new Mesh(dot, pearl)
      d.position.set(noteX(f), TOP - 0.004, z)
      neck.add(d)
    }

  // The top of the body and a pickup, which show when you play high up the neck.
  const varnish = new MeshStandardMaterial({ color: '#5a1a0c', roughness: 0.22 })
  const body = new Mesh(new BoxGeometry(16, 1.6, 13), varnish)
  body.position.set(18 + 8, TOP - 1.15, 0)
  const pickup = new Mesh(new BoxGeometry(1.5, 0.3, 3.1), new MeshStandardMaterial({ color: '#17130f', roughness: 0.35 }))
  pickup.position.set(19.8, TOP - 0.2, 0)
  neck.add(body, pickup)

  // Headstock and its pegs, far away in the haze.
  const head = new Mesh(new BoxGeometry(5.2, 0.5, 2.9), mapleMat)
  head.position.set(-2.8, TOP - 0.62, 0)
  head.rotation.z = 0.12
  neck.add(head)
  const post6 = new CylinderGeometry(0.1, 0.1, 0.6, 12)
  const knob = new SphereGeometry(0.24, 14, 10)
  for (let s = 0; s < 6; s++) {
    const side = s < 3 ? 1 : -1
    const x = -1.3 - (s < 3 ? s : 5 - s) * 1.3
    const p = new Mesh(post6, steel)
    p.position.set(x, TOP - 0.3 + x * 0.12, side * 0.85)
    const k = new Mesh(knob, steel)
    k.position.set(x, TOP - 0.6 + x * 0.12, side * 1.85)
    k.scale.set(1, 0.55, 1.3)
    neck.add(p, k)
  }

  // Strings: the wound ones are bronze. They shake in the vertex shader.
  for (let s = 0; s < 6; s++) {
    const r = 0.036 - s * 0.0042
    const x0 = -0.1
    const g = new CylinderGeometry(r, r, SCALE_LEN - x0, 6, 90, true)
    g.rotateZ(-Math.PI / 2)
    g.translate((SCALE_LEN + x0) / 2, 0, 0)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      p.setY(i, p.getY(i) + TOP + 0.13 + 0.006 * x)
      p.setZ(i, p.getZ(i) + stringZ(s, Math.max(0, x)))
    }
    const mat = new MeshStandardMaterial({ color: s < 3 ? '#d8a868' : '#e9e6df', metalness: 1, roughness: s < 3 ? 0.36 : 0.18 })
    const v = vibrate[s]
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uAmp: v.uAmp, uFrom: v.uFrom, uPh: v.uPh })
      sh.vertexShader = `uniform float uAmp, uFrom, uPh;\n${sh.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float u = clamp((position.x - uFrom) / (${SCALE_LEN.toFixed(1)} - uFrom), 0., 1.);
        float wave = sin(3.14159 * u) * sin(uPh) + .35 * sin(6.28318 * u) * sin(uPh * 2.03);
        transformed.z += wave * uAmp; transformed.y += abs(wave) * uAmp * .35;`,
      )
    }
    const mesh = new Mesh(g, mat)
    mesh.frustumCulled = false
    neck.add(mesh)
  }
  neck.add(glows.mesh)
  scene.add(neck, dust)

  keyLight = new SpotLight('#ffd2a0', 1, 0, 0.75, 0.9, 0)
  keyLight.position.set(12, 9, -4)
  keyLight.target.position.set(8.5, 0, 0)
  fill = new AmbientLight('#ffffff', 0.3)
  rim = new DirectionalLight('#7fd6c4', 0.7)
  rim.position.set(-6, 3, -6)
  front = new DirectionalLight('#ffb878', 1)
  front.position.set(14, 1.5, 12)
  scene.add(keyLight, keyLight.target, fill, rim, front)

  // What the metal and the varnish reflect: a dark room with a few warm lamps. One small map, made once.
  const room = new Scene()
  room.background = new Color('#0d0a08')
  const lamp = (color: string, k: number, x: number, y: number, z: number, w: number, h: number) => {
    const q = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), side: DoubleSide }))
    q.position.set(x, y, z)
    q.lookAt(new Vector3())
    room.add(q)
  }
  lamp('#ffc37a', 9, 3, 7, -6, 5, 2)
  lamp('#ffe3bd', 6, -7, 6, 2, 2, 6)
  lamp('#ffb060', 5, 8, 4, 5, 3, 3)
  lamp('#6fd0c0', 0.5, -4, 2, -9, 6, 2)
  const pm = new PMREMGenerator(renderer!)
  scene.environment = pm.fromScene(room, 0.03).texture
  pm.dispose()
}

// ---- Theme, chord, size --------------------------------------------------------------------------------------
function applyTheme() {
  const r = light ? DAY : NIGHT
  const u = sky.uniforms
  ;(u.uTop.value as Color).set(r.top)
  ;(u.uMid.value as Color).set(r.mid)
  ;(u.uLow.value as Color).set(r.low)
  ;(u.uLamp.value as Color).set(r.lamp)
  u.uBeam.value = r.beam
  fog.color.set(r.mid)
  fog.near = light ? 12 : 11
  fog.far = light ? 27 : 30
  woodMat.color.set(r.wood)
  keyLight.intensity = r.key
  fill.intensity = r.fill
  rim.intensity = light ? 0.2 : 0.3
  front.intensity = light ? 1.2 : 1.1
  scene.environmentIntensity = r.env
  glows.mat.uniforms.uAdd.value = r.add
  bokeh.mat.uniforms.uAdd.value = r.add
  bokeh.mat.uniforms.uK.value = r.bokeh
  dustMat.uniforms.uK.value = r.dust
  ;(dustMat.uniforms.uC.value as Color).set(light ? '#ffffff' : '#ffd9a0')
  lamps.forEach((l, i) => {
    const c = new Color(light ? '#fffaf0' : l.hue < 0.8 ? '#ffa54a' : l.hue < 0.92 ? '#ff7a4a' : '#4fc7b0')
    bokeh.col.setXYZ(i, c.r, c.g, c.b)
  })
  paintNotes()
}

// Every spot on the neck has a glow; its brightness moves to where the chord wants it.
const now = new Float32Array(NOTES)
const want = new Float32Array(NOTES)
const hit = new Float32Array(NOTES)
const kinds: GlowKind[] = Array.from({ length: NOTES }, () => 'tone')
let chord: Extract<NeckMsg, { type: 'chord' }> | null = null
const spot = (string: number, fret: number) => string * (FRETS + 1) + fret

function paintNotes() {
  want.fill(0)
  if (chord)
    for (const g of neckGlows(chord.tones, chord.root, chord.next, chord.lo, chord.hi)) {
      const i = spot(g.string, g.fret)
      want[i] = g.a
      kinds[i] = g.kind
    }
  const c = new Color()
  for (let i = 0; i < NOTES; i++) {
    c.set(GLOW[kinds[i]][light ? 1 : 0])
    glows.col.setXYZ(i, c.r, c.g, c.b)
  }
}

function applySize() {
  if (!renderer) return
  let k = Math.min(1.5, Math.max(1, DPR)) * scale
  k = Math.min(k, Math.sqrt(MAX_PIXELS / Math.max(1, W * H)) * scale)
  renderer.setPixelRatio(1)
  renderer.setSize(Math.max(64, Math.round(W * k)), Math.max(64, Math.round(H * k)), false)
  dustMat.uniforms.uPx.value = (H * k) / 400
  sky.uniforms.uAsp.value = W / H
  camera.aspect = W / H
}

// Frame pacing over the last 2 seconds: late frames lower the resolution, room to spare raises it again.
let winStart = 0
let winFrames = 0
let good = 0
let told = false
let shown = false
function pace(t: number) {
  winStart ||= t
  winFrames++
  const span = t - winStart
  if (span < 2000) return
  const fps = (winFrames * 1000) / span
  winStart = t
  winFrames = 0
  if (!told) {
    told = true
    const s = renderer!.getDrawingBufferSize(new Vector2())
    post({ type: 'drawn', fps: Math.round(fps * 10) / 10, px: s.x * s.y })
  }
  if (fps < FPS * 0.8 && scale > MIN_SCALE) {
    scale = Math.max(MIN_SCALE, scale * 0.82)
    good = 0
    applySize()
  } else if (fps > FPS * 0.95 && scale < 1 && ++good >= 4) {
    scale = Math.min(1, scale * 1.1)
    good = 0
    applySize()
  }
}

// ---- Drawing -------------------------------------------------------------------------------------------------
const eye = new Vector3()
const look = new Vector3()
let at = -1

function draw(dt: number) {
  const ease = (k: number) => (still ? 1 : 1 - Math.exp(-dt * k))
  focus += (focusTo - focus) * ease(9)
  level += (levelTo - level) * ease(8)
  pulse *= Math.exp(-dt * 4.5)
  const glowUp = 1 + 0.45 * pulse + 0.5 * level

  for (let i = 0; i < NOTES; i++) {
    now[i] += (want[i] - now[i]) * ease(7)
    hit[i] *= Math.exp(-dt * 2.2)
    const s = Math.floor(i / (FRETS + 1))
    const x = noteX(i % (FRETS + 1))
    const a = now[i] + hit[i]
    glows.pos.setXYZW(i, x, TOP + 0.03, stringZ(s, Math.max(0, x)), (light ? 0.78 : 0.88) * (0.85 + 0.15 * a + 0.5 * hit[i]))
    glows.col.setW(i, Math.min(1.6, a * glowUp))
  }
  glows.pos.needsUpdate = true
  glows.col.needsUpdate = true

  for (const v of vibrate) {
    v.amp *= Math.exp(-dt * 1.7)
    v.uAmp.value = v.amp
    v.uPh.value += dt * 47
  }
  lamps.forEach((l, i) => {
    bokeh.pos.setXYZW(i, l.x + Math.sin(time * 0.05 + l.ph) * 0.8, l.y + Math.sin(time * 0.07 + l.ph * 2) * 0.4, l.z, l.s)
    bokeh.col.setW(i, l.a * (0.7 + 0.3 * Math.sin(time * l.w + l.ph)) * (1 + 0.5 * pulse))
  })
  bokeh.pos.needsUpdate = true
  bokeh.col.needsUpdate = true

  sky.uniforms.uT.value = time
  sky.uniforms.uP.value = pulse + level
  sky.uniforms.uF.value = Math.max(0.25, Math.min(0.85, focus))
  dustMat.uniforms.uT.value = time

  // A slow drift around the neck. Near the body end the neck is close; the headstock fades into the room.
  // It glides along the neck with the position you play in.
  const goal = Math.max(5, Math.min(12.6, chord ? (noteX(Math.max(1, chord.lo)) + noteX(chord.hi)) / 2 + 0.6 : 7.5))
  at = at < 0 ? goal : at + (goal - at) * ease(2.2)
  eye.set(at + 3.7 + Math.sin(time * 0.09) * 0.45, 4.7 + Math.sin(time * 0.12) * 0.16, 8.6 + Math.cos(time * 0.08) * 0.3)
  look.set(at, 0, 0.1)
  camera.position.copy(eye)
  camera.lookAt(look)
  renderer!.autoClear = false
  renderer!.clear()
  // The lamps move a third as far as the neck when the page scrolls: depth.
  camera.setViewOffset(W, H, 0, (0.5 - focus) * H * 0.33, W, H)
  renderer!.render(back, camera)
  if (focus < -0.45 || focus > 1.45) return // the neck is out of the window
  renderer!.clearDepth()
  camera.setViewOffset(W, H, 0, (0.5 - focus) * H, W, H)
  renderer!.render(scene, camera)
}

function frame(t: number) {
  if (!renderer || paused) {
    running = false
    return
  }
  if (!still && t - drawnAt < 1000 / FPS - 2) return schedule()
  drawnAt = t
  const dt = Math.min(0.1, last ? (t - last) / 1000 : 0.033)
  last = t
  if (!still) time += dt
  draw(dt)
  if (!shown) {
    shown = true
    post({ type: 'shown' })
  }
  if (still) {
    running = false
    return
  }
  pace(t)
  schedule()
}

function schedule() {
  running = true
  const raf = (self as unknown as { requestAnimationFrame?: (f: (t: number) => void) => number }).requestAnimationFrame
  if (raf) raf(frame)
  else setTimeout(() => frame(performance.now()), 16)
}

self.onerror = (e) => post({ type: 'error', err: String((e as ErrorEvent).message ?? e) })

self.onmessage = (e: MessageEvent<NeckMsg>) => {
  const m = e.data
  if (m.type === 'init') {
    canvas = m.canvas
    ;({ still, light } = m)
    W = m.w
    H = m.h
    DPR = m.dpr
    try {
      renderer = new WebGLRenderer({ canvas: canvas as unknown as HTMLCanvasElement, antialias: true, alpha: false, stencil: false, powerPreference: 'low-power' })
    } catch {
      post({ type: 'nogl' })
      return
    }
    renderer.debug.onShaderError = (gl, prog, vs, fs) =>
      post({ type: 'error', err: `shader: ${gl.getProgramInfoLog(prog)} ${gl.getShaderInfoLog(vs)} ${gl.getShaderInfoLog(fs)}`.slice(0, 600) })
    canvas.addEventListener('webglcontextlost', () => post({ type: 'nogl' }))
    build()
    applySize()
    applyTheme()
    time = 20
  } else if (m.type === 'size') {
    W = m.w
    H = m.h
    DPR = m.dpr
    applySize()
  } else if (m.type === 'theme') {
    light = m.light
    if (renderer) applyTheme()
  } else if (m.type === 'focus') focusTo = m.y
  else if (m.type === 'chord') {
    chord = m
    paintNotes()
  } else if (m.type === 'beat') {
    if (still) return
    pulse = Math.max(pulse, m.strong ? 1 : 0.45)
    // The chord's first beat strums all six strings.
    if (m.strong) vibrate.forEach((v) => void ((v.amp = Math.max(v.amp, 0.055)), (v.uFrom.value = 0)))
  } else if (m.type === 'note') {
    if (still) return
    const v = vibrate[m.string]
    if (!v) return
    v.amp = 0.085
    v.uFrom.value = m.fret ? fretX(m.fret) : 0
    hit[spot(m.string, m.fret)] = 1
  } else if (m.type === 'level') levelTo = still ? 0 : Math.max(0, Math.min(1, m.v))
  else if (m.type === 'pause') {
    paused = m.on
    last = 0
    winStart = 0
    winFrames = 0
  }
  if (renderer && !running && !paused) schedule()
}

