import { useId, type ReactNode } from 'react'

/* Objetos em 120 x 120, com luz da esquerda. As cores são fixas: o mesmo brinde é igual no claro e no escuro. */
const objetos: Record<string, ReactNode> = {
  caneca: <>
    <path d="M87 48c27-5 27 40-3 38" fill="none" stroke="#e6c6cb" strokeWidth="10" strokeLinecap="round" />
    <path d="M87 46c25-5 25 37-2 36" fill="none" stroke="#fff6f4" strokeWidth="7" strokeLinecap="round" />
    <path d="M20 32l5 68c.6 7 5 11 12 11h36c7 0 11.400-4 12-11l5-68z" fill="#fff6f4" />
    <path d="M70 34h20l-5 66c-.6 7-5 11-12 11H60c8-20 11-48 10-77z" fill="#ecd0d3" />
    <path d="M27 40l4 56" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    <path d="M51 90C36 80 34 66 43 63c4-1 7 1 8 5 2-4 5-6 9-5 9 3 6 17-9 27z" fill="#b5123b" />
    <ellipse cx="55" cy="32" rx="35" ry="9" fill="#b5123b" /><ellipse cx="55" cy="32.500" rx="29" ry="6" fill="#4a0d1c" /><path d="M29 35c8 4 44 4 52 0-10-4-42-4-52 0z" fill="#7a3a22" />
  </>,
  pacote: <>
    <path d="M27 24h66l7 80c-20 9-60 9-80 0z" fill="#f28fa4" />
    <path d="M78 24h15l7 80c-8 3.500-17 5.500-27 6.300C82 84 83 52 78 24z" fill="#d86a83" />
    <path d="M34 30l-5 68" stroke="#ffc2cd" strokeWidth="5" strokeLinecap="round" fill="none" />
    <path d="M25 9h70v17H25z" fill="#5c0a22" /><path d="M25 21h70v5H25z" fill="#3d0717" /><path d="M29 14h50" stroke="#a8405c" strokeWidth="2.500" strokeLinecap="round" />
    <path d="M37 48h46l2 38H35z" fill="#fff6f4" />
    <g transform="rotate(24 60 67)"><ellipse cx="60" cy="67" rx="10" ry="14" fill="#0f3d30" /><path d="M61 53c-7 9 5 17-2 28" stroke="#fff6f4" strokeWidth="2.500" fill="none" /></g>
  </>,
  lata: <>
    <path d="M24 28v72c0 6 16 11 36 11s36-5 36-11V28z" fill="#f7e6e4" />
    <path d="M78 34v74c11-2 18-5 18-8V28z" fill="#d9bcbe" />
    <path d="M24 48v38c0 6 16 11 36 11s36-5 36-11V48c0 6-16 11-36 11s-36-5-36-11z" fill="#17604a" />
    <path d="M78 57v38c11-2 18-5 18-9V48c0 4-7 7-18 9z" fill="#0f4635" />
    <path d="M33 36v68" stroke="#fff" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" />
    <circle cx="57" cy="77" r="13" fill="#f9c9d1" /><g transform="rotate(24 57 77)"><ellipse cx="57" cy="77" rx="5.500" ry="8" fill="#b5123b" /><path d="M57.500 69c-4 5 3 10-1 16" stroke="#f9c9d1" strokeWidth="1.600" fill="none" /></g>
    <path d="M21 20v9c0 6 17 11 39 11s39-5 39-11v-9z" fill="#c9a3a7" /><ellipse cx="60" cy="20" rx="39" ry="11" fill="#fff6f4" /><ellipse cx="60" cy="20" rx="31" ry="7.500" fill="#ecd0d3" />
  </>,
  colher: <>
    <path d="M54 56h12l3 46c0 5-4 8-9 8s-9-3-9-8z" fill="#f1dedd" /><path d="M61 56h5l3 46c0 5-4 8-8 8z" fill="#c9a3a7" /><circle cx="60" cy="101" r="3.500" fill="#6b1a30" />
    <path d="M26 28c0 24 13 38 34 38s34-14 34-38z" fill="#f7e6e4" /><path d="M76 28c0 20-6 32-17 38 22 0 35-14 35-38z" fill="#c9a3a7" />
    <path d="M34 36c2 10 7 17 13 20" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" />
    <ellipse cx="60" cy="27" rx="36" ry="13" fill="#fff6f4" /><ellipse cx="60" cy="28" rx="30" ry="9.500" fill="#6b1a30" /><path d="M31 30c9 9 49 9 58 0-8-9-50-9-58 0z" fill="#8f4a2c" /><path d="M42 29h.1M52 32h.1M63 28h.1M74 31h.1M80 28h.1" stroke="#c98a5f" strokeWidth="4" strokeLinecap="round" />
  </>,
  sacola: <>
    <path d="M44 46C44 2 84 2 80 46" stroke="#d3aeb0" strokeWidth="6" fill="none" />
    <path d="M22 40h76l6 72H16z" fill="#fff3ec" /><path d="M82 40h16l6 72H80c5-22 6-48 2-72z" fill="#e8cfc9" /><path d="M30 46l-5 58" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    <path d="M38 52C36 0 78 0 76 52" stroke="#f3dcd6" strokeWidth="7" fill="none" />
    <circle cx="57" cy="80" r="20" fill="#17604a" /><path d="M57 94c-13-9-10-24 1-28 10 6 11 20-1 28zM57 92V74" fill="#f9c9d1" stroke="#17604a" strokeWidth="2" />
  </>,
  adesivo: <>
    <path d="M22 14l72-6 8 82-20 20-52 4z" fill="#fff6f4" /><path d="M102 90l-20 20-2-18z" fill="#d9a9b2" />
    <circle cx="44" cy="37" r="15" fill="#17604a" /><path d="M37 37l5 5 9-10" stroke="#f9c9d1" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M78 50c-15-9-16-21-8-24 4-1 6 1 7 4 1-3 4-6 8-5 9 2 8 15-7 25z" fill="#b5123b" />
    <path d="M49 63l6 11 12 1-8 9 3 12-12-5-11 6 2-12-9-8 12-2z" fill="#f28fa4" /><rect x="72" y="60" width="20" height="20" rx="10" fill="#f28fa4" /><path d="M77 69c2 5 8 5 10 0" stroke="#8a0a2b" strokeWidth="2.500" fill="none" strokeLinecap="round" />
  </>,
  caixa: <>
    <path d="M18 50h84v58H18z" fill="#f28fa4" /><path d="M82 50h20v58H82z" fill="#d86a83" /><path d="M12 34h96v18H12z" fill="#ffc2cd" /><path d="M82 34h26v18H82z" fill="#f28fa4" />
    <path d="M52 34h16v74H52z" fill="#17604a" /><path d="M60 34C44 34 28 28 32 16s22 0 28 18c6-18 24-30 28-18s-12 18-28 18z" fill="#17604a" /><path d="M56 30c-8 0-17-4-15-9s10 1 15 9zM64 30c8 0 17-4 15-9s-10 1-15 9z" fill="#0b2e24" /><circle cx="60" cy="33" r="6" fill="#2a8064" />
  </>,
}
export const NOME_ICONE: Record<string, string> = { caneca: 'Caneca', sacola: 'Sacola', colher: 'Colher', pacote: 'Pacote', lata: 'Lata', adesivo: 'Adesivo', caixa: 'Caixa' }
export const Objeto = (p: { nome?: string; tam?: number; fantasma?: boolean; className?: string; x?: number; y?: number }) => (
  <svg className={`objeto ${p.fantasma ? 'fantasma' : ''} ${p.className ?? ''}`} x={p.x} y={p.y} width={p.tam ?? 40} height={p.tam ?? 40} viewBox="0 0 120 120" aria-hidden="true">{objetos[p.nome ?? 'caixa'] ?? objetos.caixa}</svg>
)

const laco = <>
  <path className="laco-2" d="M52 36L30 74l14-3 6 11 16-42zM68 36l22 38-14-3-6 11-16-42z" />
  <path className="laco-1" d="M60 34C38 48 4 52 4 28S38 4 60 28C82 4 116 4 116 28S82 48 60 34z" />
  <path className="laco-2" d="M52 31C38 40 17 41 17 28s21-10 35 3zM68 31c14 9 35 10 35-3s-21-10-35 3z" />
  <rect className="laco-1" x="49" y="21" width="22" height="22" rx="8" /><path className="laco-3" d="M54 25v13" />
</>
export const Laco = (p: { className?: string }) => <svg className={`laco ${p.className ?? ''}`} viewBox="0 0 120 84" aria-hidden="true">{laco}</svg>
export const Marca = () => (
  <svg className="simbolo" viewBox="0 0 40 40" aria-hidden="true"><path d="M5 17h30v20H5z" fill="#b5123b" /><path d="M27 17h8v20h-8z" fill="#8a0a2b" /><path d="M2 11h36v8H2z" fill="#d42a55" /><path d="M16.500 11h7v26h-7z" fill="#17604a" /><path d="M20 11C10 13 5 9 8 4s10 0 12 7c2-7 9-12 12-7s-2 9-12 7z" fill="#17604a" /></svg>
)

/** O pacote aberto. Quem já foi ganho sai da caixa; a frente fica por cima e esconde o pé de cada um. */
export function Pacote({ itens }: { itens: { chave: string | number; icone?: string; qtd: number }[] }) {
  const vistos = itens.slice(0, 4)
  const n = vistos.length
  const tam = [0, 236, 216, 176, 146][n]!
  const vao = [0, 0, 176, 138, 112][n]!
  return (
    <svg className="caixa-aberta" viewBox="0 0 600 440" aria-hidden="true">
      <ellipse cx="310" cy="418" rx="262" ry="17" fill="#000" opacity=".2" />
      <path d="M70 216l84-40h396l-84 40z" fill="#8e4254" /><path d="M154 176h396l-84 40H154z" fill="#a8566a" /><path d="M70 216l84-40v60z" fill="#74303f" />
      {vistos.map((b, i) => {
        const x = 290 - ((n - 1) * vao) / 2 + i * vao
        const giro = n === 1 ? -5 : [-7, 6, -4, 5][i]!
        return <g key={b.chave} className="sobe"><g transform={`rotate(${giro} ${x} 250)`}><Objeto nome={b.icone} tam={tam} x={x - tam / 2} y={256 - tam * 0.94} />{b.qtd > 1 && <g><circle cx={x + tam * 0.36} cy={262 - tam * 0.86} r="23" fill="#fff" /><text x={x + tam * 0.36} y={270 - tam * 0.86} textAnchor="middle" fontSize="24" fontWeight="800" fill="#0f3d30">{b.qtd}</text></g>}</g></g>
      })}
      <path d="M70 216h396l-14 202H84z" fill="#fbd3da" /><path d="M466 216l84-40-20 208-78 34z" fill="#eda3b1" /><path d="M70 216h396l-1.400 20H71.400z" fill="#eda3b1" opacity=".55" />
      <path d="M238 216h60l-3 202h-54z" fill="#17604a" /><path d="M238 216h14l1 202h-12z" fill="#2a8064" /><path d="M494 202.700l28-13.300-15 204.500-26 11.300z" fill="#0f4635" />
      <svg x="178" y="196" width="180" height="126" viewBox="0 0 120 84" className="laco laco-verde">{laco}</svg>
    </svg>
  )
}

const ESTAMPAS: { fundo: string; tinta: string; lado: number; arte: ReactNode }[] = [
  { fundo: '#b5123b', tinta: '#fbc4ce', lado: 34, arte: <><circle cx="8.500" cy="8.500" r="5" /><circle cx="25.500" cy="25.500" r="5" /></> },
  { fundo: '#17604a', tinta: '#f9c9d1', lado: 30, arte: <><rect width="6" height="30" /><rect x="14" width="2" height="30" /></> },
  { fundo: '#f7a8b7', tinta: '#a10d33', lado: 40, arte: <><rect width="20" height="40" opacity=".38" /><rect width="40" height="20" opacity=".38" /></> },
  { fundo: '#fff1ee', tinta: '#17604a', lado: 44, arte: <><g transform="rotate(30 12 13)"><ellipse cx="12" cy="13" rx="6" ry="9" /><path d="M12.500 4c-4 6 3 11-1 18" stroke="#fff1ee" strokeWidth="1.800" fill="none" /></g><g transform="rotate(-28 33 34)"><ellipse cx="33" cy="34" rx="6" ry="9" /><path d="M33.500 25c-4 6 3 11-1 18" stroke="#fff1ee" strokeWidth="1.800" fill="none" /></g></> },
  { fundo: '#5c0a22', tinta: '#f28fa4', lado: 40, arte: <><path d="M10 1l2.400 6.600L19 10l-6.600 2.400L10 19l-2.400-6.600L1 10l6.600-2.400zM30 21l2.400 6.600L39 30l-6.600 2.400L30 39l-2.400-6.600L21 30l6.600-2.400z" /></> },
  { fundo: '#bfe0cd', tinta: '#b5123b', lado: 40, arte: <path d="M0 10c10-12 10 12 20 0s10 12 20 0M0 30c10-12 10 12 20 0s10 12 20 0" fill="none" strokeWidth="5" className="traco" /> },
]
/** Cada campanha tem o seu papel, e é por ele que se reconhece a campanha em qualquer tela. */
export function Estampa({ id, escala = 1, className = '' }: { id: number; escala?: number; className?: string }) {
  const chave = useId()
  const e = ESTAMPAS[Math.max(0, id - 1) % ESTAMPAS.length]!
  return (
    <svg className={`estampa ${className}`} aria-hidden="true"><defs><pattern id={chave} width={e.lado} height={e.lado} patternUnits="userSpaceOnUse" patternTransform={`scale(${escala})`} fill={e.tinta} stroke="none" style={{ color: e.tinta }}>{e.arte}</pattern></defs>
      <rect width="100%" height="100%" fill={e.fundo} /><rect width="100%" height="100%" fill={`url(#${chave})`} /></svg>
  )
}
