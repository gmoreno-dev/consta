import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
} from 'three'

/** A dark studio with softboxes: it is what the steel and the rubber reflect. */
function studio(renderer: WebGLRenderer) {
  const room = new Scene()
  room.background = new Color('#0b2a20')
  const light = (color: string, power: number, w: number, h: number, at: [number, number, number]) => {
    const box = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }))
    box.position.set(...at)
    box.lookAt(0, 0, 0)
    room.add(box)
  }
  light('#ffffff', 8, 9, 4, [0, 7, 2])
  light('#ffffff', 4, 3, 8, [8, 3, 5])
  light('#cfe8dc', 3, 3, 8, [-8, 2, 1])
  light('#fff6d8', 2, 7, 3, [1, 1, 9])
  light('#2a5a48', 1, 14, 14, [0, -7, 0])
  const generator = new PMREMGenerator(renderer)
  const { texture } = generator.fromScene(room, 0.03)
  generator.dispose()
  return texture
}

export type Frame = { time: number; delta: number; wide: boolean; tired: boolean }

/**
 * Draws only while the canvas is on the screen and something still moves: `draw` returns false when it is at rest.
 * Returns undefined when the device has no WebGL, or has no graphics card behind it.
 */
export function createStage(canvas: HTMLCanvasElement, draw: (frame: Frame) => boolean) {
  const options = {
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: true,
  } as const
  const context = canvas.getContext('webgl2', options) as WebGL2RenderingContext | null
  if (!context) return
  const renderer = new WebGLRenderer({ canvas, context, ...options })
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const scene = new Scene()
  scene.environment = studio(renderer)
  scene.environmentIntensity = 0.75
  const camera = new PerspectiveCamera(28, 1, 0.1, 120)

  const key = new DirectionalLight('#fffaf0', 2.3)
  key.position.set(11, 12, 9)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 7
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.03
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10, near: 1, far: 34 })
  scene.add(key, key.target, new HemisphereLight('#d9fff0', '#04251b', 0.5))

  const floor = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ color: '#000f0a', opacity: 0.55 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  let wide = true
  let visible = false
  let request = 0
  let last = 0

  // A weak phone gets fewer pixels, then no shadows, and in the end no movement between one place and the next.
  let quality = 3
  let slow = 0
  function watch(took: number) {
    slow = took > 100 ? slow + 4 : took > 36 ? slow + 1 : Math.max(0, slow - 1)
    if (slow < 14 || !quality) return
    slow = 0
    quality--
    if (quality < 2) key.castShadow = false
    fit()
  }

  let moving = false
  function frame(time: number) {
    request = 0
    if (moving) watch(time - last)
    const delta = Math.min(0.05, (time - last) / 1000 || 0.016)
    last = time
    moving = draw({ time: time / 1000, delta, wide, tired: !quality })
    renderer.render(scene, camera)
    if (moving) wake()
  }
  function wake() {
    if (visible && !request) request = requestAnimationFrame(frame)
  }

  function fit() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    wide = w / h > 1
    renderer.setPixelRatio(quality === 3 ? Math.min(devicePixelRatio, wide ? 2 : 1.75) : quality === 2 ? 1 : 0.8)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    wake()
  }
  const size = new ResizeObserver(fit)
  size.observe(canvas)
  const sight = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting
    last = performance.now()
    wake()
  })
  sight.observe(canvas)

  return {
    scene,
    camera,
    floor,
    wake,
    dispose() {
      cancelAnimationFrame(request)
      size.disconnect()
      sight.disconnect()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** 0 before `from`, 1 after `to`, smooth between them. */
export const step = (x: number, from: number, to: number) => {
  const t = clamp((x - from) / (to - from))
  return t * t * (3 - 2 * t)
}
/** Gets closer to the target at the same pace on any screen, fast or slow. */
export const ease = (now: number, target: number, speed: number, delta: number) =>
  Math.abs(target - now) < 0.0004 ? target : mix(now, target, 1 - Math.exp(-speed * delta))
export const mixVector = (out: Vector3, a: Vector3, b: Vector3, t: number) => out.copy(a).lerp(b, t)
