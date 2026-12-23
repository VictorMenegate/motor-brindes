# Motor de Brindes

Regras de brinde por campanha, com um simulador de carrinho que mostra o que o cliente ganha, por que ganha e quanto falta para o próximo brinde.

**[Abrir no navegador](https://victormenegate.github.io/projetos/motor-brindes/)**, sem instalar nada. Feito com React, TypeScript, API REST em Node.js, SQL, testes automatizados, Docker e integração contínua.

![Simulador: o carrinho numa bandeja, o pacote aberto com os brindes ganhos, o valor que falta e a fita com as faixas da campanha](docs/inicio.png)

A loja, os produtos, os clientes e os canais são fictícios. Não há integração com loja virtual nem marketplace.

## O que faz

- **Simulador**: monte o carrinho, troque canal, cliente, desconto ou data e veja o resultado na hora. “Faltam R$ X” vem com um produto que fecha a diferença e avisa quando um brinde sai para o outro entrar.
- **Explicação por condição**: período, canal, limite do cliente, itens, valor, estoque e acúmulo. Todas são respondidas, não só a primeira que falhou.
- **Campanhas** com faixas de valor, itens incluídos e excluídos, limite por cliente, prioridade, acúmulo e o que fazer quando o brinde acaba. O editor mostra quantos pedidos dos últimos 30 dias ganhariam e quanto custaria.
- **Estoque de brindes**: reserva ao confirmar o pedido, devolução ao cancelar, entradas, ajustes e o extrato de cada brinde.
- **Auditoria**: refaz a conta dos pedidos e aponta brinde faltando, a mais ou errado, com o motivo. Dá para corrigir o pedido ou aceitar a diferença com uma justificativa.

![Campanhas: cada uma é um rolo de papel com estampa própria, estendido nas datas em que vale](docs/campanhas.png)

![Auditoria: o que devia ir de um lado, o que foi do outro, e o motivo](docs/auditoria.png)

## Como rodar

Precisa de Node 22.18 ou mais novo e pnpm.

```sh
pnpm install
pnpm build
pnpm start      # http://localhost:3000
```

Para desenvolver, `pnpm dev` abre a interface em http://localhost:5173 com a API na porta 3000. O banco é um arquivo SQLite (`app.db`), criado com dados de exemplo na primeira vez.

### Demo no navegador

`pnpm build:demo` gera `dist-demo/`, uma página estática em que a mesma API roda dentro da página, sobre SQLite em WebAssembly. Recarregar volta aos dados de exemplo.

## Decisões técnicas

**“Faltam R$ X” é conferido, não calculado.** Subtrair o valor do mínimo da faixa promete errado: outra campanha pode barrar, o brinde pode ter acabado ou a faixa nova pode tirar um brinde que o carrinho já tinha. Por isso `src/core/avaliar.ts` põe um produto real no carrinho, reavalia todas as campanhas e compara o antes e o depois. Só aparece o que de fato muda. Um teste repete isso em 400 carrinhos sorteados. A busca usa um produto por vez, então não encontra combinações de dois produtos que sairiam mais baratas.

**A disputa é gulosa, por prioridade.** Quem tem prioridade maior decide antes, e cada campanha só vê o estoque que as anteriores deixaram. É previsível e fácil de explicar, mas não procura a melhor combinação de brindes para o cliente.

**A decisão é refeita na hora de gravar.** A tela avalia com as mesmas funções do servidor, só que o estoque pode mudar entre ver e confirmar. O servidor abre a transação já com a vez de escrever, recalcula e compara com o que a tela mostrou; se for diferente, responde conflito e não grava nada. A baixa é um `UPDATE` com a condição de haver saldo. Um teste põe quatro conexões, em threads, disputando cinco brindes no mesmo arquivo. Cada pedido leva uma chave, e reenviar a mesma chave não reserva de novo.

**A auditoria usa o mundo da época.** Conferir um pedido antigo com as regras e o estoque de hoje acusaria erro onde não houve. As versões de campanha e os movimentos de estoque só crescem, e cada pedido guarda até onde eles iam quando foi decidido. Uma passada em ordem reconstrói regras, saldo e uso do cliente de cada um. A opção “Regras de hoje” troca só as regras, para ver o efeito de uma mudança. O custo é ler o histórico inteiro de movimentos a cada auditoria.

**O aceite vale para o erro visto.** Aceitar uma diferença guarda a diferença. Se os brindes do pedido mudarem depois, ele volta para a fila.

O que ele não resolve: brinde “a cada R$ X”, escolha do brinde pelo cliente, cupom por campanha e prazo de validade da reserva. O desconto é um percentual único do carrinho. Os pedidos entram pelo simulador ou por `POST /api/pedidos`; não há importação de arquivo. Não há login, e a API não tem autenticação.

## Estrutura

```
src/core/     regras puras: avaliação, próximo passo, auditoria e ensaio
src/server/   esquema, estoque, campanhas, pedidos e rotas (Hono + SQLite)
src/web/      telas em React; o simulador usa o mesmo core da API
src/demo/     adaptador de banco para o navegador
tests/        regras, API e disputa de estoque
```

## Testes

`pnpm check` roda tipos, testes e build. `CHROMIUM=/caminho/do/chromium pnpm captura` refaz as imagens de `docs/` e falha se houver erro no console ou rolagem lateral.

## Licença

MIT
