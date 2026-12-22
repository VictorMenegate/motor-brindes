import { useRota } from './kit/rota.ts'
import { Casca, Vazio } from './kit/ui.tsx'
import { Auditoria } from './telas/Auditoria.tsx'
import { Campanhas } from './telas/Campanhas.tsx'
import { Editor } from './telas/Editor.tsx'
import { Estoque } from './telas/Estoque.tsx'
import { Pedido, Pedidos } from './telas/Pedidos.tsx'
import { Produtos } from './telas/Produtos.tsx'
import { Simulador } from './telas/Simulador.tsx'

const itens = [
  { para: '/', rotulo: 'Simulador' }, { para: '/campanhas', rotulo: 'Campanhas' }, { para: '/brindes', rotulo: 'Brindes' },
  { para: '/pedidos', rotulo: 'Pedidos' }, { para: '/auditoria', rotulo: 'Auditoria' }, { para: '/produtos', rotulo: 'Produtos' },
]

function Tela() {
  const { partes: [tela, id] } = useRota()
  if (!tela) return <Simulador />
  if (tela === 'campanhas') return id ? <Editor key={id} id={id === 'nova' ? null : Number(id)} /> : <Campanhas />
  if (tela === 'brindes') return <Estoque />
  if (tela === 'pedidos') return id ? <Pedido key={id} id={Number(id)} /> : <Pedidos />
  if (tela === 'auditoria') return <Auditoria />
  if (tela === 'produtos') return <Produtos />
  return <><h1>Página não encontrada</h1><Vazio><a href="#/">Ir para o simulador</a></Vazio></>
}
export const App = () => <Casca nome="Motor de Brindes" itens={itens} rodape="Torra de Exemplo, loja fictícia"><Tela /></Casca>
