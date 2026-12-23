import { cx } from '../../components/cx'
import { REGION_LABEL, type BodyRegion } from '../../lib/bodyRegions'

/*
 * Our own drawing. Each figure is 100 × 210, and only its right half is drawn (x from 50): the left half is mirrored.
 */

const OUTLINE =
  'M50 26 L55 28 C57 33 64 34 69 36 C75 38 77.5 43 77.5 49 C79 56 80.5 64 81.5 73 C84.5 83 86.5 92 87.5 102 C90.5 106 90.5 114 87.5 118 C84.5 119 82 114 82 108 L82 103 C79 94 76 86 74 76 C72 68 70.5 61 69.5 56 C69 65 66 75 64.5 84 C64.5 92 67.5 98 69.5 106 C71.5 120 70.5 138 66.5 152 C69.5 164 68 179 64.5 196 L66.5 203 C66.5 207 57 207 56.5 204.5 L57.5 196 C55 182 55 168 56 154 C54 138 52 126 50 116 Z'

const ARM = 'M70.5 58 C72.5 58.5 75 58.5 77 57 C78.5 62 79.3 68 79 73.5 C77.5 75.5 75.8 75.5 75 74 C73.5 69 71.5 63 70.5 58 Z'
const FOREARM = 'M75.5 78 C77.5 78.5 79.5 78 81 76 C83.5 84 85.3 93 86.3 101 L83 102 C80 94 77.5 86 75.5 78 Z'

const FRONT: [BodyRegion, string][] = [
  ['traps', 'M54 30.5 C57 33.5 61.5 34.8 66 36 L56 37 Z'],
  ['chest', 'M51 40 C56 38 63 38 66.5 42 C69 47 68.5 53 64.5 56 C59.5 59 54 58.5 51 55.5 Z'],
  ['shoulders', 'M68.5 37.8 C74 39.5 76.7 44 76.8 50 C76.4 54 75 56 73 57 C71.5 51 70.5 46 67.3 41 Z'],
  ['biceps', ARM],
  ['forearms', FOREARM],
  ['abs', 'M51 61 L58 60.5 L58 68 L51 68 Z M51 69.5 L58 69.5 L58 77 L51 77 Z M51 78.5 L58 78.5 L58 86 L51 86 Z M51 87.5 L58 87.5 C58 96 55 103 51 108 Z'],
  ['obliques', 'M59.8 60.5 C63 59.5 66 58 68 56.5 C67.3 66 65 75 63 84 C63 90 64 94 65.5 98 L59.8 95 Z'],
  ['hip-flexors', 'M59.3 97 L66.3 100.5 L68 107.5 L60.5 113 C58 111.5 55.5 110.5 54 109 C56.5 105.5 58.5 101.5 59.3 97 Z'],
  ['quads', 'M61 115 L68.7 109.5 C70 122 69 137 65.3 150 C63 152 60 152 57.7 150 C56 138 56.5 126 61 115 Z'],
  ['adductors', 'M51 112 C54.5 112.5 57.5 113.8 59.5 115.5 C56 125 55 133 55.2 141 C53 132 51.5 122 51 112 Z'],
]

const BACK: [BodyRegion, string][] = [
  ['traps', 'M50.7 27 L54 29 C57 33.5 62.5 35 67 36.3 C61 42 55.5 52 50.7 65 Z'],
  ['rear-delts', 'M69 37.5 C74.5 39.5 76.8 44 76.8 50 C76.2 54 74.5 56 72.5 57 C70.5 50.5 68 46 64.8 42 Z'],
  ['mid-back', 'M63.3 43.5 C66.5 47 68.7 51 69 55.5 C64 57.5 58.5 58 54.8 59.5 C57 53.5 60 48 63.3 43.5 Z'],
  ['lats', 'M68.8 57.5 C68 68 65.5 77 63.3 83.5 C59 82 55 78 51.7 72 C52 68 53 64 54.4 61.3 C59 59.8 64 59.5 68.8 57.5 Z'],
  ['lower-back', 'M50.7 74 C54 80 58 84 62.5 85.5 C62.8 90 63 93 63 95.5 C58 96 54 97.5 50.7 100 Z'],
  ['triceps', ARM],
  ['forearms', FOREARM],
  ['glutes', 'M50.7 102 C55 98 62 97 67 99 C70 106 70.3 113 68 117.5 C62 120.5 55 120 50.7 116 Z'],
  ['hamstrings', 'M52.5 120 C57.5 122.5 64 122 69.3 119 C69.3 130 68.5 141 65.3 151 C62.5 149 60 149 57.3 151 C55 141 53.2 130 52.5 120 Z'],
  ['calves', 'M57.7 156 C60 153.5 63 153.5 65.7 155 C68.7 164 67.5 174 64.7 183 C62.5 185 60 185 58.5 183 C56 174 55.5 164 57.7 156 Z'],
]

/** Front and back views with the worked muscles lit up. The same is said in words next to it. */
export function BodyMap({ main, also }: { main: BodyRegion[]; also: BodyRegion[] }) {
  const names = (list: BodyRegion[]) => list.map((r) => REGION_LABEL[r]).join(', ')
  const label = `Body map. Mainly: ${names(main) || 'whole body'}.${also.length ? ` Also: ${names(also)}.` : ''}`
  return (
    <svg viewBox="0 0 216 220" role="img" aria-label={label} className="h-auto w-full max-w-[300px]">
      <Figure regions={FRONT} main={main} also={also} />
      <g transform="translate(116 0)">
        <Figure regions={BACK} main={main} also={also} />
      </g>
      <g className="fill-faint text-[8px] font-bold" textAnchor="middle" aria-hidden="true">
        <text x="50" y="217">Front</text>
        <text x="166" y="217">Back</text>
      </g>
    </svg>
  )
}

function Figure({ regions, main, also }: { regions: [BodyRegion, string][]; main: BodyRegion[]; also: BodyRegion[] }) {
  const half = (
    <>
      <path d={OUTLINE} className="fill-surface-2" />
      {regions.map(([r, d]) => (
        <path key={r} d={d} className={cx(main.includes(r) ? 'fill-accent' : also.includes(r) ? 'fill-accent/40' : 'fill-border')} />
      ))}
    </>
  )
  return (
    <g>
      <ellipse cx="50" cy="14" rx="8.5" ry="11" className="fill-surface-2" />
      <rect x="45" y="21" width="10" height="10" className="fill-surface-2" />
      {half}
      <g transform="translate(100 0) scale(-1 1)">{half}</g>
    </g>
  )
}
