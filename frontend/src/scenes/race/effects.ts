export const planeVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vGround;
  void main() {
    vUv = uv;
    vGround = vec2(position.x, -position.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

// All patterns along the road repeat within this distance, so travel can wrap seamlessly.
export const ROAD_REPEAT = 120

export const roadFragment = /* glsl */ `
  uniform float travel;
  uniform float laneWidth;
  uniform float halfWidth;
  varying vec2 vGround;

  float hash(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * .1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  // Keep the value noise seamless when the track's travel wraps.
  float surfaceNoise(vec2 p, float repeatX) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3. - 2. * f);
    float left = mod(cell.x, repeatX);
    float right = mod(cell.x + 1., repeatX);
    return mix(mix(hash(vec2(left, cell.y)), hash(vec2(right, cell.y)), f.x),
      mix(hash(vec2(left, cell.y + 1.)), hash(vec2(right, cell.y + 1.)), f.x), f.y);
  }

  // Antialias a narrow stripe across several viewport sizes.
  float stripe(float distance, float width, float aa) {
    return 1. - smoothstep(0., aa, abs(distance) - width + aa * .5);
  }

  void main() {
    float x = vGround.x + travel;
    float z = vGround.y;
    float aaX = max(fwidth(x), .01);
    float aaZ = max(fwidth(z), .01);
    float edge = abs(z) - halfWidth;
    float lanePosition = mod(z + halfWidth, laneWidth);

    // Mottled aggregate and rubber laid down in pairs along the racing lanes.
    float patches = surfaceNoise(vec2(x * .5, z * .92), ${ROAD_REPEAT * .5}.);
    float grain = hash(vec2(mod(floor(x * 32.), ${ROAD_REPEAT * 32}.), floor(z * 26.)));
    float grainDetail = 1. - smoothstep(.025, .12, max(aaX, aaZ * .55));
    float tyre = abs(abs(lanePosition - laneWidth * .5) - laneWidth * .32);
    float rubber = (1. - smoothstep(.04, .34, tyre)) * (.013 + patches * .024);
    vec3 asphalt = vec3(.083, .091, .106) + (patches - .5) * .048 + (grain - .5) * grainDetail * .054;
    asphalt -= rubber * (1. - smoothstep(-.04, .04, edge));

    // Faded lane dashes and continuous white paint just inside the kerbs.
    float divider = min(lanePosition, laneWidth - lanePosition);
    float dash = stripe(mod(x, 8.) - 4., 1.42, aaX);
    float lanes = stripe(divider, .057, aaZ) * dash * (1. - smoothstep(-.30, -.12, edge));
    float edgePaint = stripe(edge + .17, .062, aaZ);
    vec3 paint = vec3(.47, .45, .41) * (.79 + patches * .26) + (grain - .5) * grainDetail * .09;
    asphalt = mix(asphalt, paint, max(edgePaint * .76, lanes * .46));

    // Paint alternating slabs, plus the bevel and a narrow drainage seam in the runoff.
    vec3 runoff = vec3(.052, .061, .074) + patches * .034;
    float concreteJoint = stripe(mod(x, 6.) - 3., .045, aaX);
    runoff *= 1. - concreteJoint * .23;
    runoff += stripe(edge - 1.04, .045, aaZ) * vec3(.052, .061, .071);
    float pale = stripe(mod(x + .6, 6.) - 3., 1.5, aaX);
    vec3 kerb = mix(vec3(.37, .094, .080), vec3(.54, .51, .46), pale);
    kerb *= (.77 + patches * .28) * (1. - .38 * smoothstep(.43, .64, edge));
    kerb -= concreteJoint * .045;
    vec3 road = mix(asphalt, runoff, smoothstep(-aaZ * .5, aaZ * .5, edge));
    road = mix(road, kerb, stripe(edge - .32, .32, aaZ));

    // Long soft pools of warm light move with the ground against cool shadow.
    float lights = .5 + .5 * cos(x * (6.2831853 / 30.) + z * .19);
    road *= .91 + lights * .29;
    road += vec3(.046, .028, .013) * lights * lights;
    float fade = smoothstep(-halfWidth - 3.9, -halfWidth - .35, z);
    gl_FragColor = vec4(road, fade * .98);
  }
`

export const shadowFragment = /* glsl */ `
  varying vec2 vUv;
  void main() {
    float radius = length((vUv - .5) * 2.);
    gl_FragColor = vec4(.008, .009, .014, (1. - smoothstep(.34, 1., radius)) * .85);
  }
`

export const trailFragment = /* glsl */ `
  uniform float boost;
  uniform float time;
  varying vec2 vUv;
  void main() {
    float x = vUv.x;
    float y = vUv.y - .5 + sin(x * 7. + time * 7.) * (1. - x) * .12;
    float taper = smoothstep(0., .9, x);
    float glow = exp(-abs(y) * 8.) * .70;
    float core = exp(-abs(y) * 48.) * .84;
    float streaks = pow(max(0., sin(x * 18. + y * 29. + time * 15.)), 4.);
    float flare = smoothstep(.88, .99, x) * exp(-abs(y) * 4.);
    vec3 red = vec3(1., .08, .025);
    vec3 blue = vec3(.20, .53, 1.);
    vec3 light = mix(red, blue, boost * (1. - .75 * flare));
    light = mix(light, vec3(1., .91, .83), clamp(core + flare * .35, 0., 1.));
    float alpha = (glow + core + streaks * glow * boost + flare * .5)
      * taper * (1. - smoothstep(.975, 1., x)) * (.36 + boost * .64);
    gl_FragColor = vec4(light, alpha);
  }
`
