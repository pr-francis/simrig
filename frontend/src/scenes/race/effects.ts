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
export const LAMP_SPACING = 30

export function lampOffset(x: number) {
  return x - Math.floor(x / LAMP_SPACING + .5) * LAMP_SPACING
}

// Signed distance along the road from the nearest overhead light.
export const lampGLSL = /* glsl */ `
  float lampOffset(float x) {
    return mod(x + ${LAMP_SPACING / 2}., ${LAMP_SPACING}.) - ${LAMP_SPACING / 2}.;
  }
`

export const roadFragment = /* glsl */ `
  uniform float travel;
  uniform float exposureDistance;
  uniform float laneWidth;
  uniform float halfWidth;
  varying vec2 vGround;

  ${lampGLSL}
  // A single GGX lobe for the nearest lamp. Orthographic projection gives
  // every road fragment the same view direction. All lighting is linear.
  vec3 litSurface(vec3 albedo, float roughness, float x, float z) {
    vec3 lamp = vec3(-lampOffset(x), 6., -2. - z);
    float d2 = dot(lamp, lamp);
    vec3 l = lamp * inversesqrt(d2);
    vec3 v = vec3(0., .439, .899);
    vec3 h = normalize(l + v);
    float a = roughness * roughness;
    float a2 = a * a;
    float f = h.y * h.y * (a2 - 1.) + 1.;
    float distribution = a2 / (3.14159 * f * f);
    float visibility = .5 / (l.y * sqrt(v.y*v.y*(1.-a2)+a2) + v.y * sqrt(l.y*l.y*(1.-a2)+a2));
    float fresnel = .04 + .96 * pow(clamp(1. - dot(v,h), 0., 1.), 5.);
    float falloff = max(0., 1. - d2 * d2 / 50625.);
    vec3 incident = vec3(1., .75, .52) * (36. * falloff * falloff * l.y / d2);
    vec3 fill = vec3(.17, .21, .28);
    return albedo * fill + incident * (albedo * .30558 + fresnel * distribution * visibility);
  }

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
    // Integrate the moving edges over the same exposure as the rims.
    float aaX = max(fwidth(x), exposureDistance);
    float aaZ = max(fwidth(z), .01);
    float edge = abs(z) - halfWidth;
    float lanePosition = mod(z + halfWidth, laneWidth);

    // Mottled aggregate and rubber laid down in pairs along the racing lanes.
    float patches = surfaceNoise(vec2(x * .5, z * .92), ${ROAD_REPEAT * .5}.);
    // Filter fine aggregate along the direction of travel.
    float grain = hash(vec2(mod(floor(x * 5.), ${ROAD_REPEAT * 5}.), floor(z * 20.)));
    float grainDetail = (1. - smoothstep(.025, .12, max(fwidth(x), aaZ * .55)))
                      * inversesqrt(1. + exposureDistance * 5.);
    float tyre = abs(abs(lanePosition - laneWidth * .5) - laneWidth * .32);
    float rubber = (1. - smoothstep(.04, .34, tyre)) * (.006 + patches * .01);
    vec3 asphalt = vec3(.060, .062, .068) + (patches - .5) * .031 + (grain - .5) * grainDetail * .027;
    asphalt -= rubber * (1. - smoothstep(-.04, .04, edge));

    // Faded lane dashes and continuous white paint just inside the kerbs.
    float divider = min(lanePosition, laneWidth - lanePosition);
    float dash = stripe(mod(x, 8.) - 4., 1.42, aaX);
    float lanes = stripe(divider, .057, aaZ) * dash * (1. - smoothstep(-.30, -.12, edge));
    float edgePaint = stripe(edge + .17, .062, aaZ);
    vec3 paint = vec3(.47, .45, .41) * (.79 + patches * .26) + (grain - .5) * grainDetail * .09;
    asphalt = mix(asphalt, paint, max(edgePaint * .76, lanes * .46));

    // Paint alternating slabs, plus the bevel and a narrow drainage seam in the runoff.
    vec3 runoff = vec3(.028, .034, .044) + patches * .023;
    float concreteJoint = stripe(mod(x, 6.) - 3., .045, aaX) * min(1., .09 / aaX);
    runoff *= 1. - concreteJoint * .23;
    runoff += stripe(edge - 1.04, .045, aaZ) * vec3(.052, .061, .071);
    float pale = stripe(mod(x + .6, 6.) - 3., 1.5, aaX);
    vec3 kerb = mix(vec3(.34, .026, .019), vec3(.60, .56, .49), pale);
    kerb *= (.77 + patches * .28) * (1. - .38 * smoothstep(.43, .64, edge));
    kerb -= concreteJoint * .045;
    vec3 road = mix(asphalt, runoff, smoothstep(-aaZ * .5, aaZ * .5, edge));
    road = mix(road, kerb, stripe(edge - .32, .32, aaZ));

    float roughness = .78 + (patches - .5) * .16 + (grain - .5) * grainDetail * .12 - rubber * 11.;
    roughness = mix(roughness, .54, max(lanes, edgePaint));
    road = litSurface(road, roughness, x, z);
    float fade = smoothstep(-halfWidth - 3.9, -halfWidth - .35, z);
    gl_FragColor = vec4(road, fade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const shadowFragment = /* glsl */ `
  uniform vec4 axles;
  uniform float halfLength;
  varying vec2 vGround;
  float contact(vec2 p) {
    vec2 q = p * vec2(4.5, 3.6);
    return exp(-dot(q,q));
  }
  void main() {
    // A soft underbody penumbra plus four much tighter tyre contact patches.
    vec2 p = vec2(abs(vGround.x), vGround.y);
    vec2 edge = max(abs(p) - vec2(.68, halfLength - .50), 0.);
    float body = 1. - smoothstep(.02, .78, length(edge));
    float tyres = max(contact(p - axles.xy), contact(p - axles.zw));
    float shade = mix(.80 * body, .99, tyres);

    // Short, diffuse pools of reflected light, in the same pass as the shadow.
    float reach = abs(p.y) - halfLength;
    float spread = .27 + .28 * max(0., reach);
    float side = (p.x - .62) / spread;
    float spill = exp(-side*side) * smoothstep(-.32,.22,reach)
                * (1. - smoothstep(.22, 1.8, p.x));
    bool front = p.y > 0.;
    spill *= front ? .31 * (1. - smoothstep(.05, 2.95, reach)) : .34 * (1. - smoothstep(.0, 1.4, reach));
    vec3 light = front ? vec3(.26,.32,.41) : vec3(.36,.009,.003);
    float alpha = shade + spill * (1. - shade);
    vec3 colour = mix(vec3(.001,.0015,.002), light, spill / max(alpha,.001));
    gl_FragColor = vec4(colour, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const trailFragment = /* glsl */ `
  uniform float boost;
  varying vec2 vUv;
  void main() {
    float x = 1. - vUv.x;
    float y = abs(vUv.y - .5);
    float halo = exp(-y * 9. - x * 6.);
    float core = exp(-y * 48. - x * 4.);
    float alpha = (halo * .46 + core) * (1. - smoothstep(.6, 1., x));
    gl_FragColor = vec4(1., .095 + core * .23, .034, alpha * (.65 + .3 * boost));
    #include <colorspace_fragment>
  }
`
