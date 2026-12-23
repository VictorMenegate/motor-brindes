import { useState } from 'react'
import { useTudo, type ProdutoVisto } from '../dados.ts'
import { api } from '../kit/api.ts'
import { dinheiro } from '../kit/formato.ts'
import { Botao, Campo, Dialogo, Estado, Topo, Vazio, avisar, tentar } from '../kit/ui.tsx'
import { Dinheiro } from '../pecas.tsx'

export function Produtos() {
  const tudo = useTudo()
  const [aberto, setAberto] = useState<ProdutoVisto | 'novo' | null>(null)
  const lista = tudo.dados?.produtos ?? []
  return (
    <div className="pagina cardapio-tela">
      <Topo titulo="Produtos"><Botao tipo="primario" onClick={() => setAberto('novo')}>Novo produto</Botao></Topo>
      <Estado {...tudo}>
        {!lista.length ? <Vazio>Nenhum produto</Vazio> : <div className="cardapio">{[...Map.groupBy(lista, (x) => x.categoria)].map(([categoria, itens]) => (
          <section key={categoria}><h2>{categoria}</h2><ul>{itens.map((x) => (
            <li key={x.id}><button type="button" className={x.ativo ? '' : 'fora'} onClick={() => setAberto(x)}><span>{x.nome}</span><i aria-hidden="true" /><b>{dinheiro(x.preco)}</b><small>{x.sku}{!x.ativo && ', fora de venda'}</small></button></li>
          ))}</ul></section>
        ))}</div>}
      </Estado>
      {aberto && <Cadastro p={aberto === 'novo' ? undefined : aberto} categorias={[...new Set(tudo.dados?.produtos.map((x) => x.categoria))]} aoFechar={() => setAberto(null)} aoGravar={() => { setAberto(null); void tudo.recarregar() }} />}
    </div>
  )
}

function Cadastro({ p, categorias, aoFechar, aoGravar }: { p?: ProdutoVisto; categorias: string[]; aoFechar: () => void; aoGravar: () => void }) {
  const [f, setF] = useState({ sku: p?.sku ?? '', nome: p?.nome ?? '', categoria: p?.categoria ?? '', ativo: p ? !!p.ativo : true })
  const [preco, setPreco] = useState<number | null>(p?.preco ?? null)
  const gravar = async () => {
    if (!preco) return avisar('Informe o preço', 'ruim')
    if (await tentar(() => api(p ? `/api/produtos/${p.id}` : '/api/produtos', p ? 'PUT' : 'POST', { ...f, preco }), 'Produto gravado')) aoGravar()
  }
  return (
    <Dialogo titulo={p ? 'Editar produto' : 'Novo produto'} aoFechar={aoFechar} pe={<Botao tipo="primario" disabled={!f.sku.trim() || !f.nome.trim() || !f.categoria.trim()} onClick={() => void gravar()}>Gravar</Botao>}>
      <Campo rotulo="Nome">{(id) => <input id={id} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}</Campo>
      <div className="grade g2">
        <Campo rotulo="SKU">{(id) => <input id={id} value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} />}</Campo>
        <Campo rotulo="Categoria">{(id) => <><input id={id} list="categorias" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })} /><datalist id="categorias">{categorias.map((c) => <option key={c} value={c} />)}</datalist></>}</Campo>
        <Campo rotulo="Preço">{(id) => <Dinheiro id={id} valor={preco} aoMudar={setPreco} />}</Campo>
        <label className="caixa"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />À venda</label>
      </div>
    </Dialogo>
  )
}
