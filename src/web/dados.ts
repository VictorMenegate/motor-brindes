import type { CampanhaVersionada } from '../server/campanhas.ts'
import type { BrindeVisto } from '../server/estoque.ts'
import type { Produto } from '../core/tipos.ts'
import { useDados } from './kit/api.ts'

export type ProdutoVisto = Produto & { sku: string; ativo: number }
export interface Tudo {
  agora: string
  produtos: ProdutoVisto[]
  brindes: BrindeVisto[]
  campanhas: CampanhaVersionada[]
  clientes: { id: number; nome: string; email: string }[]
  usos: Record<number, Record<number, number>>
}
export const useTudo = () => useDados<Tudo>('/api/contexto')
/** getRandomValues, e não randomUUID: este não existe em página aberta por http na rede local. */
export const novaChave = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')

export const paraCampo = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
export const deCampo = (v: string) => new Date(v).toISOString()
export const TOM_ESTADO = { confirmado: 'destaque', enviado: 'bom', cancelado: 'neutro' } as const
export const NOME_ESTADO = { confirmado: 'Confirmado', enviado: 'Enviado', cancelado: 'Cancelado' } as const
export type EstadoPedido = keyof typeof TOM_ESTADO
