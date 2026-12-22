import { useDeferredValue, useState } from 'react'
import { totalLinha } from '../../core/avaliar.ts'
import type { PedidoRefeito } from '../../server/pedidos.ts'
import { NOME_ESTADO, TOM_ESTADO, useTudo, type EstadoPedido, type Tudo } from '../dados.ts'
import { api, useDados } from '../kit/api.ts'
import { dataHora, dinheiro } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Abas, Botao, Cartao, Dialogo, Estado, Selo, Tabela, Topo, tentar } from '../kit/ui.tsx'
import { Brindes, Explicacao } from '../pecas.tsx'

interface Resumo { id: number; cliente: string; canal: string; estado: EstadoPedido; criadoEm: string; total: number; brindes: { brindeId: number; qtd: number }[] }

export function Pedidos() {
  const tudo = useTudo()
  const [estado, setEstado] = useState<EstadoPedido | 'todos'>('todos')
  const [busca, setBusca] = useState('')
  const q = new URLSearchParams({ ...(estado === 'todos' ? {} : { estado }), ...(busca.trim() ? { busca } : {}) })
  const lista = useDados<Resumo[]>(`/api/pedidos?${useDeferredValue(q.toString())}`)
  return (
    <>
      <Topo titulo="Pedidos"><input type="search" aria-label="Buscar" placeholder="Cliente ou número" value={busca} onChange={(e) => setBusca(e.target.value)} /></Topo>
      <Abas atual={estado} aoTrocar={setEstado} itens={[{ id: 'todos', rotulo: 'Todos' }, { id: 'confirmado', rotulo: 'Confirmados' }, { id: 'enviado', rotulo: 'Enviados' }, { id: 'cancelado', rotulo: 'Cancelados' }]} />
      <Cartao><Estado carregando={(!lista.dados && lista.carregando) || !tudo.dados} erro={lista.erro ?? tudo.erro}>
        <Tabela linhas={lista.dados ?? []} chave={(l) => l.id} aoAbrir={(l) => ir(`/pedidos/${l.id}`)} vazio="Nenhum pedido" colunas={[
          { titulo: 'Pedido', ver: (l) => <><b>{l.id}</b><small>{dataHora(l.criadoEm)}</small></> }, { titulo: 'Cliente', ver: (l) => <>{l.cliente}<small>{l.canal}</small></> },
          { titulo: 'Brindes', ver: (l) => <Brindes linhas={l.brindes} brindes={tudo.dados?.brindes ?? []} /> }, { titulo: 'Estado', ver: (l) => <Selo tom={TOM_ESTADO[l.estado]}>{NOME_ESTADO[l.estado]}</Selo> },
          { titulo: 'Total', num: true, ver: (l) => dinheiro(l.total) },
        ]} />
      </Estado></Cartao>
    </>
  )
}

export function Pedido({ id }: { id: number }) {
  const tudo = useTudo()
  const pedido = useDados<PedidoRefeito & { estado: EstadoPedido }>(`/api/pedidos/${id}`)
  const [ajuste, setAjuste] = useState(false)
  const p = pedido.dados
  const agir = (acao: string, ok: string) => tentar(async () => { await api(`/api/pedidos/${id}/${acao}`, 'POST'); await pedido.recarregar() }, ok)
  return (
    <>
      <Topo titulo={`Pedido ${id}`} sub={p && <><Selo tom={TOM_ESTADO[p.estado]}>{NOME_ESTADO[p.estado]}</Selo> {p.cliente}, {p.canal}, {dataHora(p.criadoEm)}</>}>
        <Botao onClick={() => ir('/pedidos')}>Voltar</Botao>
        {p?.estado === 'confirmado' && <><Botao tipo="perigo" onClick={() => void agir('cancelar', 'Pedido cancelado, brindes devolvidos')}>Cancelar pedido</Botao><Botao tipo="primario" onClick={() => void agir('enviar', 'Pedido enviado')}>Enviar</Botao></>}
      </Topo>
      <Estado carregando={!p || !tudo.dados} erro={pedido.erro ?? tudo.erro}>{p && tudo.dados && (
        <div className="editor">
          <Cartao titulo="Decisão na hora do pedido"><Explicacao avaliacao={p.avaliacao} campanhas={p.campanhas} brindes={tudo.dados.brindes} /></Cartao>
          <div className="grade">
            <Cartao titulo="Brindes no pedido" acao={p.estado === 'confirmado' && <Botao pequeno onClick={() => setAjuste(true)}>Ajustar</Botao>}><Brindes linhas={p.brindes} brindes={tudo.dados.brindes} vazio={p.estado === 'cancelado' ? 'Devolvidos ao estoque' : 'Nenhum'} /></Cartao>
            <Cartao titulo="Itens"><ul className="carrinho">{p.itens.map((i) => <li key={i.produtoId}><span><b>{i.nome}</b><small>{i.qtd} × {dinheiro(i.preco)}</small></span><strong>{dinheiro(totalLinha(i, p.descontoPct))}</strong></li>)}</ul>
              <div className="soma">{p.descontoPct > 0 && <><span>Desconto</span><span>{p.descontoPct}%</span></>}<b>Total</b><strong>{dinheiro(p.total)}</strong></div></Cartao>
          </div>
          {ajuste && <Ajuste t={tudo.dados} atuais={p.brindes} aoFechar={() => setAjuste(false)} aoGravar={async (l) => { if (await tentar(() => api(`/api/pedidos/${id}/brindes`, 'PUT', l), 'Brindes ajustados')) { setAjuste(false); void pedido.recarregar(); void tudo.recarregar() } }} />}
        </div>
      )}</Estado>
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
          <Botao tipo="fantasma" pequeno aria-label={`Tirar brinde ${n + 1}`} onClick={() => setL(l.filter((y) => y.chave !== x.chave))}>×</Botao>
        </li>
      ))}</ul>
      <div><Botao onClick={() => setL([...l, { chave: Math.max(-1, ...l.map((x) => x.chave)) + 1, brindeId: p.t.brindes[0]!.id, qtd: 1 }])}>Incluir brinde</Botao></div>
    </Dialogo>
  )
}
