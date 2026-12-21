import { createRef, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { AdditiveBlending, Box3, DoubleSide, MathUtils, OrthographicCamera, Raycaster, ShaderMaterial, Vector2, Vector3, Vector4, type Group, type PointLight, type Mesh } from 'three'
import type { Car } from '../api'
import { INTERACTIVE, raceLeader, story, subscribeStory, takeLead } from '../lib/story'
import { useStore } from '../store'
import { CAR_LENGTH, parseModelPath } from './cars/gltf'
import { StudioLighting } from './garage/StudioLighting'
import { RaceCar, type RaceDrive } from './race/RaceCar'
import { planeVertex, roadFragment, ROAD_REPEAT, LAMP_SPACING, lampOffset, shadowFragment, trailFragment } from './race/effects'
import { AIM, EYE, FORWARD } from './race/carView'
import { RaceStats } from './race/RaceStats'
import { shutterTime } from './race/wheelMotion'

const ROAD_SPEED = 25 // metres per second
const TAIL_LIGHTS = [-0.65, 0.65]

/** The new leader pulls ahead until it is within this many places of the front. */
const OVERTAKE_RANKS = 1

function Raceway({ cars }: { cars: Car[] }) {
  const invalidate = useThree((state) => state.invalidate)
  const camera = useThree((state) => state.camera)
  const canvas = useThree((state) => state.gl.domElement)
  const size = useThree((state) => state.size)
  // Wait for the first complete frame, including Lite's offscreen car captures.
  const entrance = useRef<number | null>(null)
  useLayoutEffect(() => () => {
    if (entrance.current !== null) cancelAnimationFrame(entrance.current)
    entrance.current = null
    delete canvas.dataset.ready
  }, [canvas])
  useFrame(() => {
    if (entrance.current !== null) return
    entrance.current = requestAnimationFrame(() => { canvas.dataset.ready = 'true' })
  })

  const carsRef = useRef<(Group | null)[]>([])
  const tailsRef = useRef<(Mesh | null)[]>([])
  const roadMaterial = useRef<ShaderMaterial>(null)
  const time = useRef(0)
  const shutter = useRef(1 / 60)
  const full = useStore((state) => state.quality === 'full')
  const lamps = useRef<(PointLight | null)[]>([])
  // Where each car is on the road, in places from the front. It follows the car's place in
  // story.order, so a car that takes the lead drives up the field and the rest give way.
  const ranks = useRef<number[]>([])
  const surges = useRef<number[]>([])
  const drives = useMemo<RaceDrive[]>(
    () => cars.map(() => ({ speed: 0, shutter: 0, lamp: 0, axles: new Vector4(.82, -1.35, .82, 1.35), bounds: createRef<Box3>() })), [cars],
  )
  const lengths = useMemo(() => cars.map((car) =>
    car.model_path ? parseModelPath(car.model_path).options.length : CAR_LENGTH), [cars])
  const shadows = useMemo(() => drives.map((drive, index) => ({
    axles: { value: drive.axles }, halfLength: { value: lengths[index] / 2 },
  })), [drives, lengths])
  const laneSpacing = Math.min(2.4, 9.6 / Math.max(1, cars.length - 1))
  const laneCount = cars.length < 3 ? cars.length + 2 : cars.length
  const road = useMemo(() => ({
    travel: { value: 0 },
    exposureDistance: { value: 0 },
    laneWidth: { value: laneSpacing },
    halfWidth: { value: laneCount * laneSpacing / 2 },
  }), [laneCount, laneSpacing])
  const trailUniforms = useMemo(() => cars.map(() => ({ boost: { value: 0 } })), [cars])
  const aspect = Math.max(0.1, size.width / Math.max(1, size.height))
  const height = Math.max(7.25, 21 / aspect)
  const width = height * aspect
  const lampPairs = Math.ceil(width / (2 * LAMP_SPACING))

  useEffect(() => {
    document.addEventListener('visibilitychange', invalidateOnChange)
    const unsubscribe = subscribeStory(invalidateOnChange)
    invalidate()
    function invalidateOnChange() { invalidate() }
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', invalidateOnChange)
    }
  }, [invalidate])

  // Pressing a car puts it in the lead. The canvas lets the page's own clicks through, so the
  // press is found by testing the pointer against each car's bounding box.
  useEffect(() => {
    const root = document.documentElement
    const ray = new Raycaster()
    const box = new Box3()
    const point = new Vector3()
    const ndc = new Vector2()
    let frame = 0
    let hover: { x: number; y: number; target: EventTarget | null } | null = null
    // The canvas is fixed to the foot of the viewport, so its box changes only with the window.
    // Measured then, never while the pointer moves: reading it after the page's own pointer
    // effects have written their styles would force a style and layout pass every frame.
    let rect = canvas.getBoundingClientRect()
    const measure = () => {
      rect = canvas.getBoundingClientRect()
    }
    const resized = new ResizeObserver(measure)
    resized.observe(canvas)
    window.addEventListener('resize', measure)

    function carAt(x: number, y: number, target: EventTarget | null): number | null {
      if (story.finish >= 0.5 || !(target instanceof Element) || target.closest(INTERACTIVE)) return null
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null
      ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      let nearest: number | null = null
      let distance = Infinity
      drives.forEach(({ bounds }, index) => {
        const group = carsRef.current[index]
        if (!group || !bounds.current) return
        box.copy(bounds.current).applyMatrix4(group.matrixWorld)
        if (box.isEmpty() || !ray.ray.intersectBox(box, point)) return
        const away = point.distanceTo(ray.ray.origin)
        if (away < distance) {
          distance = away
          nearest = index
        }
      })
      return nearest
    }
    function settle() {
      frame = 0
      if (hover) root.toggleAttribute('data-car', carAt(hover.x, hover.y, hover.target) !== null)
    }
    function move(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      hover = { x: event.clientX, y: event.clientY, target: event.target }
      if (!frame) frame = requestAnimationFrame(settle)
    }
    function press(event: MouseEvent) {
      const car = carAt(event.clientX, event.clientY, event.target)
      if (car === null || story.order[0] === car) return
      takeLead(car, cars.length)
      useStore.getState().setLeader(car)
    }
    function leave() {
      hover = null
      root.removeAttribute('data-car')
    }

    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('click', press)
    root.addEventListener('pointerleave', leave)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      resized.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('click', press)
      root.removeEventListener('pointerleave', leave)
      root.removeAttribute('data-car')
    }
  }, [camera, canvas, cars.length, drives])

  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return
    Object.assign(camera, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 })
    // The bundled model files have the triangles this view never sees cut out
    // (scripts/cull_hidden): if its direction changes, cut them again from the originals.
    camera.position.copy(EYE)
    camera.lookAt(AIM)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, height, invalidate, width])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const running = story.finish < 1 && !document.hidden
    if (running) time.current += dt
    const travel = (time.current * ROAD_SPEED) % ROAD_REPEAT
    shutter.current = shutterTime(shutter.current, delta)
    if (roadMaterial.current) {
      roadMaterial.current.uniforms.travel.value = travel
      roadMaterial.current.uniforms.exposureDistance.value = running ? ROAD_SPEED * shutter.current : 0
    }
    const offset = lampOffset(travel)
    if (full) lamps.current.forEach((light, i) => {
      if (light) light.position.x = (i - lampPairs) * LAMP_SPACING - offset
    })
    if (story.order.length !== cars.length) takeLead(raceLeader(Math.round(story.section), cars.length) ?? 0, cars.length)
    const snap = !running

    cars.forEach((_, index) => {
      const car = carsRef.current[index]
      if (!car) return
      const place = story.order.indexOf(index)
      const rank = snap || ranks.current[index] === undefined ? place : MathUtils.damp(ranks.current[index], place, 4.5, dt)
      ranks.current[index] = Math.abs(rank - place) < 0.002 ? place : rank
      // The car taking the lead pulls ahead while it is still passing others.
      const wanted = running && place === 0 ? Math.min(1, (rank - place) / OVERTAKE_RANKS) : 0
      const surge = snap ? 0 : MathUtils.damp(surges.current[index] ?? 0, wanted, 9, dt)
      surges.current[index] = surge
      const spread = cars.length > 1 ? rank / (cars.length - 1) : 0.37
      const drift = running ? Math.sin(time.current * 1.55 + index * 2.1) : 0
      car.position.set(width * (0.34 - spread * 0.59) + drift * 0.14, 0, (index - (cars.length - 1) / 2) * laneSpacing)
      drives[index].lamp = lampOffset(car.position.x + offset)
      drives[index].shutter = shutter.current
      drives[index].speed = running ? ROAD_SPEED + surge * 9 : 0

      for (let lamp = 0; lamp < TAIL_LIGHTS.length; lamp++) {
        const streak = tailsRef.current[index * TAIL_LIGHTS.length + lamp]
        if (!(streak?.material instanceof ShaderMaterial)) continue
        const length = 1.25 + surge * 2.4
        streak.visible = running
        streak.scale.set(length, 0.52 + surge * 0.15, 1)
        streak.position.z = -lengths[index] * 0.47 - length / 2
        streak.material.uniforms.boost.value = surge
      }
    })
    if (running) invalidate()
  }, -1) // Update drive speeds before the wheels sample them.

  return (
    <>
      {full && Array.from({ length: 2 * lampPairs + 1 }, (_, i) => (
        <pointLight key={i} ref={(light) => { lamps.current[i] = light }}
          position={[0, 6, -2]} color="#ffe1bd" intensity={36} distance={15} decay={2} />
      ))}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.016} renderOrder={-2}>
        <planeGeometry args={[180, 80]} />
        <shaderMaterial
          ref={roadMaterial}
          vertexShader={planeVertex}
          fragmentShader={roadFragment}
          uniforms={road}
          transparent
          depthWrite={false}
        />
      </mesh>
      {cars.map((car, index) => (
        <group key={car.id} rotation-y={FORWARD} ref={(group) => { carsRef.current[index] = group }}>
          <RaceCar car={car} drive={drives[index]} />
          <mesh rotation-x={-Math.PI / 2} position-y={0.008} renderOrder={-1}>
            <planeGeometry args={[3.6, lengths[index] + 6]} />
            <shaderMaterial vertexShader={planeVertex} fragmentShader={shadowFragment} uniforms={shadows[index]} transparent depthWrite={false} />
          </mesh>
          {TAIL_LIGHTS.map((x, lamp) => (
            <mesh
              key={x}
              ref={(mesh) => { tailsRef.current[index * TAIL_LIGHTS.length + lamp] = mesh }}
              position={[x, 0.58, -lengths[index] / 2]}
              rotation-y={-Math.PI / 2}
              visible={false}
            >
              <planeGeometry />
              <shaderMaterial
                vertexShader={planeVertex}
                fragmentShader={trailFragment}
                uniforms={trailUniforms[index]}
                blending={AdditiveBlending}
                side={DoubleSide}
                transparent
                forceSinglePass
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      ))}
    </>
  )
}

export default function HomeScene() {
  const cars = useStore((state) => state.garage)
  // Fetch in parallel even when React suspends on the first model. Reveal
  // the whole field together so late models don't interrupt a running race.
  useEffect(() => {
    for (const car of cars ?? []) {
      if (car.model_path) useGLTF.preload(parseModelPath(car.model_path).url, '/draco/', true)
    }
  }, [cars])
  if (!cars?.length) return null
  return (
    <>
      <ambientLight color="#afc5ed" intensity={0.18} />
      <directionalLight position={[4, 8, 5]} color="#c9ddff" intensity={0.78} />
      <directionalLight position={[-8, 3, -6]} color="#ffbd8f" intensity={0.6} />
      {/* Avoid drawing the cars once without a probe and recompiling them when it arrives. */}
      <Suspense fallback={null}>
        <StudioLighting track />
        <Raceway cars={cars} />
        {new URLSearchParams(window.location.search).has('perf') && <RaceStats />}
      </Suspense>
    </>
  )
}
