/**
 * Affiche d'un concert : un dégradé et un motif propres à chaque concert.
 * Si frontend/public/images/concert-<id>.jpg existe, la photo passe par-dessus.
 */
const PALETTES = [
  ['#6d28d9', '#db2777', '#fcd34d'],
  ['#4338ca', '#0891b2', '#a5f3fc'],
  ['#be123c', '#7c2d12', '#fdba74'],
  ['#065f46', '#1e3a8a', '#6ee7b7'],
  ['#7e22ce', '#1d4ed8', '#f5d0fe'],
]

function Motif({ type }) {
  if (type === 0) {
    return (
      <g className="motif">
        {[40, 75, 110, 145, 180, 215].map((r, i) => (
          <circle key={r} cx="320" cy="70" r={r} style={{ opacity: 0.55 - i * 0.08 }} />
        ))}
      </g>
    )
  }
  if (type === 1) {
    return (
      <g className="motif motif-plein">
        {[60, 150, 240, 330].map((x, i) => (
          <polygon key={x} points={`${x},0 ${x + 14},0 ${x + 90 - i * 40},260 ${x - 60 - i * 10},260`} />
        ))}
      </g>
    )
  }
  return (
    <g className="motif">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={i} d={`M-20 ${70 + i * 28} C 90 ${20 + i * 28}, 170 ${130 + i * 28}, 260 ${70 + i * 28} S 400 ${40 + i * 28}, 440 ${90 + i * 28}`} style={{ opacity: 0.6 - i * 0.08 }} />
      ))}
    </g>
  )
}

export default function Affiche({ id, nom, titre = 'span', className = '' }) {
  const [a, b, c] = PALETTES[(id - 1 + PALETTES.length) % PALETTES.length]
  const Titre = titre
  return (
    <div className={`affiche ${className}`} style={{ '--a': a, '--b': b, '--c': c }}>
      <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <Motif type={id % 3} />
      </svg>
      <div className="affiche-photo" style={{ backgroundImage: `url(/images/concert-${id}.jpg)` }} aria-hidden="true" />
      {titre && <Titre className="affiche-titre">{nom}</Titre>}
    </div>
  )
}
