import { useState } from 'react'
import type { Achado } from '../../core/auditoria.ts'
import { useTudo } from '../dados.ts'
import { api, useDados } from '../kit/api.ts'
import { dataHora, dinheiro, numero } from '../kit/formato.ts'
import { Abas, Botao, Campo, Dialogo, Estado, Numeros, Selo, Topo, Vazio, tentar, type Tom } from '../kit/ui.tsx'
import { Brindes } from '../pecas.tsx'

type Linha = { brindeId: number; qtd: number }
interface Item { id: number; cliente: string; canal: string; estado: string; criadoEm: string; brindes: Linha[]; esperado: Linha[]; achados: Achado[]; aceite: string | null }
type Filtro = 'pendentes' | Achado['tipo'] | 'aceitos'
const TIPO: Record<Achado['tipo'], [string, Tom]> = { faltando: ['Faltando', 'aviso'], a_mais: ['A mais', 'destaque'], errado: ['Errado', 'ruim'] }

export function Auditoria() {
  const tudo = useTudo()
  const [dias, setDias] = useState(30)
  const [regras, setRegras] = useState<'epoca' | 'atuais'>('epoca')
  const [filtro, setFiltro] = useState<Filtro>('pendentes')
  const [aceitando, setAceitando] = useState<number | null>(null)
  const a = useDados<{ conferidos: number; pedidos: Item[] }>(`/api/auditoria?dias=${dias}&regras=${regras}`)
  const brindes = tudo.dados?.brindes ?? []
  const pendentes = a.dados?.pedidos.filter((p) => p.aceite === null) ?? []
  const listas: Record<Filtro, Item[]> = {
    pendentes, aceitos: a.dados?.pedidos.filter((p) => p.aceite !== null) ?? [],
    faltando: pendentes.filter((p) => p.achados.some((x) => x.tipo === 'faltando')), a_mais: pendentes.filter((p) => p.achados.some((x) => x.tipo === 'a_mais')), errado: pendentes.filter((p) => p.achados.some((x) => x.tipo === 'errado')),
  }
  const achados = pendentes.flatMap((p) => p.achados)
  const custo = (l: Linha) => l.qtd * (brindes.find((b) => b.id === l.brindeId)?.custo ?? 0)
  const agir = (url: string, metodo: string, ok: string, corpo?: unknown) => tentar(async () => { await api(`/api/auditoria/${url}`, metodo, corpo); await a.recarregar() }, ok)
  return (
    <>
      <Topo titulo="Auditoria">
        <select aria-label="Regras" value={regras} onChange={(e) => { setRegras(e.target.value as 'epoca'); setFiltro('pendentes') }}><option value="epoca">Regras da época</option><option value="atuais">Regras de hoje</option></select>
        <select aria-label="Período" value={dias} onChange={(e) => setDias(Number(e.target.value))}>{[7, 30, 90].map((d) => <option key={d} value={d}>{d} dias</option>)}</select>
      </Topo>
      <Estado carregando={a.carregando || !tudo.dados} erro={a.erro ?? tudo.erro}>
        <Numeros itens={[
          { rotulo: 'Conferidos', valor: numero(a.dados?.conferidos ?? 0) }, { rotulo: 'Com diferença', valor: numero(pendentes.length) },
          { rotulo: 'Deixou de ir', valor: `${achados.reduce((s, x) => s + ('esperado' in x ? x.esperado.qtd : 0), 0)} un.` }, { rotulo: 'Custo do que foi a mais', valor: dinheiro(achados.reduce((s, x) => s + ('veio' in x ? custo(x.veio) : 0), 0)) },
        ]} />
        <Abas atual={filtro} aoTrocar={setFiltro} itens={[
          { id: 'pendentes', rotulo: 'Pendentes', conta: pendentes.length }, { id: 'faltando', rotulo: 'Faltando', conta: listas.faltando.length }, { id: 'a_mais', rotulo: 'A mais', conta: listas.a_mais.length },
          { id: 'errado', rotulo: 'Errado', conta: listas.errado.length }, ...(regras === 'epoca' ? [{ id: 'aceitos' as const, rotulo: 'Aceitos', conta: listas.aceitos.length }] : []),
        ]} />
        {!listas[filtro].length && <Vazio>Tudo certo por aqui</Vazio>}
        <ul className="conferencia">{listas[filtro].map((p) => (
          <li key={p.id} className="cartao">
            <div className="conf-pedido"><a href={`#/pedidos/${p.id}`}><b>Pedido {p.id}</b></a><small className="mudo">{p.cliente}, {p.canal}, {dataHora(p.criadoEm)}</small><span className="linha-flex">{[...new Set(p.achados.map((x) => x.tipo))].map((x) => <Selo key={x} tom={TIPO[x][1]}>{TIPO[x][0]}</Selo>)}</span></div>
            <div className="conf-par"><div><small>Devia ir</small><Brindes linhas={p.esperado} brindes={brindes} vazio="Nada" /></div><div><small>Foi</small><Brindes linhas={p.brindes} brindes={brindes} vazio="Nada" /></div></div>
            <div className="conf-porque">{p.aceite !== null ? <p>Aceito: {p.aceite}</p> : p.achados.map((x, i) => <p key={i}>{x.porque}</p>)}</div>
            <div className="acoes">
              {regras === 'epoca' && (p.aceite !== null ? <Botao pequeno onClick={() => void agir(`${p.id}/aceite`, 'DELETE', 'De volta às pendentes')}>Reabrir</Botao> : <>
                <Botao pequeno tipo="fantasma" onClick={() => setAceitando(p.id)}>Aceitar</Botao>
                {p.estado === 'confirmado' ? <Botao pequeno tipo="primario" onClick={() => void agir(`${p.id}/corrigir`, 'POST', `Pedido ${p.id} corrigido`)}>Corrigir</Botao> : <small className="mudo">Já enviado</small>}
              </>)}
            </div>
          </li>
        ))}</ul>
      </Estado>
      {aceitando !== null && <Aceite id={aceitando} aoFechar={() => setAceitando(null)} aoGravar={async (nota) => { if (await agir(`${aceitando}/aceitar`, 'POST', 'Diferença aceita', { nota })) setAceitando(null) }} />}
    </>
  )
}

function Aceite(p: { id: number; aoFechar: () => void; aoGravar: (nota: string) => Promise<void> }) {
  const [nota, setNota] = useState('')
  return (
    <Dialogo titulo={`Aceitar o pedido ${p.id}`} aoFechar={p.aoFechar} pe={<Botao tipo="primario" disabled={!nota.trim()} onClick={() => void p.aoGravar(nota)}>Aceitar</Botao>}>
      <Campo rotulo="Motivo">{(id) => <input id={id} value={nota} maxLength={200} onChange={(e) => setNota(e.target.value)} autoFocus />}</Campo>
    </Dialogo>
  )
}
