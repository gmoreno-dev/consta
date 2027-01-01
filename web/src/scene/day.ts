import { Fog, Group, Quaternion, Vector3 } from 'three'
import { createBar, createPlate, seats, type PlateSpec } from './model'
import { createStage, ease, mix, step } from './stage'

const SHAPES = [
  { radius: 2.25, width: 0.62, color: '#1f9169', ink: '#ffffff' },
  { radius: 2.12, width: 0.54, color: '#f4f8f5', ink: '#04251b' },
  { radius: 1.8, width: 0.46, color: '#ffe14a', ink: '#04251b' },
  { radius: 1.5, width: 0.4, color: '#8cc2ae', ink: '#04251b' },
]
const AWAY = 9 // from the floor to its seat, as if it were a straight line
const CLEAR = 4.2 // where a plate is already out of the sleeve
const FLOOR = -5.3
const SHIFT = 1.4 // the loaded end stays at the right, clear of the plates on the floor
const NEAR = 5 // closer than them, so the bar does not look thin
const LEFT = -3
const GAP = 0.35
const UP = new Vector3(0, 1, 0)
const ALONG = new Vector3(1, 0, 0)

/** What is written on a plate, and which of the four sizes it has. */
export type DayPlate = { big: string; small: string; shape: number }
export type DayScene = {
  /** One plate per habit: on the bar when it is done, on the floor while it is not. */
  set(on: boolean[]): void
  /** The bar goes up and comes back, as when a lift is done. */
  lift(): void
  stop(): void
}

/** The plates of the day wait on the floor, in front of the bar, and each one jumps to it when its habit is done. */
export function startDay(canvas: HTMLCanvasElement, wanted: DayPlate[], calm: boolean): DayScene | undefined {
  const specs: PlateSpec[] = wanted.map(({ big, small, shape }) => ({
    ...SHAPES[shape]!,
    front: { big, small, smallSize: small.length < 10 ? 0.44 : 0.34 },
  }))
  const seat = seats(specs)
  const slide = specs.map(() => ({ at: AWAY, speed: 0, goal: AWAY }))
  const spot = specs.map(() => 0) // where each one waits, from left to right
  const spotGoal = specs.map(() => 0)
  const pointer = { x: 0, y: 0 }
  const look = { x: 0, y: 0 }
  let jolt = 0
  let joltSpeed = 0
  let height = 0
  let heightGoal = 0
  let close = 0 // 1: every plate is on the bar, so the camera goes to it
  let closeGoal = 0
  let back = 0
  let fresh = true

  const stage = createStage(canvas, ({ delta, tired }) => {
    const still = calm || tired || fresh
    fresh = false
    let moving = false
    const go = (now: number, goal: number, speed: number) => {
      const next = still ? goal : ease(now, goal, speed, delta)
      if (next !== goal) moving = true
      return next
    }
    look.x = go(look.x, calm ? 0 : pointer.x, 4)
    look.y = go(look.y, calm ? 0 : pointer.y, 4)
    height = go(height, heightGoal, 4)
    close = go(close, closeGoal, 2.6)
    joltSpeed += (-jolt * 260 - joltSpeed * 14) * delta
    jolt += joltSpeed * delta
    if (Math.abs(jolt) + Math.abs(joltSpeed) > 0.002) moving = true
    else jolt = joltSpeed = 0

    const t = step(close, 0, 1)
    camera.position.set(mix(7.4, 7.6, t) + look.x * 1.2, mix(0.6, 1.6, t) - look.y * 0.9, mix(26, 15.5, t))
    camera.lookAt(aim.set(mix(5.2, 5, t), mix(-1.1, -0.1, t), mix(2, 0, t)))

    barbell.position.set(SHIFT, height + mix(0.5, 0, t) + Math.abs(jolt) * 0.5, mix(NEAR, 0, t))
    barbell.translateX(-jolt)
    barbell.updateMatrixWorld()
    slide.forEach((s, i) => {
      if (still) {
        s.at = s.goal
        s.speed = 0
      } else {
        s.speed += ((s.goal - s.at) * 60 - s.speed * 11.5) * delta
        s.at += s.speed * delta
        if (s.at < 0) {
          joltSpeed += Math.min(2.6, -s.speed * 0.16)
          s.at = 0
          s.speed *= -0.22
        }
        if (Math.abs(s.goal - s.at) + Math.abs(s.speed) > 0.003) moving = true
        else {
          s.at = s.goal
          s.speed = 0
        }
      }
      spot[i] = go(spot[i]!, spotGoal[i]!, 5)
      const { radius } = specs[i]!
      const air = step(s.at, CLEAR * 0.75, AWAY) // 0: in line with the bar, 1: standing on the floor
      const plate = plates[i]!
      onBar.set(seat[i]! + Math.min(s.at, CLEAR), 0, 0).applyMatrix4(barbell.matrixWorld)
      onFloor.set(spot[i]!, FLOOR + radius, 3 + i * 0.25)
      plate.position.copy(onBar).lerp(onFloor, air)
      plate.position.y += Math.sin(air * Math.PI) * 1.4
      turn.setFromAxisAngle(ALONG, -s.at * 0.45)
      plate.quaternion.copy(barbell.quaternion).multiply(turn).slerp(facing[i]!, air)
    })
    return moving
  })
  if (!stage) return

  const { scene, camera, floor } = stage
  const aim = new Vector3()
  const onBar = new Vector3()
  const onFloor = new Vector3()
  const turn = new Quaternion()
  // Each one a little different, as if somebody had just put them there.
  const facing = specs.map((_, i) => new Quaternion().setFromAxisAngle(UP, -Math.PI / 2 + [0.3, 0.16, 0.34, 0.2][i % 4]!))
  scene.fog = new Fog('#04251b', 34, 48)
  floor.position.y = FLOOR
  const barbell = new Group()
  barbell.rotation.y = -0.62
  const plates = specs.map((spec) => createPlate(spec, 512))
  barbell.add(createBar())
  scene.add(barbell, ...plates)

  const move = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    pointer.x = (event.clientX / innerWidth) * 2 - 1
    pointer.y = (event.clientY / innerHeight) * 2 - 1
    stage.wake()
  }
  addEventListener('pointermove', move, { passive: true })
  return {
    set(on) {
      on.forEach((there, i) => (slide[i]!.goal = there ? 0 : AWAY))
      // The ones still on the floor close the gap the others left.
      const left = on.flatMap((there, i) => (there ? [] : [i]))
      let x = LEFT
      for (const i of left) {
        spotGoal[i] = x + specs[i]!.radius
        x += specs[i]!.radius * 2 + GAP
      }
      closeGoal = left.length ? 0 : 1
      stage.wake()
    },
    lift() {
      heightGoal = 1.1
      back = window.setTimeout(() => ((heightGoal = 0), stage.wake()), 900)
      stage.wake()
    },
    stop() {
      clearTimeout(back)
      removeEventListener('pointermove', move)
      stage.dispose()
    },
  }
}
