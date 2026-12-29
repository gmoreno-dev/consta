import { Fog, Group, Vector3 } from 'three'
import { createBar, createGhost, createPlate, seats, type PlateSpec } from './model'
import { createStage, ease, mix } from './stage'

const SHAPES = [
  { radius: 2.25, width: 0.62, color: '#1f9169', ink: '#ffffff' },
  { radius: 2.12, width: 0.54, color: '#f4f8f5', ink: '#04251b' },
  { radius: 1.8, width: 0.46, color: '#ffe14a', ink: '#04251b' },
  { radius: 1.5, width: 0.4, color: '#8cc2ae', ink: '#04251b' },
]
const AWAY = 9

/** What is written on a plate, and which of the four sizes it has. */
export type FormPlate = { big: string; small: string; shape: number }

export type FormScene = {
  /** One plate per field: on the bar when the field is right. */
  set(on: boolean[]): void
  /** The bar shakes its head. */
  refuse(): void
  /** The bar goes up, as when a lift is done. In the app it comes back. */
  lift(): void
  stop(): void
}

/** The end of a barbell that gets a plate for each thing done: the fields of a form, or the habits of the day. */
export function startForm(canvas: HTMLCanvasElement, wanted: FormPlate[], calm: boolean, place: 'page' | 'app' = 'page'): FormScene | undefined {
  const app = place === 'app'
  const specs: PlateSpec[] = wanted.map(({ big, small, shape }) => ({ ...SHAPES[shape]!, front: { big, small } }))
  const seat = seats(specs)
  const slide = specs.map(() => ({ at: AWAY, speed: 0, goal: AWAY }))
  const pointer = { x: 0, y: 0 }
  const look = { x: 0, y: 0 }
  let jolt = 0
  let joltSpeed = 0
  let shake = 0
  let height = 0
  let heightGoal = 0
  let roll = 0
  let rollGoal = 0
  let back = 0

  const stage = createStage(canvas, ({ time, delta, wide, tired }) => {
    const still = calm || tired
    let moving = false
    look.x = ease(look.x, still ? 0 : pointer.x, 4, delta)
    look.y = ease(look.y, still ? 0 : pointer.y, 4, delta)
    shake = ease(shake, 0, 5, delta)
    height = ease(height, heightGoal, 4, delta)
    roll = still ? rollGoal : ease(roll, rollGoal, 3, delta)
    if (look.x !== pointer.x || look.y !== pointer.y || shake || height !== heightGoal || roll !== rollGoal) moving = !still
    joltSpeed += (-jolt * 260 - joltSpeed * 14) * delta
    jolt += joltSpeed * delta
    if (Math.abs(jolt) + Math.abs(joltSpeed) > 0.002) moving = true
    else jolt = joltSpeed = 0

    const near = app ? 0.75 : wide ? 1 : 0.94 // a strip across the top of a phone, or the whole side of a computer screen
    camera.position.set((15.6 + look.x * 0.8) * near, (3.5 - look.y * 0.6) * near, (11.4 - look.x * 0.8) * near)
    camera.lookAt(aim.set(app ? 6.9 : 6.5, app ? 0.12 : -0.1, 0))
    fog.far = wide ? 19 : 28 // in the strip, the far end fades away behind the text
    const { clientWidth: w, clientHeight: h } = canvas
    if (app) camera.clearViewOffset()
    else camera.setViewOffset(w, h, wide ? -0.2 * w : -0.02 * w, wide ? 0 : 0.11 * h, w, h)

    barbell.position.set(-jolt, height + Math.abs(jolt) * 0.5, Math.sin(time * 34) * shake * 0.35)
    barbell.rotation.x = roll
    slide.forEach((s, i) => {
      if (still) s.at = s.goal
      else {
        s.speed += ((s.goal - s.at) * 80 - s.speed * 13) * delta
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
      const plate = plates[i]!
      plate.position.x = seat[i]! + s.at
      plate.rotation.x = -s.at * 0.45 // rolls in
      plate.visible = s.at < AWAY - 0.05
      if (ghosts[i]) ghosts[i].visible = s.goal > 0
      plate.position.y = mix(0, 0.5, Math.min(1, s.at / AWAY))
    })
    return moving
  })
  if (!stage) return

  const { scene, camera, floor } = stage
  const aim = new Vector3()
  const fog = new Fog(app ? '#04251b' : '#00513a', 13)
  scene.fog = fog
  floor.position.y = -SHAPES[0]!.radius
  const barbell = new Group()
  const plates = specs.map((spec) => createPlate(spec, 512))
  const ghosts = app ? specs.map(createGhost) : [] // where the missing ones go
  ghosts.forEach((ghost, i) => (ghost.position.x = seat[i]!))
  barbell.add(createBar(), ...plates, ...ghosts)
  scene.add(barbell)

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
      rollGoal = -0.22 * on.filter(Boolean).length
      stage.wake()
    },
    refuse() {
      if (!calm) shake = 1
      stage.wake()
    },
    lift() {
      heightGoal = app ? 1.3 : 9
      if (app) back = window.setTimeout(() => ((heightGoal = 0), stage.wake()), 900)
      stage.wake()
    },
    stop() {
      clearTimeout(back)
      removeEventListener('pointermove', move)
      stage.dispose()
    },
  }
}
