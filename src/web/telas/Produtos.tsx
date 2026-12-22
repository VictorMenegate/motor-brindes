import { useState } from 'react'
import { useTudo, type ProdutoVisto } from '../dados.ts'
import { api } from '../kit/api.ts'
import { dinheiro } from '../kit/formato.ts'
import { Botao, Campo, Cartao, Dialogo, Estado, Selo, Tabela, Topo, avisar, tentar } from '../kit/ui.tsx'
import { Dinheiro } from '../pecas.tsx'

export function Produtos() {
  const tudo = useTudo()
  const [aberto, setAberto] = useState<ProdutoVisto | 'novo' | null>(null)
  return (
    <>
      <Topo titulo="Produtos"><Botao tipo="primario" onClick={() => setAberto('novo')}>Novo produto</Botao></Topo>
      <Cartao><Estado {...tudo}><Tabela linhas={tudo.dados?.produtos ?? []} chave={(p) => p.id} aoAbrir={setAberto} vazio="Nenhum produto" colunas={[
        { titulo: 'Produto', ver: (p) => <><b>{p.nome}</b><small>{p.sku}</small></> }, { titulo: 'Categoria', ver: (p) => p.categoria },
        { titulo: 'Situação', ver: (p) => <Selo tom={p.ativo ? 'bom' : 'neutro'}>{p.ativo ? 'À venda' : 'Fora'}</Selo> }, { titulo: 'Preço', num: true, ver: (p) => dinheiro(p.preco) },
      ]} /></Estado></Cartao>
      {aberto && <Cadastro p={aberto === 'novo' ? undefined : aberto} categorias={[...new Set(tudo.dados?.produtos.map((x) => x.categoria))]} aoFechar={() => setAberto(null)} aoGravar={() => { setAberto(null); void tudo.recarregar() }} />}
    </>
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
