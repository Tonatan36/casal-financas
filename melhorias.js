// melhorias.js — Integração das melhorias do Casal Finanças.
//
// Carregado DEPOIS de app.js, kpis.js e offline-queue.js (ver index.html).
// Não altera o app.js: envolve (wrap) atualizarDashboard e adicionarTransacao
// no mesmo padrão já usado no fim do app.js, e só acrescenta seções novas
// no painel do dashboard. Se kpis.js não carregar, nada aqui é executado
// e o app continua funcionando como antes.
//
// O que este arquivo liga:
//   1. KPIs na home — taxa de poupança, gasto vs. previsto, saldo projetado.
//   2. Comparativo mês a mês por categoria (variação em R$ e %).
//   3. Acerto de contas do casal — definição confirmada: a parte de cada um
//      é o percentual_ewerton do lançamento; quem pagou é o responsavel
//      (Casal = pago meio a meio); quem deve é quem ficou com parte maior
//      do que pagou.
//   4. Projeção da fatura do cartão nos próximos 2 meses.
//   5. Alerta de meta atrasada (aporte sugerido por prazo).
//   6. Resumo de fechamento do mês (top 3 categorias + decisão).
//   7. Fila offline — lançamento sem internet vai para a fila e é enviado
//      quando a conexão voltar, sem duplicar e sem tocar em mês fechado.
(function () {
    'use strict';

    var KPIs = window.CasalFinancasKPIs;
    var Offline = window.CasalFinancasOffline;
    if (!KPIs) return;

    // ---------- utilidades ----------
    function el(id) { return document.getElementById(id); }
    function formatarMoeda(valor) {
        var n = Number(valor) || 0;
        try {
            if (typeof moeda !== 'undefined' && moeda && moeda.format) return moeda.format(n);
        } catch (e) { /* usa o fallback abaixo */ }
        return 'R$ ' + n.toFixed(2).replace('.', ',');
    }
    function formatarPercentual(valor) {
        if (valor === null || valor === undefined || !Number.isFinite(valor)) return '—';
        return valor.toFixed(1).replace('.', ',') + '%';
    }
    function escapar(texto) {
        try {
            if (typeof escaparHtml === 'function') return escaparHtml(String(texto == null ? '' : texto));
        } catch (e) { /* fallback abaixo */ }
        return String(texto == null ? '' : texto)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function mesSelecionado() {
        var input = el('mes-filtro');
        return (input && input.value) || (typeof dataLocalISO === 'function' ? dataLocalISO().slice(0, 7) : '');
    }
    function criarArtigo(titulo, id) {
        var artigo = document.createElement('article');
        artigo.className = 'bg-white p-6 rounded-2xl border border-slate-200/70 shadow-xs';
        artigo.innerHTML = '<h2 class="text-sm font-bold text-slate-800 mb-3">' + escapar(titulo) + '</h2>' +
            '<div id="' + id + '" class="space-y-2 text-sm"></div>';
        return artigo;
    }

    // ---------- seções novas no dashboard ----------
    function garantirSecoes() {
        var painel = el('painel-dashboard');
        if (!painel) return false;
        if (!el('melhorias-kpis')) {
            var faixa = document.createElement('section');
            faixa.id = 'melhorias-kpis';
            faixa.className = 'grid grid-cols-1 sm:grid-cols-3 gap-4';
            faixa.innerHTML =
                '<article class="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs">' +
                '<p class="text-[11px] text-slate-400 uppercase">Taxa de poupança</p>' +
                '<p id="melhorias-kpi-poupanca" class="text-2xl font-extrabold text-emerald-600 mt-1">—</p>' +
                '<p id="melhorias-kpi-poupanca-detalhe" class="text-xs text-slate-400 mt-1"></p></article>' +
                '<article class="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs">' +
                '<p class="text-[11px] text-slate-400 uppercase">Gasto vs. previsto</p>' +
                '<p id="melhorias-kpi-gasto" class="text-2xl font-extrabold text-slate-800 mt-1">—</p>' +
                '<p id="melhorias-kpi-gasto-detalhe" class="text-xs text-slate-400 mt-1"></p></article>' +
                '<article class="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs">' +
                '<p class="text-[11px] text-slate-400 uppercase">Saldo projetado no fim do mês</p>' +
                '<p id="melhorias-kpi-saldo-projetado" class="text-2xl font-extrabold text-slate-800 mt-1">—</p>' +
                '<p id="melhorias-kpi-saldo-projetado-detalhe" class="text-xs text-slate-400 mt-1"></p></article>';
            painel.insertBefore(faixa, painel.firstChild);
        }
        if (!el('melhorias-detalhes')) {
            var detalhes = document.createElement('section');
            detalhes.id = 'melhorias-detalhes';
            detalhes.className = 'grid grid-cols-1 lg:grid-cols-2 gap-4';
            detalhes.appendChild(criarArtigo('Comparativo por categoria — atual vs. anterior', 'melhorias-comparativo'));
            detalhes.appendChild(criarArtigo('Acerto de contas do casal', 'melhorias-acerto'));
            detalhes.appendChild(criarArtigo('Projeção das faturas — próximos 2 meses', 'melhorias-faturas'));
            detalhes.appendChild(criarArtigo('Metas — alertas', 'melhorias-metas'));
            detalhes.appendChild(criarArtigo('Resumo do mês — fechamento', 'melhorias-fechamento'));
            var offline = criarArtigo('Sincronização offline', 'melhorias-offline');
            detalhes.appendChild(offline);
            painel.appendChild(detalhes);
            var botao = document.createElement('button');
            botao.type = 'button';
            botao.id = 'melhorias-botao-sincronizar';
            botao.className = 'mt-2 text-xs font-semibold text-emerald-600 hover:underline';
            botao.textContent = 'Sincronizar agora';
            botao.addEventListener('click', function () { sincronizarFilaOfflineAgora(); });
            el('melhorias-offline').appendChild(botao);
        }
        return true;
    }

    // ---------- renderização ----------
    function renderizarMelhorias() {
        try {
            if (!garantirSecoes()) return;
            var mes = mesSelecionado();
            if (!mes) return;
            var anterior = (typeof mesAnterior === 'function') ? mesAnterior(mes) : '';
            var transacoesMes = (typeof todasTransacoes !== 'undefined' ? todasTransacoes : [])
                .filter(function (item) { return (item.data_lancamento || '').startsWith(mes); });
            var transacoesAnterior = (typeof todasTransacoes !== 'undefined' ? todasTransacoes : [])
                .filter(function (item) { return anterior && (item.data_lancamento || '').startsWith(anterior); });
            var receitas = KPIs.somarPorTipo(transacoesMes, 'receita');
            var despesas = KPIs.somarPorTipo(transacoesMes, 'despesa');
            var planejamento = window.planejamentoMes || {};
            var orcamentos = (typeof orcamentosCategoria !== 'undefined' ? orcamentosCategoria : [])
                .filter(function (item) { return (item.mes_referencia || '').startsWith(mes); });
            var gastos = KPIs.gastosPorCategoria(transacoesMes);

            // 1. KPIs
            var poupanca = KPIs.calcularTaxaPoupanca(receitas, despesas);
            var kpiPoupanca = el('melhorias-kpi-poupanca');
            if (kpiPoupanca) kpiPoupanca.textContent = formatarPercentual(poupanca.taxa);
            var detalhePoupanca = el('melhorias-kpi-poupanca-detalhe');
            if (detalhePoupanca) detalhePoupanca.textContent = 'Saldo do mês: ' + formatarMoeda(poupanca.saldo);
            var gasto = KPIs.gastoVsPrevisto({
                despesasRealizadas: despesas,
                despesasPrevistas: planejamento.despesas_previstas,
                orcamentos: orcamentos,
                gastosPorCategoria: gastos
            });
            var kpiGasto = el('melhorias-kpi-gasto');
            if (kpiGasto) kpiGasto.textContent = formatarPercentual(gasto.percentual);
            var detalheGasto = el('melhorias-kpi-gasto-detalhe');
            if (detalheGasto) {
                detalheGasto.textContent = gasto.previsto > 0
                    ? formatarMoeda(gasto.realizado) + ' de ' + formatarMoeda(gasto.previsto) + ' previstos' +
                        (gasto.topEstouradas.length ? ' · Acima do limite: ' + gasto.topEstouradas.map(function (item) { return item.categoria; }).join(', ') : '')
                    : 'Sem despesas previstas no planejamento.';
            }
            var config = (typeof configuracaoFluxoCaixa !== 'undefined') ? configuracaoFluxoCaixa : {};
            var projecao = KPIs.saldoProjetadoFimMes({
                saldoBase: config.saldo_base,
                dataBase: config.data_base,
                mes: mes,
                transacoes: (typeof todasTransacoes !== 'undefined' ? todasTransacoes : []),
                contasAgendadas: (typeof contasAgendadas !== 'undefined' ? contasAgendadas : [])
            });
            var kpiSaldo = el('melhorias-kpi-saldo-projetado');
            if (kpiSaldo) {
                kpiSaldo.textContent = formatarMoeda(projecao.saldoProjetado);
                kpiSaldo.className = 'text-2xl font-extrabold mt-1 ' + (projecao.saldoProjetado < 0 ? 'text-rose-500' : 'text-slate-800');
            }
            var detalheSaldo = el('melhorias-kpi-saldo-projetado-detalhe');
            if (detalheSaldo) detalheSaldo.textContent = 'Saldo base: ' + formatarMoeda(projecao.saldoBase) + ' · inclui contas pendentes do mês.';

            // 2. Comparativo por categoria
            var comparativo = KPIs.comparativoMesAMes(gastos, KPIs.gastosPorCategoria(transacoesAnterior));
            var corpoComparativo = el('melhorias-comparativo');
            if (corpoComparativo) {
                if (!comparativo.length) {
                    corpoComparativo.innerHTML = '<p class="text-xs text-slate-400">Sem despesas neste mês.</p>';
                } else {
                    corpoComparativo.innerHTML = comparativo.slice(0, 8).map(function (item) {
                        var variacao = item.variacaoPercentual === null
                            ? 'categoria nova'
                            : (item.variacaoReais >= 0 ? '+' : '') + formatarPercentual(item.variacaoPercentual);
                        return '<div class="flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-0">' +
                            '<span class="font-medium text-slate-700">' + escapar(item.categoria) + '</span>' +
                            '<span class="text-xs text-slate-500">' + formatarMoeda(item.atual) + ' vs. ' + formatarMoeda(item.anterior) + ' · ' + escapar(variacao) + '</span></div>';
                    }).join('');
                }
            }

            // 3. Acerto de contas do casal
            var acerto = KPIs.acertoCasal({
                planejamento: planejamento,
                regrasRateio: (typeof regrasRateio !== 'undefined' ? regrasRateio : []),
                transacoes: transacoesMes
            });
            var corpoAcerto = el('melhorias-acerto');
            if (corpoAcerto) {
                corpoAcerto.innerHTML = acerto.quemDeve
                    ? '<p class="font-semibold text-slate-800">' + escapar(acerto.quemDeve) + ' deve ' + formatarMoeda(acerto.valor) + '.</p>' +
                        '<p class="text-xs text-slate-400 mt-1">Parte de Ewerton: ' + formatarMoeda(acerto.parteEwerton) + ' (pagou ' + formatarMoeda(acerto.pagoEwerton) + ') · ' +
                        'Parte de Blenda: ' + formatarMoeda(acerto.parteBlenda) + ' (pagou ' + formatarMoeda(acerto.pagoBlenda) + ').</p>'
                    : '<p class="text-slate-600">Contas em dia — ninguém deve nada neste mês.</p>';
            }

            // 4. Projeção das faturas
            var fatura = KPIs.projecaoFaturaCartao({
                mesAtual: mes,
                cartoes: (typeof cartoes !== 'undefined' ? cartoes : []),
                transacoes: (typeof todasTransacoes !== 'undefined' ? todasTransacoes : []),
                faturasMarcadas: (typeof faturasMarcadas !== 'undefined' ? faturasMarcadas : [])
            });
            var corpoFaturas = el('melhorias-faturas');
            if (corpoFaturas) {
                corpoFaturas.innerHTML = fatura.meses.map(function (item) {
                    var detalhe = item.porCartao.map(function (cartao) { return escapar(cartao.cartao) + ': ' + formatarMoeda(cartao.valor); }).join(' · ');
                    return '<p class="py-1 border-b border-slate-100 last:border-0"><span class="font-medium text-slate-700">' + escapar(item.mes) + '</span> — ' +
                        '<span class="font-bold text-indigo-600">' + formatarMoeda(item.total) + '</span>' +
                        (detalhe ? '<span class="block text-xs text-slate-400">' + detalhe + '</span>' : '') + '</p>';
                }).join('') +
                    '<p class="text-xs text-slate-400 mt-2">Total dos próximos 2 meses: ' + formatarMoeda(fatura.totalProximos2Meses) + '. Esse valor reduz o saldo projetado.</p>';
            }

            // 5. Alertas de metas
            var alertas = KPIs.alertaMetaAtrasada((typeof metasCompartilhadas !== 'undefined' ? metasCompartilhadas : []));
            var corpoMetas = el('melhorias-metas');
            if (corpoMetas) {
                var relevantes = alertas.filter(function (item) { return item.status !== 'no_prazo'; });
                if (!alertas.length) {
                    corpoMetas.innerHTML = '<p class="text-xs text-slate-400">Nenhuma meta cadastrada.</p>';
                } else if (!relevantes.length) {
                    corpoMetas.innerHTML = '<p class="text-slate-600">Todas as metas estão no prazo.</p>';
                } else {
                    corpoMetas.innerHTML = relevantes.map(function (item) {
                        if (item.status === 'atingida') return '<p class="text-emerald-600">✓ ' + escapar(item.nome) + ' — meta atingida.</p>';
                        if (item.status === 'sem_prazo') return '<p>' + escapar(item.nome) + ' — faltam ' + formatarMoeda(item.falta) + ' (sem prazo definido).</p>';
                        if (item.status === 'prazo_encerrado') return '<p class="text-rose-600 font-semibold">' + escapar(item.nome) + ' — prazo encerrado, faltam ' + formatarMoeda(item.falta) + '.</p>';
                        return '<p class="' + (item.status === 'atencao' ? 'text-amber-600 font-semibold' : '') + '">' + escapar(item.nome) + ' — faltam ' + formatarMoeda(item.falta) +
                            ' · aporte de ' + formatarMoeda(item.aporteSugerido) + '/mês por ' + item.mesesRestantes + ' mês(es).</p>';
                    }).join('');
                }
            }

            // 6. Resumo do mês (fechamento)
            var resumo = KPIs.resumoFechamento({ receitas: receitas, despesas: despesas, gastosPorCategoria: gastos });
            var corpoFechamento = el('melhorias-fechamento');
            if (corpoFechamento) {
                var fechado = (typeof mesFechado === 'function') ? mesFechado(mes) : false;
                corpoFechamento.innerHTML =
                    '<p>Receitas: <strong>' + formatarMoeda(resumo.receitas) + '</strong> · Despesas: <strong>' + formatarMoeda(resumo.despesas) + '</strong> · Saldo: <strong>' + formatarMoeda(resumo.saldo) + '</strong></p>' +
                    '<p class="text-xs text-slate-400">Taxa de poupança: ' + formatarPercentual(resumo.taxaPoupanca) + (fechado ? ' · Mês fechado.' : ' · Mês aberto.') + '</p>' +
                    (resumo.topCategorias.length
                        ? '<p class="mt-2 font-medium text-slate-700">Categorias que mais pesaram:</p>' +
                            resumo.topCategorias.map(function (item) { return '<p class="text-xs text-slate-500">' + escapar(item.categoria) + ' — ' + formatarMoeda(item.valor) + ' (' + formatarPercentual(item.percentual) + ' das despesas)</p>'; }).join('')
                        : '') +
                    '<p class="mt-2 text-slate-700"><strong>Decisão:</strong> ' + escapar(resumo.decisao) + '</p>';
            }

            // 7. Status da fila offline
            var corpoOffline = el('melhorias-offline');
            if (corpoOffline) {
                var pendentes = (Offline && Offline.temFilaOffline()) ? Offline.listarFilaOffline().length : 0;
                var texto = navigator.onLine
                    ? (pendentes > 0 ? pendentes + ' lançamento(s) aguardando sincronização.' : 'Sem lançamentos pendentes. Você está online.')
                    : 'Você está offline.' + (pendentes > 0 ? ' ' + pendentes + ' lançamento(s) guardado(s) na fila.' : ' Lançamentos novos serão guardados na fila.');
                var primeiroFilho = corpoOffline.firstChild;
                var paragrafo = document.createElement('p');
                paragrafo.textContent = texto;
                if (primeiroFilho) corpoOffline.insertBefore(paragrafo, primeiroFilho);
                else corpoOffline.appendChild(paragrafo);
                var paragrafos = corpoOffline.querySelectorAll('p');
                for (var i = 1; i < paragrafos.length; i++) paragrafos[i].remove();
            }
        } catch (erro) {
            console.error('Erro ao renderizar melhorias:', erro);
        }
    }

    // ---------- sincronização da fila offline ----------
    async function sincronizarFilaOfflineAgora() {
        if (!Offline || !navigator.onLine || !Offline.temFilaOffline()) return;
        try {
            var resultado = await Offline.sincronizarFilaOffline(async function (payload) {
                var resposta = await supabaseClient.from('transacoes').insert(payload);
                return !resposta.error;
            }, (typeof mesFechado === 'function' ? mesFechado : null));
            if (resultado.enviados > 0) {
                if (typeof carregarTransacoes === 'function') await carregarTransacoes();
                if (typeof carregarDadosCompartilhados === 'function') await carregarDadosCompartilhados();
                if (typeof atualizarDashboard === 'function') atualizarDashboard();
                if (typeof mostrarMensagem === 'function') mostrarMensagem(resultado.enviados + ' lançamento(s) offline sincronizado(s).');
            } else if (resultado.bloqueados > 0 && typeof mostrarMensagem === 'function') {
                mostrarMensagem('Alguns lançamentos offline são de meses fechados e ficaram na fila.', 'erro');
            }
            renderizarMelhorias();
        } catch (erro) {
            console.error('Erro ao sincronizar fila offline:', erro);
        }
    }

    // ---------- wraps (mesmo padrão do fim do app.js) ----------
    if (typeof atualizarDashboard === 'function') {
        var _atualizarDashboardAnterior = atualizarDashboard;
        atualizarDashboard = function () {
            _atualizarDashboardAnterior();
            renderizarMelhorias();
        };
    }

    if (typeof adicionarTransacao === 'function' && Offline) {
        var _adicionarTransacaoOriginal = adicionarTransacao;
        adicionarTransacao = async function (event) {
            // Edições e envios online seguem o fluxo original do app.js.
            if (navigator.onLine || transacaoEmEdicao !== null) return _adicionarTransacaoOriginal(event);
            // Offline + lançamento novo: monta os mesmos payloads do app.js
            // (dadosDoFormulario + aplicarRateio, um por parcela) e enfileira.
            event.preventDefault();
            if (typeof esconderMensagem === 'function') esconderMensagem();
            var valor = Number(document.getElementById('valor').value);
            var tipo = document.getElementById('tipo').value;
            var pagamentoParcelado = tipo === 'despesa' && document.getElementById('forma-pagamento').value === 'parcelado';
            var parcelas = Number(document.getElementById('parcelas').value);
            if (!Number.isFinite(valor) || valor <= 0) {
                mostrarMensagem('Informe um valor maior que zero.', 'erro');
                return;
            }
            if (pagamentoParcelado && (!Number.isInteger(parcelas) || parcelas < 2 || parcelas > 120)) {
                mostrarMensagem('Informe uma quantidade de parcelas entre 2 e 120.', 'erro');
                return;
            }
            var dataBase = document.getElementById('data-lancamento').value;
            if (typeof mesFechado === 'function' && mesFechado(mesDaData(dataBase))) {
                mostrarMensagem('Este mês está fechado e não permite alterações retroativas.', 'erro');
                return;
            }
            var botao = document.getElementById('botao-salvar');
            if (botao) { botao.disabled = true; botao.textContent = 'Salvando...'; }
            try {
                var quantidade = pagamentoParcelado ? parcelas : 1;
                var payload = Array.from({ length: quantidade }, function (_, indice) {
                    var data = adicionarMeses(dataBase, indice);
                    var transacao = Object.assign({}, dadosDoFormulario(data, pagamentoParcelado ? indice : null), { status_pagamento: 'pago' });
                    if (typeof mesFechado === 'function' && mesFechado(mesDaData(data))) throw new Error('O mês ' + mesDaData(data) + ' está fechado.');
                    return aplicarRateio(transacao);
                });
                Offline.enfileirarLancamentoOffline(payload);
                mostrarMensagem(quantidade > 1
                    ? quantidade + ' parcelas guardadas na fila offline. Serão enviadas quando a internet voltar.'
                    : 'Sem conexão: lançamento guardado na fila offline e será enviado quando a internet voltar.');
                if (typeof limparFormulario === 'function') limparFormulario();
                renderizarMelhorias();
            } catch (erro) {
                console.error('Erro ao guardar lançamento offline:', erro);
                mostrarMensagem('Não foi possível guardar o lançamento offline. ' + (erro && erro.message ? erro.message : ''), 'erro');
            } finally {
                if (botao) { botao.disabled = false; botao.textContent = 'Salvar lançamento'; }
            }
        };
    }

    // Sincroniza quando a conexão voltar (o app.js já avisa, aqui a gente envia).
    window.addEventListener('online', function () { sincronizarFilaOfflineAgora(); });
    if (navigator.serviceWorker && navigator.serviceWorker.addEventListener) {
        navigator.serviceWorker.addEventListener('message', function (event) {
            if (event.data && event.data.tipo === 'financas-casal-sync') sincronizarFilaOfflineAgora();
        });
    }
    // Uma tentativa inicial, depois que o app já carregou os dados.
    setTimeout(function () { sincronizarFilaOfflineAgora(); }, 5000);

    window.CasalFinancasMelhorias = { renderizarMelhorias: renderizarMelhorias, sincronizarFilaOfflineAgora: sincronizarFilaOfflineAgora };
    renderizarMelhorias();
})();
