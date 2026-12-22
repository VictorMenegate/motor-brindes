import type { Db } from './db.ts'

export { semear } from './semente.ts'

export const ICONES = ['caneca', 'sacola', 'colher', 'pacote', 'lata', 'adesivo', 'caixa'] as const

export function criarTabelas(db: Db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS produto (
  id INTEGER PRIMARY KEY, sku TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, categoria TEXT NOT NULL,
  preco INTEGER NOT NULL CHECK (preco > 0), ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1))
);
CREATE TABLE IF NOT EXISTS cliente (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE);
-- "livre" é a soma dos movimentos, guardada para a reserva ser um UPDATE condicional.
CREATE TABLE IF NOT EXISTS brinde (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE, icone TEXT NOT NULL, custo INTEGER NOT NULL CHECK (custo >= 0),
  livre INTEGER NOT NULL DEFAULT 0 CHECK (livre >= 0)
);
CREATE TABLE IF NOT EXISTS campanha (id INTEGER PRIMARY KEY, versao INTEGER NOT NULL);
-- Só cresce. O id dá a ordem das mudanças entre todas as campanhas.
CREATE TABLE IF NOT EXISTS campanha_versao (
  id INTEGER PRIMARY KEY AUTOINCREMENT, campanha_id INTEGER NOT NULL REFERENCES campanha(id), versao INTEGER NOT NULL,
  regras TEXT NOT NULL CHECK (json_valid(regras)), em TEXT NOT NULL, UNIQUE (campanha_id, versao)
);
-- mov_ate e versao_ate marcam o que já existia na hora da decisão: com eles a auditoria refaz a conta de então.
CREATE TABLE IF NOT EXISTS pedido (
  id INTEGER PRIMARY KEY, chave TEXT NOT NULL UNIQUE, cliente_id INTEGER NOT NULL REFERENCES cliente(id), canal TEXT NOT NULL,
  desconto_pct INTEGER NOT NULL CHECK (desconto_pct BETWEEN 0 AND 90),
  estado TEXT NOT NULL DEFAULT 'confirmado' CHECK (estado IN ('confirmado', 'enviado', 'cancelado')),
  criado_em TEXT NOT NULL, mov_ate INTEGER NOT NULL, versao_ate INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pedido_data ON pedido (criado_em);
CREATE TABLE IF NOT EXISTS pedido_item (
  pedido_id INTEGER NOT NULL REFERENCES pedido(id), produto_id INTEGER NOT NULL REFERENCES produto(id), nome TEXT NOT NULL,
  categoria TEXT NOT NULL, preco INTEGER NOT NULL CHECK (preco > 0), qtd INTEGER NOT NULL CHECK (qtd > 0), PRIMARY KEY (pedido_id, produto_id)
);
CREATE TABLE IF NOT EXISTS pedido_brinde (
  id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedido(id), brinde_id INTEGER NOT NULL REFERENCES brinde(id),
  campanha_id INTEGER REFERENCES campanha(id), qtd INTEGER NOT NULL CHECK (qtd > 0), incluido_em TEXT NOT NULL, removido_em TEXT
);
CREATE INDEX IF NOT EXISTS pedido_brinde_pedido ON pedido_brinde (pedido_id);
CREATE TABLE IF NOT EXISTS movimento (
  id INTEGER PRIMARY KEY AUTOINCREMENT, brinde_id INTEGER NOT NULL REFERENCES brinde(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'ajuste', 'reserva', 'devolucao')), qtd INTEGER NOT NULL CHECK (qtd <> 0),
  pedido_id INTEGER REFERENCES pedido(id), nota TEXT, em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS movimento_brinde ON movimento (brinde_id, id);
CREATE TABLE IF NOT EXISTS aceite (pedido_id INTEGER PRIMARY KEY REFERENCES pedido(id), achados TEXT NOT NULL, nota TEXT NOT NULL, em TEXT NOT NULL);
`)
}
