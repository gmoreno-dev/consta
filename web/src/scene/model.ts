import {
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
} from 'three'

/** What is painted on one face: a big text over the hole and a smaller one along the bottom edge. */
export type Face = { big: string; small: string }
export type PlateSpec = { radius: number; width: number; color: string; ink: string; front: Face; back?: Face }

export const SHAFT = 5.2 // half of the part between the plates
const COLLAR = 0.34
const SLEEVE = 3.5
const HOLE = 0.27
const HUB = 0.52
const RIM = 0.76 // where the raised edge starts, as a share of the radius

const steel = (color = '#cfdad5') => new MeshStandardMaterial({ color, metalness: 1, roughness: 0.28 })

/** Turns the corners of an outline into small curves. Light catches them, and the thing stops looking like a toy. */
function rounded(points: [number, number][], size: number) {
  const out: Vector2[] = []
  points.forEach(([x, y], i) => {
    const before = points[i - 1]
    const after = points[i + 1]
    if (!before || !after) return void out.push(new Vector2(x, y))
    const corner = new Vector2(x, y)
    const towards = (p: [number, number]) => {
      const line = new Vector2(p[0], p[1]).sub(corner)
      return corner.clone().add(line.setLength(Math.min(size, line.length() / 2)))
    }
    const from = towards(before)
    const to = towards(after)
    for (let t = 0; t <= 1; t += 0.25) {
      out.push(from.clone().lerp(corner, t).lerp(corner.clone().lerp(to, t), t))
    }
  })
  return out
}

function turned(points: [number, number][], size: number, material: MeshStandardMaterial) {
  const mesh = new Mesh(new LatheGeometry(rounded(points, size).reverse(), 96), material)
  mesh.rotation.z = -Math.PI / 2 // the lathe turns around Y, the barbell lies along X
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function paint({ big, small }: Face, ink: string, hub: number, size: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
  const half = size / 2
  c.fillStyle = ink
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'

  // The biggest size that fits between the hub and the edge, and inside the circle.
  let px = (1 - hub) * half * 0.92
  const fits = () => {
    c.font = `700 ${px}px 'STIX Two Text', serif`
    const top = half * hub + px * 0.14 + px * 0.7
    return c.measureText(big).width / 2 < Math.sqrt(Math.max(0, (half * 0.95) ** 2 - top ** 2))
  }
  while (!fits() && px > 20) px *= 0.95
  c.fillText(big, half, half - half * hub - px * 0.14)

  // Letter by letter along the bottom, each one with its head to the center.
  const smallPx = (1 - hub) * half * 0.3
  c.font = `800 ${smallPx}px 'Public Sans', sans-serif`
  const radius = half * 0.93
  const widths = [...small].map((letter) => c.measureText(letter).width + smallPx * 0.02)
  let angle = widths.reduce((sum, w) => sum + w, 0) / radius / 2
  ;[...small].forEach((letter, i) => {
    const step = widths[i]! / radius
    c.save()
    c.translate(half, half)
    c.rotate(angle - step / 2)
    c.fillText(letter, 0, radius)
    c.restore()
    angle -= step
  })

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function createPlate(spec: PlateSpec, detail: number) {
  const { radius: r, width } = spec
  const plate = new Group()
  const rubber = new MeshStandardMaterial({ color: spec.color, roughness: 0.52, metalness: 0 })
  const side = width / 2
  const web = side - Math.min(0.09, width * 0.18)
  const outline: [number, number][] = [
    [HUB - 0.04, web],
    [r * RIM, web],
    [r * (RIM + 0.04), side],
    [r, side],
  ]
  const back = outline.map(([x, y]): [number, number] => [x, -y]).reverse()
  plate.add(turned([...outline, ...back], 0.06, rubber))

  const insert: [number, number][] = [
    [HOLE, 0],
    [HOLE, web + 0.03],
    [HUB, web + 0.03],
    [HUB, -web - 0.03],
    [HOLE, -web - 0.03],
    [HOLE, 0],
  ]
  plate.add(turned(insert, 0.02, steel('#9fb0a8')))

  const painted = r * RIM - 0.03
  ;[spec.front, spec.back].forEach((face, i) => {
    if (!face) return
    const map = paint(face, spec.ink, (HUB + 0.04) / painted, detail)
    const decal = new Mesh(
      new RingGeometry(HUB + 0.02, painted, 96),
      new MeshStandardMaterial({ map, transparent: true, roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -2 }),
    )
    const out = i === 0 ? 1 : -1
    decal.position.x = out * (web + 0.004)
    decal.rotation.y = (out * Math.PI) / 2
    decal.receiveShadow = true
    plate.add(decal)
  })
  return plate
}

/** The place of a plate that is still missing: only its outline. */
export function createGhost({ radius, width }: PlateSpec) {
  const ghost = new Group()
  const body = new Mesh(
    new CylinderGeometry(radius, radius, width, 64, 1, true),
    new MeshBasicMaterial({ color: '#8cc2ae', transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
  )
  body.rotation.z = Math.PI / 2
  ghost.add(body)
  for (const side of [1, -1]) {
    const edge = new Mesh(
      new TorusGeometry(radius, 0.022, 6, 96),
      new MeshBasicMaterial({ color: '#8cc2ae', transparent: true, opacity: side > 0 ? 0.75 : 0.35 }),
    )
    edge.rotation.y = Math.PI / 2
    edge.position.x = (side * width) / 2
    ghost.add(edge)
  }
  return ghost
}

/** The rough grip in the middle of the bar. */
function grip() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const c = canvas.getContext('2d')!
  c.fillStyle = '#888'
  c.fillRect(0, 0, 32, 32)
  c.strokeStyle = '#111'
  c.lineWidth = 5
  c.beginPath()
  c.moveTo(-4, -4)
  c.lineTo(36, 36)
  c.moveTo(36, -4)
  c.lineTo(-4, 36)
  c.stroke()
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(10, 60)
  return texture
}

export function createBar() {
  const bar = new Group()
  const add = (radius: number, length: number, x: number, material = steel()) => {
    const mesh = new Mesh(new CylinderGeometry(radius, radius, length, 48), material)
    mesh.rotation.z = Math.PI / 2
    mesh.position.x = x
    mesh.castShadow = mesh.receiveShadow = true
    bar.add(mesh)
  }
  const knurled = steel()
  knurled.bumpMap = grip()
  knurled.bumpScale = 1.4
  knurled.roughness = 0.42
  add(0.15, SHAFT * 2, 0)
  add(0.156, SHAFT * 0.62, SHAFT * 0.56, knurled)
  add(0.156, SHAFT * 0.62, -SHAFT * 0.56, knurled)
  for (const side of [1, -1]) {
    const collar = turned(
      [
        [0.1, COLLAR / 2],
        [0.46, COLLAR / 2],
        [0.46, -COLLAR / 2],
        [0.1, -COLLAR / 2],
      ],
      0.05,
      steel(),
    )
    collar.position.x = side * (SHAFT + COLLAR / 2)
    bar.add(collar)
    add(HOLE - 0.015, SLEEVE, side * (SHAFT + COLLAR + SLEEVE / 2))
    add(HOLE - 0.05, 0.08, side * (SHAFT + COLLAR + SLEEVE + 0.04))
  }
  return bar
}

/** Where the center of each plate sits when they are all on, tight against the collar. */
export function seats(specs: PlateSpec[]) {
  let x = SHAFT + COLLAR
  return specs.map(({ width }) => {
    const center = x + width / 2
    x += width + 0.035
    return center
  })
}
