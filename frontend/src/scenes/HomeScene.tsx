import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { AdditiveBlending, Box3, DoubleSide, MathUtils, OrthographicCamera, Raycaster, ShaderMaterial, Vector2, Vector3, type Group, type Mesh } from 'three'
import type { Car } from '../api'
import { INTERACTIVE, raceLeader, story, subscribeStory, takeLead } from '../lib/story'
import { useStore } from '../store'
import { CAR_LENGTH, parseModelPath } from './cars/gltf'
import { StudioLighting } from './garage/StudioLighting'
import { RaceCar, type RaceDrive } from './race/RaceCar'
import { planeVertex, roadFragment, ROAD_REPEAT, shadowFragment, trailFragment } from './race/effects'

const FORWARD = Math.PI / 2 // Cars point down the road's +x axis.
const ROAD_SPEED = 25 // metres per second
const TAIL_LIGHTS = [-0.65, 0.65]

/** The new leader pulls ahead until it is within this many places of the front. */
const OVERTAKE_RANKS = 1

function Raceway({ cars }: { cars: Car[] }) {
  const reduced = useStore((state) => state.reducedMotion)
  const invalidate = useThree((state) => state.invalidate)
  const camera = useThree((state) => state.camera)
  const canvas = useThree((state) => state.gl.domElement)
  const size = useThree((state) => state.size)
  const carsRef = useRef<(Group | null)[]>([])
  const tailsRef = useRef<(Mesh | null)[]>([])
  const roadMaterial = useRef<ShaderMaterial>(null)
  const time = useRef(0)
  const hitsRef = useRef<(Group | null)[]>([])
  // Where each car is on the road, in places from the front. It follows the car's place in
  // story.order, so a car that takes the lead drives up the field and the rest give way.
  const ranks = useRef<number[]>([])
  const surges = useRef<number[]>([])
  const drives = useMemo<RaceDrive[]>(() => cars.map(() => ({ speed: 0 })), [cars])
  const lengths = useMemo(() => cars.map((car) =>
    car.model_path ? parseModelPath(car.model_path).options.length : CAR_LENGTH), [cars])
  const laneSpacing = Math.min(2.4, 9.6 / Math.max(1, cars.length - 1))
  const laneCount = cars.length < 3 ? cars.length + 2 : cars.length
  const road = useMemo(() => ({
    travel: { value: 0 },
    laneWidth: { value: laneSpacing },
    halfWidth: { value: laneCount * laneSpacing / 2 },
  }), [laneCount, laneSpacing])
  const trailUniforms = useMemo(() => ({ boost: { value: 0 }, time: { value: 0 } }), [])
  const aspect = Math.max(0.1, size.width / Math.max(1, size.height))
  const height = Math.max(7.25, 21 / aspect)
  const width = height * aspect

  useEffect(() => {
    document.addEventListener('visibilitychange', invalidateOnChange)
    const unsubscribe = subscribeStory(invalidateOnChange)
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
      hitsRef.current.forEach((group, index) => {
        if (!group) return
        box.setFromObject(group)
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
  }, [camera, canvas, cars.length])

  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return
    Object.assign(camera, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 })
    // The bundled model files have the triangles this view never sees cut out
    // (scripts/cull_hidden): if its direction changes, cut them again from the originals.
    camera.position.set(0, 8.4, 16)
    camera.lookAt(0, 0.65, 0.15)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, height, invalidate, width])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const running = !reduced && story.finish < 1 && !document.hidden
    if (running) {
      time.current += dt
      if (roadMaterial.current) roadMaterial.current.uniforms.travel.value = (time.current * ROAD_SPEED) % ROAD_REPEAT
    }
    if (story.order.length !== cars.length) takeLead(raceLeader(Math.round(story.section), cars.length) ?? 0, cars.length)
    const snap = reduced || story.finish >= 1 || document.hidden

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
      drives[index].speed = running ? ROAD_SPEED + surge * 9 : 0

      for (let lamp = 0; lamp < TAIL_LIGHTS.length; lamp++) {
        const streak = tailsRef.current[index * TAIL_LIGHTS.length + lamp]
        if (!(streak?.material instanceof ShaderMaterial)) continue
        const length = 3.1 + surge * 8 + drift * 0.15
        streak.visible = running
        streak.scale.set(length, 0.4 + surge * 0.38, 1)
        streak.position.z = -lengths[index] * 0.47 - length / 2
        streak.material.uniforms.boost.value = surge
        streak.material.uniforms.time.value = time.current % (Math.PI * 2)
      }
    })
    if (running) invalidate()
  })

  return (
    <>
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
          <Suspense fallback={null}>
            <group ref={(group) => { hitsRef.current[index] = group }}>
              <RaceCar car={car} drive={drives[index]} />
            </group>
            <mesh rotation-x={-Math.PI / 2} position-y={0.008} renderOrder={-1}>
              <planeGeometry args={[2.9, lengths[index] + 0.8]} />
              <shaderMaterial vertexShader={planeVertex} fragmentShader={shadowFragment} transparent depthWrite={false} />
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
                  uniforms={trailUniforms}
                  blending={AdditiveBlending}
                  side={DoubleSide}
                  transparent
                  forceSinglePass
                  depthWrite={false}
                />
              </mesh>
            ))}
          </Suspense>
        </group>
      ))}
    </>
  )
}

export default function HomeScene() {
  const cars = useStore((state) => state.garage)
  if (!cars?.length) return null
  return (
    <>
      <ambientLight intensity={0.36} />
      <directionalLight position={[4, 7, 8]} color="#e3edff" intensity={1.35} />
      <directionalLight position={[-8, 3, -6]} color="#ffbd8f" intensity={0.85} />
      <Suspense fallback={null}><StudioLighting /></Suspense>
      <Raceway cars={cars} />
    </>
  )
}
