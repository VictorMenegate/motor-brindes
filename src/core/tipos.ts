export const CANAIS = ['Loja própria', 'Mercadão', 'Vitrine'] as const
export type Canal = (typeof CANAIS)[number]

export interface Alvo { categorias: string[]; produtos: number[] }
/** Ao atingir `minimo` centavos em itens que contam, ganha `qtd` unidades do brinde. */
export interface Faixa { minimo: number; brindeId: number; qtd: number }

export interface Regras {
  nome: string
  ativa: boolean
  /** ISO em UTC. O início entra no período, o fim não. */
  inicio: string
  fim: string | null
  /** Vazio vale para todos. */
  canais: Canal[]
  /** Vazio inclui tudo. */
  incluir: Alvo
  /** Vence `incluir`. */
  excluir: Alvo
  /** Da menor para a maior. Só a maior atingida é entregue. */
  faixas: Faixa[]
  /** Pedidos com brinde desta campanha por cliente. */
  limitePorCliente: number | null
  /** Maior decide antes. No empate, a campanha mais antiga. */
  prioridade: number
  acumulavel: boolean
  /** O que fazer quando o brinde da faixa atingida acabou. */
  semEstoque: 'desce' | 'nada'
}
export interface Campanha extends Regras { id: number }

export interface Produto { id: number; nome: string; categoria: string; preco: number }
export interface ItemCarrinho { produtoId: number; categoria: string; preco: number; qtd: number }

export interface Contexto {
  agora: string
  canal: Canal
  itens: ItemCarrinho[]
  descontoPct: number
  /** Pedidos do cliente que já levaram brinde, por campanha. */
  usos: Record<number, number>
  /** Unidades livres por brinde. */
  livres: Record<number, number>
  /** Nome de cada brinde, para a explicação. */
  nomes: Record<number, string>
}
export interface BrindeDado { campanhaId: number; brindeId: number; qtd: number }
