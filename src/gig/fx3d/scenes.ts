// The Gig themes in 3D. Each builds its scene once and moves it a little every frame; `lev` is how loud the
// music is (0..1) and `hit` jumps to 1 on a beat and fades. The panels cover the middle of the window, so the
// things worth looking at stand to the left and right and along the top.
import {
  AdditiveBlending, AmbientLight, BoxGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DodecahedronGeometry, DoubleSide,
  ExtrudeGeometry, Fog, Group, LatheGeometry, Matrix4, MeshBasicMaterial, MeshPhysicalMaterial,
  PlaneGeometry, PointLight, Quaternion, RingGeometry, ShaderMaterial, Shape, SphereGeometry, SpotLight, TorusGeometry, Vector2, Vector3,
} from 'three'
import type { BufferGeometry, InstancedMesh, Object3D, PerspectiveCamera, Scene, Texture, WebGLRenderer } from 'three'
import type { ThemeId } from '../themes'
import * as sky from './backdrops'
import { bake, beam, discs, flat, many, mesh, noise, particles, reflections, seeded, shinyFloor, std, terrain } from './kit'
import type { Put } from './kit'

export interface Stage {
  scene: Scene
  camera: PerspectiveCamera
  renderer: WebGLRenderer
  /** The backdrop as a texture, for things that mirror the sky. */
  sky: Texture
}
export interface Look {
  backdrop: string
  build(s: Stage): (t: number, dt: number, lev: number, hit: number) => void
}

const HALF = Math.PI / 2
/** Points the camera, with a slow drift around that spot. */
function view(c: PerspectiveCamera, t: number, x: number, y: number, z: number, lx: number, ly: number, lz: number, drift = 0.35) {
  c.position.set(x + Math.sin(t * 0.07) * drift, y + Math.sin(t * 0.1) * drift * 0.25, z + Math.cos(t * 0.06) * drift * 0.4)
  c.lookAt(lx, ly, lz)
}
/** Particles share one clock and one pixel size. */
const tick = (t: number, r: WebGLRenderer, ...ps: { mat: ShaderMaterial }[]) => {
  for (const p of ps) {
    p.mat.uniforms.uT.value = t
    p.mat.uniforms.uPx.value = r.domElement.height
  }
}

/** Fir trees: three stacked cones and a trunk, `snow` on the upper sides. */
function firs(at: Put[], green: string, snow?: string) {
  const g = new Group()
  const m = std(green, { roughness: 1, flatShading: true })
  const cap = snow ? std(snow, { roughness: 0.9, flatShading: true }) : null
  for (const [y, r, h] of [[0.75, 0.62, 1.1], [1.3, 0.48, 0.95], [1.8, 0.32, 0.85]] as const) {
    const c = new ConeGeometry(r, h, 7)
    c.translate(0, y, 0)
    g.add(many(c, m, at))
    if (cap) {
      const s = new ConeGeometry(r * 0.72, h * 0.66, 7)
      s.translate(0, y + h * 0.2, 0)
      g.add(many(s, cap, at))
    }
  }
  const trunk = new CylinderGeometry(0.08, 0.1, 0.5, 5)
  trunk.translate(0, 0.2, 0)
  g.add(many(trunk, std('#2a1a10', { roughness: 1 }), at))
  return g
}

// ---- Ambient: the aurora over a mountain lake ---------------------------------------------------------------
const ambient: Look = {
  backdrop: sky.AURORA,
  build({ scene, camera, renderer, sky: tex }) {
    const r = seeded(7)
    scene.fog = new Fog('#0a2029', 18, 75)
    // A lake with its shores: high ground at the sides and the back, water in the middle.
    const height = (x: number, z: number) => {
      const shore = Math.max(0, Math.abs(x + Math.sin(z * 0.15) * 3) - 7 - Math.max(0, -z - 8) * 0.12)
      const far = Math.max(0, -z - 26)
      const n = noise(x * 0.09 + 3, z * 0.09)
      return -0.5 + shore * 0.13 + far * 0.34 * (0.75 + 0.8 * n) + Math.min(1, (shore + far) * 0.2) * (1.6 * n + 0.6 * noise(x * 0.4, z * 0.4))
    }
    const rock = std('#22343d', { roughness: 0.95, flatShading: true })
    const land = mesh(terrain(120, 64, 100, 60, height, 0, -26), rock)
    const at: Put[] = []
    while (at.length < 150) {
      const x = r(-30, 30)
      const z = r(-34, 2)
      const y = height(x, z)
      if (y > 0.05 && y < 4) at.push({ x, y: y - 0.1, z, s: r(0.7, 1.7), ry: r(0, 6) })
    }
    const trees = firs(at, '#0c1f1e')
    // Still water: the sky upside down, bent by ripples; the shore's reflection is drawn under it.
    const water = new ShaderMaterial({
      uniforms: { uSky: { value: tex }, uT: { value: 0 }, uRes: { value: new Vector2(1, 1) }, uHz: { value: 0.42 } },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D uSky; uniform float uT, uHz; uniform vec2 uRes; varying vec3 vW; void main() { vec2 uv = gl_FragCoord.xy / uRes; float dist = length(vW - cameraPosition);
        float w = sin(vW.x * 1.7 + uT * .9) * sin(vW.z * 3.1 - uT * .7) + .6 * sin(vW.x * 4.3 - vW.z * 6. + uT * 1.7) + .4 * sin(vW.z * 13. + vW.x * 2. - uT * 2.3);
        float k = .035 * exp(-dist * .03); vec3 c = texture2D(uSky, vec2(uv.x + w * k * .5, 2. * uHz - uv.y + .08 + w * k)).rgb;
        float glint = pow(max(0., w * .5), 6.) * .25 * exp(-dist * .05); gl_FragColor = vec4(c * .8 + vec3(.2, .7, .6) * glint, .78); }`,
      transparent: true,
    })
    const lake = mesh(new PlaneGeometry(120, 64), water, 0, 0, -26)
    lake.rotation.x = -HALF
    const under = new Group()
    under.add(land.clone(), trees.clone())
    under.scale.y = -1
    const green = new DirectionalLight('#5dffc0', 2)
    green.position.set(-6, 14, -22)
    const violet = new DirectionalLight('#8f6bff', 0.9)
    violet.position.set(14, 8, -10)
    const stars = particles(420, r, { box: [160, 60, 4], at: [0, 6, -70], v: [0, 0, 0], size: 0.42, color: '#dfeaff', a: 0.9, twinkle: 0.7 })
    const flies = particles(46, r, { box: [26, 3, 16], at: [0, 0.2, -6], v: [0.05, 0.03, 0], size: 0.09, color: '#aaffd0', a: 0.8, sway: 0.7, twinkle: 0.9 })
    scene.add(land, trees, under, lake, green, violet, new AmbientLight('#4a7f92', 0.9), stars.mesh, flies.mesh)
    return (t, _dt, lev) => {
      view(camera, t, 0, 2.1, 10, 0, 3.2, -12, 0.9)
      water.uniforms.uT.value = t
      ;(water.uniforms.uRes.value as Vector2).set(renderer.domElement.width, renderer.domElement.height)
      green.intensity = 1.9 + 2.4 * lev
      violet.intensity = 0.8 + 1.2 * lev
      tick(t, renderer, stars, flies)
    }
  },
}

// ---- Christmas: a cabin and a lit tree in the snow ------------------------------------------------------------
const xmas: Look = {
  backdrop: sky.WINTER,
  build({ scene, camera, renderer }) {
    const r = seeded(24)
    scene.fog = new Fog('#1c2444', 16, 62)
    const height = (x: number, z: number) => Math.max(0, Math.abs(x) - 6) * 0.1 + Math.max(0, -z - 10) * 0.1 + 0.9 * noise(x * 0.12 + 9, z * 0.12) + Math.max(0, -z - 26) * 0.25 * (1 + noise(x * 0.07, 3))
    const snow = mesh(terrain(110, 60, 90, 50, height, 0, -20), std('#b9c8ea', { roughness: 0.85 }))
    const at: Put[] = []
    while (at.length < 120) {
      const x = r(-30, 30)
      const z = r(-36, 0)
      if (Math.abs(x) < 4.5 && z > -14) continue
      if (Math.hypot(x + 6.4, z + 3) < 3.2 || Math.hypot(x - 6.2, z + 2) < 2.6) continue
      at.push({ x, y: height(x, z) - 0.1, z, s: r(0.9, 2.3), ry: r(0, 6) })
    }
    scene.add(snow, firs(at, '#173026', '#dfe8ff'))
    // The cabin, left.
    const cabin = new Group()
    const logs = std('#4a2c1a', { roughness: 0.95 })
    cabin.add(mesh(new BoxGeometry(3, 1.7, 2.2), logs, 0, 0.85, 0))
    for (let i = 0; i < 6; i++) {
      const l = mesh(new CylinderGeometry(0.15, 0.15, 3.3, 8), logs, 0, 0.17 + i * 0.28, 1.1)
      l.rotation.z = HALF
      cabin.add(l)
    }
    const gable = new Shape([new Vector2(-1.35, 0), new Vector2(1.35, 0), new Vector2(0, 1.15)])
    const g = new ExtrudeGeometry(gable, { depth: 3, bevelEnabled: false })
    g.rotateY(HALF)
    cabin.add(mesh(g, logs, -1.5, 1.7, 0))
    for (const side of [1, -1]) {
      const roof = mesh(new BoxGeometry(3.7, 0.22, 2.05), std('#eef3ff', { roughness: 0.8 }), 0, 2.36, side * 0.77)
      roof.rotation.x = side * 0.71
      cabin.add(roof)
    }
    cabin.add(mesh(new BoxGeometry(0.42, 1.3, 0.42), std('#5b4a45'), 0.9, 2.9, -0.4))
    const pane = flat('#ffb648', 1.5)
    for (const x of [-0.85, 0.85]) cabin.add(mesh(new PlaneGeometry(0.6, 0.6), pane, x, 0.98, 1.28), mesh(new BoxGeometry(0.05, 0.62, 0.05), logs, x, 0.98, 1.3), mesh(new BoxGeometry(0.62, 0.05, 0.05), logs, x, 0.98, 1.3))
    cabin.add(mesh(new BoxGeometry(0.55, 1.05, 0.06), std('#7c2a1c'), 0, 0.55, 1.27))
    cabin.position.set(-6.4, height(-6.4, -3) - 0.15, -3)
    cabin.rotation.y = 0.42
    const hearth = new PointLight('#ffa040', 26, 9, 1.8)
    hearth.position.set(-5.6, 1.4, -0.9)
    // The tree, right, with its lights and star.
    const ty = height(6.2, -2)
    const tree = firs([{ x: 6.2, y: ty - 0.1, z: -2, s: 2.1 }], '#14432c')
    const N = 90
    const bulbs = discs(N + 5)
    const tint = ['#ff4b3a', '#ffc545', '#46e07a', '#4f9bff', '#ff7ad0']
    for (let i = 0; i < N; i++) {
      const u = i / N
      const a = u * 46
      const rad = (1 - u) * 1.28 + 0.1
      bulbs.set(i, 6.2 + Math.cos(a) * rad, ty + 0.65 + u * 3.7, -2 + Math.sin(a) * rad, 0.3, tint[i % 5], 0.9)
    }
    bulbs.set(N, 6.2, ty + 4.75, -2, 1.7, '#ffe08a', 1)
    bulbs.set(N + 1, -7.1, 1.35, -1.4, 1.9, '#ff9a3c', 0.5)
    bulbs.set(N + 2, -5.55, 1.35, -2.1, 1.9, '#ff9a3c', 0.5)
    bulbs.set(N + 3, 6.2, ty + 1.6, -1, 5, '#ff9a50', 0.16)
    bulbs.set(N + 4, -6, 1.0, -1, 5, '#ff8a30', 0.08)
    const moon = new DirectionalLight('#a9c0ff', 1.5)
    moon.position.set(12, 14, -12)
    const front = new DirectionalLight('#6f86d8', 0.55)
    front.position.set(-3, 6, 12)
    const treeGlow = new PointLight('#ffb870', 16, 8, 1.8)
    treeGlow.position.set(5.2, ty + 2, 0)
    const smoke = particles(26, r, { box: [0.8, 5, 0.8], at: [-5.8, 3.1, -3.6], v: [0, 0.35, 0], size: 0.9, color: '#8fa0c8', a: 0.09, sway: 0.25 })
    const flakes = particles(520, r, { box: [34, 14, 26], at: [0, -1, -4], v: [0.25, -0.9, 0.1], size: 0.09, color: '#e8efff', a: 0.75, sway: 0.4 })
    const stars = particles(260, r, { box: [140, 50, 4], at: [0, 10, -66], v: [0, 0, 0], size: 0.4, color: '#e6ecff', a: 0.8, twinkle: 0.7 })
    scene.add(bake(cabin), hearth, tree, bulbs.mesh, moon, front, treeGlow, smoke.mesh, flakes.mesh, stars.mesh, new AmbientLight('#7d90d0', 0.75))
    return (t, _dt, lev, hit) => {
      view(camera, t, 0, 2.6, 9.5, 0, 2.7, -6, 0.6)
      for (let i = 0; i < N; i++) bulbs.alpha(i, (0.35 + 0.65 * Math.max(0, Math.sin(t * 1.4 + i * 1.257))) * (0.8 + 0.8 * lev + 0.5 * hit))
      hearth.intensity = 24 + 5 * Math.sin(t * 7) * Math.sin(t * 2.3) + 14 * lev
      tick(t, renderer, smoke, flakes, stars)
    }
  },
}

// ---- Sci-fi: flying over a neon valley toward a ringed planet --------------------------------------------------
const scifi: Look = {
  backdrop: sky.NEBULA,
  build({ scene, camera, renderer }) {
    const r = seeded(3)
    scene.fog = new Fog('#2a0b3a', 14, 58)
    // The valley: ridges at the sides that roll toward you, with glowing grid lines.
    const land = new ShaderMaterial({
      uniforms: { uOff: { value: 0 }, uLev: { value: 0 }, uHit: { value: 0 } },
      vertexShader: `uniform float uOff; varying vec3 vP; varying float vD;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() { vec3 p = position; float cell = floor((p.z - uOff) + .5); float side = max(0., abs(p.x) - 5.);
          p.y = pow(side * .3, 1.25) * (.25 + 1.5 * n(vec2(floor(p.x + .5) * .43 + 7., mod(cell, 512.) * .43)));
          vP = vec3(p.x, p.y, p.z - uOff); vec4 mv = modelViewMatrix * vec4(p, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uLev, uHit; varying vec3 vP; varying float vD; void main() {
          vec2 f = abs(fract(vP.xz) - .5); vec2 w = fwidth(vP.xz) * 1.2; vec2 l = smoothstep(.5 - w, vec2(.5), f); vec2 g = smoothstep(.36, .5, f);
          vec3 c = vec3(.012, .006, .04) + vec3(.05, .01, .09) * min(1., vP.y * .4);
          vec3 line = mix(vec3(1., .16, .72), vec3(.1, .82, 1.), clamp(vP.y * .45, 0., 1.));
          c += line * (max(l.x, l.y) * (.7 + .9 * uLev + .5 * uHit) + max(g.x, g.y) * .1); 
          c = mix(c, vec3(.32, .05, .3), smoothstep(16., 52., vD)); gl_FragColor = vec4(c, 1.); }`,
    })
    const g = new PlaneGeometry(56, 64, 56, 64)
    g.rotateX(-HALF)
    const ground = mesh(g, land, 0, 0, -22)
    ground.frustumCulled = false
    // The planet: banded, lit from the left, with a ring and a moon.
    const planet = new Group()
    const ball = new ShaderMaterial({
      uniforms: { uT: { value: 0 }, uL: { value: new Vector3(-0.75, 0.45, 0.5).normalize() } },
      vertexShader: 'varying vec3 vN, vO, vV; void main() { vO = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT; uniform vec3 uL; varying vec3 vN, vO, vV;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() { vec3 o = normalize(vO); float a = atan(o.z, o.x); float w = n(vec2(a * 3. + uT * .03, o.y * 6.)) * .16 + n(vec2(a * 9., o.y * 20.)) * .05;
          float b = n(vec2((o.y + w) * 11., 2.)); float b2 = n(vec2((o.y + w) * 31., 8.)); vec3 c = mix(vec3(.10, .13, .5), vec3(.5, .7, 1.), b); c = mix(c, vec3(.95, .55, .85), b2 * .35);
          float d = max(0., dot(vN, uL)); float f = pow(1. - max(0., dot(vN, vV)), 3.); vec3 col = c * (.02 + d * 1.15) + vec3(.35, .6, 1.) * f * (.15 + d); gl_FragColor = vec4(pow(col, vec3(.8)), 1.); }`,
    })
    planet.add(mesh(new SphereGeometry(5, 56, 36), ball))
    const ringMat = new ShaderMaterial({
      vertexShader: 'varying float vR; void main() { vR = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying float vR; void main() { float u = (vR - 6.4) / 4.6; float a = (.45 + .4 * sin(u * 40.) * sin(u * 13. + 1.)) * smoothstep(0., .06, u) * smoothstep(1., .85, u) * step(.05, abs(u - .62)); gl_FragColor = vec4(vec3(.85, .8, 1.) * a, a * .8); }',
      transparent: true, side: DoubleSide, depthWrite: false,
    })
    const ring = mesh(new RingGeometry(6.4, 11, 120), ringMat)
    ring.rotation.set(1.2, 0.32, 0)
    planet.add(ring)
    planet.position.set(19, 15.5, -50)
    planet.scale.setScalar(1.45)
    const moon = mesh(new SphereGeometry(1.1, 24, 16), std('#b9a8d8', { roughness: 0.9, fog: false }), -23, 17, -48)
    // Rocks tumbling past on both sides.
    const rocks = Array.from({ length: 26 }, () => ({ x: (r() < 0.5 ? -1 : 1) * r(4.5, 15), y: r(3.2, 11), z: r(-50, 8), s: r(0.12, 0.75), a: r(0, 6), v: r(0.2, 0.8), ax: new Vector3(r(-1, 1), r(-1, 1), r(-1, 1)).normalize() }))
    const rock = many(new DodecahedronGeometry(1, 0), std('#6f5a92', { flatShading: true, roughness: 0.8, metalness: 0.2 }), rocks)
    const sun = new DirectionalLight('#9fc4ff', 2.6)
    sun.position.set(-14, 10, 8)
    const pink = new DirectionalLight('#ff4fc0', 1.8)
    pink.position.set(4, -6, -8)
    const stars = particles(460, r, { box: [150, 70, 60], at: [0, 2, -40], v: [0, 0, 1.2], size: 0.32, color: '#ffffff', a: 0.95, twinkle: 0.4, colors: ['#ffffff', '#bcd4ff', '#ffc9f0'] })
    scene.add(ground, planet, moon, rock, sun, pink, stars.mesh, new AmbientLight('#7d6bd0', 0.5))
    let off = 0
    const m = new Matrix4()
    const q = new Quaternion()
    return (t, dt, lev, hit) => {
      view(camera, t, 0, 2.5, 9, 0, 4.3, -12, 0.7)
      off += dt * (1.3 + 3.4 * lev)
      land.uniforms.uOff.value = off
      // The mesh follows the grid one cell at a time, so the ridges roll without shimmering.
      ground.position.z = -22
      land.uniforms.uLev.value = lev
      land.uniforms.uHit.value = hit
      ball.uniforms.uT.value = t
      planet.rotation.y = 0.12 * Math.sin(t * 0.03)
      rocks.forEach((k, i) => {
        k.z += dt * (0.7 + 2.4 * lev)
        if (k.z > 9) k.z = -50
        k.a += dt * k.v
        rock.setMatrixAt(i, m.compose(new Vector3(k.x, k.y, k.z), q.setFromAxisAngle(k.ax, k.a), new Vector3(k.s, k.s * 0.8, k.s)))
      })
      rock.instanceMatrix.needsUpdate = true
      tick(t, renderer, stars)
    }
  },
}

// ---- Jazz: a small stage with a grand piano and an old microphone ---------------------------------------------
const jazz: Look = {
  backdrop: sky.SMOKE,
  build({ scene, camera, renderer }) {
    const r = seeded(5)
    scene.fog = new Fog('#1a0a07', 10, 34)
    reflections(renderer, scene, '#120806', [['#ffc070', 12, 5, 7, 2, 4, 2], ['#ff8a4a', 5, -7, 3, 3, 2, 5], ['#ffe0b0', 5, -2, 6, -7, 7, 1]])
    const lacquer = std('#0c0908', { roughness: 0.12, metalness: 0.3 })
    const brass = std('#d9a441', { roughness: 0.22, metalness: 1 })
    const chrome = std('#e8e2d8', { roughness: 0.16, metalness: 1 })
    // The piano's outline from above: straight on the bass side, curved on the treble side.
    const piano = new Group()
    const o = new Shape()
    o.moveTo(-1.5, 0)
    o.lineTo(1.5, 0)
    o.lineTo(1.5, 1.2)
    o.bezierCurveTo(1.45, 2.3, 0.55, 2.1, 0.35, 3.1)
    o.bezierCurveTo(0.2, 4, -1.1, 4.2, -1.5, 3.4)
    o.lineTo(-1.5, 0)
    const caseG = new ExtrudeGeometry(o, { depth: 0.55, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 20 })
    caseG.rotateX(-HALF)
    piano.add(mesh(caseG, lacquer, 0, 1.15, 0))
    const lidG = new ExtrudeGeometry(o, { depth: 0.05, bevelEnabled: false, curveSegments: 20 })
    lidG.translate(1.5, 0, 0)
    lidG.rotateX(-HALF)
    const lid = mesh(lidG, lacquer, -1.5, 1.76, 0)
    lid.rotation.z = 0.62
    piano.add(lid)
    const plate = mesh(new ExtrudeGeometry(o, { depth: 0.02, bevelEnabled: false }), std('#b5792a', { metalness: 0.9, roughness: 0.35 }), 0, 1.74, -0.1)
    plate.rotation.x = -HALF
    plate.scale.setScalar(0.93)
    piano.add(plate)
    piano.add(mesh(new BoxGeometry(2.9, 0.1, 0.5), lacquer, 0, 1.3, 0.3), mesh(new BoxGeometry(2.6, 0.05, 0.42), std('#f3ead6', { roughness: 0.3 }), 0, 1.38, 0.28))
    const black: Put[] = []
    for (let k = 0; k < 52; k++) if (![2, 6].includes(k % 7)) black.push({ x: -1.28 + k * 0.05, y: 1.42, z: 0.18 })
    piano.add(many(new BoxGeometry(0.028, 0.05, 0.24), lacquer, black))
    for (const [x, z] of [[-1.25, -0.2], [1.25, -0.2], [-0.8, -3.2]]) piano.add(mesh(new CylinderGeometry(0.09, 0.06, 1.15, 10), lacquer, x, 0.58, z))
    piano.add(mesh(new BoxGeometry(1.3, 0.12, 0.5), std('#2a0d0b', { roughness: 0.5 }), 0, 0.72, 1.3))
    for (const x of [-0.55, 0.55]) piano.add(mesh(new CylinderGeometry(0.04, 0.03, 0.7, 8), lacquer, x, 0.35, 1.3))
    piano.position.set(5.4, 0, -1.6)
    piano.rotation.y = -0.75
    // The microphone, near and to the left: a ribbed chrome capsule on a round base.
    const mic = new Group()
    const pts = [[0, 0], [0.2, 0.02], [0.29, 0.14], [0.31, 0.36], [0.29, 0.58], [0.2, 0.7], [0, 0.73]].map(([x, y]) => new Vector2(x, y))
    const head = mesh(new LatheGeometry(pts, 28), chrome, 0, 2.42, 0)
    head.scale.z = 0.72
    head.rotation.x = -0.2
    mic.add(head)
    for (let i = -3; i <= 3; i++) {
      const rib = mesh(new TorusGeometry(0.33, 0.018, 8, 40, Math.PI), std('#17110d', { roughness: 0.4 }), i * 0.078, 2.78, 0.06)
      rib.rotation.set(0, HALF, HALF)
      rib.scale.set(0.95 - Math.abs(i) * 0.09, 0.72, 1)
      mic.add(rib)
    }
    mic.add(mesh(new CylinderGeometry(0.035, 0.035, 2.3, 12), chrome, 0, 1.25, 0), mesh(new CylinderGeometry(0.07, 0.07, 0.24, 14), brass, 0, 2.3, 0), mesh(new CylinderGeometry(0.42, 0.48, 0.09, 36), chrome, 0, 0.05, 0))
    mic.position.set(-3.75, 0, 3.2)
    // Little tables with lamps, back left.
    const tables = new Group()
    const lamps = discs(16)
    const spots: [number, number][] = [[-6.2, -2.4], [-4.2, -5], [-8.4, -5.4], [0.6, -7], [8.8, -6.4], [-1.8, -8.6]]
    spots.forEach(([x, z], i) => {
      tables.add(mesh(new CylinderGeometry(0.75, 0.75, 0.05, 30), std('#5a1512', { roughness: 0.5 }), x, 0.95, z), mesh(new CylinderGeometry(0.05, 0.05, 0.95, 8), brass, x, 0.47, z), mesh(new CylinderGeometry(0.03, 0.03, 0.3, 8), brass, x, 1.12, z), mesh(new ConeGeometry(0.19, 0.2, 20, 1, true), flat('#ff9d45', 1.1), x, 1.34, z))
      lamps.set(i, x, 1.3, z, 1.7, '#ff9a40', 0.55)
      lamps.set(i + 6, x, 0.99, z, 1.5, '#ff9a40', 0.2)
    })
    for (let i = 12; i < 16; i++) lamps.set(i, 0, -9, 0, 0, '#ffffff', 0)
    const spotK = beam('#ffc37a', 12, 2.7, 0.55)
    spotK.mesh.position.set(1.6, 10, -4)
    aim(spotK.mesh, 5.2, 0.5, -1.4)
    const second = beam('#ff9a55', 11, 1.7, 0.4)
    second.mesh.position.set(-7.5, 9.5, 0)
    aim(second.mesh, -3.7, 0.8, 3)
    const key = new SpotLight('#ffcf8f', 520, 0, 0.32, 0.8, 1.9)
    key.position.set(1.6, 10, -2)
    key.target.position.set(5.2, 0.8, -1.4)
    const key2 = new SpotLight('#ffbf80', 300, 0, 0.28, 0.8, 1.9)
    key2.position.set(-7.5, 9.5, 3)
    key2.target.position.set(-3.7, 1.5, 3.1)
    const set = new Group()
    set.add(piano, mic, tables)
    const still = bake(set)
    shinyFloor(scene, [still, lamps.mesh, spotK.mesh], '#170a06', 0.8)
    const dust = particles(120, r, { box: [16, 8, 9], at: [0.5, 0, -1], v: [0.03, 0.05, 0], size: 0.045, color: '#ffdca0', a: 0.7, sway: 0.3, twinkle: 0.8 })
    scene.add(still, lamps.mesh, spotK.mesh, second.mesh, key, key.target, key2, key2.target, dust.mesh, new AmbientLight('#a0644a', 0.8))
    return (t, _dt, lev, hit) => {
      view(camera, t, 0, 2.7, 9.4, 0, 2.35, -3, 0.5)
      spotK.k.value = 0.42 + 0.45 * lev + 0.12 * hit
      second.k.value = 0.3 + 0.35 * lev
      for (let i = 0; i < 6; i++) lamps.alpha(i, 0.5 + 0.06 * Math.sin(t * 5 + i * 2) * Math.sin(t * 1.7 + i) + 0.2 * lev)
      tick(t, renderer, dust)
    }
  },
}

/** Turns a beam (which points down) so it shines at a spot. */
function aim(o: Object3D, x: number, y: number, z: number) {
  o.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), new Vector3(x, y, z).sub(o.position).normalize())
}

// ---- Blues: a wet street at night -------------------------------------------------------------------------------
const blues: Look = {
  backdrop: sky.STREET,
  build({ scene, camera }) {
    const r = seeded(11)
    scene.fog = new Fog('#141a3c', 9, 46)
    const walls = [std('#1b2140', { roughness: 0.9 }), std('#271f38', { roughness: 0.9 }), std('#1c2a3e', { roughness: 0.9 })]
    const town = new Group()
    const lit: Put[] = []
    const dark: Put[] = []
    for (const side of [-1, 1])
      for (let i = 0; i < 10; i++) {
        const w = 4.4
        const h = r(6, 13)
        const z = 5 - i * w
        const x = side * (6.8 + r(0, 0.7))
        town.add(mesh(new BoxGeometry(4, h, w - 0.1), walls[i % 3], x + side * 2, h / 2, z), mesh(new BoxGeometry(4.3, 0.25, w), walls[(i + 1) % 3], x + side * 2, h, z))
        for (let y = 3.9; y < h - 0.8; y += 1.55) for (let k = -1; k <= 1; k++) (r() < 0.36 ? lit : dark).push({ x: x - side * 0.02, y, z: z + k * 1.25, ry: 0, color: r() < 0.7 ? '#ffb45a' : r() < 0.5 ? '#8fb8ff' : '#ffdca0' })
      }
    const win = new BoxGeometry(0.06, 0.95, 0.62)
    town.add(many(win, new MeshBasicMaterial({ toneMapped: false }), lit), many(win, std('#0a0f22', { roughness: 0.2 }), dark))
    // Neon: a guitar on the left, a bar's sign on the right.
    const neon = new Group()
    const pink = flat('#ff3d6e', 1.6)
    const blue = flat('#3fa0ff', 1.6)
    const amber = flat('#ffae3d', 1.5)
    const tube = 0.045
    const guitar = new Group()
    guitar.add(mesh(new TorusGeometry(0.62, tube, 8, 40), pink, 0, 0, 0), mesh(new TorusGeometry(0.44, tube, 8, 36), pink, 0, 0.86, 0), mesh(new TorusGeometry(0.17, tube, 8, 24), amber, 0, 0.32, 0))
    for (const x of [-0.09, 0.09]) guitar.add(mesh(new CylinderGeometry(tube, tube, 1.7, 8), blue, x, 2.05, 0))
    guitar.add(mesh(new BoxGeometry(0.42, 0.5, 0.06), blue, 0, 3.1, 0))
    guitar.position.set(-6.0, 3.5, -1.2)
    guitar.rotation.set(0, 0.75, -0.35)
    const sign = new Group()
    const arrow = new Shape([new Vector2(-1.1, -0.45), new Vector2(0.6, -0.45), new Vector2(0.6, -0.8), new Vector2(1.35, 0), new Vector2(0.6, 0.8), new Vector2(0.6, 0.45), new Vector2(-1.1, 0.45)])
    const pointsOf = arrow.getPoints()
    pointsOf.forEach((a, i) => {
      const b = pointsOf[(i + 1) % pointsOf.length]
      const l = a.distanceTo(b)
      if (l < 0.01) return
      const s = mesh(new CylinderGeometry(tube, tube, l, 8), amber, (a.x + b.x) / 2, (a.y + b.y) / 2, 0)
      s.rotation.z = Math.atan2(b.y - a.y, b.x - a.x) - HALF
      sign.add(s)
    })
    for (let i = 0; i < 3; i++) sign.add(mesh(new BoxGeometry(1.35 - i * 0.2, 0.06, 0.05), i === 1 ? pink : blue, -0.25 - i * 0.05, 0.22 - i * 0.22, 0))
    sign.position.set(5.9, 4.3, -2.2)
    sign.rotation.set(0, Math.PI - 0.75, 0)
    sign.scale.setScalar(1.1)
    neon.add(guitar, sign)
    // Street lamps down both sides.
    const posts = new Group()
    const iron = std('#11131c', { metalness: 0.7, roughness: 0.4 })
    const halo = discs(24)
    let n = 0
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const x = side * 4.4
        const z = 2.6 - i * 7.5
        posts.add(mesh(new CylinderGeometry(0.05, 0.09, 4, 8), iron, x, 2, z), mesh(new SphereGeometry(0.19, 16, 12), flat('#ffd08a', 1.6), x, 4.15, z), mesh(new ConeGeometry(0.28, 0.16, 12), iron, x, 4.37, z))
        halo.set(n++, x, 4.15, z, 2.6, '#ffb050', 0.5)
        halo.set(n++, x, 4.15, z, 0.9, '#ffd9a0', 0.6)
      }
    halo.set(20, -5.9, 4.4, -1.1, 6, '#ff3d6e', 0.3)
    halo.set(21, 5.8, 4.3, -2.1, 5, '#ff9a3d', 0.26)
    halo.set(22, -5.4, 5.6, -1.2, 4, '#3f90ff', 0.2)
    halo.set(23, 0, -20, 0, 0, '#ffffff', 0)
    const set = new Group()
    set.add(town, neon, posts)
    const still = bake(set)
    const { floor } = shinyFloor(scene, [still, halo.mesh], '#090c1c', 0.7)
    // Puddles: the road is glassier in patches, and the rain breaks it up.
    const road = new ShaderMaterial({
      uniforms: { uT: { value: 0 } },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT; varying vec3 vW; float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float ring(vec2 p) { vec2 i = floor(p); vec2 f = fract(p) - .5; float r = h(i); float t = fract(uT * .9 + r); float d = length(f - (vec2(h(i + 3.), h(i + 9.)) - .5) * .5); return smoothstep(.03, 0., abs(d - t * .32)) * (1. - t) * step(.45, r); }
        void main() { vec2 p = vW.xz; float w = smoothstep(.4, .62, n(p * .5) * .7 + n(p * 1.7) * .3); float a = mix(.86, .38, w); a += (n(p * vec2(9., 3.) + vec2(0., uT * 3.)) - .5) * .16 * w;
          float k = (ring(p * 1.5) + ring(p * 1.1 + 5.)) * (.25 + .5 * w) * smoothstep(22., 4., length(vW - cameraPosition)); gl_FragColor = vec4(vec3(.018, .024, .06) + vec3(.4, .5, .8) * k, a); }`,
      transparent: true,
    })
    floor.material = road as unknown as MeshBasicMaterial
    // Rain, as thin streaks.
    const drops = 420
    const streak = many(new BoxGeometry(0.008, 0.5, 0.008), new MeshBasicMaterial({ color: '#9db4ff', transparent: true, opacity: 0.28, fog: false }), Array.from({ length: drops }, () => ({ x: r(-9, 9), y: r(0, 10), z: r(-14, 5) })))
    const a = streak.instanceMatrix.array as Float32Array
    const moon = new DirectionalLight('#6f8cff', 1.1)
    moon.position.set(4, 12, 9)
    const pl = new PointLight('#ff3d6e', 30, 12, 1.7)
    pl.position.set(-4.6, 4.2, 0)
    const pr = new PointLight('#ffa040', 26, 12, 1.7)
    pr.position.set(4.6, 4.3, -1)
    scene.add(still, halo.mesh, streak, moon, pl, pr, new AmbientLight('#5a6cc0', 0.8))
    return (t, dt, lev, hit) => {
      view(camera, t, 0, 2.3, 9.5, 0, 3.3, -8, 0.5)
      road.uniforms.uT.value = t
      for (let i = 0; i < drops; i++) {
        a[i * 16 + 13] -= dt * 13
        if (a[i * 16 + 13] < 0) a[i * 16 + 13] += 10
      }
      streak.instanceMatrix.needsUpdate = true
      // Old neon: mostly steady, now and then a flicker.
      const flick = Math.sin(t * 0.7) > 0.96 && Math.sin(t * 47) > 0 ? 0.35 : 1
      halo.alpha(20, (0.24 + 0.3 * lev + 0.12 * hit) * flick)
      halo.alpha(22, 0.16 + 0.25 * lev)
      halo.alpha(21, 0.2 + 0.25 * lev + 0.1 * hit)
      pl.intensity = (24 + 50 * lev) * flick
      pr.intensity = 22 + 40 * lev
    }
  },
}

// ---- Alternative rock: amp stacks, a drum kit, moving lights ----------------------------------------------------
/** A 4x12 stack: two cabinets and a head. */
function stack(x: number, z: number, ry: number) {
  const g = new Group()
  const tolex = std('#14110f', { roughness: 0.85 })
  const cloth = std('#2b2521', { roughness: 1 })
  const cone = std('#0c0a09', { roughness: 0.5 })
  const gold = std('#c9973f', { metalness: 1, roughness: 0.3 })
  for (const y of [0.95, 2.75]) {
    g.add(mesh(new BoxGeometry(1.9, 1.76, 0.9), tolex, 0, y, 0), mesh(new BoxGeometry(1.74, 1.6, 0.04), cloth, 0, y, 0.45))
    for (const cx of [-0.42, 0.42]) for (const cy of [-0.39, 0.39]) {
      const s = mesh(new TorusGeometry(0.32, 0.035, 8, 28), cone, cx, y + cy, 0.47)
      const c = mesh(new CircleGeometry(0.3, 26), cone, cx, y + cy, 0.475)
      const d = mesh(new SphereGeometry(0.1, 14, 10, 0, Math.PI * 2, 0, HALF), std('#3a332e', { roughness: 0.4 }), cx, y + cy, 0.47)
      d.rotation.x = HALF
      g.add(s, c, d)
    }
  }
  g.add(mesh(new BoxGeometry(1.9, 0.62, 0.7), tolex, 0, 3.98, 0), mesh(new BoxGeometry(1.7, 0.2, 0.03), gold, 0, 3.86, 0.36), mesh(new BoxGeometry(0.09, 0.07, 0.05), flat('#ff3018', 2), 0.76, 3.86, 0.39))
  for (let i = 0; i < 7; i++) {
    const k = mesh(new CylinderGeometry(0.05, 0.05, 0.06, 12), tolex, -0.7 + i * 0.19, 3.86, 0.4)
    k.rotation.x = HALF
    g.add(k)
  }
  g.position.set(x, 0, z)
  g.rotation.y = ry
  return g
}

const altrock: Look = {
  backdrop: sky.HAZE,
  build({ scene, camera, renderer }) {
    const r = seeded(13)
    scene.fog = new Fog('#1c0805', 12, 36)
    reflections(renderer, scene, '#0c0504', [['#ff5a26', 8, -6, 6, 4, 4, 2], ['#ffb060', 6, 6, 7, -3, 4, 2], ['#ff2a18', 4, 0, 3, -8, 9, 1]])
    const rig = new Group()
    rig.add(stack(-6.6, -1.2, 0.42), stack(-8.6, -0.1, 0.6), stack(6.6, -1.2, -0.42), stack(8.6, -0.1, -0.6))
    // The kit, on its riser at the back.
    const kit = new Group()
    const shell = std('#8f1710', { roughness: 0.22, metalness: 0.25 })
    const skin = std('#8a7a68', { roughness: 0.5 })
    const chrome = std('#d8d3cb', { roughness: 0.18, metalness: 1 })
    const drum = (rad: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const d = new Group()
      d.add(mesh(new CylinderGeometry(rad, rad, h, 32), shell), mesh(new CylinderGeometry(rad * 0.98, rad * 0.98, h + 0.02, 32), skin))
      for (const s of [-1, 1]) {
        const hoop = mesh(new TorusGeometry(rad, 0.03, 8, 40), chrome, 0, (s * h) / 2, 0)
        hoop.rotation.x = HALF
        d.add(hoop)
      }
      d.position.set(x, y, z)
      d.rotation.set(rx, 0, rz)
      kit.add(d)
    }
    drum(0.72, 0.8, 0, 0.75, 0, HALF)
    drum(0.34, 0.36, -0.45, 1.72, 0, 0.35)
    drum(0.36, 0.4, 0.45, 1.72, 0, 0.35)
    drum(0.47, 0.7, 1.35, 0.7, 0.2)
    drum(0.4, 0.26, -1.1, 0.95, 0.35)
    for (const [x, y, z, tilt] of [[-1.55, 2.4, -0.2, 0.25], [1.6, 2.5, -0.2, -0.25], [-1.95, 1.45, 0.4, 0]] as const) {
      const c = mesh(new ConeGeometry(0.62, 0.07, 36, 1, true), std('#e0b050', { metalness: 1, roughness: 0.25, side: DoubleSide }), x, y, z)
      c.rotation.set(0.25, 0, tilt)
      kit.add(c, mesh(new CylinderGeometry(0.02, 0.02, y, 6), chrome, x, y / 2, z))
    }
    kit.position.set(0, 0.6, -5.2)
    kit.scale.setScalar(1.25)
    rig.add(kit, mesh(new BoxGeometry(6.4, 0.6, 3.4), std('#0f0c0b', { roughness: 0.6 }), 0, 0.3, -5.2))
    // Truss across the top with moving heads.
    const truss = new Group()
    const steel = std('#8d8a88', { metalness: 1, roughness: 0.35 })
    for (const [y, z] of [[7.3, -3], [7.9, -3], [7.6, -2.5]]) {
      const b = mesh(new CylinderGeometry(0.05, 0.05, 26, 8), steel, 0, y, z)
      b.rotation.z = HALF
      truss.add(b)
    }
    const lace: Put[] = []
    for (let i = 0; i < 40; i++) lace.push({ x: -13 + i * 0.66, y: 7.6, z: -3, ry: i % 2 ? 0.8 : -0.8 })
    truss.add(many(new BoxGeometry(0.04, 0.68, 0.04), steel, lace))
    const colors = ['#ff2a14', '#ff8a1e', '#ff3a1a', '#ffb347', '#ff3a1a', '#ff8a1e', '#ff2a14']
    const flares = discs(colors.length * 2)
    const heads = colors.map((c, i) => {
      const b = beam(c, 13, 1.7, 0.5)
      b.mesh.position.set(-10.5 + i * 3.5, 7.1, -2.8)
      scene.add(b.mesh)
      truss.add(mesh(new CylinderGeometry(0.18, 0.24, 0.42, 14), std('#0d0c0c'), -10.5 + i * 3.5, 7.15, -2.8))
      flares.set(i, -10.5 + i * 3.5, 6.95, -2.7, 1.5, c, 0.8)
      flares.set(i + colors.length, 0, 0.02, 0, 3, c, 0.3)
      return b
    })
    const left = new SpotLight('#ff6a3a', 900, 0, 0.6, 0.8, 1.8)
    left.position.set(-2, 8, 6)
    left.target.position.set(-7, 1.5, -1)
    const right = new SpotLight('#ffa04a', 900, 0, 0.6, 0.8, 1.8)
    right.position.set(2, 8, 6)
    right.target.position.set(7, 1.5, -1)
    const back = new PointLight('#ff3010', 60, 16, 1.6)
    back.position.set(0, 3.4, -7.4)
    const set = new Group()
    set.add(rig, truss)
    const still = bake(set)
    const { under } = shinyFloor(scene, [still, flares.mesh, ...heads.map((h) => h.mesh)], '#0a0504', 0.72)
    const embers = particles(130, r, { box: [24, 9, 12], at: [0, 0, -1], v: [0.15, 0.9, 0], size: 0.07, color: '#ff8a30', a: 0.95, sway: 0.5, twinkle: 0.7 })
    const front = new DirectionalLight('#ffb080', 1.1)
    front.position.set(0, 5, 12)
    const kitLight = new SpotLight('#ffd0a0', 110, 0, 0.35, 0.9, 1.8)
    kitLight.position.set(0, 9, 3)
    kitLight.target.position.set(0, 1.4, -5)
    scene.add(front, kitLight, kitLight.target, still, flares.mesh, left, left.target, right, right.target, back, embers.mesh, new AmbientLight('#6a3426', 0.5))
    const to = new Vector3()
    return (t, _dt, lev, hit) => {
      view(camera, t, 0, 2.5, 10.4, 0, 3.4, -4, 0.6)
      heads.forEach((b, i) => {
        const x = b.mesh.position.x + 5 * Math.sin(t * (0.35 + i * 0.05) + i * 1.7)
        const z = 1.5 + 3 * Math.cos(t * 0.3 + i)
        aim(b.mesh, x, 0, z)
        under.children[2 + i].quaternion.copy(b.mesh.quaternion)
        to.set(x, 0.03, z)
        b.k.value = 0.22 + 0.7 * lev + 0.35 * hit
        flares.set(i + heads.length, to.x, to.y, to.z, 2.6, colors[i], 0.12 + 0.3 * lev)
        flares.alpha(i, 0.5 + 0.7 * lev + 0.4 * hit)
      })
      back.intensity = 40 + 130 * lev + 60 * hit
      tick(t, renderer, embers)
    }
  },
}

// ---- Pop: soap bubbles, glossy hearts and stars ---------------------------------------------------------------
const pop: Look = {
  backdrop: sky.PASTEL,
  build({ scene, camera, renderer }) {
    const r = seeded(21)
    reflections(renderer, scene, '#5a3a78', [['#ff9ad0', 6, 5, 6, 5, 5, 4], ['#8fd4ff', 6, -7, 3, 4, 4, 6], ['#ffffff', 9, 0, 9, 2, 4, 2], ['#ffd98a', 3, 3, -6, 4, 6, 3]])
    // Bubbles: clear film that shows its colours toward the rim.
    const film = new ShaderMaterial({
      uniforms: { uT: { value: 0 }, uLev: { value: 0 } },
      vertexShader: `varying vec3 vN, vV; varying float vS; uniform float uT; void main() { mat4 im = modelMatrix * instanceMatrix; float s = im[3][0] * 3.7 + im[3][2];
        vec3 p = position * (1. + .025 * sin(uT * 2. + position.y * 4. + s)); vec4 w = im * vec4(p, 1.); vN = normalize(mat3(im) * normal); vV = normalize(cameraPosition - w.xyz); vS = s; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uT, uLev; varying vec3 vN, vV; varying float vS; void main() { vec3 n = normalize(vN); float f = 1. - max(0., dot(n, vV)); float e = pow(f, 2.2);
        float th = f * 1.6 + .35 * sin(n.y * 5. + uT * .4 + vS) + .25 * sin(n.x * 7. - uT * .3); vec3 c = .5 + .5 * cos(6.2832 * (th + vec3(0., .33, .67)));
        vec3 h = normalize(normalize(vec3(-.4, .8, .6)) + vV); float s = pow(max(0., dot(n, h)), 140.) + .35 * pow(max(0., dot(n, normalize(normalize(vec3(.6, -.5, .5)) + vV))), 60.);
        float a = e * .8 + .05; gl_FragColor = vec4(c * a * (1.05 + .6 * uLev) + s * 1.2, a * .5 + s); }`,
      transparent: true, depthWrite: false, premultipliedAlpha: true,
    })
    const place = (n: number, lo: number, hi: number) => Array.from({ length: n }, (_, i) => ({ x: (i % 2 ? 1 : -1) * r(1.5, 9), y: r(-6, 8), z: r(-9, 3), s: r(lo, hi), v: r(0.18, 0.5), a: r(0, 6), w: r(0.2, 0.7) }))
    const bubbles = place(34, 0.22, 1.05)
    const bub = many(new SphereGeometry(1, 40, 28), film, bubbles)
    bub.renderOrder = 4
    const gloss = (c: string) => new MeshPhysicalMaterial({ color: c, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, metalness: 0.05 })
    const heart = new Shape()
    heart.moveTo(0, -0.95)
    heart.bezierCurveTo(-0.35, -0.55, -1.15, -0.1, -1.1, 0.42)
    heart.bezierCurveTo(-1.05, 0.98, -0.25, 1.05, 0, 0.45)
    heart.bezierCurveTo(0.25, 1.05, 1.05, 0.98, 1.1, 0.42)
    heart.bezierCurveTo(1.15, -0.1, 0.35, -0.55, 0, -0.95)
    const starS = new Shape(Array.from({ length: 10 }, (_, i) => new Vector2(Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.5 : 1.05), Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.5 : 1.05))))
    const puff = (s: Shape) => {
      const g = new ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.24, bevelSegments: 7, curveSegments: 20 })
      g.center()
      return g
    }
    const sets: { o: InstancedMesh; at: ReturnType<typeof place> }[] = []
    const put = (g: BufferGeometry, c: string, n: number, lo: number, hi: number) => {
      const at = place(n, lo, hi)
      sets.push({ o: many(g, gloss(c), at), at })
    }
    put(puff(heart), '#ff2a7f', 7, 0.35, 0.72)
    put(puff(starS), '#ffa800', 7, 0.3, 0.62)
    put(new TorusGeometry(0.7, 0.3, 24, 48), '#5fc8ff', 6, 0.35, 0.62)
    put(new SphereGeometry(0.8, 32, 24), '#a67bff', 7, 0.25, 0.55)
    const sun = new DirectionalLight('#fff0fa', 2.2)
    sun.position.set(-4, 8, 7)
    const low = new DirectionalLight('#7fb8ff', 1.2)
    low.position.set(5, -4, 5)
    const glit = particles(150, r, { box: [24, 16, 12], at: [0, -7, -3], v: [0, 0.35, 0], size: 0.07, color: '#ffffff', a: 0.95, sway: 0.4, twinkle: 0.95, colors: ['#ffffff', '#ffd0ee', '#cfe8ff', '#fff0b8'] })
    scene.add(bub, ...sets.map((s) => s.o), sun, low, glit.mesh, new AmbientLight('#ffd9f4', 0.55))
    const m = new Matrix4()
    const q = new Quaternion()
    const ax = new Vector3()
    const move = (o: InstancedMesh, at: ReturnType<typeof place>, t: number, dt: number, lev: number, k: number, spin: boolean) => {
      at.forEach((p, i) => {
        p.y += dt * p.v * (1 + 1.6 * lev)
        if (p.y > 8.5) p.y = -7
        const s = p.s * k
        q.setFromAxisAngle(ax.set(0.25 * Math.sin(p.a), 1, 0.35 * Math.cos(p.a)).normalize(), spin ? Math.sin(t * p.w + p.a) * 0.9 : 0)
        o.setMatrixAt(i, m.compose(new Vector3(p.x + 0.4 * Math.sin(t * p.w + p.a), p.y, p.z), q, new Vector3(s, s, s)))
      })
      o.instanceMatrix.needsUpdate = true
    }
    return (t, dt, lev, hit) => {
      view(camera, t, 0, 0.6, 9.5, 0, 0.4, -2, 0.7)
      film.uniforms.uT.value = t
      film.uniforms.uLev.value = lev
      move(bub, bubbles, t, dt, lev, 1 + 0.05 * hit, false)
      for (const s of sets) move(s.o, s.at, t, dt, lev, 1 + 0.12 * hit, true)
      tick(t, renderer, glit)
    }
  },
}

// ---- Party: a mirror ball over a lit dance floor ----------------------------------------------------------------
const party: Look = {
  backdrop: sky.CLUB,
  build({ scene, camera, renderer }) {
    const r = seeded(17)
    scene.fog = new Fog('#12082a', 14, 42)
    reflections(renderer, scene, '#3a2f6a', [
      ...Array.from({ length: 34 }, (_, i): [string, number, number, number, number, number, number] => {
        const a = r(0, 6.3)
        const y = r(-0.7, 0.95)
        return [['#ff5fc0', '#5fd4ff', '#ffe58a', '#ffffff', '#9a6bff'][i % 5], r(3, 10), Math.cos(a) * 8, y * 7, Math.sin(a) * 8, r(0.6, 1.8), r(0.6, 1.8)]
      }),
      ['#ff4fb0', 14, 6, 4, 4, 2, 2], ['#4fd0ff', 14, -6, 5, 4, 2, 2], ['#ffe070', 12, 0, 7, 5, 1.5, 1.5], ['#8a5bff', 10, -4, -3, 6, 3, 2], ['#5cff9a', 9, 5, -2, 5, 2, 2], ['#ffffff', 16, 2, 5, 6, 1, 1]])
    // Two balls, left and right of the panels: square mirrors set around a sphere.
    const tiles: { p: Vector3; lat: number; lon: number }[] = []
    const rows = 20
    for (let i = 1; i < rows; i++) {
      const lat = (i / rows) * Math.PI
      const n = Math.max(4, Math.round(Math.sin(lat) * rows * 2))
      for (let k = 0; k < n; k++) tiles.push({ p: new Vector3(), lat, lon: (k / n) * Math.PI * 2 })
    }
    const makeBall = (x: number, y: number, z: number, s: number) => {
      const g = new Group()
      const mirror = std('#ffffff', { metalness: 1, roughness: 0.06, flatShading: true, envMapIntensity: 1.5 })
      const o = many(new BoxGeometry(0.143, 0.143, 0.03), mirror, tiles.map(() => ({ x: 0, y: 0, z: 0 })))
      const m = new Matrix4()
      const q = new Quaternion()
      tiles.forEach((t, i) => {
        const n = new Vector3(Math.sin(t.lat) * Math.cos(t.lon), Math.cos(t.lat), Math.sin(t.lat) * Math.sin(t.lon))
        // Each mirror sits a hair off true, which is what makes a real one sparkle.
        q.setFromUnitVectors(new Vector3(0, 0, 1), n.clone().add(new Vector3(r(-0.05, 0.05), r(-0.05, 0.05), r(-0.05, 0.05))).normalize())
        o.setMatrixAt(i, m.compose(n, q, new Vector3(1, 1, 1)))
      })
      g.add(mesh(new SphereGeometry(0.97, 32, 20), std('#15131c', { roughness: 0.7 })), o)
      g.position.set(x, y, z)
      g.scale.setScalar(s)
      return g
    }
    const balls = [makeBall(5.7, 5.0, -0.6, 1.35), makeBall(-6.4, 5.7, -3, 1.1)]
    const wire = std('#777788', { metalness: 1, roughness: 0.3 })
    const wires = balls.map((b) => mesh(new CylinderGeometry(0.02, 0.02, 6, 6), wire, b.position.x, b.position.y + 3 + b.scale.x, b.position.z))
    // The floor: tiles that light up in waves, over a mirror image of the room.
    const { under } = shinyFloor(scene, [...balls], '#07041a', 0.75)
    const floor = new ShaderMaterial({
      uniforms: { uT: { value: 0 }, uLev: { value: 0 }, uHit: { value: 0 } },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT, uLev, uHit; varying vec3 vW; float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() { vec2 g = vW.xz / 1.25; vec2 i = floor(g); vec2 f = abs(fract(g) - .5); float w = max(fwidth(g.x), fwidth(g.y)); float in_ = smoothstep(.47, .47 - max(.04, w), max(f.x, f.y));
          float k = h(i + floor(uT * .8)) ; float wave = .5 + .5 * sin(length(i) * .9 - uT * 2.2); float on = smoothstep(.45, 1., k * .6 + wave * .5);
          vec3 c = .5 + .5 * cos(6.2832 * (h(i) * .5 + uT * .03 + vec3(0., .33, .67))); float soft = 1. - .7 * dot(f, f) * 2.;
          float a = in_ * (.10 + on * (.35 + .8 * uLev + .45 * uHit)) * soft * smoothstep(34., 8., length(vW - cameraPosition)); gl_FragColor = vec4(c * a, 1.); }`,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    })
    const lit = mesh(new PlaneGeometry(50, 40), floor, 0, 0.01, -8)
    lit.rotation.x = -HALF
    lit.renderOrder = 2
    // Moving heads and lasers.
    const colors = ['#ff3da0', '#3dc4ff', '#ffd23d', '#7a4bff', '#3dff94', '#ff6a3d']
    const flares = discs(6 + 70)
    const heads = colors.map((c, i) => {
      const b = beam(c, 14, 1.35, 0.5)
      b.mesh.position.set(-9.5 + i * 3.8, 8.4, -4)
      flares.set(i, b.mesh.position.x, 8.3, -3.9, 1.6, c, 0.8)
      scene.add(b.mesh)
      return b
    })
    // The balls' reflections, sweeping over the floor and the back wall.
    const dots = Array.from({ length: 70 }, () => ({ a: r(0, 6.3), d: r(3, 16), v: r(0.1, 0.17), s: r(0.18, 0.5), c: ['#ffffff', '#ffc0e4', '#bfe8ff', '#fff0b0'][Math.floor(r(0, 4))] }))
    const conf = Array.from({ length: 150 }, () => ({ x: r(-11, 11), y: r(0, 10), z: r(-9, 5), a: r(0, 6), v: r(0.5, 1.1), w: r(1, 4), ax: new Vector3(r(-1, 1), r(-1, 1), r(-1, 1)).normalize() }))
    const paper = many(new PlaneGeometry(0.1, 0.17), std('#ffffff', { side: DoubleSide, roughness: 0.35, metalness: 0.4 }), conf.map((c, i) => ({ ...c, color: colors[i % 6] })))
    const key = new DirectionalLight('#ffd0f0', 1.4)
    key.position.set(3, 8, 8)
    const pink = new PointLight('#ff3da0', 60, 18, 1.6)
    pink.position.set(-6, 5, 3)
    const cyan = new PointLight('#3dc4ff', 60, 18, 1.6)
    cyan.position.set(6, 3, 3)
    scene.add(...balls, ...wires, lit, flares.mesh, paper, key, pink, cyan, new AmbientLight('#8070ff', 0.5))
    const m = new Matrix4()
    const q = new Quaternion()
    const c3 = new Color()
    return (t, dt, lev, hit) => {
      view(camera, t, 0, 2.5, 9.6, 0, 3.4, -4, 0.6)
      floor.uniforms.uT.value = t
      floor.uniforms.uLev.value = lev
      floor.uniforms.uHit.value = hit
      balls.forEach((b, i) => (under.children[i].rotation.y = b.rotation.y = (i ? -1 : 1) * t * 0.35))
      heads.forEach((b, i) => {
        aim(b.mesh, b.mesh.position.x + 6 * Math.sin(t * (0.5 + i * 0.07) + i * 1.3), 0, 2 + 4 * Math.cos(t * 0.4 + i * 2))
        b.k.value = 0.2 + 0.6 * lev + 0.4 * hit
        flares.alpha(i, 0.45 + 0.6 * lev + 0.4 * hit)
      })
      dots.forEach((d, i) => {
        const a = d.a + t * d.v
        const x = Math.cos(a) * d.d
        const z = Math.sin(a) * d.d - 5
        const up = z < -11
        flares.set(6 + i, x, up ? -z - 10.5 : 0.04, up ? -11 : z, d.s * (up ? 1 : 0.8), c3.set(d.c), (0.3 + 0.5 * lev) * (0.6 + 0.4 * Math.sin(t * 3 + i)))
      })
      conf.forEach((c, i) => {
        c.y -= dt * c.v * (1 + lev)
        c.a += dt * c.w
        if (c.y < 0) c.y = 10
        paper.setMatrixAt(i, m.compose(new Vector3(c.x + 0.4 * Math.sin(t + c.w * 9), c.y, c.z), q.setFromAxisAngle(c.ax, c.a), new Vector3(1, 1, 1)))
      })
      paper.instanceMatrix.needsUpdate = true
    }
  },
}

export const LOOKS: Record<ThemeId, Look> = { ambient, xmas, scifi, jazz, blues, altrock, pop, party }
