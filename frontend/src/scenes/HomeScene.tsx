import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { AdditiveBlending, DoubleSide, MathUtils, OrthographicCamera, ShaderMaterial, type Group, type Mesh } from 'three'
import type { Car } from '../api'
import { raceLeader, story, subscribeStory } from '../lib/story'
import { useStore } from '../store'
import { CAR_LENGTH, parseModelPath } from './cars/gltf'
import { StudioLighting } from './garage/StudioLighting'
import { RaceCar, type RaceDrive } from './race/RaceCar'
import { planeVertex, roadFragment, ROAD_REPEAT, shadowFragment, trailFragment } from './race/effects'

const FORWARD = Math.PI / 2 // Cars point down the road's +x axis.
const ROAD_SPEED = 25 // metres per second
const TAIL_LIGHTS = [-0.65, 0.65]

function raceOrders(count: number) {
  const grid = Array.from({ length: count }, (_, index) => index)
  const orders: number[][] = []
  for (let section = 0; section <= 4; section++) {
    const leader = raceLeader(section, count)
    if (leader === null) break
    const order = (orders.at(-1) ?? grid).slice()
    const place = order.indexOf(leader)
    order[place] = order[0]
    order[0] = leader
    orders.push(order)
  }
  return orders
}

function Raceway({ cars }: { cars: Car[] }) {
  const reduced = useStore((state) => state.reducedMotion)
  const invalidate = useThree((state) => state.invalidate)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const carsRef = useRef<(Group | null)[]>([])
  const tailsRef = useRef<(Mesh | null)[]>([])
  const roadMaterial = useRef<ShaderMaterial>(null)
  const time = useRef(0)
  const position = useRef(reduced ? Math.round(story.section) : story.section)
  const direction = useRef(1)
  const orders = useMemo(() => raceOrders(cars.length), [cars.length])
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

  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return
    Object.assign(camera, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 })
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
    const target = Math.min(orders.length - 1, story.section)
    const previous = position.current
    if (reduced || story.finish >= 1 || Math.abs(target - previous) < 0.001) {
      position.current = reduced ? Math.round(target) : target
    } else {
      position.current = MathUtils.damp(previous, target, 10, dt)
    }
    const progress = position.current
    if (Math.abs(progress - previous) > 0.001) direction.current = Math.sign(progress - previous)
    const section = Math.floor(progress)
    const from = orders[section]
    const to = orders[section + 1] ?? from
    const fraction = progress - section
    const pass = MathUtils.smoothstep(fraction, 0, 1)
    const challenger = direction.current > 0 ? to[0] : from[0]
    const boost = running && from[0] !== to[0] ? Math.sin(fraction * Math.PI) ** 1.6 : 0

    cars.forEach((_, index) => {
      const car = carsRef.current[index]
      if (!car) return
      const rank = MathUtils.lerp(from.indexOf(index), to.indexOf(index), pass)
      const spread = cars.length > 1 ? rank / (cars.length - 1) : 0.37
      const surge = index === challenger ? boost : 0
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
            <RaceCar car={car} drive={drives[index]} />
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
