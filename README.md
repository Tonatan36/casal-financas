# Finanças do Casal

Aplicação web responsiva para acompanhar receitas e despesas compartilhadas. A interface é estática (HTML, CSS/Tailwind e JavaScript) e usa Supabase como banco de dados e canal de sincronização.

## Recursos

- Lançamentos de receitas e despesas, filtros e exportação CSV.
- Modal inteligente com um formulário único para lançamentos, planejamento, simulações e cadastros financeiros.
- Dashboard com receitas, despesas, saldo, categorias e gráficos mensais.
- KPIs na home: taxa de poupança do mês, gasto vs. previsto (com as 3 categorias mais estouradas) e saldo projetado no fim do mês.
- Comparativo mês a mês por categoria, com variação em reais e em percentual.
- Acerto de contas do casal: quanto cada um deve ao outro no mês, a partir do rateio.
- Projeção da fatura do cartão para os próximos 2 meses e alerta de meta atrasada, com aporte mensal sugerido.
- Planejamento do mês com rendas de Ewerton e Blenda, renda familiar e despesas previstas.
- Séries recorrentes mensais para salários e despesas. O app gera somente a competência solicitada, relaciona cada lançamento à sua série e usa uma chave única no banco para não duplicar ocorrências. As séries podem ser pausadas e retomadas.
- Contas a pagar e receber com vencimento, recorrência, status pago/pendente e avisos para vencidas ou com vencimento nos próximos três dias.
- Orçamentos mensais por categoria com alerta visual a partir de 80% do limite.
- Cartões, limite usado/disponível, fechamento, vencimento, faturas e parcelas futuras.
- Metas compartilhadas, dívidas/financiamentos e projeções.
- Fluxo de caixa diário com saldo base configurável e aviso visual para projeções negativas.
- Simulador de compras parceladas, comparativos mensais e atalho móvel para novos lançamentos.
- Rateio automático de despesas por categoria (igual, proporcional às rendas planejadas ou individual).
- Fundos sazonais com sugestão de provisão mensal e metas com aporte sugerido por prazo.
- Fechamento mensal com resumo e bloqueio no banco para impedir alterações retroativas em transações.
- Supabase Realtime para atualizar os dados entre dispositivos.
- PWA instalável. Lançamentos feitos sem internet entram numa fila offline e são sincronizados quando a conexão volta; a sincronização de dados entre dispositivos exige conexão com a internet.

## Configuração

1. Configure o projeto Supabase e confira `SUPABASE_URL` e `SUPABASE_ANON_KEY` no início de `app.js`. Use somente a chave pública `anon` no navegador; nunca inclua uma chave `service_role` no frontend.
2. No SQL Editor do Supabase, aplique as migrações em ordem:
   - `migrations/20261110_financeiro_melhorias.sql`
   - `migrations/20261112_planejamento_financeiro.sql`
   - `migrations/20261113_recorrencias_orcamentos.sql`
   - `migrations/20261114_inteligencia_financeira.sql`
   - `migrations/20261221_keepalive.sql`
3. Sirva a pasta por HTTP, por exemplo:

   ```sh
   python3 -m http.server 8000
   ```

   Acesse `http://localhost:8000`. Para publicação, use HTTPS para permitir o service worker e as notificações.

As migrações adicionam as tabelas e colunas necessárias e incluem as tabelas em `supabase_realtime`. Se o projeto Supabase tiver regras de acesso diferentes das permissões padrão, ajuste os grants e as políticas RLS de acordo com o método de autenticação usado.

## Uso de recorrências

- Em **Recorrências inteligentes**, cadastre descrição, valor, tipo (despesa ou receita), categoria, responsável, início, dia de vencimento e, opcionalmente, último mês.
- Ao entrar no app, são criadas as ocorrências elegíveis do mês atual. O botão **Gerar recorrências do mês selecionado** permite gerar outro mês; executar novamente não duplica lançamentos.
- Cada transação recorrente guarda `recorrencia_id` e `mes_competencia`, além do status pago/pendente. É possível pausar e retomar a série. O status pode ser alterado na lista de lançamentos.
- Contas fixas da agenda também podem ser marcadas como recorrentes. A próxima ocorrência é gerada ao marcar a conta como paga; ao abrir o app ou usar o botão mensal, o sistema completa o mês selecionado sem duplicar, protegido por `serie_id` e data de vencimento.
- O dia escolhido é limitado ao último dia do mês quando o mês tiver menos dias (por exemplo, dia 31 em fevereiro).

## Orçamentos e avisos

- O orçamento é associado ao mês selecionado no filtro de lançamentos e à categoria escolhida.
- O gasto da categoria é comparado com a soma dos lançamentos de despesa daquele mês. A interface destaca o orçamento a partir de 80% e limita a barra visual a 100%.
- Os avisos de contas aparecem no app para itens vencidos e para vencimentos nos próximos três dias. Notificações do navegador exigem permissão e são emitidas quando o app está aberto; não há serviço de push em segundo plano.
- O fluxo de caixa parte do saldo real e data informados em **Saldo base do caixa** e projeta transações e contas agendadas. Contas vencidas e ainda pendentes são projetadas para hoje; parcelas simuladas não são gravadas.
- Regras de rateio se aplicam a novas despesas e recorrências. Na regra proporcional, a divisão usa as rendas do planejamento do mês selecionado; o percentual aplicado fica registrado no lançamento.
- O fechamento guarda um resumo imutável do mês e um gatilho do banco impede inserir, editar ou excluir transações nessa competência. A migração precisa ser aplicada no Supabase para que o bloqueio também valha fora da interface.

## Dados e limitações

- A projeção de quitação de dívidas é uma estimativa simples baseada no saldo devedor dividido pelo pagamento mensal; não considera juros, multas ou amortização variável.
- A senha numérica exibida na tela é apenas uma barreira visual implementada no cliente, não autentica o usuário no Supabase. O uso com dados financeiros reais deve ser protegido por autenticação Supabase e políticas RLS adequadas.
- O app carrega Tailwind CSS, o cliente Supabase e React/Framer Motion por CDN. O painel principal usa `motion.div` para deslizar ao abrir.

## Validação local

Não há suíte de testes automatizada configurada. Para uma verificação rápida de sintaxe JavaScript:

```sh
node --check app.js
node --check kpis.js
node --check offline-queue.js
node --check melhorias.js
node --check lote1.js
node --check lote2.js
node --check lote3.js
node --check app-motion.js
node --check service-worker.js
```

## Melhorias (KPIs, acerto, faturas, fechamento e offline)

Arquivos novos, carregados em `index.html` depois de `app.js`:
- `kpis.js` — funções puras de cálculo, sem DOM nem Supabase.
- `offline-queue.js` — fila offline em `localStorage` e sincronização via Background Sync.
- `melhorias.js` — integração com o dashboard (envolve `atualizarDashboard` e `adicionarTransacao` sem alterar o `app.js`).

### Definições usadas
- **Taxa de poupança do mês:** `(Receitas - Despesas) / Receitas`.
- **Gasto vs. previsto:** despesas realizadas / despesas previstas no mês.
- **Saldo projetado no fim do mês:** saldo base + movimentos após a `data_base` até o último dia real do mês (transações do mês + contas pendentes com vencimento no mês). O último dia é calculado de verdade — fevereiro e meses de 30 dias não usam mais o dia 31.
- **Acerto de contas:** a parte de cada um é o `percentual_ewerton` registrado no lançamento; quem pagou é o `responsavel` (despesa do Casal é meio a meio). Quem deve é quem ficou com uma parte maior do que pagou.
- **Projeção de fatura:** soma das despesas no cartão por fatura dos próximos 2 meses, desconsiderando faturas já marcadas como pagas.
- **Alerta de meta atrasada:** falta = valor alvo − valor atual; aporte sugerido = falta / meses restantes até a data limite.

### Resumo de fechamento
Ao fechar o mês, o app mostra as 3 categorias que mais pesaram e 1 decisão para o mês seguinte. O pipeline `analise_financeira.py` gera o mesmo resumo e salva `exports/resumo_fechamento_<mes>.md`. O pipeline aceita a coluna de data como `data_lancamento` (a que o app grava) ou `data`.

### Offline
Sem internet, um lançamento novo é guardado na fila offline (só o lançamento, sem senha, token ou chave do Supabase) e enviado quando a conexão volta, via Background Sync do service worker (tag `financas-casal-sync`) ou pelo evento `online`. Meses fechados continuam bloqueados. O service worker está na versão `financas-casal-v12` e inclui os novos arquivos no cache.
