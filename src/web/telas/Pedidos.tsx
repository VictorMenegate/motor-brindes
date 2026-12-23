import { useDeferredValue, useState } from 'react'
import { totalLinha } from '../../core/avaliar.ts'
import type { PedidoRefeito } from '../../server/pedidos.ts'
import { NOME_ESTADO, TOM_ESTADO, useTudo, type EstadoPedido, type Tudo } from '../dados.ts'
import { api, useDados } from '../kit/api.ts'
import { dataHora, dinheiro } from '../kit/formato.ts'
import { Abas, Botao, Dialogo, Estado, Selo, Topo, Vazio, tentar } from '../kit/ui.tsx'
import { Pacote } from '../desenhos.tsx'
import { Brindes, EtiquetaBrinde, Explicacao } from '../pecas.tsx'

interface Resumo { id: number; cliente: string; canal: string; estado: EstadoPedido; criadoEm: string; total: number; brindes: { brindeId: number; qtd: number }[] }

export function Pedidos() {
  const tudo = useTudo()
  const [estado, setEstado] = useState<EstadoPedido | 'todos'>('todos')
  const [busca, setBusca] = useState('')
  const q = new URLSearchParams({ ...(estado === 'todos' ? {} : { estado }), ...(busca.trim() ? { busca } : {}) })
  const lista = useDados<Resumo[]>(`/api/pedidos?${useDeferredValue(q.toString())}`)
  const dias = [...Map.groupBy(lista.dados ?? [], (l) => new Date(l.criadoEm).toDateString()).values()]
  return (
    <div className="pagina">
      <Topo titulo="Pedidos"><input type="search" aria-label="Buscar" placeholder="Cliente ou número" value={busca} onChange={(e) => setBusca(e.target.value)} /></Topo>
      <Abas atual={estado} aoTrocar={setEstado} itens={[{ id: 'todos', rotulo: 'Todos' }, { id: 'confirmado', rotulo: 'Confirmados' }, { id: 'enviado', rotulo: 'Enviados' }, { id: 'cancelado', rotulo: 'Cancelados' }]} />
      <Estado carregando={(!lista.dados && lista.carregando) || !tudo.dados} erro={lista.erro ?? tudo.erro}>
        {!dias.length && <Vazio>Nenhum pedido</Vazio>}
        {dias.map((pedidos) => { const d = new Date(pedidos[0]!.criadoEm); return (
          <section className="dia" key={pedidos[0]!.id}>
            <h2><b>{d.getDate()}</b>{d.toLocaleDateString('pt-BR', { month: 'long' })}</h2>
            <ul>{pedidos.map((l) => (
              <li key={l.id}><a href={`#/pedidos/${l.id}`} className={`canhoto canhoto-${l.estado}`}>
                <b className="canhoto-id">{l.id}</b>
                <span className="canhoto-quem">{l.cliente}<small>{l.canal}, {hora(l.criadoEm)}</small></span>
                <span className="canhoto-mimos"><Brindes linhas={l.brindes} brindes={tudo.dados?.brindes ?? []} vazio="Sem brinde" /></span>
                <Selo tom={TOM_ESTADO[l.estado]}>{NOME_ESTADO[l.estado]}</Selo>
                <strong>{dinheiro(l.total)}</strong>
              </a></li>
            ))}</ul>
          </section>
        ) })}
      </Estado>
    </div>
  )
}
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function Pedido({ id }: { id: number }) {
  const tudo = useTudo()
  const pedido = useDados<PedidoRefeito & { estado: EstadoPedido }>(`/api/pedidos/${id}`)
  const [ajuste, setAjuste] = useState(false)
  const p = pedido.dados
  const agir = (acao: string, ok: string) => tentar(async () => { await api(`/api/pedidos/${id}/${acao}`, 'POST'); await pedido.recarregar() }, ok)
  return (
    <>
      <Estado carregando={!p || !tudo.dados} erro={pedido.erro ?? tudo.erro}>{p && tudo.dados && (<>
        <div className={`balcao balcao-pedido balcao-${p.estado}`}>
          <section className="bandeja" aria-label="Itens">
            <div className="cupom-sombra"><div className="cupom">
              <header><h2>{p.cliente}</h2></header>
              <p className="cupom-linha">{p.canal}, {dataHora(p.criadoEm)}</p>
              <ul className="compra">{p.itens.map((i) => <li key={i.produtoId}><span><b>{i.nome}</b><small>{i.qtd} × {dinheiro(i.preco)}</small></span><strong>{dinheiro(totalLinha(i, p.descontoPct))}</strong></li>)}</ul>
              {p.descontoPct > 0 && <p className="desconto"><span>Desconto</span><span>{p.descontoPct}%</span></p>}
              <p className="total"><span>Total</span><strong>{dinheiro(p.total)}</strong></p>
              {p.estado === 'confirmado' && <div className="cupom-acoes"><Botao tipo="perigo" onClick={() => void agir('cancelar', 'Pedido cancelado, brindes devolvidos')}>Cancelar pedido</Botao><Botao tipo="primario" onClick={() => void agir('enviar', 'Pedido enviado')}>Enviar</Botao></div>}
            </div></div>
          </section>
          <section className="embrulho" aria-label="Pacote">
            <div className="falta"><p><a href="#/pedidos">Pedidos</a></p><h1><span className="so-leitor">Pedido </span>{id}</h1><p>{NOME_ESTADO[p.estado]}</p></div>
            <div className="pacote">
              <div className="pacote-lista">
                {p.brindes.map((b, i) => <EtiquetaBrinde key={i} campanhaId={b.campanhaId} nome={`${b.qtd > 1 ? `${b.qtd} × ` : ''}${tudo.dados!.brindes.find((x) => x.id === b.brindeId)?.nome}`} de={p.campanhas.find((c) => c.id === b.campanhaId)?.nome} />)}
                {!p.brindes.length && <div className="etiqueta"><strong>{p.estado === 'cancelado' ? 'Devolvidos' : 'Sem brinde'}</strong>{p.estado === 'cancelado' && <small>De volta ao estoque</small>}</div>}
                {p.estado === 'confirmado' && <button type="button" className="btn btn-claro" onClick={() => setAjuste(true)}>Ajustar</button>}
              </div>
              <Pacote itens={p.brindes.map((b, i) => ({ chave: `${i}-${b.brindeId}`, icone: tudo.dados!.brindes.find((x) => x.id === b.brindeId)?.icone, qtd: b.qtd }))} />
            </div>
          </section>
        </div>
        <div className="pagina"><Explicacao titulo="Decisão na hora do pedido" avaliacao={p.avaliacao} campanhas={p.campanhas} brindes={tudo.dados.brindes} /></div>
        {ajuste && <Ajuste t={tudo.dados} atuais={p.brindes} aoFechar={() => setAjuste(false)} aoGravar={async (l) => { if (await tentar(() => api(`/api/pedidos/${id}/brindes`, 'PUT', l), 'Brindes ajustados')) { setAjuste(false); void pedido.recarregar(); void tudo.recarregar() } }} />}
      </>)}</Estado>
      {(!p || !tudo.dados) && <h1 className="so-leitor">Pedido {id}</h1>}
    </>
  )
}

function Ajuste(p: { t: Tudo; atuais: { brindeId: number; qtd: number }[]; aoFechar: () => void; aoGravar: (l: { brindeId: number; qtd: number }[]) => Promise<void> }) {
  const [l, setL] = useState(() => p.atuais.map(({ brindeId, qtd }, i) => ({ chave: i, brindeId, qtd })))
  const mudar = (chave: number, m: Partial<(typeof l)[number]>) => setL(l.map((x) => (x.chave === chave ? { ...x, ...m } : x)))
  return (
    <Dialogo titulo="Ajustar brindes" aoFechar={p.aoFechar} pe={<Botao tipo="primario" onClick={() => void p.aoGravar(l.map(({ brindeId, qtd }) => ({ brindeId, qtd })))}>Gravar</Botao>}>
      <ul className="faixas faixas-curtas">{l.map((x, n) => (
        <li key={x.chave}>
          <input type="number" min="1" max="999" aria-label={`Quantidade ${n + 1}`} value={x.qtd || ''} onChange={(e) => mudar(x.chave, { qtd: Math.trunc(Number(e.target.value)) })} />
          <select aria-label={`Brinde ${n + 1}`} value={x.brindeId} onChange={(e) => mudar(x.chave, { brindeId: Number(e.target.value) })}>{p.t.brindes.map((b) => <option key={b.id} value={b.id}>{b.nome} ({b.livre} livres)</option>)}</select>
          <button type="button" className="fechar" aria-label={`Tirar brinde ${n + 1}`} onClick={() => setL(l.filter((y) => y.chave !== x.chave))}>×</button>
        </li>
      ))}</ul>
      <div><Botao onClick={() => setL([...l, { chave: Math.max(-1, ...l.map((x) => x.chave)) + 1, brindeId: p.t.brindes[0]!.id, qtd: 1 }])}>Incluir brinde</Botao></div>
    </Dialogo>
  )
}
