import { Marca } from './desenhos.tsx'
import { useRota } from './kit/rota.ts'
import { Casca, Topo, Vazio } from './kit/ui.tsx'
import { Auditoria } from './telas/Auditoria.tsx'
import { Campanhas } from './telas/Campanhas.tsx'
import { Editor } from './telas/Editor.tsx'
import { Estoque } from './telas/Estoque.tsx'
import { Pedido, Pedidos } from './telas/Pedidos.tsx'
import { Produtos } from './telas/Produtos.tsx'
import { Simulador } from './telas/Simulador.tsx'

const itens = [
  { para: '/', rotulo: 'Simulador', desenho: <path d="M3 4h3l2.500 11h10L21 7H7M9 20h.1M18 20h.1" /> },
  { para: '/campanhas', rotulo: 'Campanhas', desenho: <path d="M4 5h4v14H4zM8 7h12v10H8M12 7v10M16 7v10" /> },
  { para: '/brindes', rotulo: 'Brindes', desenho: <path d="M5 11h14v9H5zM3 7h18v4H3zM12 7v13M12 7C8 7 6 6 7 4s4-1 5 3c1-4 4-5 5-3s-1 3-5 3" /> },
  { para: '/pedidos', rotulo: 'Pedidos', desenho: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /> },
  { para: '/auditoria', rotulo: 'Auditoria', desenho: <path d="M12 4v16M8 20h8M4 7h16M4 7l-2 6h5zM20 7l-3 6h5z" /> },
  { para: '/produtos', rotulo: 'Produtos', desenho: <path d="M4 4h16v16H4zM8 9h3M14 9h2M8 13h3M14 13h2" /> },
]

function Tela() {
  const { partes: [tela, id] } = useRota()
  if (!tela) return <Simulador />
  if (tela === 'campanhas') return id ? <Editor key={id} id={id === 'nova' ? null : Number(id)} /> : <Campanhas />
  if (tela === 'brindes') return <Estoque />
  if (tela === 'pedidos') return id ? <Pedido key={id} id={Number(id)} /> : <Pedidos />
  if (tela === 'auditoria') return <Auditoria />
  if (tela === 'produtos') return <Produtos />
  return <div className="pagina"><Topo titulo="Página não encontrada" /><Vazio><a href="#/">Ir para o simulador</a></Vazio></div>
}
export const App = () => <Casca nome="Motor de Brindes" simbolo={<Marca />} itens={itens}><Tela /></Casca>
