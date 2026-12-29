// What lies far behind each 3D Gig scene: one soft full-window shader, drawn small and scaled up. It uses the
// same noise helpers as the flat scenes in fx/shaders.ts. HZ is the horizon's height in the window, 0 to 1.
import { COMMON, MAIN } from '../fx/shaders'

const wrap = (body: string) => COMMON + body + MAIN

export const AURORA = wrap(`
vec3 scene(vec2 uv, vec2 p) { float t = uT;
  vec3 c = mix(vec3(.03, .08, .13), vec3(.004, .01, .03), smoothstep(.35, 1., uv.y));
  vec3 a = vec3(0.);
  for (int k = 0; k < 3; k++) { float fk = float(k); float x = p.x * (1.1 + fk * .25) + fk * 3.1;
    float base = .56 + fk * .09 + .16 * (fbm(vec2(x * .9 + t * .025, fk * 7. + t * .01)) - .5) + .03 * sin(x * 2.3 + t * .15);
    float d = uv.y - base; float fold = fbm(vec2(x * 2.4 - t * .04, fk * 3.)) * 6.28;
    float rays = .3 + .7 * n2(vec2(x * 30. + fold * 1.5, uv.y * 1.5 - t * .25 + fk));
    float up = d > 0. ? exp(-d / (.16 + fk * .05)) : exp(d * 45.);
    vec3 lo = k == 1 ? vec3(.5, .2, .95) : vec3(.1, 1., .6); vec3 hi = k == 1 ? vec3(.95, .25, .6) : vec3(.25, .45, 1.);
    a += up * rays * (.6 + .4 * sin(x * 5. + fold + t * .4)) * mix(lo, hi, clamp(d * 3., 0., 1.)) * (k == 2 ? .5 : 1.); }
  c += a * (.55 + .9 * uLev) * .9;
  c += vec3(.03, .1, .1) * exp(-abs(uv.y - .42) * 14.);
  return finish(c, uv, .4, .02); }`)

export const WINTER = wrap(`
vec3 scene(vec2 uv, vec2 p) { vec3 c = mix(vec3(.10, .13, .27), vec3(.012, .018, .06), smoothstep(.3, 1., uv.y));
  vec2 m = p - vec2(uRes.x / uRes.y * .5 - .27, .3); float r = length(m);
  c += vec3(.95, .95, 1.) * smoothstep(.066, .058, r) * (.8 + .3 * fbm(m * 22.)) + vec3(.4, .5, .9) * glow(r, .09) * .45;
  c += vec3(.2, .24, .4) * fbm(vec2(p.x * 2. + uT * .02, p.y * 5.)) * .25;
  return finish(c, uv, .4, .02); }`)

export const NEBULA = wrap(`
vec3 scene(vec2 uv, vec2 p) { float t = uT; vec2 q = p * 1.3 + vec2(t * .008, 0.);
  vec2 w = vec2(fbm(q * 1.5 + vec2(0., t * .015)), fbm(q * 1.5 + vec2(5.2, 1.3)));
  float d = fbm(q * 2. + w * 2.2); float l = fbm(q * 2. + w * 2.2 + vec2(.05, .06)); float lit = clamp((d - l) * 7. + .5, 0., 1.);
  vec3 col = mix(mix(vec3(.35, .1, .75), vec3(1., .25, .65), w.x), vec3(.15, .65, 1.), smoothstep(.5, .8, w.y));
  vec3 c = vec3(.004, .006, .02) + col * smoothstep(.38, .95, d) * (.15 + .9 * lit) * (.6 + .5 * uLev);
  c += vec3(1., .3, .8) * exp(-abs(uv.y - .4) * 16.) * (.25 + .4 * uLev);
  return finish(c, uv, .5, .02); }`)

export const SMOKE = wrap(`
vec3 scene(vec2 uv, vec2 p) { float t = uT; float asp = uRes.x / uRes.y;
  float s = fbm3(vec3(p * 1.9 + vec2(0., -t * .04), t * .05)); float f = fbm3(vec3(p * 5. - vec2(t * .03, t * .07), t * .09));
  vec3 c = mix(vec3(.09, .03, .02), vec3(.015, .007, .006), uv.y);
  c += vec3(.55, .28, .12) * s * s * (.35 + .5 * uLev) * exp(-dot(p - vec2(asp * .22, 0.), p - vec2(asp * .22, 0.)) * 2.2);
  c += vec3(.16, .07, .05) * f * s;
  // A velvet curtain at the back.
  float fold = .5 + .5 * sin(p.x * 34. + 2. * sin(p.x * 7.)); c += vec3(.16, .014, .02) * fold * smoothstep(.25, .6, uv.y) * (1. - s * .5);
  return finish(c, uv, .8, .03); }`)

export const STREET = wrap(`
vec3 scene(vec2 uv, vec2 p) { vec3 c = mix(vec3(.05, .07, .17), vec3(.01, .014, .04), smoothstep(.35, .95, uv.y));
  c += vec3(.2, .16, .25) * fbm(p * 2.4 + vec2(uT * .03, 0.)) * .35 * smoothstep(1., .3, uv.y);
  c += vec3(.3, .25, .55) * exp(-abs(uv.y - .42) * 8.) * .35;
  return finish(c, uv, .5, .02); }`)

export const HAZE = wrap(`
vec3 scene(vec2 uv, vec2 p) { float t = uT; float h = fbm3(vec3(p * 1.7 + vec2(t * .03, t * .04), t * .06)); float f = fbm3(vec3(p * 4. - vec2(0., t * .12), t * .1));
  vec3 c = vec3(.014, .005, .005) + vec3(.75, .16, .06) * h * h * (.5 + .9 * uLev) * exp(-abs(uv.y - .45) * 2.4) + vec3(.3, .1, .05) * f * h * .3;
  return finish(c, uv, .7, .03); }`)

export const PASTEL = wrap(`
vec3 scene(vec2 uv, vec2 p) { float t = uT; vec2 q = p * 1.1; vec2 w = vec2(fbm(q + vec2(t * .03, 0.)), fbm(q + vec2(3.1, t * .025))); float f = fbm(q * 1.4 + w * 1.8);
  vec3 col = mix(mix(vec3(.95, .28, .62), vec3(.28, .6, 1.), w.x), mix(vec3(1., .7, .4), vec3(.55, .3, 1.), w.y), f);
  return finish(col * (.13 + .3 * f * (1. + .5 * uLev)), uv, .5, .015); }`)

export const CLUB = wrap(`
vec3 scene(vec2 uv, vec2 p) { float t = uT; float h = fbm3(vec3(p * 1.6 + vec2(t * .04, 0.), t * .05));
  vec3 c = vec3(.012, .006, .03) + mix(vec3(.4, .1, .9), hue(t * .03), .5) * h * h * (.6 + .9 * uLev) * exp(-abs(uv.y - .42) * 3.);
  return finish(c, uv, .6, .02); }`)
