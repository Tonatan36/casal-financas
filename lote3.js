// lote3.js — Ideias do Sure no Casal Finanças (lote 3).
// Carregado DEPOIS de lote2.js. Não altera lógica nem dados existentes:
// só lê o que o app já carregou (todasTransacoes, contasAgendadas,
// metasCompartilhadas, dividas e configuracaoFluxoCaixa) e mostra:
// 1) quanto a gente tem hoje (conta + guardado nas metas - dívidas);
// 2) para onde foi o dinheiro do mês (barras leves, sem biblioteca);
// 3) gasto do mês comparado com o mês passado;
// 4) contas com urgência clara (atrasada / vence hoje / a vencer / paga);
// 5) metas do casal com barra de progresso.
// Sem IA, sem conexão com banco, sem cripto e sem outras moedas.
(function () {
    'use strict';

    function el(id) { return document.getElementById(id); }
    function numero(v) { var n = Number(v); return Number.isFinite(n) ? n : 0; }
    function moedaFmt(v) {
        try { if (typeof moeda !== 'undefined' && moeda && moeda.format) return moeda.format(numero(v)); } catch (e) {}
        return 'R$ ' + numero(v).toFixed(2).replace('.', ',');
    }
    function escapar(t) {
        return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function hojeISO() {
        if (typeof dataLocalISO === 'function') return dataLocalISO();
        var d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function mesSelecionado() {
        var input = el('mes-filtro');
        return (input && input.value) || hojeISO().slice(0, 7);
    }
    function mesAnteriorDe(mes) {
        var p = String(mes || '').split('-');
        var ano = Number(p[0]), m = Number(p[1]);
        if (!ano || !m) return '';
        m--; if (m === 0) { m = 12; ano--; }
        return ano + '-' + String(m).padStart(2, '0');
    }
    function lista(nome) {
        try {
            var v = { todasTransacoes: typeof todasTransacoes !== 'undefined' ? todasTransacoes : null,
                      contasAgendadas: typeof contasAgendadas !== 'undefined' ? contasAgendadas : null,
                      metasCompartilhadas: typeof metasCompartilhadas !== 'undefined' ? metasCompartilhadas : null,
                      dividas: typeof dividas !== 'undefined' ? dividas : null }[nome];
            return Array.isArray(v) ? v : [];
        } catch (e) { return []; }
    }

    // ---------- funções puras (testáveis) ----------
    function patrimonio(opcoes) {
        opcoes = opcoes || {};
        var saldoBase = numero(opcoes.saldoBase);
        var dataBase = opcoes.dataBase || '';
        var mes = opcoes.mes || '';
        var conta = saldoBase, variacaoMes = 0;
        (opcoes.transacoes || []).forEach(function (item) {
            var data = (item && item.data_lancamento) || '';
            var sinal = item && item.tipo === 'receita' ? 1 : -1;
            if (!dataBase || data > dataBase) conta += sinal * numero(item && item.valor);
            if (mes && data.startsWith(mes)) variacaoMes += sinal * numero(item && item.valor);
        });
        var guardado = (opcoes.metas || []).reduce(function (s, m) { return s + numero(m && m.valor_atual); }, 0);
        var dividasTotal = (opcoes.dividas || []).reduce(function (s, d) { return s + numero(d && d.saldo_devedor); }, 0);
        return { conta: conta, guardado: guardado, dividas: dividasTotal,
                 total: conta + guardado - dividasTotal, variacaoMes: variacaoMes };
    }

    function fluxoMes(transacoes, mes) {
        var entrou = 0, saiu = 0, porCategoria = {};
        (transacoes || []).forEach(function (item) {
            if (!item || !(item.data_lancamento || '').startsWith(mes)) return;
            if (item.tipo === 'receita') entrou += numero(item.valor);
            else {
                saiu += numero(item.valor);
                var cat = item.categoria || 'Outros';
                porCategoria[cat] = (porCategoria[cat] || 0) + numero(item.valor);
            }
        });
        var categorias = Object.keys(porCategoria).map(function (cat) {
            return { categoria: cat, valor: porCategoria[cat],
                     percentual: saiu > 0 ? (porCategoria[cat] / saiu) * 100 : 0 };
        }).sort(function (a, b) { return b.valor - a.valor; });
        return { entrou: entrou, saiu: saiu, sobrou: entrou - saiu, categorias: categorias };
    }

    function compararGasto(transacoes, mes) {
        var anterior = mesAnteriorDe(mes), atual = 0, passado = 0;
        (transacoes || []).forEach(function (item) {
            if (!item || item.tipo === 'receita') return;
            var data = item.data_lancamento || '';
            if (data.startsWith(mes)) atual += numero(item.valor);
            else if (anterior && data.startsWith(anterior)) passado += numero(item.valor);
        });
        return { atual: atual, anterior: passado, mesAnterior: anterior,
                 percentual: passado > 0 ? ((atual - passado) / passado) * 100 : null };
    }

    function estadoContas(contas, hoje) {
        var ordem = { atrasada: 0, hoje: 1, a_vencer: 2, paga: 3 };
        return (contas || []).filter(function (c) { return c && c.data_vencimento; }).map(function (c) {
            var estado = c.pago ? 'paga'
                : c.data_vencimento < hoje ? 'atrasada'
                : c.data_vencimento === hoje ? 'hoje' : 'a_vencer';
            return { descricao: c.descricao || 'Conta', valor: numero(c.valor),
                     vencimento: c.data_vencimento, estado: estado };
        }).sort(function (a, b) {
            return ordem[a.estado] - ordem[b.estado] ||
                (a.vencimento < b.vencimento ? -1 : a.vencimento > b.vencimento ? 1 : 0);
        });
    }

    function progressoMetas(metas) {
        return (metas || []).map(function (m) {
            var atual = numero(m && m.valor_atual), alvo = numero(m && m.valor_alvo);
            var pct = alvo > 0 ? Math.min(100, Math.max(0, (atual / alvo) * 100)) : 0;
            return { nome: (m && m.nome) || 'Meta', atual: atual, alvo: alvo,
                     percentual: pct, falta: Math.max(0, alvo - atual) };
        }).sort(function (a, b) { return b.percentual - a.percentual; });
    }

    // ---------- tela ----------
    var ROTULO_ESTADO = {
        atrasada: ['🔴 Atrasada', 'bg-rose-50 text-rose-700'],
        hoje: ['🟠 Vence hoje', 'bg-amber-50 text-amber-700'],
        a_vencer: ['🔵 A vencer', 'bg-sky-50 text-sky-700'],
        paga: ['🟢 Paga', 'bg-emerald-50 text-emerald-700']
    };
    function dataBR(iso) { return String(iso || '').split('-').reverse().join('/'); }
    function barra(percentual, cor) {
        var pct = Math.min(100, Math.max(0, numero(percentual)));
        return '<div class="h-3 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuenow="' + Math.round(pct) + '" aria-valuemin="0" aria-valuemax="100">' +
            '<div class="h-full rounded-full ' + cor + '" style="width:' + pct.toFixed(1) + '%"></div></div>';
    }

    function garantirSecao() {
        var painel = el('painel-dashboard');
        if (!painel) return false;
        if (!el('lote3-sure')) {
            var secao = document.createElement('section');
            secao.id = 'lote3-sure';
            secao.className = 'bg-white rounded-2xl shadow-sm border border-slate-100 p-4 space-y-5';
            secao.innerHTML =
                '<div><p class="text-sm text-slate-500">Quanto a gente tem hoje</p>' +
                '<p id="lote3-total" class="text-3xl font-extrabold text-slate-800 leading-tight"></p>' +
                '<p id="lote3-total-detalhe" class="text-sm text-slate-600 mt-1"></p></div>' +
                '<div><h3 class="font-bold text-slate-800 mb-2">Para onde foi o dinheiro do mês</h3>' +
                '<div id="lote3-fluxo" class="space-y-2"></div>' +
                '<p id="lote3-comparar" class="text-sm text-slate-700 mt-3"></p></div>' +
                '<div><h3 class="font-bold text-slate-800 mb-2">Contas</h3>' +
                '<div id="lote3-contas" class="space-y-2"></div></div>' +
                '<div><h3 class="font-bold text-slate-800 mb-2">Metas do casal</h3>' +
                '<div id="lote3-metas" class="space-y-3"></div></div>';
            var lote1 = el('lote1-mes-5s');
            if (lote1 && lote1.parentNode === painel && lote1.nextSibling) painel.insertBefore(secao, lote1.nextSibling);
            else if (lote1 && lote1.parentNode === painel) painel.appendChild(secao);
            else painel.insertBefore(secao, painel.firstChild);
        }
        return true;
    }

    function renderizar() {
        try {
            if (!garantirSecao()) return;
            var mes = mesSelecionado();
            var transacoes = lista('todasTransacoes');
            var config = (typeof configuracaoFluxoCaixa !== 'undefined' && configuracaoFluxoCaixa) ? configuracaoFluxoCaixa : {};

            var pat = patrimonio({ saldoBase: config.saldo_base, dataBase: config.data_base, mes: mes,
                transacoes: transacoes, metas: lista('metasCompartilhadas'), dividas: lista('dividas') });
            el('lote3-total').textContent = moedaFmt(pat.total);
            el('lote3-total').className = 'text-3xl font-extrabold leading-tight ' + (pat.total < 0 ? 'text-rose-500' : 'text-slate-800');
            el('lote3-total-detalhe').innerHTML =
                'Na conta ' + moedaFmt(pat.conta) + ' + guardado nas metas ' + moedaFmt(pat.guardado) +
                ' − dívidas ' + moedaFmt(pat.dividas) + '.<br>' +
                (pat.variacaoMes >= 0 ? '📈 Neste mês vocês estão <strong>' + moedaFmt(pat.variacaoMes) + ' para frente</strong>.'
                                      : '📉 Neste mês vocês estão <strong>' + moedaFmt(Math.abs(pat.variacaoMes)) + ' para trás</strong>.');

            var fluxo = fluxoMes(transacoes, mes);
            el('lote3-fluxo').innerHTML =
                '<p class="text-sm text-slate-700">Entrou <strong class="text-emerald-600">' + moedaFmt(fluxo.entrou) +
                '</strong> · Saiu <strong class="text-rose-500">' + moedaFmt(fluxo.saiu) +
                '</strong> · Sobrou <strong>' + moedaFmt(fluxo.sobrou) + '</strong></p>' +
                (fluxo.categorias.length ? fluxo.categorias.slice(0, 6).map(function (c) {
                    return '<div><div class="flex justify-between gap-2 text-sm"><span class="font-medium text-slate-700">' +
                        escapar(c.categoria) + '</span><span class="text-slate-500">' + moedaFmt(c.valor) +
                        ' (' + Math.round(c.percentual) + '%)</span></div>' + barra(c.percentual, 'bg-emerald-500') + '</div>';
                }).join('') : '<p class="text-sm text-slate-400">Nenhum gasto lançado neste mês ainda.</p>');

            var comp = compararGasto(transacoes, mes);
            el('lote3-comparar').innerHTML = comp.percentual === null
                ? 'Sem gasto no mês passado para comparar.'
                : (comp.percentual <= 0
                    ? '✅ Vocês gastaram <strong>' + Math.abs(Math.round(comp.percentual)) + '% menos</strong> que no mês passado (' +
                      moedaFmt(comp.atual) + ' contra ' + moedaFmt(comp.anterior) + ').'
                    : '⚠️ Vocês gastaram <strong>' + Math.round(comp.percentual) + '% mais</strong> que no mês passado (' +
                      moedaFmt(comp.atual) + ' contra ' + moedaFmt(comp.anterior) + ').');

            var contas = estadoContas(lista('contasAgendadas'), hojeISO())
                .filter(function (c) { return c.estado !== 'paga' || c.vencimento.startsWith(mes); })
                .slice(0, 6);
            el('lote3-contas').innerHTML = contas.length ? contas.map(function (c) {
                var rot = ROTULO_ESTADO[c.estado];
                return '<div class="flex items-center justify-between gap-2 min-h-[52px] bg-slate-50 rounded-2xl px-3 py-2">' +
                    '<div class="min-w-0"><p class="font-semibold text-slate-800 truncate">' + escapar(c.descricao) + '</p>' +
                    '<p class="text-sm text-slate-500">' + moedaFmt(c.valor) + ' · ' + dataBR(c.vencimento) + '</p></div>' +
                    '<span class="shrink-0 text-sm font-bold px-3 py-2 rounded-full ' + rot[1] + '">' + rot[0] + '</span></div>';
            }).join('') : '<p class="text-sm text-slate-400">Nenhuma conta por aqui.</p>';

            var metas = progressoMetas(lista('metasCompartilhadas'));
            el('lote3-metas').innerHTML = metas.length ? metas.map(function (m) {
                return '<div><div class="flex justify-between gap-2 text-sm"><span class="font-semibold text-slate-800">' +
                    escapar(m.nome) + '</span><span class="text-slate-500">' + Math.round(m.percentual) + '%</span></div>' +
                    barra(m.percentual, 'bg-indigo-500') +
                    '<p class="text-sm text-slate-500 mt-1">' + moedaFmt(m.atual) + ' de ' + moedaFmt(m.alvo) +
                    (m.falta > 0 ? ' · faltam ' + moedaFmt(m.falta) : ' · meta alcançada 🎉') + '</p></div>';
            }).join('') : '<p class="text-sm text-slate-400">Nenhuma meta cadastrada ainda.</p>';
        } catch (e) { /* lote 3 nunca quebra o painel */ }
    }

    if (typeof atualizarDashboard === 'function') {
        var _anterior = atualizarDashboard;
        atualizarDashboard = function () { _anterior(); renderizar(); };
    }
    document.addEventListener('DOMContentLoaded', renderizar);
    setTimeout(renderizar, 1000);

    window.CasalFinancasLote3 = { patrimonio: patrimonio, fluxoMes: fluxoMes,
        compararGasto: compararGasto, estadoContas: estadoContas,
        progressoMetas: progressoMetas, renderizar: renderizar };
})();
