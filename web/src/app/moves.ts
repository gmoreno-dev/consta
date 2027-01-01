import type { Muscle } from './data'

/**
 * How each exercise moves, drawn by us as a simple figure: where the body is at the start and at the end.
 * The way in between is calculated. Angles in degrees: 0 is up, 90 is where the figure looks.
 */
type XY = [x: number, y: number]
type Pose = {
  hip: XY
  torso: number
  arm: Limb
  arm2?: Limb // the other side, when it does something else
  leg: Limb
  leg2?: Limb
  foot?: number
  foot2?: number
}
/** Either the two angles, or where the hand (or the ankle) is and to which side the joint bends. */
type Limb = [upper: number, lower: number] | { at: XY; bend: 1 | -1 }
type Gear = 'bar' | 'small-bar' | 'bar-on-back' | 'dumbbell' | 'dumbbell-side' | 'dumbbell-up' | 'dumbbell-foot' | 'dumbbell-knee' | 'grip' | 'rope'
type Part = 'pad' | 'seat' | 'roller-front' | 'roller-back' | 'sled' | 'yoke' | 'knee-pad' | 'thigh-pad'
type Side = { view?: undefined; from: Pose; to: Partial<Pose>; gear?: Gear; pulley?: XY; parts?: Part[]; bench?: string; still?: string }
/** Seen from the front, or from above. Both sides do the same: 0 is up, 90 is away from the body. */
type Both = {
  view: 'front' | 'top' | 'lying'
  from: XY
  to: XY
  gear?: 'dumbbell' | 'dumbbell-side' | 'grip'
  pulley?: XY
  seated?: boolean
  still?: string
}
export type Move = Side | Both

const LONG = { torso: 52, upper: 30, fore: 28, thigh: 42, shin: 42, foot: 15, head: 20 }
const FLOOR = 176

const standing: Pick<Pose, 'hip' | 'torso' | 'leg'> = { hip: [104, 86], torso: 2, leg: { at: [104, 170], bend: -1 } }
const sitting: Pick<Pose, 'hip' | 'torso' | 'leg'> = { hip: [96, 128], torso: 0, leg: { at: [140, 170], bend: -1 } }
const flat: Pick<Pose, 'hip' | 'torso' | 'leg'> = { hip: [142, 112], torso: 270, leg: { at: [186, 170], bend: -1 } }
const inclined: Pick<Pose, 'hip' | 'torso' | 'leg'> = { hip: [132, 127], torso: 303, leg: { at: [176, 170], bend: -1 } }
const prone: Pick<Pose, 'hip' | 'torso' | 'arm'> = { hip: [112, 108], torso: 90, arm: { at: [176, 138], bend: 1 } }
const inMachine: Pick<Pose, 'hip' | 'torso' | 'arm'> = { hip: [84, 118], torso: 350, arm: { at: [92, 126], bend: 1 } }
const FLAT_BENCH = { bench: 'M64 126H152', still: 'M78 126V176M138 126V176' }
const PRONE_BENCH = { bench: 'M68 122H188', still: 'M84 122V176M172 122V176' }
const TOWER = 'M198 176V4'

const down = (x: number, y: number): Limb => ({ at: [x, y], bend: 1 })
const up = (x: number, y: number): Limb => ({ at: [x, y], bend: -1 })

export const MOVES: Record<string, Move> = {
  'Supino reto': { from: { ...flat, arm: down(94, 56) }, to: { arm: down(112, 97) }, gear: 'bar', ...FLAT_BENCH },
  'Supino com halteres': { from: { ...flat, arm: down(92, 56) }, to: { arm: down(110, 99) }, gear: 'dumbbell', ...FLAT_BENCH },
  'Supino inclinado': { from: { ...inclined, arm: down(94, 40) }, to: { arm: down(112, 86) }, gear: 'dumbbell', parts: ['pad', 'seat'] },
  'Crucifixo na polia': { view: 'top', from: [84, 58], to: [6, -38], gear: 'grip', pulley: [108, 34] },
  'Crucifixo com halteres': { view: 'lying', from: [6, -8], to: [84, 58], gear: 'dumbbell' },
  'Peck deck': { view: 'top', from: [88, 62], to: [8, -34], gear: 'grip', seated: true },
  'Puxada na frente': {
    from: { hip: [104, 128], torso: 352, arm: down(117, 22), leg: up(146, 170) },
    to: { arm: down(115, 78) },
    gear: 'grip',
    pulley: [120, -8],
    parts: ['seat', 'thigh-pad'],
    still: `${TOWER}M198 -8H120`,
  },
  'Puxada neutra': {
    from: { hip: [104, 128], torso: 352, arm: down(113, 24), leg: up(146, 170) },
    to: { arm: down(112, 82) },
    gear: 'rope',
    pulley: [116, -8],
    parts: ['seat', 'thigh-pad'],
    still: `${TOWER}M198 -8H116`,
  },
  'Remada curvada': {
    from: { hip: [84, 92], torso: 56, arm: down(128, 120), leg: { at: [102, 170], bend: -1 } },
    to: { arm: down(108, 94) },
    gear: 'bar',
  },
  'Remada baixa': {
    from: { hip: [72, 128], torso: 12, arm: down(136, 102), leg: up(150, 134), foot: 12 },
    to: { torso: -6, arm: down(94, 106) },
    gear: 'rope',
    pulley: [198, 106],
    bench: 'M52 142H112',
    still: `${TOWER}M62 142V176M104 142V176M166 112L160 148`,
  },
  'Remada unilateral': {
    from: { hip: [92, 92], torso: 80, arm: [178, 180], arm2: up(164, 126), leg: { at: [84, 170], bend: -1 }, leg2: [143, 270], foot2: 270 },
    to: { arm: [262, 176] },
    gear: 'dumbbell-side',
    bench: 'M66 134H202',
    still: 'M78 134V176M192 134V176',
  },
  'Remada no banco inclinado': {
    from: { hip: [82, 120], torso: 50, arm: [180, 180], leg: { at: [16, 164], bend: -1 }, foot: 130 },
    to: { arm: [256, 178] },
    gear: 'dumbbell-side',
    bench: 'M86 138L142 91',
    still: 'M114 116V176M92 176H136',
  },
  Desenvolvimento: { view: 'front', from: [108, 4], to: [22, -8], gear: 'dumbbell-side', seated: true },
  'Elevação lateral': { view: 'front', from: [172, 168], to: [94, 86], gear: 'dumbbell' },
  'Rosca direta': { from: { ...standing, arm: [180, 172] }, to: { arm: [176, 34] }, gear: 'small-bar' },
  'Rosca alternada': { from: { ...standing, arm: [180, 172], arm2: [176, 168] }, to: { arm: [176, 34] }, gear: 'dumbbell' },
  'Rosca martelo': { from: { ...standing, arm: [180, 174] }, to: { arm: [176, 34] }, gear: 'dumbbell-side' },
  'Rosca inclinada': { from: { ...inclined, torso: 325, arm: [184, 180] }, to: { arm: [180, 40] }, gear: 'dumbbell', parts: ['pad', 'seat'] },
  'Rosca Scott': {
    from: { hip: [80, 124], torso: 14, arm: [128, 122], leg: up(122, 170) },
    to: { arm: [128, 8] },
    gear: 'small-bar',
    parts: ['seat'],
    bench: 'M102 92L132 115',
    still: 'M124 110V176M108 176H142',
  },
  'Tríceps na polia': {
    from: { ...standing, torso: 6, arm: [174, 62] },
    to: { arm: [176, 176] },
    gear: 'grip',
    pulley: [136, -8],
    still: `${TOWER}M198 -8H136`,
  },
  'Tríceps corda': {
    from: { ...standing, torso: 6, arm: [174, 62] },
    to: { arm: [178, 184] },
    gear: 'rope',
    pulley: [136, -8],
    still: `${TOWER}M198 -8H136`,
  },
  'Tríceps francês': { from: { ...sitting, arm: [6, 2] }, to: { arm: [10, -146] }, gear: 'dumbbell-up', parts: ['seat'] },
  'Tríceps na polia acima da cabeça': {
    from: { hip: [108, 90], torso: 20, arm: [34, -112], leg: up(134, 170), leg2: down(78, 168), foot2: 110 },
    to: { arm: [38, 44] },
    gear: 'rope',
    pulley: [24, 30],
    still: 'M24 176V4',
  },
  'Tríceps coice': {
    from: { hip: [90, 94], torso: 72, arm: [256, 180], arm2: up(164, 126), leg: { at: [88, 170], bend: -1 } },
    to: { arm: [256, 262] },
    gear: 'dumbbell-side',
    bench: 'M132 134H208',
    still: 'M142 134V176M198 134V176',
  },
  'Agachamento livre': {
    from: { ...standing, hip: [102, 87], torso: 6, arm: [206, 352] },
    to: { hip: [72, 132], torso: 40, arm: [228, 12] },
    gear: 'bar-on-back',
  },
  'Agachamento com halter': {
    from: { ...standing, hip: [102, 87], torso: 4, arm: [158, 12] },
    to: { hip: [76, 134], torso: 28, arm: [166, 18] },
    gear: 'dumbbell-up',
  },
  Afundo: {
    from: { hip: [106, 98], torso: 2, arm: [180, 180], leg: { at: [140, 170], bend: -1 }, leg2: { at: [68, 161], bend: -1 }, foot2: 128 },
    to: { hip: [106, 131] },
    gear: 'dumbbell-side',
  },
  'Leg press': {
    from: { hip: [92, 140], torso: 312, arm: { at: [98, 156], bend: 1 }, leg: up(154, 86), foot: 315 },
    to: { leg: up(136, 104) },
    parts: ['sled', 'pad'],
    still: 'M112 158L210 60M74 156L120 156M96 156V176M210 60V176',
  },
  'Cadeira extensora': { from: { ...inMachine, leg: [92, 186] }, to: { leg: [92, 94] }, parts: ['pad', 'seat', 'roller-front'] },
  'Cadeira flexora': { from: { ...inMachine, leg: [92, 98] }, to: { leg: [92, 200] }, parts: ['pad', 'seat', 'roller-back', 'thigh-pad'] },
  'Mesa flexora': {
    from: { ...prone, leg: [270, 264] },
    to: { leg: [270, 374] },
    parts: ['roller-back'],
    ...PRONE_BENCH,
  },
  'Flexora com halter': {
    from: { ...prone, leg: [270, 264] },
    to: { leg: [270, 362] },
    gear: 'dumbbell-foot',
    ...PRONE_BENCH,
  },
  Stiff: {
    from: { hip: [100, 87], torso: 4, arm: [178, 174], leg: { at: [98, 170], bend: -1 } },
    to: { hip: [76, 93], torso: 76, arm: [200, 200] },
    gear: 'bar',
  },
  'Stiff com halteres': {
    from: { hip: [100, 87], torso: 4, arm: [178, 174], leg: { at: [98, 170], bend: -1 } },
    to: { hip: [76, 93], torso: 76, arm: [200, 200] },
    gear: 'dumbbell',
  },
  'Terra romeno': {
    from: { hip: [99, 88], torso: 4, arm: [178, 174], leg: { at: [98, 170], bend: -1 } },
    to: { hip: [70, 102], torso: 72, arm: [198, 198] },
    gear: 'bar',
  },
  'Panturrilha em pé': {
    from: { hip: [110, 78], torso: 0, arm: [136, 20], leg: { at: [110, 162], bend: -1 }, foot: 66 },
    to: { hip: [110, 63], leg: { at: [110, 147], bend: -1 }, foot: 126 },
    parts: ['yoke'],
    still: 'M118 176V160H150V176M178 176V-10',
  },
  'Panturrilha em pé com halter': {
    from: { hip: [110, 78], torso: 0, arm: [180, 180], arm2: [112, 76], leg: { at: [110, 162], bend: -1 }, leg2: [172, 236], foot: 66, foot2: 150 },
    to: { hip: [110, 63], arm2: [124, 88], leg: { at: [110, 147], bend: -1 }, foot: 126 },
    gear: 'dumbbell-side',
    still: 'M118 176V160H150V176M172 176V-10',
  },
  'Panturrilha sentado': {
    from: { hip: [76, 120], torso: 4, arm: down(118, 96), leg: up(116, 162), foot: 66 },
    to: { arm: down(118, 84), leg: up(116, 148), foot: 126 },
    parts: ['knee-pad', 'seat'],
    still: 'M124 176V160H156V176',
  },
  'Panturrilha sentado com halter': {
    from: { hip: [76, 120], torso: 4, arm: down(114, 104), leg: up(116, 162), foot: 66 },
    to: { arm: down(114, 92), leg: up(116, 148), foot: 126 },
    gear: 'dumbbell-knee',
    parts: ['seat'],
    still: 'M124 176V160H156V176',
  },
}

// The part of the figure that gets painted.
const PAINTED: Record<Muscle, string> = {
  chest: 'torso',
  back: 'torso',
  shoulders: 'upper',
  biceps: 'upper',
  triceps: 'upper',
  quads: 'thigh',
  hamstrings: 'thigh',
  calves: 'shin',
}

const r1 = (n: number) => Math.round(n * 10) / 10
const go = ([x, y]: XY, angle: number, length: number): XY => [
  x + Math.sin((angle * Math.PI) / 180) * length,
  y - Math.cos((angle * Math.PI) / 180) * length,
]
const line = (...points: XY[]) => `M${points.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}`
const ring = ([x, y]: XY, r: number) => `M${r1(x - r)} ${r1(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mixXY = (a: XY, b: XY, t: number): XY => [mix(a[0], b[0], t), mix(a[1], b[1], t)]

function mixLimb(a: Limb, b: Limb, t: number): Limb {
  if (Array.isArray(a) && Array.isArray(b)) return mixXY(a, b, t)
  if (!Array.isArray(a) && !Array.isArray(b)) return { at: mixXY(a.at, b.at, t), bend: a.bend }
  throw new Error('the two ends of a movement describe the limb in different ways')
}

/** The two bones from this joint: the middle one and the end. */
function bones(from: XY, limb: Limb, upper: number, lower: number): [XY, XY, angle: number] {
  if (Array.isArray(limb)) {
    const middle = go(from, limb[0], upper)
    return [middle, go(middle, limb[1], lower), limb[1]]
  }
  const [dx, dy] = [limb.at[0] - from[0], limb.at[1] - from[1]]
  const far = Math.min(Math.hypot(dx, dy), upper + lower - 0.1)
  const straight = (Math.atan2(dx, -dy) * 180) / Math.PI
  const opening = (Math.acos((upper ** 2 + far ** 2 - lower ** 2) / (2 * upper * far)) * 180) / Math.PI
  const middle = go(from, straight + opening * limb.bend, upper)
  const end = go(from, straight, far)
  return [middle, end, (Math.atan2(end[0] - middle[0], middle[1] - end[1]) * 180) / Math.PI]
}

export type Shape = { d: string; is: string }

/** Everything there is to draw at this point of the way: 0 is the start, 1 is the end. */
export function frame(move: Move, muscle: Muscle, t: number): Shape[] {
  return move.view ? both(move, muscle, t) : side(move, muscle, t)
}

function side({ from, to, gear, pulley, parts = [], bench, still }: Side, muscle: Muscle, t: number): Shape[] {
  const end = { ...from, ...to }
  const hip = mixXY(from.hip, end.hip, t)
  const torso = mix(from.torso, end.torso, t)
  const shoulder = go(hip, torso, LONG.torso)
  const [elbow, hand, fore] = bones(shoulder, mixLimb(from.arm, end.arm, t), LONG.upper, LONG.fore)
  const [knee, ankle, shin] = bones(hip, mixLimb(from.leg, end.leg, t), LONG.thigh, LONG.shin)
  const foot = from.foot !== undefined ? mix(from.foot, end.foot!, t) : Array.isArray(from.leg) ? shin - 90 : 90
  const shapes: Shape[] = []
  const draw = (is: string, d: string) => shapes.push({ is: is.split(' ')[0] === PAINTED[muscle] ? `${is} painted` : is, d })

  if (still) draw('still', still)
  if (bench) draw('still pad', bench)
  if (parts.includes('pad')) draw('still pad', line(go(go(hip, torso - 90, 13), torso, -2), go(go(hip, torso - 90, 13), torso, 76)))
  if (parts.includes('seat')) draw('still pad', line([hip[0] - 12, hip[1] + 12], [hip[0] + 32, hip[1] + 12]))
  if (parts.includes('seat')) draw('still', line([hip[0] + 8, hip[1] + 12], [hip[0] + 8, FLOOR]))
  if (from.arm2) {
    const [elbow2, hand2] = bones(shoulder, mixLimb(from.arm2, end.arm2!, t), LONG.upper, LONG.fore)
    draw('far', line(shoulder, elbow2, hand2))
    if (gear === 'dumbbell') draw('gear', ring(hand2, 9))
  }
  if (from.leg2) {
    const [knee2, ankle2] = bones(hip, mixLimb(from.leg2, end.leg2!, t), LONG.thigh, LONG.shin)
    draw('far', line(hip, knee2, ankle2, go(ankle2, from.foot2!, LONG.foot)))
  }
  if (pulley) draw('cable', line(pulley, hand))

  draw('shin', line(knee, ankle))
  draw('shin', line(ankle, go(ankle, foot, LONG.foot)))
  draw('thigh', line(hip, knee))
  draw('torso', line(hip, shoulder))
  draw('head', ring(go(shoulder, torso, LONG.head), 10))

  // What is stuck to the body goes with it.
  if (parts.includes('roller-front')) draw('gear', ring(go(go(ankle, shin, -6), shin - 90, 11), 7))
  if (parts.includes('roller-back')) draw('gear', ring(go(go(ankle, shin, -6), shin + 90, 11), 7))
  if (parts.some((part) => part.startsWith('roller')))
    draw('lever', line(knee, go(go(ankle, shin, -6), shin + (parts.includes('roller-front') ? -90 : 90), 11)))
  if (parts.includes('thigh-pad')) draw('gear', ring(go(mixXY(hip, knee, 0.72), 0, 13), 7))
  if (parts.includes('knee-pad')) {
    draw('lever', line(go(knee, 0, 12), [knee[0] + 62, 118]))
    draw('still pad', line(go(go(knee, 270, 16), 0, 11), go(go(knee, 90, 8), 0, 11)))
    draw('gear disc', ring(go([knee[0] + 34, (knee[1] - 12 + 118) / 2], 0, 0), 14))
  }
  if (parts.includes('sled')) {
    const middle = go(ankle, 45, 8)
    draw('still pad', line(go(middle, 315, 26), go(middle, 135, 20)))
    draw('gear disc', ring(go(middle, 45, 20), 16))
  }
  if (parts.includes('yoke')) {
    draw('still pad', line(go(go(shoulder, 270, 14), 0, 9), go(go(shoulder, 90, 14), 0, 9)))
    draw('lever', line(go(go(shoulder, 90, 14), 0, 9), [178, shoulder[1] - 9]))
  }

  const across = (at: XY, angle: number) => {
    const [a, b] = [go(at, angle, 11), go(at, angle + 180, 11)]
    draw('lever', line(a, b))
    draw('gear heads', line(go(a, angle + 90, 6), go(a, angle - 90, 6)) + line(go(b, angle + 90, 6), go(b, angle - 90, 6)))
  }
  const arm = () => {
    draw('upper', line(shoulder, elbow))
    draw('fore', line(elbow, hand))
  }
  if (gear === 'bar-on-back') {
    arm()
    draw('gear disc', ring(go(shoulder, torso - 90, 8), 20))
  } else {
    if (gear === 'bar') draw('gear disc', ring(hand, 20))
    if (gear === 'small-bar') draw('gear disc', ring(hand, 13))
    if (gear === 'dumbbell') draw('gear', ring(hand, 9))
    if (gear === 'dumbbell-side') across(hand, fore + 90)
    if (gear === 'dumbbell-up') across(go(hand, 180, 8), 0) // it hangs from the hands
    if (gear === 'dumbbell-knee') across(go(knee, 0, 14), 90)
    if (gear === 'dumbbell-foot') across(go(ankle, foot, 9), shin + 90)
    if (gear === 'rope') draw('gear heads', line(go(hand, fore - 90, 7), go(hand, fore + 90, 7)))
    arm()
    if (gear === 'grip') draw('gear', ring(hand, 5))
  }
  return shapes
}

function both({ view, from, to, gear, pulley, seated, still }: Both, muscle: Muscle, t: number): Shape[] {
  const shapes: Shape[] = []
  const draw = (is: string, d: string) => shapes.push({ is: is.split(' ')[0] === PAINTED[muscle] ? `${is} painted` : is, d })
  const mirror = (points: XY[]) => line(...points) + line(...points.map(([x, y]): XY => [240 - x, y]))
  const [upper, lower] = mixXY(from, to, t)
  const top = view === 'top' ? 112 : view === 'lying' ? 112 : seated ? 78 : 42
  const shoulder: XY = [140, top]
  const elbow = go(shoulder, upper, LONG.upper)
  const hand = go(elbow, lower, LONG.fore)

  if (still) draw('still', still)
  if (view === 'front') {
    const hip = top + LONG.torso
    if (seated) {
      draw('still pad', 'M96 136H144')
      draw('still', `M108 60H132M108 60V136M132 60V136M120 142V${FLOOR}M100 ${FLOOR}H140`)
    }
    draw(
      'thigh',
      mirror(
        seated
          ? [
              [129, hip],
              [146, hip + 8],
            ]
          : [
              [129, hip],
              [132, hip + 38],
            ],
      ),
    )
    draw(
      'shin',
      mirror(
        seated
          ? [
              [146, hip + 8],
              [144, 168],
              [150, 172],
            ]
          : [
              [132, hip + 38],
              [133, 168],
              [141, 172],
            ],
      ),
    )
    draw('torso', `M102 ${top}H138L130 ${hip}H110Z`)
    draw('head', ring([120, top - 21], 10))
  } else if (view === 'top') {
    if (seated) draw('still pad', 'M98 134H142')
    if (pulley)
      draw(
        'still',
        mirror([
          [120 + pulley[0], top + pulley[1] - 12],
          [120 + pulley[0], top + pulley[1] + 12],
        ]),
      )
    draw('torso wide', `M106 ${top + 2}H134`)
  } else {
    draw('still pad', 'M88 136H152')
    draw('still', `M104 142V${FLOOR}M136 142V${FLOOR}M94 ${FLOOR}H146`)
    draw('torso', `M102 ${top}H138L132 ${top + 14}H108Z`)
    draw('head', ring([120, top - 2], 10))
  }
  if (pulley) draw('cable', mirror([[120 + pulley[0], top + pulley[1]], hand]))
  draw('upper', mirror([shoulder, elbow]))
  draw('fore', mirror([elbow, hand]))
  if (view === 'top') draw('head', ring([120, top - 2], 11))
  const pair = (r: number) => ring(hand, r) + ring([240 - hand[0], hand[1]], r)
  if (gear === 'grip') draw('gear', pair(5))
  if (gear === 'dumbbell') draw('gear', pair(9))
  if (gear === 'dumbbell-side') {
    const [a, b]: XY[] = [go(hand, 90, 11), go(hand, 270, 11)]
    draw('lever', mirror([a!, b!]))
    draw('gear heads', mirror([go(a!, 0, 6), go(a!, 180, 6)]) + mirror([go(b!, 0, 6), go(b!, 180, 6)]))
  }
  return shapes
}
