// lote1.js — Facilidade de uso (lote 1) do Casal Finanças.
// Carregado DEPOIS de app.js, kpis.js, offline-queue.js e melhorias.js.
// Não altera os arquivos existentes: acrescenta no topo do painel o
// "Mês em 5 segundos", favoritos de 1 toque e lançamento rápido de 3 toques,
// reaproveitando o formulário e o salvar atuais (rateio, offline e Realtime
// continuam pelo mesmo caminho). O modal completo de 12 operações continua
// acessível pelo botão "+ Nova operação".
(function () {
    'use strict';

    var CATEGORIAS = [
        ['Moradia', '🏠'], ['Alimentação', '🛒'], ['Transporte', '🚗'],
        ['Saúde', '💊'], ['Educação', '📚'], ['Lazer', '🎉'],
        ['Contas', '⚡'], ['Compras', '🛍️'], ['Outros', '📦']
    ];
    var estado = { tipo: 'despesa', categoria: 'Alimentação', responsavel: 'Casal' };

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
    function transacoes() { return (typeof todasTransacoes !== 'undefined' && Array.isArray(todasTransacoes)) ? todasTransacoes : []; }
    function contas() { return (typeof contasAgendadas !== 'undefined' && Array.isArray(contasAgendadas)) ? contasAgendadas : []; }

    // ---------- favoritos: derivados dos lançamentos reais ----------
    function favoritos(lista, limite) {
        var mapa = {};
        (lista || []).forEach(function (item) {
            if (!item || !item.descricao) return;
            var chave = String(item.descricao).trim().toLowerCase() + '|' + (item.categoria || 'Outros') + '|' + (item.tipo || 'despesa');
            if (!mapa[chave]) mapa[chave] = { descricao: String(item.descricao).trim(), categoria: item.categoria || 'Outros', tipo: item.tipo || 'despesa', responsavel: item.responsavel || 'Casal', valor: numero(item.valor), vezes: 0, ultima: '' };
            mapa[chave].vezes++;
            if ((item.data_lancamento || '') >= mapa[chave].ultima) {
                mapa[chave].ultima = item.data_lancamento || '';
                mapa[chave].valor = numero(item.valor);
                mapa[chave].responsavel = item.responsavel || mapa[chave].responsavel;
            }
        });
        return Object.values(mapa)
            .sort(function (a, b) { return b.vezes - a.vezes || (a.ultima < b.ultima ? 1 : -1); })
            .slice(0, limite || 6);
    }

    function contasVencendo(lista, hoje, dias) {
        var limite = new Date(hoje + 'T12:00:00');
        limite.setDate(limite.getDate() + (dias == null ? 3 : dias));
        var limiteISO = limite.getFullYear() + '-' + String(limite.getMonth() + 1).padStart(2, '0') + '-' + String(limite.getDate()).padStart(2, '0');
        return (lista || []).filter(function (c) {
            return c && !c.pago && c.data_vencimento && c.data_vencimento <= limiteISO;
        }).sort(function (a, b) { return a.data_vencimento < b.data_vencimento ? -1 : 1; });
    }

    // ---------- seção no topo do painel ----------
    function garantirSecao() {
        var painel = el('painel-dashboard');
        if (!painel) return false;
        if (!el('lote1-mes-5s')) {
            var secao = document.createElement('section');
            secao.id = 'lote1-mes-5s';
            secao.className = 'bg-white rounded-2xl shadow-sm border border-slate-100 p-4 space-y-4';
            secao.innerHTML =
                '<div class="flex items-center justify-between gap-2">' +
                '<h2 class="font-bold text-slate-800">Mês em 5 segundos</h2>' +
                '<button type="button" id="lote1-detalhes" class="text-xs font-semibold text-emerald-600">ver detalhes</button></div>' +
                '<div id="lote1-cards" class="grid grid-cols-2 md:grid-cols-4 gap-3"></div>' +
                '<p id="lote1-acerto" class="text-sm text-slate-700"></p>' +
                '<p id="lote1-vencendo" class="text-sm text-slate-700"></p>' +
                '<div><p class="text-xs font-semibold text-slate-500 mb-2">Favoritos — 1 toque, só ajustar o valor</p>' +
                '<div id="lote1-favoritos" class="flex flex-wrap gap-2"></div></div>' +
                '<button type="button" id="lote1-abrir-rapido" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base py-3.5 rounded-2xl shadow-sm">+ Lançar rápido</button>';
            painel.insertBefore(secao, painel.firstChild);
            el('lote1-abrir-rapido').addEventListener('click', function () { abrirRapido(); });
            el('lote1-detalhes').addEventListener('click', alternarDetalhes);
        }
        return true;
    }

    function alternarDetalhes() {
        var painel = el('painel-dashboard');
        var secao = el('lote1-mes-5s');
        if (!painel || !secao) return;
        var escondido = painel.dataset.lote1Detalhes === 'oculto';
        Array.prototype.forEach.call(painel.children, function (filho) {
            if (filho !== secao) filho.classList.toggle('hidden', !escondido);
        });
        painel.dataset.lote1Detalhes = escondido ? 'visivel' : 'oculto';
        el('lote1-detalhes').textContent = escondido ? 'ocultar detalhes' : 'ver detalhes';
    }

    function cartao(rotulo, valor, cor) {
        return '<div class="bg-slate-50 rounded-2xl p-3"><p class="text-xs text-slate-500">' + rotulo +
            '</p><p class="text-lg font-extrabold ' + cor + '">' + moedaFmt(valor) + '</p></div>';
    }

    function renderizar() {
        try {
            if (!garantirSecao()) return;
            var mes = mesSelecionado();
            var doMes = transacoes().filter(function (i) { return (i.data_lancamento || '').startsWith(mes); });
            var entrou = doMes.filter(function (i) { return i.tipo === 'receita'; }).reduce(function (s, i) { return s + numero(i.valor); }, 0);
            var saiu = doMes.filter(function (i) { return i.tipo === 'despesa'; }).reduce(function (s, i) { return s + numero(i.valor); }, 0);
            el('lote1-cards').innerHTML =
                cartao('Entrou', entrou, 'text-emerald-600') +
                cartao('Saiu', saiu, 'text-rose-500') +
                cartao('Sobra', entrou - saiu, (entrou - saiu) < 0 ? 'text-rose-500' : 'text-slate-800') +
                cartao('Lançamentos', doMes.length, 'text-slate-800').replace(/R\$\s?/, '');

            var KPIs = window.CasalFinancasKPIs;
            if (KPIs && KPIs.acertoCasal) {
                var acerto = KPIs.acertoCasal({
                    planejamento: window.planejamentoMes || {},
                    regrasRateio: (typeof regrasRateio !== 'undefined' ? regrasRateio : []),
                    transacoes: doMes
                });
                el('lote1-acerto').innerHTML = acerto.quemDeve
                    ? '🤝 <strong>' + escapar(acerto.quemDeve) + ' deve ' + moedaFmt(acerto.valor) + '</strong> para acertar o mês.'
                    : '🤝 Contas em dia — ninguém deve nada neste mês.';
            }

            var vencendo = contasVencendo(contas(), hojeISO(), 3);
            el('lote1-vencendo').innerHTML = vencendo.length
                ? '⏰ <strong>Vencendo em até 3 dias:</strong> ' + vencendo.slice(0, 4).map(function (c) {
                    return escapar(c.descricao) + ' (' + moedaFmt(c.valor) + ', ' + escapar(String(c.data_vencimento).split('-').reverse().join('/')) + ')';
                }).join(' · ')
                : '⏰ Nenhuma conta vencendo nos próximos 3 dias.';

            var favs = favoritos(transacoes(), 6);
            var caixa = el('lote1-favoritos');
            caixa.innerHTML = favs.length ? '' : '<span class="text-xs text-slate-400">Lance algumas vezes que os favoritos aparecem aqui.</span>';
            favs.forEach(function (fav) {
                var botao = document.createElement('button');
                botao.type = 'button';
                botao.className = 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-sm px-3.5 py-2.5 rounded-full';
                botao.textContent = fav.descricao + ' · ' + moedaFmt(fav.valor);
                botao.addEventListener('click', function () { abrirRapido(fav); });
                caixa.appendChild(botao);
            });
        } catch (erro) {
            console.error('Erro ao renderizar lote 1:', erro);
        }
    }

    // ---------- lançamento rápido de 3 toques ----------
    function garantirModal() {
        if (el('lote1-modal')) return;
        var fundo = document.createElement('div');
        fundo.id = 'lote1-modal';
        fundo.className = 'fixed inset-0 z-50 hidden items-end sm:items-center justify-center bg-slate-900/50 p-3';
        fundo.innerHTML =
            '<div class="bg-white rounded-3xl w-full max-w-md p-5 space-y-4 max-h-[92vh] overflow-y-auto">' +
            '<div class="flex items-center justify-between"><h2 class="font-bold text-slate-800 text-lg">Lançar rápido</h2>' +
            '<button type="button" id="lote1-fechar" class="text-slate-400 font-bold px-2">✕</button></div>' +
            '<div class="grid grid-cols-2 gap-2">' +
            '<button type="button" data-lote1-tipo="despesa" class="lote1-tipo py-2.5 rounded-xl font-bold">Saiu</button>' +
            '<button type="button" data-lote1-tipo="receita" class="lote1-tipo py-2.5 rounded-xl font-bold">Entrou</button></div>' +
            '<label class="block"><span class="text-xs font-semibold text-slate-500">Valor (R$)</span>' +
            '<input id="lote1-valor" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00" class="mt-1 w-full text-2xl font-extrabold border border-slate-200 rounded-2xl px-4 py-3"></label>' +
            '<div><p class="text-xs font-semibold text-slate-500 mb-2">Categoria</p>' +
            '<div id="lote1-categorias" class="grid grid-cols-3 gap-2"></div></div>' +
            '<input id="lote1-descricao" type="text" placeholder="Descrição (opcional)" class="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm">' +
            '<div class="grid grid-cols-3 gap-2">' +
            ['Ewerton', 'Blenda', 'Casal'].map(function (nome) {
                return '<button type="button" data-lote1-responsavel="' + nome + '" class="lote1-responsavel py-2.5 rounded-xl font-semibold text-sm">' + nome + '</button>';
            }).join('') + '</div>' +
            '<label class="block text-xs font-semibold text-slate-500">Data' +
            '<input id="lote1-data" type="date" class="mt-1 w-full border border-slate-200 rounded-2xl px-4 py-2.5 text-sm"></label>' +
            '<button type="button" id="lote1-salvar" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base py-3.5 rounded-2xl">Salvar</button>' +
            '<p class="text-center text-xs text-slate-400">Precisa de parcelas, cartão ou outra operação? Use “+ Nova operação”.</p>' +
            '</div>';
        document.body.appendChild(fundo);

        var grade = el('lote1-categorias');
        CATEGORIAS.forEach(function (par) {
            var botao = document.createElement('button');
            botao.type = 'button';
            botao.dataset.lote1Categoria = par[0];
            botao.className = 'lote1-categoria py-3 rounded-2xl font-semibold text-sm';
            botao.textContent = par[1] + ' ' + par[0];
            botao.addEventListener('click', function () { estado.categoria = par[0]; pintarSelecoes(); });
            grade.appendChild(botao);
        });
        fundo.querySelectorAll('[data-lote1-tipo]').forEach(function (botao) {
            botao.addEventListener('click', function () { estado.tipo = botao.dataset.lote1Tipo; pintarSelecoes(); });
        });
        fundo.querySelectorAll('[data-lote1-responsavel]').forEach(function (botao) {
            botao.addEventListener('click', function () { estado.responsavel = botao.dataset.lote1Responsavel; pintarSelecoes(); });
        });
        el('lote1-fechar').addEventListener('click', fecharRapido);
        fundo.addEventListener('click', function (e) { if (e.target === fundo) fecharRapido(); });
        el('lote1-salvar').addEventListener('click', salvarRapido);
    }

    function pintarSelecoes() {
        document.querySelectorAll('.lote1-tipo').forEach(function (b) {
            var ativo = b.dataset.lote1Tipo === estado.tipo;
            b.className = 'lote1-tipo py-2.5 rounded-xl font-bold ' + (ativo ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600');
        });
        document.querySelectorAll('.lote1-categoria').forEach(function (b) {
            var ativo = b.dataset.lote1Categoria === estado.categoria;
            b.className = 'lote1-categoria py-3 rounded-2xl font-semibold text-sm ' + (ativo ? 'bg-emerald-600 text-white' : 'bg-slate-50 text-slate-700');
        });
        document.querySelectorAll('.lote1-responsavel').forEach(function (b) {
            var ativo = b.dataset.lote1Responsavel === estado.responsavel;
            b.className = 'lote1-responsavel py-2.5 rounded-xl font-semibold text-sm ' + (ativo ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600');
        });
    }

    function abrirRapido(fav) {
        garantirModal();
        estado.tipo = fav ? fav.tipo : 'despesa';
        estado.categoria = fav ? fav.categoria : (localStorage.getItem('lote1-categoria') || 'Alimentação');
        estado.responsavel = fav ? fav.responsavel : (localStorage.getItem('lote1-responsavel') || 'Casal');
        el('lote1-valor').value = fav ? numero(fav.valor).toFixed(2) : '';
        el('lote1-descricao').value = fav ? fav.descricao : '';
        el('lote1-data').value = hojeISO();
        pintarSelecoes();
        var modal = el('lote1-modal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        setTimeout(function () { el('lote1-valor').focus(); el('lote1-valor').select(); }, 50);
    }

    function fecharRapido() {
        var modal = el('lote1-modal');
        if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
    }

    async function salvarRapido() {
        var valor = numero(el('lote1-valor').value);
        if (!Number.isFinite(valor) || valor <= 0) {
            if (typeof mostrarMensagem === 'function') mostrarMensagem('Informe um valor maior que zero.', 'erro');
            el('lote1-valor').focus();
            return;
        }
        // Reaproveita o formulário atual: mesmo salvar, rateio e fila offline.
        var definir = function (id, v) { var campo = el(id); if (campo) campo.value = v; };
        definir('descricao', el('lote1-descricao').value.trim() || estado.categoria);
        definir('valor', valor.toFixed(2));
        definir('tipo', estado.tipo);
        definir('data-lancamento', el('lote1-data').value || hojeISO());
        definir('categoria', estado.categoria);
        definir('responsavel', estado.responsavel);
        definir('forma-pagamento', 'a_vista');
        definir('parcelas', '1');
        localStorage.setItem('lote1-categoria', estado.categoria);
        localStorage.setItem('lote1-responsavel', estado.responsavel);
        fecharRapido();
        if (typeof adicionarTransacao === 'function') {
            await adicionarTransacao({ preventDefault: function () {} });
        }
        renderizar();
    }

    // ---------- ligação com o painel ----------
    if (typeof atualizarDashboard === 'function') {
        var _atualizarAnterior = atualizarDashboard;
        atualizarDashboard = function () {
            _atualizarAnterior();
            renderizar();
        };
    }
    document.addEventListener('DOMContentLoaded', renderizar);
    setTimeout(renderizar, 800);

    window.CasalFinancasLote1 = { favoritos: favoritos, contasVencendo: contasVencendo, renderizar: renderizar, abrirRapido: abrirRapido };
})();
