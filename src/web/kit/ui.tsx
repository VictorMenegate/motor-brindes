import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { useRota } from './rota.ts'

export type Tom = 'neutro' | 'bom' | 'aviso' | 'ruim' | 'destaque'

/** Etiquetas penduradas num cordão no alto; no celular, barra ao pé da tela. */
export function Casca(p: { nome: string; simbolo: ReactNode; itens: { para: string; rotulo: string; desenho: ReactNode }[]; children: ReactNode }) {
  const { caminho } = useRota()
  return (
    <>
      <header className="varal">
        <a className="marca" href="#/">{p.simbolo}{p.nome}</a>
        <nav aria-label="Principal">
          {p.itens.map((i, n) => {
            const ativo = i.para === '/' ? caminho === '/' : caminho === i.para || caminho.startsWith(`${i.para}/`)
            return <a key={i.para} href={`#${i.para}`} aria-current={ativo ? 'page' : undefined} style={{ '--n': n % 3 } as CSSProperties}><svg viewBox="0 0 24 24" aria-hidden="true">{i.desenho}</svg><span>{i.rotulo}</span></a>
          })}
        </nav>
      </header>
      <main>{p.children}</main>
    </>
  )
}
export const Topo = (p: { titulo: string; children?: ReactNode }) => (
  <header className="topo"><h1>{p.titulo}</h1><div className="acoes">{p.children}</div></header>
)
export function Botao({ tipo = 'comum', pequeno, className = '', ...r }: ButtonHTMLAttributes<HTMLButtonElement> & { tipo?: 'comum' | 'primario' | 'perigo' | 'fantasma'; pequeno?: boolean }) {
  return <button type="button" {...r} className={`btn btn-${tipo} ${pequeno ? 'btn-p' : ''} ${className}`} />
}
export const Selo = (p: { tom?: Tom; children: ReactNode }) => <span className={`selo selo-${p.tom ?? 'neutro'}`}>{p.children}</span>
export const Vazio = (p: { children: ReactNode }) => (
  <div className="vazio"><svg viewBox="0 0 120 80" aria-hidden="true"><path d="M20 34h80l-5 42H25zM20 34l16-16h72l-8 16M36 18v16M60 34v42" /></svg><p>{p.children}</p></div>
)
export function Estado(p: { carregando: boolean; erro?: string; children: ReactNode }) {
  if (p.erro) return <div className="erro" role="alert">{p.erro}</div>
  if (p.carregando) return <div className="carregando" role="status" aria-label="Carregando"><i /><i /><i /></div>
  return <>{p.children}</>
}
export function Campo(p: { rotulo: string; dica?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return <div className="campo"><label htmlFor={id}>{p.rotulo}</label>{p.children(id)}{p.dica && <small>{p.dica}</small>}</div>
}
export const Abas = <T extends string>(p: { itens: { id: T; rotulo: string; conta?: number }[]; atual: T; aoTrocar: (id: T) => void }) => (
  <div className="abas" role="tablist">{p.itens.map((i) => (
    <button type="button" role="tab" aria-selected={i.id === p.atual} key={i.id} onClick={() => p.aoTrocar(i.id)}><span data-rotulo={i.rotulo}>{i.rotulo}</span>{i.conta !== undefined && <b>{i.conta}</b>}</button>
  ))}</div>
)
export function Dialogo(p: { titulo: string; aoFechar: () => void; children: ReactNode; pe?: ReactNode; largo?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className={p.largo ? 'largo' : ''} aria-label={p.titulo} onCancel={(e) => { e.preventDefault(); p.aoFechar() }} onMouseDown={(e) => { if (e.target === ref.current) p.aoFechar() }}>
      <div className="dialogo"><header><h2>{p.titulo}</h2><button type="button" className="fechar" aria-label="Fechar" onClick={p.aoFechar}>×</button></header><div className="dialogo-corpo">{p.children}</div>{p.pe && <footer>{p.pe}</footer>}</div>
    </dialog>
  )
}

type Aviso = { id: number; texto: string; tom: Tom }
let publicar: ((a: Aviso) => void) | undefined
let seq = 0
export const avisar = (texto: string, tom: Tom = 'bom') => publicar?.({ id: ++seq, texto, tom })
/** Roda a ação e mostra o erro da API na tela. Devolve se deu certo. */
export async function tentar(fn: () => Promise<unknown>, ok?: string) {
  try { await fn(); if (ok) avisar(ok); return true } catch (e) { avisar((e as Error).message, 'ruim'); return false }
}
export function Avisos() {
  const [lista, setLista] = useState<Aviso[]>([])
  useEffect(() => {
    publicar = (a) => { setLista((l) => [...l.slice(-3), a]); setTimeout(() => setLista((l) => l.filter((x) => x.id !== a.id)), 4500) }
    return () => { publicar = undefined }
  }, [])
  // Como popover o aviso fica por cima de um diálogo aberto; reabrir o traz de volta ao topo.
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (lista.length) { ref.current?.hidePopover?.(); ref.current?.showPopover?.() } }, [lista])
  return <div ref={ref} popover="manual" className="avisos" aria-live="polite">{lista.map((a) => <div key={a.id} className={`aviso aviso-${a.tom}`}>{a.texto}</div>)}</div>
}
