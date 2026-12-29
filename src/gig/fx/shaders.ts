// The Gig themes' scenes as GPU fragment shaders (WebGL2), drawn by fx/shaderWorker.ts behind the panels. Each
// scene is one full-window pass: procedural noise for smoke, haze and clouds, light cones lit by that haze,
// layered parallax, glows and lens streaks, then a filmic tone curve, vignette and a little grain. The page
// sends one number from the music (uLev, 0..1), which brightens the lights and speeds things up.
import type { ThemeId } from '../themes'

export const VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`

export const COMMON = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uT;
uniform float uLev;
out vec4 fragColor;
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 h23(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }
float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
const mat2 RM = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * n2(p); p = RM * p; a *= .5; } return v; }
float fbm3(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * n3(p); p = p * 2.02 + vec3(5.1, 1.3, 7.7); a *= .5; } return v; }
float glow(float d, float r) { return r * r / (d * d + r * r); }
vec3 hue(float h) { return .5 + .5 * cos(6.2832 * (h + vec3(0., .33, .67))); }
// A filmic curve (ACES fit), a vignette and fine moving grain.
vec3 finish(vec3 c, vec2 uv, float vig, float grain) {
  c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.);
  vec2 q = uv - .5;
  c *= 1. - vig * dot(q, q) * 1.6;
  c += (h21(gl_FragCoord.xy + fract(uT * 7.13) * 917.) - .5) * grain;
  return c;
}
// Stars on a grid: one at most per cell, twinkling, with a soft halo.
vec3 starField(vec2 p, float scale, float t, float dens) {
  vec2 g = p * scale; vec2 id = floor(g); vec2 f = fract(g) - .5;
  vec3 r = h23(id);
  if (r.z > dens) return vec3(0.);
  vec2 o = (r.xy - .5) * .7; float d = length(f - o);
  float tw = .55 + .45 * sin(t * (1. + r.x * 3.) + r.y * 40.);
  float b = (smoothstep(.08, 0., d) + .0025 / (d * d + .004)) * tw;
  return b * mix(vec3(.75, .85, 1.), vec3(1., .85, .7), r.y) * (.4 + r.x);
}
// A light cone from src along dir: 0 outside, soft at the edges, fading with distance.
float cone(vec2 p, vec2 src, vec2 dir, float w0, float spread, float fade) {
  vec2 v = p - src; float along = dot(v, dir); float across = abs(v.x * dir.y - v.y * dir.x);
  float w = w0 + max(along, 0.) * spread;
  return along > 0. ? smoothstep(w, w * .2, across) * exp(-along * fade) : 0.;
}
`

export const MAIN = `
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  fragColor = vec4(scene(uv, p), 1.);
}`

// ---- Ambient: aurora over a still lake, mountains, mist ---------------------------------------------------
const AMBIENT = `
vec3 sky(vec2 uv, vec2 p, float t) {
  vec3 c = mix(vec3(.03, .07, .12), vec3(.004, .01, .03), smoothstep(.3, 1., uv.y));
  c += starField(p + vec2(t * .003, 0.), 70., t, .08) * .9;
  vec3 a = vec3(0.);
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float x = p.x * (1.1 + fk * .25) + fk * 3.1;
    float base = .6 + fk * .07 + .12 * (fbm(vec2(x * .9 + t * .025, fk * 7. + t * .01)) - .5) + .03 * sin(x * 2.3 + t * .15);
    float d = uv.y - base;
    float fold = fbm(vec2(x * 2.4 - t * .04, fk * 3.)) * 6.28;
    float rays = .3 + .7 * n2(vec2(x * 34. + fold * 1.5, uv.y * 1.5 - t * .25 + fk));
    float up = d > 0. ? exp(-d / (.14 + fk * .05)) : exp(d * 60.);
    float shimmer = .6 + .4 * sin(x * 5. + fold + t * .4);
    vec3 lo = k == 1 ? vec3(.5, .2, .95) : vec3(.1, 1., .6);
    vec3 hi = k == 1 ? vec3(.95, .25, .6) : vec3(.25, .45, 1.);
    a += up * rays * shimmer * mix(lo, hi, clamp(d * 3., 0., 1.)) * (k == 2 ? .5 : 1.);
  }
  return c + a * (.5 + .9 * uLev) * .85;
}
float ridge(float x) { return .27 + .11 * fbm(vec2(x * 1.3 + 4., 1.)) + .05 * fbm(vec2(x * 4., 3.)) - .04; }
float hills(float x) { return .27 + .05 * fbm(vec2(x * 2.2 + 9., 5.)) - .01; }
vec3 scene(vec2 uv, vec2 p) {
  float t = uT; float hz = .27;
  vec3 c;
  if (uv.y > hz) {
    c = sky(uv, p, t);
    float m = ridge(p.x);
    if (uv.y < m) c = vec3(.02, .045, .075) + vec3(.02, .1, .09) * smoothstep(m - .12, m, uv.y) * (.6 + uLev);
    if (uv.y < hills(p.x)) c = vec3(.006, .012, .02);
    c += vec3(.08, .12, .16) * fbm(vec2(p.x * 3. + t * .02, uv.y * 8.)) * exp(-(uv.y - hz) * 14.);
  } else {
    // The lake: the sky upside down, broken by ripples that get finer toward the horizon.
    float d = hz - uv.y;
    float rip = (fbm(vec2(p.x * 7., d * 70. - t * .7)) - .5) * d * 1.2 + .004 * sin(p.x * 60. + t * 1.5);
    float ry = hz + d + rip;
    vec2 ruv = vec2(uv.x + rip * .3, ry);
    vec2 rp = vec2(p.x + rip * .3, (ry * uRes.y - .5 * uRes.y) / uRes.y);
    c = sky(ruv, rp, t) * .5;
    if (ry < ridge(rp.x)) c = vec3(.015, .03, .05);
    if (ry < hills(rp.x)) c = vec3(.004, .008, .014);
    c = mix(c, vec3(.008, .016, .03), smoothstep(0., .3, d) * .7);
    c += vec3(.08, .12, .16) * exp(-d * 30.) * .4;
  }
  return finish(c, uv, .5, .03);
}`

// ---- Sci-fi: a lit nebula, parallax stars, a ringed planet, a neon floor ------------------------------------
const SCIFI = `
vec3 nebula(vec2 p, float t) {
  vec2 q = p * 1.3 + vec2(t * .008, 0.);
  vec2 w = vec2(fbm(q * 1.5 + vec2(0., t * .015)), fbm(q * 1.5 + vec2(5.2, 1.3)));
  float d = fbm(q * 2. + w * 2.2);
  float l = fbm(q * 2. + w * 2.2 + vec2(.05, .06));
  float lit = clamp((d - l) * 7. + .5, 0., 1.);
  float den = smoothstep(.35, .9, d);
  vec3 col = mix(vec3(.35, .1, .75), vec3(1., .25, .65), w.x);
  col = mix(col, vec3(.15, .65, 1.), smoothstep(.5, .8, w.y));
  return col * den * (.2 + 1.1 * lit) * .85;
}
vec3 scene(vec2 uv, vec2 p) {
  float t = uT; float sp = 1. + uLev * 3.; float asp = uRes.x / uRes.y;
  vec3 c = vec3(.004, .006, .02) + nebula(p, t);
  c *= .7 + .6 * fbm(p * 5. + 20.);
  for (int k = 0; k < 3; k++) { float fk = float(k); c += starField(p + vec2(t * .004 * (1. + fk * 2.) * sp, fk * 3.), 40. + fk * 35., t, .1 - fk * .02) * (1. - fk * .25); }
  // The planet, lit from the upper left, with an atmosphere and a ring.
  vec2 pc = vec2(asp * .5 - .24, .25); float R = .1;
  vec2 d = p - pc; float r = length(d);
  vec2 rd = mat2(cos(.35), sin(.35), -sin(.35), cos(.35)) * d;
  float rr = length(rd * vec2(1., 3.6));
  float ring = smoothstep(1.45 * R, 1.5 * R, rr) * smoothstep(2.3 * R, 2.2 * R, rr) * (.55 + .45 * sin(rr / R * 28.));
  vec3 ringC = vec3(.75, .8, 1.) * ring * .5;
  bool back = rd.y > 0.;
  if (back && r > R) c += ringC;
  if (r < R) {
    vec3 n = vec3(d / R, sqrt(max(0., 1. - dot(d, d) / (R * R))));
    float bands = fbm(vec2(n.y * 7. + fbm(n.xy * 3. + t * .01) * 1.5, t * .004));
    vec3 surf = mix(vec3(.12, .16, .5), vec3(.55, .75, 1.), bands);
    float dif = max(dot(n, normalize(vec3(-.6, .45, .5))), 0.);
    c = surf * (.02 + dif * 1.1) + vec3(.4, .6, 1.) * pow(1. - n.z, 3.) * (.25 + dif) * .9;
    // The ring's shadow across the planet.
    c *= 1. - .6 * smoothstep(.02, 0., abs(rd.y + .02)) * step(abs(rd.x), R);
  } else c += vec3(.3, .5, 1.) * glow(r - R, .012) * .5;
  if (!back) c += ringC;
  // The neon floor rolling toward you.
  float hz = .3;
  c += vec3(1., .3, .8) * exp(-abs(uv.y - hz) * 30.) * (.25 + .4 * uLev);
  if (uv.y < hz) {
    float dz = hz - uv.y; float z = .06 / dz; float x = p.x * z;
    float zz = z * .6 - t * (.5 + uLev);
    float lz = abs(fract(zz) - .5) / max(fwidth(zz), 1e-4);
    float lx = abs(fract(x * 1.5) - .5) / max(fwidth(x * 1.5), 1e-4);
    float fade = exp(-z * .12);
    vec3 floorC = vec3(.01, .005, .03);
    floorC += vec3(1., .3, .85) * (1. - smoothstep(0., 1.6, lz)) * fade * (.6 + .6 * uLev);
    floorC += vec3(.15, .85, 1.) * (1. - smoothstep(0., 1.6, lx)) * fade * .7;
    floorC += vec3(1., .3, .8) * exp(-dz * 18.) * .35;
    c = floorC;
  }
  return finish(c, uv, .55, .03);
}`

// ---- Jazz: a spotlight through cigarette smoke, lamps out of focus, dust in the beam ------------------------
const JAZZ = `
vec3 bokeh(vec2 p, float scale, float t, vec3 tint) {
  vec2 g = p * scale + vec2(t * .01, 0.); vec2 id = floor(g); vec2 f = fract(g) - .5; vec3 r = h23(id);
  if (r.z < .55) return vec3(0.);
  vec2 o = (r.xy - .5) * .5; float d = length(f - o); float rad = .18 + .15 * r.x;
  float disc = smoothstep(rad, rad - .03, d); float rim = smoothstep(rad - .07, rad - .01, d) * disc;
  return mix(tint, vec3(1., .5, .3), r.y) * (disc * .3 + rim * .35) * (.65 + .35 * sin(t * .5 + r.x * 20.));
}
vec3 scene(vec2 uv, vec2 p) {
  float t = uT; float asp = uRes.x / uRes.y;
  vec3 c = mix(vec3(.05, .02, .015), vec3(.012, .006, .005), uv.y * .6 + .2);
  c += bokeh(p, 4., t, vec3(1., .75, .4)) * .7 * smoothstep(-.1, .4, p.y);
  c += bokeh(p + 7., 2.3, t, vec3(1., .6, .35)) * .45 * smoothstep(-.2, .5, p.y);
  vec2 src = vec2(-asp * .5 + .25, .62); vec2 dir = normalize(vec2(.45, -1.));
  float beam = cone(p, src, dir, .04, .3, .8);
  float smoke = fbm3(vec3(p * 2.2 + vec2(0., -t * .05), t * .06));
  float fine = fbm3(vec3(p * 6. - vec2(t * .03, t * .08), t * .1));
  float dens = .2 + 1.2 * smoke * smoke + .35 * fine;
  c += vec3(1., .8, .52) * beam * dens * (.55 + .7 * uLev);
  c += vec3(.25, .12, .07) * smoke * smoke * .35;
  // Dust glittering where the beam catches it.
  vec2 g = p * 28. + vec2(0., t * .5); vec2 id = floor(g); vec2 f = fract(g) - .5; vec3 r = h23(id);
  vec2 o = (r.xy - .5) * .6 + .15 * vec2(sin(t * .7 + r.z * 9.), cos(t * .5 + r.x * 7.));
  c += vec3(1., .9, .7) * smoothstep(.07, 0., length(f - o)) * step(.8, r.z) * beam * 1.6 * (.5 + .5 * sin(t * 3. + r.y * 30.));
  vec2 sv = p - src;
  c += vec3(1., .85, .6) * (glow(length(sv), .03) * .8 + exp(-abs(sv.y) * 60.) * exp(-abs(sv.x) * 2.5) * .25);
  return finish(c, uv, .9, .05);
}`

// ---- Blues: rain on the window, the street's neon blurred behind it ------------------------------------------
const BLUES = `
vec3 city(vec2 uv, vec2 p, float blur) {
  vec3 c = mix(vec3(.02, .04, .1), vec3(.008, .012, .035), uv.y);
  for (int k = 0; k < 3; k++) {
    float fk = float(k); float sc = 3. + fk * 2.;
    vec2 g = p * sc + vec2(fk * 11. + uT * .01 * (fk + 1.), fk * 5.); vec2 id = floor(g); vec2 f = fract(g) - .5; vec3 r = h23(id);
    if (r.z > .55) continue;
    vec2 o = (r.xy - .5) * .5; float d = length(f - o); float rad = .035 + blur * .3;
    float a = smoothstep(rad, rad * .3, d) * (.1 / (rad + .05));
    vec3 col = r.y < .45 ? vec3(.2, .45, 1.) : r.y < .8 ? vec3(1., .62, .22) : vec3(1., .2, .35);
    c += col * a * (.55 + .45 * sin(uT * (.2 + r.x) + r.y * 9.)) * (1. + uLev * .8);
  }
  return c;
}
// One layer of running drops: x = the water, y = glass wiped clear behind them.
vec2 drops(vec2 p, float t, float scale) {
  vec2 cell = vec2(1., 2.);
  vec2 gg = p * scale / cell; gg.y += t * .05;
  vec2 id = floor(gg); vec2 f = fract(gg); vec3 r = h23(id);
  float s = fract(t * (.05 + .07 * r.z) + r.y);
  s = s + .08 * sin(s * 30.) * (1. - s);
  float y = .92 - .84 * s;
  float x = .25 + .5 * r.x + .05 * sin(s * 12. + r.z * 6.);
  vec2 dv = (f - vec2(x, y)) * cell;
  // Each drop is a little dome of water: its slope bends the street behind it like a lens.
  float dl = length(dv * vec2(1., .85)) / .075;
  float drop = dl < 1. ? sqrt(1. - dl * dl) : 0.;
  float above = step(y, f.y); float fade = smoothstep(1., y, f.y);
  float tx = (f.x - x) * cell.x;
  float row = f.y * cell.y * 4.;
  vec2 bd = vec2(tx, (fract(row) - .5) / 4.);
  float bl = length(bd) / .028;
  float beads = (bl < 1. ? sqrt(1. - bl * bl) : 0.) * above * fade * step(.35, h21(id + floor(row)));
  float path = smoothstep(.06, .02, abs(tx)) * above * fade;
  return vec2(max(drop, beads), max(path, step(.01, max(drop, beads))));
}
float still(vec2 p, float t) {
  vec2 g = p * 14.; vec2 id = floor(g); vec2 f = fract(g) - .5; vec3 r = h23(id);
  float life = fract(t * .1 + r.z); float d = length(f - (r.xy - .5) * .6);
  float rad = .1 * (1. - life) + .02; float l = d / rad;
  return (l < 1. ? sqrt(1. - l * l) : 0.) * step(.5, r.z) * (1. - life);
}
vec2 rain(vec2 p, float t) {
  vec2 a = drops(p, t, 2.5); vec2 b = drops(p * 1.7 + 3.1, t * 1.1, 2.5); float s = still(p, t);
  return vec2(max(max(a.x, b.x), s), max(max(a.y, b.y), s));
}
vec3 scene(vec2 uv, vec2 p) {
  float t = uT; vec2 e = vec2(.002, 0.);
  vec2 R = rain(p, t);
  vec2 n = vec2(rain(p + e.xy, t).x - R.x, rain(p + e.yx, t).x - R.x);
  float clear = R.y;
  vec2 off = -n * 6.;
  vec3 c = city(uv + off, p + off, mix(1., .08, clear));
  c = mix(c, c * .65 + vec3(.03, .04, .07), (1. - clear) * .55);
  // A bright edge low on each drop, where it catches the light.
  c += vec3(.7, .8, 1.) * smoothstep(.02, .06, -n.y) * step(.01, R.x) * .35;
  return finish(c, uv, .6, .035);
}`

// ---- Alternative rock: beams through stage haze, flares, embers ---------------------------------------------
const ALTROCK = `
vec3 scene(vec2 uv, vec2 p) {
  float t = uT; float asp = uRes.x / uRes.y; float L = uLev;
  vec3 c = vec3(.012, .004, .004);
  float haze = fbm3(vec3(p * 1.8 + vec2(t * .02, t * .05), t * .05));
  float fine = fbm3(vec3(p * 4. - vec2(0., t * .15), t * .1));
  float dens = .15 + haze * haze * 1.3 + .25 * fine;
  for (int k = 0; k < 5; k++) {
    float fk = float(k);
    vec2 src = vec2((fk / 4. - .5) * asp * .85, -.55);
    float ang = sin(t * (.3 + fk * .07) + fk * 1.9) * .5 + (fk - 2.) * .08;
    vec2 dir = vec2(sin(ang), cos(ang));
    vec3 col = k == 1 || k == 3 ? vec3(1., .45, .08) : vec3(1., .12, .06);
    c += col * cone(p, src, dir, .015, .18, .8) * dens * (.35 + 1.4 * L) * 1.2;
    vec2 sv = p - src;
    c += col * (glow(length(sv), .02) * .9 + exp(-abs(sv.y) * 90.) * exp(-abs(sv.x) * 1.8) * .35) * (.5 + L);
  }
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 g = p * (16. + fk * 10.) + vec2(fk * 7., -t * (.8 + fk * .5) * (1. + L)); vec2 id = floor(g); vec2 f = fract(g) - .5; vec3 r = h23(id);
    vec2 o = (r.xy - .5) * .6 + vec2(.2 * sin(t * 2. + r.z * 20.), 0.);
    c += vec3(1., .45, .12) * smoothstep(.09, 0., length(f - o)) * step(.82, r.z) * (.5 + .5 * sin(t * 9. + r.x * 50.)) * (1.2 - uv.y) * 1.5;
  }
  c += vec3(.25, .05, .03) * exp(-(p.y + .5) * 3.) * haze * (.5 + L);
  return finish(c, uv, .8, .06);
}`

// ---- Pop: pastel clouds flowing, iridescent soap bubbles that bend the light --------------------------------
const POP = `
vec3 bg(vec2 p, float t) {
  vec2 q = p * 1.2; vec2 w = vec2(fbm(q + vec2(t * .03, 0.)), fbm(q + vec2(3.1, t * .025)));
  float f = fbm(q * 1.4 + w * 1.8);
  vec3 col = mix(mix(vec3(.95, .35, .65), vec3(.35, .7, 1.), w.x), mix(vec3(1., .8, .4), vec3(.6, .4, 1.), w.y), f);
  return col * (.16 + .16 * f);
}
float bubble(vec2 p, float t, float scale, float sp, out vec3 col, out vec2 off) {
  col = vec3(0.); off = vec2(0.);
  vec2 g = p * scale + vec2(0., -t * sp); vec2 id = floor(g); vec2 f = fract(g) - .5; vec3 r = h23(id);
  if (r.z > .45) return 0.;
  vec2 o = (r.xy - .5) * .4 + vec2(.08 * sin(t * .8 + r.z * 30.), 0.);
  float R = (.16 + .14 * r.x) * (1. + uLev * .15);
  vec2 d = (f - o) / R; float l = dot(d, d);
  if (l > 1.) return 0.;
  vec3 n = vec3(d, sqrt(1. - l)); float fr = pow(1. - n.z, 2.5);
  float th = fbm(d * 2. + vec2(t * .2, r.y * 9.)) * 1.5 + fr * 1.2;
  float spec = pow(max(dot(n, normalize(vec3(-.4, .5, .75))), 0.), 40.);
  col = hue(th) * (fr * .9 + .05) + spec * 1.3;
  off = d * R / scale * .35;
  return fr * .6 + .1 + spec;
}
vec3 scene(vec2 uv, vec2 p) {
  float t = uT; vec3 c = bg(p, t);
  for (int k = 0; k < 2; k++) {
    float fk = float(k); vec3 bc; vec2 off;
    float a = bubble(p + fk * 3.7, t, 2.4 + fk * 2.2, .1 + fk * .07, bc, off);
    if (a > 0.) c = bg(p - off, t) * 1.15 + bc * (.7 + .3 * fk);
  }
  vec2 g = p * 30. + vec2(0., -t * .3); vec2 id = floor(g); vec3 r = h23(id);
  c += vec3(1., .9, 1.) * smoothstep(.1, 0., length(fract(g) - .5 - (r.xy - .5) * .6)) * step(.94, r.z) * (.5 + .5 * sin(t * 4. + r.x * 40.));
  return finish(c, uv, .5, .025);
}`

// ---- Party: moving heads in haze, lasers, a mirror ball's spots, confetti -----------------------------------
const PARTY = `
vec3 scene(vec2 uv, vec2 p) {
  float t = uT; float asp = uRes.x / uRes.y; float L = uLev;
  vec3 c = vec3(.01, .006, .025);
  float haze = fbm3(vec3(p * 1.6 + vec2(t * .03, 0.), t * .04)); float dens = .2 + haze * haze * 1.4;
  for (int k = 0; k < 6; k++) {
    float fk = float(k);
    vec2 src = vec2((fk / 5. - .5) * asp * .9, .62);
    float ang = sin(t * (.45 + fk * .09) + fk * 1.3) * .65;
    vec2 dir = vec2(sin(ang), -cos(ang));
    vec3 col = hue(fk * .17 + t * .05);
    c += col * cone(p, src, dir, .012, .12, .6) * dens * (.4 + 1.3 * L);
    c += col * glow(length(p - src), .015) * .8;
  }
  vec2 ls = vec2(0., .62);
  for (int k = 0; k < 9; k++) {
    float fk = float(k);
    float ang = (fk - 4.) * .14 * (1. + .5 * sin(t * .7)) + .3 * sin(t * .4);
    vec2 dir = vec2(sin(ang), -cos(ang)); vec2 v = p - ls;
    float along = dot(v, dir); float across = abs(v.x * dir.y - v.y * dir.x);
    c += vec3(.2, 1., .5) * smoothstep(.003, 0., across) * step(0., along) * exp(-along * .8) * (.12 + .6 * L) * (.6 + dens);
  }
  vec2 g = p * 22. + vec2(t * .9, sin(t * .3) * 2.); vec2 id = floor(g); vec3 r = h23(id);
  c += mix(vec3(1.), hue(r.z), .4) * smoothstep(.12, 0., length(fract(g) - .5 - (r.xy - .5) * .5)) * step(.7, r.z) * (.4 + .6 * sin(t * 4. + r.x * 30.)) * (.4 + L);
  vec2 cg = p * vec2(14., 9.) + vec2(0., t * .9); vec2 cid = floor(cg); vec2 cf = fract(cg) - .5; vec3 cr = h23(cid);
  float ca = t * 3. + cr.x * 20.;
  vec2 cq = mat2(cos(ca), sin(ca), -sin(ca), cos(ca)) * (cf - (cr.yz - .5) * .5);
  float rect = step(abs(cq.x), .05 * abs(sin(t * 4. + cr.y * 10.)) + .01) * step(abs(cq.y), .08);
  c += hue(cr.z) * rect * step(.6, cr.x) * .9;
  c += hue(t * .05) * exp(-(p.y + .55) * 6.) * .2 * (.5 + L);
  return finish(c, uv, .7, .04);
}`

// ---- Christmas: a winter night behind the panels (the snow and lights stay in front) -------------------------
const XMAS = `
vec3 snowLayer(vec2 p, float t, float scale, float sp, float size, float blur) {
  vec2 g = p * scale + vec2(sin(t * .3 + p.y * 2.) * .3, t * sp); vec2 id = floor(g); vec2 f = fract(g) - .5; vec3 r = h23(id);
  vec2 o = (r.xy - .5) * .6 + vec2(.15 * sin(t * .8 + r.z * 20.), 0.);
  return vec3(smoothstep(size, size * (1. - blur), length(f - o))) * step(.4, r.z);
}
vec3 scene(vec2 uv, vec2 p) {
  float t = uT; float asp = uRes.x / uRes.y;
  vec3 c = mix(vec3(.06, .08, .18), vec3(.01, .015, .05), smoothstep(.2, 1., uv.y));
  c += starField(p, 60., t, .07) * .8;
  vec2 mp = p - vec2(asp * .5 - .3, .32); float mr = length(mp);
  c += vec3(.9, .92, 1.) * smoothstep(.062, .058, mr) * (.85 + .15 * fbm(mp * 30.));
  c += vec3(.5, .6, .9) * glow(mr, .07) * .35;
  float h1 = -.12 + .08 * fbm(vec2(p.x * 1.2, 1.)) + .03 * sin(p.x * 1.5);
  float h2 = -.3 + .1 * fbm(vec2(p.x * 2. + 5., 3.));
  if (p.y < h1) {
    c = mix(vec3(.12, .15, .25), vec3(.05, .06, .12), smoothstep(h1, h1 - .2, p.y));
    vec2 g = p * 60.; vec2 id = floor(g); vec2 f = fract(g) - .5; vec3 r = h23(id);
    float win = step(.93, r.z) * step(p.y, h1 - .02) * step(h1 - .12, p.y);
    c += vec3(1., .7, .3) * win * (smoothstep(.25, .1, max(abs(f.x), abs(f.y))) * 1.5 + .15) * (.7 + .3 * sin(t * 2. + r.x * 30.));
  }
  if (p.y < h2) c = mix(vec3(.28, .3, .4), vec3(.12, .14, .2), smoothstep(h2, h2 - .25, p.y));
  c += vec3(.2, .25, .4) * exp(-abs(p.y - h1) * 10.) * .15;
  c += snowLayer(p, t, 22., .6, .06, .2) * .5;
  c += snowLayer(p + 3., t, 12., .9, .07, .4) * .7;
  c += snowLayer(p + 7., t, 5., 1.4, .1, .8) * .35;
  return finish(c, uv, .6, .03);
}`

const BODIES: Record<ThemeId, string> = { ambient: AMBIENT, xmas: XMAS, scifi: SCIFI, jazz: JAZZ, blues: BLUES, altrock: ALTROCK, pop: POP, party: PARTY }

export const fragmentFor = (id: ThemeId) => COMMON + (BODIES[id] ?? AMBIENT) + MAIN
