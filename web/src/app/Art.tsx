import type { ReactNode } from 'react'
import { BarEnd } from '../parts/BarEnd'
import { Body } from './Body'

const LINES: Record<string, ReactNode> = {
  heart: <path d="M60 104C18 78 10 54 20 36C30 20 52 22 60 42C68 22 90 20 100 36C110 54 102 78 60 104ZM18 62H42L50 46L62 80L72 62H102" />,
  dumbbell: <path d="M34 60H86M26 34V86M14 44V76M94 34V86M106 44V76" />,
  chair: <path d="M36 14V62H84V104M36 62V104M36 34H72" />,
  shoe: <path d="M14 46C28 52 36 46 42 34L74 62C90 66 106 68 106 86H14ZM14 86V98H106V86M58 48L50 58M70 58L62 68" />,
  crate: <path d="M18 42H102V102H18ZM18 42L34 18H86L102 42M46 62H74" />,
  up: <path d="M12 92C40 88 66 74 102 44M102 44H80M102 44V66" />,
  'up-fast': <path d="M12 100C44 92 70 64 92 18M92 18L70 28M92 18L102 42" />,
  flat: <path d="M12 60H104M104 60L88 44M104 60L88 76" />,
  down: <path d="M12 38C40 42 66 56 102 86M102 86H80M102 86V64" />,
}

/** The little drawing beside an answer. The words already say it all. */
export function Art({ name }: { name: string }) {
  if (name === 'body') {
    return (
      <span className="art torso">
        <Body paint={{ chest: 1, shoulders: 1, biceps: 1, quads: 1 }} />
      </span>
    )
  }
  if (name.startsWith('bar')) return <BarEnd plates={Number(name.slice(3))} className="art" />
  return (
    <svg className="art line-art" viewBox="0 0 120 120" aria-hidden="true">
      {name === 'many' || name === 'two'
        ? [0, 1, 2, 3, 4, 5].map((i) => (
            <circle key={i} className={`dot-${name === 'many' ? i : i % 2}`} cx={22 + (i % 3) * 38} cy={i < 3 ? 40 : 80} r="15" />
          ))
        : LINES[name]}
    </svg>
  )
}
