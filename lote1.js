// lote1.js — Facilidade de uso (lote 1) do Casal Finanças.
// Carregado DEPOIS de app.js, kpis.js, offline-queue.js e melhorias.js.
// Não altera os arquivos existentes: acrescenta no topo do painel o
// "Mês em 5 segundos", favoritos de 1 toque e lançamento rápido de 3 toques,
// Mobile intuitivo: botão fixo no polegar, modal como folha de baixo,
// alvos de toque grandes, safe-area e números grandes no celular.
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
    var estado = { tipo: 'despesa', categoria: 'Alimentação', responsavel: 'Casal', forma: 'pix', cartao: '', parcelas: 1 };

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


    // ---------- foto da nota: heurísticas puras (testáveis) ----------
    function semAcento(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
    function valorBR(t) {
        var m = String(t || '').replace(/\s/g, '').match(/(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/);
        return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : 0;
    }
    function categoriaDoLugar(texto) {
        var t = semAcento(texto);
        if (/(mercado|supermercado|atacadao|atacarejo|mercearia|hortifruti|padaria|restaurante|lanchonete|pizzaria|hamburgueria|acai|ifood)/.test(t)) return 'Alimentação';
        if (/(posto|combustivel|gasolina|etanol|diesel|auto posto)/.test(t)) return 'Transporte';
        if (/(farmacia|drogaria|clinica|hospital|laboratorio)/.test(t)) return 'Saúde';
        if (/(escola|faculdade|curso|livraria|papelaria)/.test(t)) return 'Educação';
        if (/(cinema|teatro|show|parque)/.test(t)) return 'Lazer';
        if (/(loja|shopping|magazine|calcados|roupas|eletronicos)/.test(t)) return 'Compras';
        return '';
    }
    function extrairCupom(texto) {
        var linhas = String(texto || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
        var junto = semAcento(texto);
        var valor = 0, candidatos = [];
        linhas.forEach(function (linha) {
            var l = semAcento(linha), v = valorBR(linha);
            if (!v) return;
            if (/(total|valor a pagar|valor pago|total rs|vl total)/.test(l) && !/(subtotal|troco|desconto|itens)/.test(l)) candidatos.push(v);
        });
        if (candidatos.length) valor = Math.max.apply(null, candidatos);
        else {
            var todos = linhas.filter(function (l) { return !/(troco|desconto)/.test(semAcento(l)); }).map(valorBR).filter(Boolean);
            if (todos.length) valor = Math.max.apply(null, todos);
        }
        var data = '';
        var md = String(texto || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
        if (md && +md[1] >= 1 && +md[1] <= 31 && +md[2] >= 1 && +md[2] <= 12) data = md[3] + '-' + md[2] + '-' + md[1];
        var lugar = '';
        for (var i = 0; i < Math.min(linhas.length, 6); i++) {
            var l2 = linhas[i];
            if (/[A-Za-zÀ-ÿ]{3,}/.test(l2) && !/(cnpj|cpf|cupom|documento|extrato|nota fiscal|consumidor|endereco|telefone|fone)/i.test(semAcento(l2)) && !/^\d/.test(l2)) { lugar = l2.replace(/\s+/g, ' ').slice(0, 60); break; }
        }
        var forma = '';
        if (/\bpix\b/.test(junto)) forma = 'pix';
        else if (/(credito|cartao de credito|cred\.|visa|mastercard|master card|elo|hipercard|amex)/.test(junto) && !/debito/.test(junto)) forma = 'credito';
        else if (/(debito|cartao de debito|deb\.)/.test(junto)) forma = 'debito';
        else if (/(dinheiro|especie)/.test(junto)) forma = 'dinheiro';
        if (/(credito)/.test(junto)) forma = 'credito';
        if (/(debito)/.test(junto) && forma !== 'credito') forma = 'debito';
        var bandeira = '';
        ['visa', 'mastercard', 'elo', 'hipercard', 'amex', 'diners'].forEach(function (b) { if (!bandeira && junto.indexOf(b) >= 0) bandeira = b === 'mastercard' ? 'Mastercard' : b.charAt(0).toUpperCase() + b.slice(1); });
        if (!bandeira && /master card/.test(junto)) bandeira = 'Mastercard';
        var finalCartao = '';
        var mf = String(texto || '').match(/(?:\*{2,}|x{2,}|•{2,}|final[:\s]*|terminado em\s*)(\d{4})\b/i);
        if (mf) finalCartao = mf[1];
        var parcelas = forma === 'credito' ? 1 : 1;
        var mp = junto.match(/(?:parcelado em|em|parcelas?[:\s]*)\s*(\d{1,2})\s*(?:x|parcelas?)/) || junto.match(/(\d{1,2})\s*x\s*(?:de|sem juros|rs)/);
        if (mp && +mp[1] >= 1 && +mp[1] <= 24) { parcelas = +mp[1]; if (parcelas > 1) forma = 'credito'; }
        return { valor: valor, data: data, lugar: lugar, descricao: lugar, categoria: categoriaDoLugar(lugar + ' ' + texto), forma: forma, bandeira: bandeira, finalCartao: finalCartao, parcelas: parcelas };
    }
    function casarCartao(lista, bandeira, finalCartao) {
        var achados = (lista || []).filter(function (c) {
            var nome = semAcento(c && c.nome);
            return (bandeira && nome.indexOf(semAcento(bandeira)) >= 0) || (finalCartao && nome.indexOf(finalCartao) >= 0);
        });
        return achados.length === 1 ? achados[0].nome : '';
    }
    function cartoesCadastrados() { return (typeof cartoes !== 'undefined' && Array.isArray(cartoes)) ? cartoes : []; }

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


    // ---------- estilo mobile (injetado, sem reescrever o app) ----------
    function garantirEstiloMobile() {
        if (el('lote1-estilo-mobile')) return;
        var estilo = document.createElement('style');
        estilo.id = 'lote1-estilo-mobile';
        estilo.textContent =
            '#lote1-fixo{display:none}' +
            '#lote1-favoritos{scrollbar-width:none}#lote1-favoritos::-webkit-scrollbar{display:none}' +
            '@media (max-width:640px){' +
            'body{padding-bottom:calc(96px + env(safe-area-inset-bottom))}' +
            '#lote1-abrir-rapido{display:none}' +
            '#lote1-fixo{display:block;position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:40;min-height:60px;border-radius:20px;background:#059669;color:#fff;font-size:19px;font-weight:800;box-shadow:0 10px 28px rgba(5,150,105,.45)}' +
            '#lote1-fixo:active{transform:scale(.98)}' +
            '#lote1-cards{grid-template-columns:1fr 1fr!important;gap:10px}' +
            '.lote1-card-num{font-size:24px!important;line-height:1.15;white-space:nowrap}' +
            '.lote1-card-rot{font-size:14px!important}' +
            '#lote1-acerto,#lote1-vencendo{font-size:16px;line-height:1.45}' +
            '#lote1-favoritos{flex-wrap:nowrap!important;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:4px}' +
            '#lote1-favoritos button{flex:0 0 auto;min-height:52px;font-size:16px;padding:12px 18px}' +
            '#lote1-modal{padding:0!important;align-items:flex-end!important}' +
            '#lote1-folha{border-radius:28px 28px 0 0!important;max-height:94dvh;padding:14px 18px calc(18px + env(safe-area-inset-bottom))!important}' +
            '#lote1-alca{width:48px;height:5px;border-radius:99px;background:#cbd5e1;margin:0 auto 10px}' +
            '.lote1-tipo{min-height:56px;font-size:18px}' +
            '#lote1-valor{font-size:34px!important;min-height:68px}' +
            '.lote1-categoria{min-height:60px;font-size:15px}' +
            '.lote1-responsavel{min-height:52px;font-size:16px}' +
            '#lote1-descricao,#lote1-data{font-size:16px;min-height:52px}' +
            '#lote1-salvar{position:sticky;bottom:0;min-height:62px;font-size:19px;box-shadow:0 -8px 20px rgba(255,255,255,.9)}' +
            '#lote1-fechar{min-width:48px;min-height:48px;font-size:20px}' +
            '#lote1-foto-btn{min-height:60px;font-size:18px}.lote1-forma{min-height:56px;font-size:16px}' +
            '#lote1-cartao,#lote1-parcelas{font-size:16px;min-height:56px}' +
            '}';
        document.head.appendChild(estilo);
        if (!el('lote1-fixo')) {
            var fixo = document.createElement('button');
            fixo.type = 'button'; fixo.id = 'lote1-fixo'; fixo.textContent = '+ Lançar rápido';
            fixo.setAttribute('aria-label', 'Lançar rápido');
            fixo.addEventListener('click', function () { abrirRapido(); });
            document.body.appendChild(fixo);
        }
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
        return '<div class="bg-slate-50 rounded-2xl p-3 min-w-0"><p class="lote1-card-rot text-sm text-slate-500">' + rotulo +
            '</p><p class="lote1-card-num text-2xl font-extrabold ' + cor + '">' + moedaFmt(valor) + '</p></div>';
    }

    function renderizar() {
        try {
            garantirEstiloMobile();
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
            caixa.innerHTML = favs.length ? '' : '<span class="text-sm text-slate-400">Lance algumas vezes que os favoritos aparecem aqui.</span>';
            favs.forEach(function (fav) {
                var botao = document.createElement('button');
                botao.type = 'button';
                botao.className = 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-base px-4 py-3 rounded-full min-h-[52px]';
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
            '<div id="lote1-folha" class="bg-white rounded-3xl w-full max-w-md p-5 space-y-4 max-h-[92vh] overflow-y-auto">' +
            '<div id="lote1-alca"></div>' +
            '<div class="flex items-center justify-between"><h2 class="font-bold text-slate-800 text-lg">Lançar rápido</h2>' +
            '<button type="button" id="lote1-fechar" class="text-slate-400 font-bold px-2">✕</button></div>' +
            '<div class="grid grid-cols-2 gap-2">' +
            '<button type="button" data-lote1-tipo="despesa" class="lote1-tipo py-3.5 rounded-xl font-bold text-lg min-h-[56px]">Saiu</button>' +
            '<button type="button" data-lote1-tipo="receita" class="lote1-tipo py-3.5 rounded-xl font-bold text-lg min-h-[56px]">Entrou</button></div>' +
            '<button type="button" id="lote1-foto-btn" class="w-full bg-slate-800 text-white font-bold text-lg py-4 rounded-2xl min-h-[60px]">📷 Foto da nota</button>' +
            '<input id="lote1-foto" type="file" accept="image/*" capture="environment" class="hidden">' +
            '<p id="lote1-foto-status" class="text-sm text-slate-500 hidden"></p>' +
            '<img id="lote1-foto-previa" alt="Foto da nota" class="hidden w-full max-h-40 object-contain rounded-2xl border border-slate-200">' +
            '<p class="text-xs text-slate-400">A foto é lida no seu aparelho e pode conter CPF/dados: confira antes de salvar e não compartilhe fora do app. Por enquanto a foto não é anexada ao lançamento (sem cofre seguro ainda) — fica só nesta tela.</p>' +
            '<label class="block"><span class="text-sm font-semibold text-slate-500">Valor (R$)</span>' +
            '<input id="lote1-valor" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00" class="mt-1 w-full text-2xl font-extrabold border border-slate-200 rounded-2xl px-4 py-3"></label>' +
            '<div><p class="text-sm font-semibold text-slate-500 mb-2">Categoria</p>' +
            '<div id="lote1-categorias" class="grid grid-cols-3 gap-2"></div></div>' +
            '<input id="lote1-descricao" type="text" placeholder="Descrição (opcional)" class="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm">' +
            '<div class="grid grid-cols-3 gap-2">' +
            ['Ewerton', 'Blenda', 'Casal'].map(function (nome) {
                return '<button type="button" data-lote1-responsavel="' + nome + '" class="lote1-responsavel py-3 rounded-xl font-semibold text-base min-h-[52px]">' + nome + '</button>';
            }).join('') + '</div>' +
            '<label class="block text-sm font-semibold text-slate-500">Data' +
            '<input id="lote1-data" type="date" class="mt-1 w-full border border-slate-200 rounded-2xl px-4 py-2.5 text-sm"></label>' +
            '<div><p class="text-sm font-semibold text-slate-500 mb-2">Como pagou?</p><div class="grid grid-cols-4 gap-2">' +
            [['pix','Pix'],['credito','Crédito'],['debito','Débito'],['dinheiro','Dinheiro']].map(function (par) {
                return '<button type="button" data-lote1-forma="' + par[0] + '" class="lote1-forma py-3 rounded-xl font-semibold min-h-[56px]">' + par[1] + '</button>';
            }).join('') + '</div></div>' +
            '<div id="lote1-bloco-cartao" class="hidden space-y-2">' +
            '<p id="lote1-cartao-detectado" class="text-sm text-slate-600"></p>' +
            '<label class="block text-sm font-semibold text-slate-500">Qual cartão?<select id="lote1-cartao" class="mt-1 w-full border border-slate-200 rounded-2xl px-4 py-3"></select></label>' +
            '<label class="block text-sm font-semibold text-slate-500">Parcelas<input id="lote1-parcelas" type="number" inputmode="numeric" min="1" max="24" value="1" class="mt-1 w-full border border-slate-200 rounded-2xl px-4 py-3"></label>' +
            '<p id="lote1-credito-aviso" class="text-xs text-amber-600 hidden">Crédito em 1x: o app salva como à vista, sem entrar na fatura. Para entrar na fatura, use 2x ou mais.</p></div>' +
            '<button type="button" id="lote1-salvar" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base py-3.5 rounded-2xl">Salvar</button>' +
            '<p class="text-center text-xs text-slate-400">Precisa de parcelas, cartão ou outra operação? Use “+ Nova operação”.</p>' +
            '</div>';
        document.body.appendChild(fundo);

        var grade = el('lote1-categorias');
        CATEGORIAS.forEach(function (par) {
            var botao = document.createElement('button');
            botao.type = 'button';
            botao.dataset.lote1Categoria = par[0];
            botao.className = 'lote1-categoria py-3.5 rounded-2xl font-semibold text-base min-h-[60px]';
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
        fundo.querySelectorAll('[data-lote1-forma]').forEach(function (botao) {
            botao.addEventListener('click', function () { estado.forma = botao.dataset.lote1Forma; pintarSelecoes(); });
        });
        el('lote1-foto-btn').addEventListener('click', function () { el('lote1-foto').click(); });
        el('lote1-foto').addEventListener('change', function (e) { lerFotoNota(e.target.files && e.target.files[0]); });
        el('lote1-cartao').addEventListener('change', function (e) { estado.cartao = e.target.value; });
        el('lote1-parcelas').addEventListener('input', function (e) { estado.parcelas = Math.max(1, numero(e.target.value) || 1); pintarSelecoes(); });
    }

    function pintarSelecoes() {
        document.querySelectorAll('.lote1-tipo').forEach(function (b) {
            var ativo = b.dataset.lote1Tipo === estado.tipo;
            b.className = 'lote1-tipo py-3.5 rounded-xl font-bold text-lg min-h-[56px] ' + (ativo ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600');
        });
        document.querySelectorAll('.lote1-categoria').forEach(function (b) {
            var ativo = b.dataset.lote1Categoria === estado.categoria;
            b.className = 'lote1-categoria py-3.5 rounded-2xl font-semibold text-base min-h-[60px] ' + (ativo ? 'bg-emerald-600 text-white' : 'bg-slate-50 text-slate-700');
        });
        document.querySelectorAll('.lote1-responsavel').forEach(function (b) {
            var ativo = b.dataset.lote1Responsavel === estado.responsavel;
            b.className = 'lote1-responsavel py-3 rounded-xl font-semibold text-base min-h-[52px] ' + (ativo ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600');
        });
        document.querySelectorAll('.lote1-forma').forEach(function (b) {
            var ativo = b.dataset.lote1Forma === estado.forma;
            b.className = 'lote1-forma py-3 rounded-xl font-semibold min-h-[56px] ' + (ativo ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600');
        });
        var bloco = el('lote1-bloco-cartao');
        if (bloco) {
            bloco.classList.toggle('hidden', estado.forma !== 'credito');
            var sel = el('lote1-cartao');
            if (sel && !sel.options.length) {
                sel.innerHTML = '<option value="">Escolher cartão…</option>' + cartoesCadastrados().map(function (c) {
                    return '<option value="' + escapar(c.nome) + '">' + escapar(c.nome) + '</option>';
                }).join('') + '<option value="Outro cartão">Outro cartão</option>';
            }
            if (sel && estado.cartao) sel.value = estado.cartao;
            var parc = el('lote1-parcelas');
            if (parc && document.activeElement !== parc) parc.value = estado.parcelas || 1;
            var aviso = el('lote1-credito-aviso');
            if (aviso) aviso.classList.toggle('hidden', !(estado.forma === 'credito' && (estado.parcelas || 1) < 2));
        }
    }

    function statusFoto(texto) {
        var st = el('lote1-foto-status');
        if (!st) return;
        st.textContent = texto || '';
        st.classList.toggle('hidden', !texto);
    }
    function carregarOCR() {
        if (window.Tesseract) return Promise.resolve(window.Tesseract);
        return new Promise(function (resolve, reject) {
            var sc = document.createElement('script');
            sc.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
            sc.onload = function () { window.Tesseract ? resolve(window.Tesseract) : reject(new Error('OCR indisponível')); };
            sc.onerror = function () { reject(new Error('sem internet para baixar o leitor')); };
            document.head.appendChild(sc);
        });
    }
    async function lerFotoNota(arquivo) {
        if (!arquivo) return;
        try {
            var previa = el('lote1-foto-previa');
            if (previa) { previa.src = URL.createObjectURL(arquivo); previa.classList.remove('hidden'); }
            statusFoto('Lendo a nota no seu aparelho… pode levar alguns segundos.');
            var Tesseract = await carregarOCR();
            var resultado = await Tesseract.recognize(arquivo, 'por');
            var dados = extrairCupom(resultado && resultado.data ? resultado.data.text : '');
            estado.tipo = 'despesa';
            if (dados.valor > 0) el('lote1-valor').value = dados.valor.toFixed(2);
            if (dados.descricao) el('lote1-descricao').value = dados.descricao;
            if (dados.data) el('lote1-data').value = dados.data;
            if (dados.categoria) estado.categoria = dados.categoria;
            if (dados.forma) estado.forma = dados.forma;
            estado.parcelas = dados.parcelas || 1;
            estado.cartao = casarCartao(cartoesCadastrados(), dados.bandeira, dados.finalCartao);
            var det = el('lote1-cartao-detectado');
            if (det) det.textContent = (dados.bandeira || dados.finalCartao)
                ? 'No cupom: ' + [dados.bandeira, dados.finalCartao ? 'final ' + dados.finalCartao : ''].filter(Boolean).join(' · ') + '. Confirme qual cartão é:'
                : 'Não li bandeira/final no cupom. Escolha o cartão:';
            pintarSelecoes();
            statusFoto('Confira valor, data, lugar, categoria e como pagou antes de salvar. Nada foi salvo ainda.');
        } catch (erro) {
            console.error('Erro ao ler foto da nota:', erro);
            statusFoto('Não consegui ler a foto. Sem problema: preencha valor e categoria manualmente aqui mesmo.');
        }
    }

    function abrirRapido(fav) {
        garantirModal();
        estado.tipo = fav ? fav.tipo : 'despesa';
        estado.categoria = fav ? fav.categoria : (localStorage.getItem('lote1-categoria') || 'Alimentação');
        estado.responsavel = fav ? fav.responsavel : (localStorage.getItem('lote1-responsavel') || 'Casal');
        el('lote1-valor').value = fav ? numero(fav.valor).toFixed(2) : '';
        el('lote1-descricao').value = fav ? fav.descricao : '';
        el('lote1-data').value = hojeISO();
        estado.forma = 'pix'; estado.cartao = ''; estado.parcelas = 1; statusFoto(''); var _pv = el('lote1-foto-previa'); if (_pv) _pv.classList.add('hidden');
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
        var creditoParcelado = estado.tipo === 'despesa' && estado.forma === 'credito' && (estado.parcelas || 1) >= 2;
        definir('forma-pagamento', creditoParcelado ? 'parcelado' : 'a_vista');
        definir('parcelas', creditoParcelado ? String(estado.parcelas) : '1');
        if (creditoParcelado) definir('cartao', estado.cartao || 'Outro cartão');
        if (estado.forma === 'dinheiro') definir('conta-origem', 'Carteira');
        if (typeof alternarFormaPagamento === 'function') alternarFormaPagamento();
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

    window.CasalFinancasLote1 = { favoritos: favoritos, contasVencendo: contasVencendo, extrairCupom: extrairCupom, casarCartao: casarCartao, renderizar: renderizar, abrirRapido: abrirRapido };
})();
