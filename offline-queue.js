// offline-queue.js — Fila de sincronização offline do Casal Finanças.
//
// Problema: hoje, sem internet, um lançamento não é salvo (o app.js avisa
// que é preciso conexão). Esta fila guarda o lançamento no localStorage
// e envia ao Supabase quando a conexão voltar, sem perder dados.
//
// Regras:
// - Só guarda lançamentos de transação (tabela "transacoes"), um item por
//   parcela, já com rateio aplicado — o mesmo payload que o app.js envia.
// - Cada item tem id local único (crypto.randomUUID, com fallback) e a
//   data em que foi enfileirado. Não gera duplicata: um item só sai da fila
//   depois que o Supabase confirma o insert; se falhar, ele fica na fila.
// - Não guarda senha, token nem chave do Supabase, só o lançamento.
// - A sincronização usa o Background Sync do service worker quando o
//   navegador oferece; se não oferecer, usa o evento "online" do navegador.
// - Meses fechados continuam bloqueados: um item de mês fechado não é
//   enviado (fica na fila e avisa), porque o banco impediria a inserção.
(function (global) {
    "use strict";
    var CHAVE_FILA = 'financas-casal-fila-offline-v1';
    var CHAVE_CONTADOR = 'financas-casal-fila-offline-contador';

    function lerFila() {
        try {
            var lista = JSON.parse(localStorage.getItem(CHAVE_FILA) || '[]');
            return Array.isArray(lista) ? lista : [];
        } catch (e) { return []; }
    }
    function salvarFila(lista) {
        localStorage.setItem(CHAVE_FILA, JSON.stringify(lista));
    }
    function novoId() {
        if (global.crypto && global.crypto.randomUUID) return global.crypto.randomUUID();
        var contador = Number(localStorage.getItem(CHAVE_CONTADOR) || 0) + 1;
        localStorage.setItem(CHAVE_CONTADOR, String(contador));
        return 'offline-' + Date.now() + '-' + contador;
    }
    function enfileirarLancamentoOffline(payload) {
        var lista = lerFila();
        var itens = Array.isArray(payload) ? payload : [payload];
        var ids = itens.map(function (item) {
            var id = novoId();
            lista.push({ idLocal: id, payload: item, enfileiradoEm: new Date().toISOString() });
            return id;
        });
        salvarFila(lista);
        registrarSincronizacao();
        return ids;
    }
    function listarFilaOffline() { return lerFila(); }
    function temFilaOffline() { return lerFila().length > 0; }
    function removerDaFilaOffline(idLocal) {
        salvarFila(lerFila().filter(function (item) { return item.idLocal !== idLocal; }));
    }
    function registrarSincronizacao() {
        try {
            if (navigator.serviceWorker && navigator.serviceWorker.ready) {
                navigator.serviceWorker.ready.then(function (reg) {
                    if (reg.sync && reg.sync.register) return reg.sync.register('financas-casal-sync');
                    return null;
                }).catch(function () { /* sem Background Sync: o evento online resolve */ });
            }
        } catch (e) { /* sem Background Sync: o evento online resolve */ }
    }
    // inserirUm(payload) é uma função async do app que insere UM lançamento
    // no Supabase e devolve true/false. Passar mesFechado(mes) para bloquear
    // meses fechados. Devolve { enviados, falhados, bloqueados }.
    async function sincronizarFilaOffline(inserirUm, mesFechado) {
        var fila = lerFila();
        var resultado = { enviados: 0, falhados: 0, bloqueados: 0 };
        for (var i = 0; i < fila.length; i++) {
            var item = fila[i];
            var mes = (item.payload && item.payload.data_lancamento || '').slice(0, 7);
            if (mesFechado && mes && mesFechado(mes)) { resultado.bloqueados++; continue; }
            try {
                var ok = await inserirUm(item.payload);
                if (ok) { removerDaFilaOffline(item.idLocal); resultado.enviados++; }
                else resultado.falhados++;
            } catch (e) { resultado.falhados++; }
        }
        return resultado;
    }
    var api = {
        enfileirarLancamentoOffline,
        listarFilaOffline,
        temFilaOffline,
        removerDaFilaOffline,
        registrarSincronizacao,
        sincronizarFilaOffline,
        CHAVE_FILA
    };
    if (global) global.CasalFinancasOffline = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
