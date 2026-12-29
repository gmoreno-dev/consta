import { Fog, Group, Matrix4, Quaternion, Vector3 } from 'three'
import { createBar, createPlate, seats, type PlateSpec } from './model'
import { createStage, ease, mix, step } from './stage'

const PLATES: PlateSpec[] = [
  {
    radius: 2.25,
    width: 0.62,
    color: '#1f9169',
    ink: '#ffffff',
    front: { big: '10', small: 'séries por músculo' },
    back: { big: 'ACSM', small: 'diretriz de 2026' },
  },
  {
    radius: 2.12,
    width: 0.54,
    color: '#f4f8f5',
    ink: '#04251b',
    front: { big: '1,6 g', small: 'proteína por quilo' },
    back: { big: 'Morton', small: 'estudo de 2018' },
  },
  {
    radius: 1.78,
    width: 0.46,
    color: '#ffe14a',
    ink: '#04251b',
    front: { big: '2,5 L', small: 'água por dia' },
    back: { big: 'EFSA', small: 'parecer de 2010' },
  },
  {
    radius: 1.45,
    width: 0.4,
    color: '#8cc2ae',
    ink: '#04251b',
    front: { big: '7 h', small: 'sono por noite' },
    back: { big: 'AASM', small: 'consenso de 2015' },
  },
]
const CLOSE = 7
const LAST = PLATES.length + 1 // the chapter where everything is back on the bar

type Pose = { from: [number, number, number]; to: [number, number, number]; shift: [number, number]; fog: number }
/** Camera for the opening, for the plates one by one, and for the loaded bar. `shift` moves the picture on the screen. */
const WIDE: Pose[] = [
  { from: [15.4, 3.1, 9.4], to: [5.2, -0.35, 0], shift: [0.185, 0.035], fog: 15 },
  { from: [20, 5.5, 19], to: [6.5, -1.9, 0], shift: [0.1, 0], fog: 21 },
  { from: [5, 4, 25], to: [0, -0.2, 0], shift: [0, 0.15], fog: 34 },
]
const TALL: Pose[] = [
  { from: [18.8, 5, 15], to: [5.9, 0, 0], shift: [0.01, 0.225], fog: 20 },
  { from: [24, 7, 24], to: [7, -2.6, 0], shift: [0, 0.17], fog: 28 },
  { from: [22, 7.5, 13], to: [3.4, 0, 0], shift: [0.02, 0.2], fog: 26 },
]

/** Moves the barbell along with the scroll. Each `[data-chapter]` inside `root` is one part of the story. */
export function startStory(canvas: HTMLCanvasElement, root: HTMLElement, calm: boolean) {
  const chapters = [...root.querySelectorAll<HTMLElement>('[data-chapter]')]
  const seat = seats(PLATES)

  // Where the person is: 2.5 is halfway through chapter 2.
  const place = () => {
    let at = 0
    chapters.forEach((chapter, i) => {
      const { top, height } = chapter.getBoundingClientRect()
      if (top <= 0) at = i + Math.min(1, -top / height)
    })
    return at
  }

  let now = place()
  const pointer = { x: 0, y: 0 }
  const look = { x: 0, y: 0 }
  // How far each plate is from its place on the bar. They start away and slam in when the page opens.
  const slide = PLATES.map((_, i) => ({ at: calm || now > 0.2 ? 0 : 7 + i * 2.4, speed: 0 }))
  let jolt = 0
  let joltSpeed = 0

  const stage = createStage(canvas, ({ delta, wide, tired }) => {
    const still = calm || tired
    const target = place()
    now = still ? target : ease(now, target, 7, delta)
    look.x = ease(look.x, still ? 0 : pointer.x, 4, delta)
    look.y = ease(look.y, still ? 0 : pointer.y, 4, delta)
    chapters.forEach((chapter, i) => {
      chapter.classList.toggle('here', now > i - 0.14 && now < i + 0.5)
      chapter.classList.toggle('turned', now > i + 0.2)
    })
    let moving = now !== target || look.x !== pointer.x || look.y !== pointer.y

    // Camera
    const poses = wide ? WIDE : TALL
    const opening = step(now, 0.15, 0.95)
    const ending = step(now, LAST - 0.75, LAST - 0.05)
    const blend = (pick: (pose: Pose) => number) =>
      mix(mix(pick(poses[0]!), pick(poses[1]!), opening), pick(poses[2]!), ending)
    camera.position.set(
      blend((p) => p.from[0]) + look.x * 0.7,
      blend((p) => p.from[1]) - look.y * 0.5,
      blend((p) => p.from[2]) - look.x * 0.7,
    )
    aim.set(blend((p) => p.to[0]), blend((p) => p.to[1]), blend((p) => p.to[2]))
    camera.lookAt(aim)
    const { clientWidth: w, clientHeight: h } = canvas
    camera.setViewOffset(w, h, -blend((p) => p.shift[0]) * w, blend((p) => p.shift[1]) * h, w, h)
    fog.near = blend((p) => p.fog)
    fog.far = fog.near * 2.1
    camera.updateMatrixWorld()
    camera.matrixWorld.extractBasis(right, up, toCamera)

    // The jolt the bar takes when a plate hits the collar
    joltSpeed += (-jolt * 260 - joltSpeed * 14) * delta
    jolt += joltSpeed * delta
    if (Math.abs(jolt) + Math.abs(joltSpeed) > 0.002) moving = true
    else jolt = joltSpeed = 0
    barbell.position.set(-jolt, Math.abs(jolt) * 0.5, 0)
    const roll = now * 0.9
    barbell.rotation.x = roll

    const apart = step(now, 0.3, 0.9) * (1 - step(now, LAST - 0.62, LAST - 0.3))
    const half = Math.tan((camera.fov * Math.PI) / 360) // half the height the camera sees, one unit away
    plates.forEach((plate, i) => {
      const { radius } = PLATES[i]!
      const chapter = i + 1

      // On the bar: a spring pulls it to its place, and the collar stops it.
      const s = slide[i]!
      const goal = apart * (0.6 + i * 1.3)
      if (still) s.at = goal
      else {
        s.speed += ((goal - s.at) * 95 - s.speed * 15) * delta
        s.at += s.speed * delta
        if (s.at < 0) {
          joltSpeed += Math.min(2.2, -s.speed * 0.16)
          s.at = 0
          s.speed *= -0.22
        }
        if (Math.abs(goal - s.at) + Math.abs(s.speed) > 0.003) moving = true
        else {
          s.at = goal
          s.speed = 0
        }
      }
      onBar.set(seat[i]! + s.at - jolt, barbell.position.y, 0)
      barTurn.setFromAxisAngle(AXIS, roll)

      // In front of the person: comes facing them, then turns around to show the study behind.
      const focus = step(now, chapter - 0.42, chapter - 0.06) * (1 - step(now, chapter + 0.56, chapter + 0.86))
      const flip = step(now, chapter + 0.12, chapter + 0.36)
      // Close to the camera, ahead of everything else, and small enough to look the right size from there.
      const seen = 2 * half * CLOSE
      const scale = ((wide ? 0.33 : Math.min(0.4 * camera.aspect, 0.21)) * seen) / radius
      front
        .copy(camera.position)
        .addScaledVector(toCamera, -CLOSE)
        .addScaledVector(right, wide ? 0.115 * seen * camera.aspect : 0)
      basis.makeBasis(toCamera, up, side.copy(right).negate())
      facing.setFromRotationMatrix(basis)
      facing.multiply(
        extra.setFromAxisAngle(UP, Math.PI * flip + look.x * 0.35 + mix(-0.9, -0.16, focus) + 0.32 * flip),
      )
      plate.position.copy(onBar).lerp(front, focus)
      // Over the others, and already straight when it gets there, so it does not cut through them.
      plate.position.y += Math.sin(Math.sqrt(focus) * Math.PI) * 2.6
      plate.quaternion.copy(barTurn).slerp(facing, step(focus, 0.3, 1))
      plate.scale.setScalar(mix(1, scale, focus))
    })
    return moving
  })
  if (!stage) return

  const { scene, camera, floor } = stage
  const aim = new Vector3()
  const right = new Vector3()
  const up = new Vector3()
  const toCamera = new Vector3()
  const side = new Vector3()
  const onBar = new Vector3()
  const front = new Vector3()
  const basis = new Matrix4()
  const barTurn = new Quaternion()
  const facing = new Quaternion()
  const extra = new Quaternion()
  const AXIS = new Vector3(1, 0, 0)
  const UP = new Vector3(0, 1, 0)

  const fog = new Fog('#04251b')
  scene.fog = fog
  floor.position.y = -PLATES[0]!.radius
  const detail = innerWidth < 700 ? 512 : 1024
  const barbell = new Group()
  barbell.add(createBar())
  PLATES.forEach((spec, i) => {
    const plate = createPlate(spec, 256)
    plate.position.x = -seat[i]!
    plate.rotation.y = Math.PI
    barbell.add(plate)
  })
  const plates = PLATES.map((spec) => createPlate(spec, detail))
  scene.add(barbell, ...plates)

  const move = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    pointer.x = (event.clientX / innerWidth) * 2 - 1
    pointer.y = (event.clientY / innerHeight) * 2 - 1
    stage.wake()
  }
  addEventListener('scroll', stage.wake, { passive: true })
  addEventListener('pointermove', move, { passive: true })
  return () => {
    removeEventListener('scroll', stage.wake)
    removeEventListener('pointermove', move)
    stage.dispose()
  }
}
