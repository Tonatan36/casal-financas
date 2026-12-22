// lote2.js — Lançar gastos mais fluido (lote 2) do Casal Finanças.
// Carregado DEPOIS de lote1.js. Não altera lógica nem dados:
// categoria automática pelo nome, valor por voz, ações rápidas nos
// recentes, aprendizado de correções no aparelho e termos traduzidos
// só no texto da tela. Conferência sempre antes de salvar.
(function () {
    'use strict';

    function el(id) { return document.getElementById(id); }
    function semAcento(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
    function escapar(t) {
        return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function moedaFmt(v) {
        try { if (typeof moeda !== 'undefined' && moeda && moeda.format) return moeda.format(Number(v) || 0); } catch (e) {}
        return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',');
    }

    // ---------- categoria automática pelo nome (heurística pura) ----------
    var REGRAS = [
        ['Alimentação', /(mercado|supermercado|atacadao|atacarejo|mercearia|hortifruti|padaria|restaurante|lanchonete|pizzaria|hamburgueria|acai|ifood|feira|acougue)/],
        ['Transporte', /(posto|combustivel|gasolina|etanol|diesel|uber|99|onibus|metro|estacionamento|pedagio|oficina|pneu)/],
        ['Saúde', /(farmacia|drogaria|clinica|hospital|laboratorio|dentista|remedio|consulta)/],
        ['Moradia', /(aluguel|condominio|iptu|reforma|encanador|eletricista)/],
        ['Contas', /(energia|luz|agua|internet|telefone|celular|gas|boleto)/],
        ['Educação', /(escola|faculdade|curso|livraria|papelaria|mensalidade)/],
        ['Lazer', /(cinema|teatro|show|parque|viagem|hotel|jogo|streaming|netflix|spotify)/],
        ['Compras', /(loja|shopping|magazine|calcados|roupas|eletronicos|amazon|mercado livre|shopee)/]
    ];
    function categoriaPeloNome(texto, aprendido) {
        var t = semAcento(texto).trim();
        if (!t) return '';
        var mapa = aprendido || {};
        var palavras = t.split(/[^a-z0-9]+/).filter(Boolean);
        for (var i = 0; i < palavras.length; i++) {
            if (mapa[palavras[i]]) return mapa[palavras[i]];
        }
        for (var j = 0; j < REGRAS.length; j++) {
            if (REGRAS[j][1].test(t)) return REGRAS[j][0];
        }
        return '';
    }
    function palavraChave(texto) {
        var palavras = semAcento(texto).split(/[^a-z0-9]+/).filter(function (p) { return p.length >= 3; });
        return palavras[0] || '';
    }
    function lerAprendido() {
        try { return JSON.parse(localStorage.getItem('lote2-aprendizado') || '{}') || {}; } catch (e) { return {}; }
    }
    function aprender(texto, categoria) {
        var chave = palavraChave(texto);
        if (!chave || !categoria) return;
        var mapa = lerAprendido();
        mapa[chave] = categoria;
        try { localStorage.setItem('lote2-aprendizado', JSON.stringify(mapa)); } catch (e) {}
    }

    // ---------- valor por voz: número falado em português (puro) ----------
    var UNIDADES = { zero:0, um:1, uma:1, dois:2, duas:2, tres:3, quatro:4, cinco:5, seis:6, sete:7, oito:8, nove:9, dez:10, onze:11, doze:12, treze:13, quatorze:14, catorze:14, quinze:15, dezesseis:16, dezessete:17, dezoito:18, dezenove:19 };
    var DEZENAS = { vinte:20, trinta:30, quarenta:40, cinquenta:50, sessenta:60, setenta:70, oitenta:80, noventa:90 };
    var CENTENAS = { cem:100, cento:100, duzentos:200, duzentas:200, trezentos:300, trezentas:300, quatrocentos:400, quinhentos:500, seiscentos:600, setecentos:700, oitocentos:800, novecentos:900 };
    function numeroFalado(palavras) {
        var total = 0, atual = 0, achou = false;
        palavras.forEach(function (p) {
            if (p === 'e') return;
            if (UNIDADES[p] != null) { atual += UNIDADES[p]; achou = true; }
            else if (DEZENAS[p] != null) { atual += DEZENAS[p]; achou = true; }
            else if (CENTENAS[p] != null) { atual += CENTENAS[p]; achou = true; }
            else if (p === 'mil') { total += (atual || 1) * 1000; atual = 0; achou = true; }
        });
        return achou ? total + atual : 0;
    }
    function interpretarVoz(frase, aprendido) {
        var t = semAcento(frase).replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
        var digitos = t.match(/(\d+(?:[.,]\d{1,2})?)/);
        var valor = 0, descricao = t;
        var partes = t.split(/\bcentavos?\b/);
        if (digitos && !/(reais|real|centavo)/.test(t.replace(digitos[0], '')) || (digitos && /^\d/.test(t))) {
            valor = Number(digitos[1].replace(',', '.')) || 0;
            descricao = t.replace(digitos[0], ' ');
        } else {
            var antesReais = partes[0].split(/\breais?\b/)[0];
            valor = numeroFalado(antesReais.split(' '));
            descricao = partes[0].split(/\breais?\b/).slice(1).join(' ') || antesReais;
            if (partes[1] != null) {
                var cent = numeroFalado(partes[0].split(/\breais?\b/)[1] ? partes[0].split(/\breais?\b/)[1].split(' ') : []);
                if (cent > 0 && cent < 100) valor += cent / 100;
            }
            // remove palavras de número da descrição quando ela veio da parte do valor
            descricao = descricao.split(' ').filter(function (p) {
                return p && p !== 'e' && UNIDADES[p] == null && DEZENAS[p] == null && CENTENAS[p] == null && p !== 'mil' && p !== 'reais' && p !== 'real';
            }).join(' ');
        }
        descricao = descricao.replace(/\b(reais|real|centavos?)\b/g, ' ').replace(/\s+/g, ' ').trim();
        if (descricao) descricao = descricao.charAt(0).toUpperCase() + descricao.slice(1);
        return { valor: Math.round(valor * 100) / 100, descricao: descricao, categoria: categoriaPeloNome(descricao, aprendido) };
    }

    // ---------- ligar no lançamento rápido do lote 1 ----------
    var categoriaManual = false;
    function clicarCategoria(categoria) {
        var botao = document.querySelector('[data-lote1-categoria="' + categoria + '"]');
        if (botao) botao.click();
    }
    function statusVoz(texto) {
        var s = el('lote2-voz-status');
        if (s) { s.textContent = texto || ''; s.classList.toggle('hidden', !texto); }
    }
    function ouvirVoz() {
        var Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Reconhecimento) {
            statusVoz('Este navegador não ouve voz. Sem problema: digite o valor ou use a foto da nota.');
            return;
        }
        var rec = new Reconhecimento();
        rec.lang = 'pt-BR';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        statusVoz('Ouvindo… fale tipo: "trinta e cinco reais mercado".');
        rec.onresult = function (e) {
            var frase = e.results && e.results[0] && e.results[0][0] ? e.results[0][0].transcript : '';
            var dados = interpretarVoz(frase, lerAprendido());
            if (dados.valor > 0 && el('lote1-valor')) el('lote1-valor').value = dados.valor.toFixed(2);
            if (dados.descricao && el('lote1-descricao')) el('lote1-descricao').value = dados.descricao;
            if (dados.categoria) { categoriaManual = false; clicarCategoria(dados.categoria); }
            statusVoz('Ouvi: "' + frase + '". Confira valor, descrição e categoria antes de salvar. Nada foi salvo ainda.');
        };
        rec.onerror = function () {
            statusVoz('Não consegui ouvir. Confira a permissão do microfone ou digite o valor.');
        };
        try { rec.start(); } catch (e) { statusVoz('Não consegui abrir o microfone. Digite o valor.'); }
    }
    function melhorarModal() {
        var fotoBtn = el('lote1-foto-btn');
        if (fotoBtn && !el('lote2-voz-btn')) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'lote2-voz-btn';
            btn.className = 'w-full bg-indigo-600 text-white font-bold text-lg py-4 rounded-2xl min-h-[60px]';
            btn.textContent = '🎤 Falar o gasto';
            btn.addEventListener('click', ouvirVoz);
            fotoBtn.parentNode.insertBefore(btn, fotoBtn.nextSibling);
            var status = document.createElement('p');
            status.id = 'lote2-voz-status';
            status.className = 'text-sm text-slate-500 hidden';
            btn.parentNode.insertBefore(status, btn.nextSibling);
        }
    }
    document.addEventListener('input', function (e) {
        if (!e.target || e.target.id !== 'lote1-descricao') return;
        if (!e.target.value.trim()) { categoriaManual = false; return; }
        if (categoriaManual) return;
        var sugerida = categoriaPeloNome(e.target.value, lerAprendido());
        if (sugerida) clicarCategoria(sugerida);
    });
    document.addEventListener('click', function (e) {
        var botao = e.target && e.target.closest ? e.target.closest('[data-lote1-categoria]') : null;
        if (!botao || !e.isTrusted) return;
        categoriaManual = true;
        var desc = el('lote1-descricao');
        if (desc && desc.value.trim()) aprender(desc.value, botao.dataset.lote1Categoria);
    }, true);

    // ---------- recentes com repetir / editar / apagar ----------
    function transacoes() { return (typeof todasTransacoes !== 'undefined' && Array.isArray(todasTransacoes)) ? todasTransacoes : []; }
    function renderizarRecentes() {
        var ancora = el('lote1-secao');
        if (!ancora) return;
        var secao = el('lote2-recentes');
        if (!secao) {
            secao = document.createElement('section');
            secao.id = 'lote2-recentes';
            secao.className = 'bg-white rounded-3xl p-5 shadow-sm space-y-3';
            ancora.parentNode.insertBefore(secao, ancora.nextSibling);
        }
        var recentes = transacoes().slice().sort(function (a, b) {
            return String(b.data_lancamento || '').localeCompare(String(a.data_lancamento || ''));
        }).slice(0, 5);
        if (!recentes.length) { secao.innerHTML = ''; secao.classList.add('hidden'); return; }
        secao.classList.remove('hidden');
        secao.innerHTML = '<h2 class="font-bold text-slate-800">Recentes</h2>' + recentes.map(function (t, i) {
            var receita = t.tipo === 'receita';
            return '<div class="flex items-center justify-between gap-2 py-2 border-b border-slate-100">' +
                '<div class="min-w-0"><p class="font-semibold text-slate-800 truncate">' + escapar(t.descricao || t.categoria || 'Lançamento') + '</p>' +
                '<p class="text-sm text-slate-500">' + escapar(t.data_lancamento || '') + ' · ' + escapar(t.categoria || 'Outros') + ' · ' +
                '<span class="' + (receita ? 'text-emerald-600' : 'text-rose-500') + ' font-bold">' + (receita ? '+' : '-') + moedaFmt(t.valor) + '</span></p></div>' +
                '<div class="flex gap-1 shrink-0">' +
                '<button type="button" data-lote2-repetir="' + i + '" class="min-h-[52px] px-3 rounded-2xl bg-emerald-50 text-emerald-700 font-bold">Repetir</button>' +
                '<button type="button" data-lote2-editar="' + i + '" class="min-h-[52px] px-3 rounded-2xl bg-slate-50 text-slate-700 font-bold">Editar</button>' +
                '<button type="button" data-lote2-apagar="' + i + '" class="min-h-[52px] px-3 rounded-2xl bg-rose-50 text-rose-600 font-bold">Apagar</button>' +
                '</div></div>';
        }).join('');
        secao.querySelectorAll('[data-lote2-repetir]').forEach(function (b) {
            b.addEventListener('click', function () {
                var t = recentes[Number(b.dataset.lote2Repetir)];
                if (window.CasalFinancasLote1) window.CasalFinancasLote1.abrirRapido({
                    descricao: t.descricao || '', categoria: t.categoria || 'Outros',
                    tipo: t.tipo || 'despesa', responsavel: t.responsavel || 'Casal', valor: Number(t.valor) || 0
                });
            });
        });
        secao.querySelectorAll('[data-lote2-editar]').forEach(function (b) {
            b.addEventListener('click', function () {
                var t = recentes[Number(b.dataset.lote2Editar)];
                if (typeof editarTransacao === 'function') editarTransacao(t.id);
            });
        });
        secao.querySelectorAll('[data-lote2-apagar]').forEach(function (b) {
            b.addEventListener('click', function () {
                var t = recentes[Number(b.dataset.lote2Apagar)];
                // excluirTransacao já pede confirmação antes de apagar.
                if (typeof excluirTransacao === 'function') excluirTransacao(t.id);
            });
        });
    }

    // ---------- traduzir termos só no texto da tela ----------
    var TRADUCOES = [
        [/Saldo base do caixa/gi, 'Quanto tem na conta hoje'],
        [/saldo base/gi, 'quanto tem na conta hoje'],
        [/Regras de rateio/gi, 'Como dividir'],
        [/regra de rateio/gi, 'como dividir'],
        [/rateio/gi, 'como dividir'],
        [/na competência/gi, 'no mês'],
        [/da competência/gi, 'do mês'],
        [/competência/gi, 'mês']
    ];
    function traduzirTexto(texto) {
        var saida = texto;
        TRADUCOES.forEach(function (par) { saida = saida.replace(par[0], par[1]); });
        return saida;
    }
    function traduzirTela(raiz) {
        if (!raiz || !document.createTreeWalker) return;
        var walker = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
            acceptNode: function (no) {
                var pai = no.parentNode && no.parentNode.nodeName;
                if (pai === 'SCRIPT' || pai === 'STYLE' || pai === 'TEXTAREA') return NodeFilter.FILTER_REJECT;
                return /(rateio|saldo base|competência)/i.test(no.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
            }
        });
        var nos = [];
        while (walker.nextNode()) nos.push(walker.currentNode);
        nos.forEach(function (no) { no.nodeValue = traduzirTexto(no.nodeValue); });
    }

    // ---------- atalho PWA ?lancar=1 ----------
    function abrirSeAtalho() {
        try {
            if (new URLSearchParams(location.search).get('lancar') === '1' && window.CasalFinancasLote1) {
                setTimeout(function () { window.CasalFinancasLote1.abrirRapido(); }, 600);
                history.replaceState(null, '', location.pathname);
            }
        } catch (e) {}
    }

    function ligar() {
        melhorarModal();
        renderizarRecentes();
        traduzirTela(document.body);
    }
    if (typeof atualizarDashboard === 'function') {
        var _anterior = atualizarDashboard;
        atualizarDashboard = function () { _anterior(); ligar(); };
    }
    document.addEventListener('DOMContentLoaded', function () { ligar(); abrirSeAtalho(); });
    setTimeout(function () { ligar(); abrirSeAtalho(); }, 900);
    setInterval(melhorarModal, 2000);

    window.CasalFinancasLote2 = {
        categoriaPeloNome: categoriaPeloNome,
        interpretarVoz: interpretarVoz,
        palavraChave: palavraChave,
        traduzirTexto: traduzirTexto,
        renderizarRecentes: renderizarRecentes
    };
})();
