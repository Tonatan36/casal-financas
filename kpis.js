// kpis.js — KPIs e cálculos do Casal Finanças (funções puras, sem DOM nem Supabase).
//
// Uso no navegador: as funções ficam em window.CasalFinancasKPIs e são
// chamadas por melhorias.js a partir dos dados que o app.js já carrega
// (todasTransacoes, contasAgendadas, cartoes, metasCompartilhadas,
// orcamentosCategoria, regrasRateio e window.planejamentoMes).
// Nenhuma função aqui altera dados: só calcula e devolve números/texto.
// Fórmulas (as mesmas do README):
//   Taxa de poupança = (Receitas - Despesas) / Receitas
//   Gasto vs. previsto = Despesas realizadas / Despesas previstas
//   Saldo projetado no fim do mês = saldo base + movimentos até o fim do mês
//     (transações realizadas + contas pendentes com vencimento no mês)
//
// Acerto de contas do casal — definição usada aqui (está no README):
//   Para cada despesa, a parte de cada um é o percentual_ewerton gravado
//   no lançamento (aplicarRateio no app.js); sem ele, usa a regra de rateio
//   da categoria ou o responsável (Ewerton 100%, Blenda 0%, Casal 50%).
//   Quem pagou é o responsável do lançamento (Casal = pago meio a meio).
//   Quem deve é quem ficou com parte maior do que pagou.
(function (global) {
    "use strict";
    function numero(valor) {
        const n = Number(valor);
        return Number.isFinite(n) ? n : 0;
    }
    function somarPorTipo(transacoes, tipo) {
        return (transacoes || [])
            .filter(item => item && item.tipo === tipo)
            .reduce((soma, item) => soma + numero(item.valor), 0);
    }
    function gastosPorCategoria(transacoes) {
        const totais = {};
        (transacoes || [])
            .filter(item => item && item.tipo === 'despesa')
            .forEach(item => {
                const categoria = item.categoria || 'Outros';
                totais[categoria] = (totais[categoria] || 0) + numero(item.valor);
            });
        return totais;
    }
    function calcularTaxaPoupanca(receitas, despesas) {
        const rec = numero(receitas);
        const desp = numero(despesas);
        const saldo = rec - desp;
        if (rec <= 0) return { taxa: null, saldo, receitas: rec, despesas: desp };
        return { taxa: (saldo / rec) * 100, saldo, receitas: rec, despesas: desp };
    }
    function gastoVsPrevisto(opcoes) {
        const realizado = numero(opcoes.despesasRealizadas);
        const previstoPlanejamento = numero(opcoes.despesasPrevistas);
        const limiteOrcamentos = (opcoes.orcamentos || []).reduce((soma, item) => soma + numero(item.limite), 0);
        const previsto = previstoPlanejamento > 0 ? previstoPlanejamento : limiteOrcamentos;
        const percentual = previsto > 0 ? (realizado / previsto) * 100 : null;
        const gastos = opcoes.gastosPorCategoria || {};
        const limites = {};
        (opcoes.orcamentos || []).forEach(item => { limites[item.categoria] = numero(item.limite); });
        const estouradas = Object.keys(gastos)
            .map(categoria => ({
                categoria,
                realizado: gastos[categoria],
                limite: limites[categoria] || 0,
                excedente: gastos[categoria] - (limites[categoria] || 0),
                percentualUso: (limites[categoria] || 0) > 0 ? (gastos[categoria] / limites[categoria]) * 100 : null
            }))
            .filter(item => item.limite > 0 && item.realizado > item.limite)
            .sort((a, b) => b.excedente - a.excedente)
            .slice(0, 3);
        return { realizado, previsto, percentual, topEstouradas: estouradas };
    }
    function saldoProjetadoFimMes(opcoes) {
        const saldoBase = numero(opcoes.saldoBase);
        const dataBase = opcoes.dataBase || '';
        const mes = opcoes.mes || '';
        const fimDoMes = (() => {
            if (!mes) return '';
            const partes = mes.split('-');
            const ano = Number(partes[0]);
            const mesNumero = Number(partes[1]);
            if (!Number.isFinite(ano) || !Number.isFinite(mesNumero) || mesNumero < 1 || mesNumero > 12) return '';
            const ultimoDia = new Date(ano, mesNumero, 0).getDate();
            return mes + '-' + String(ultimoDia).padStart(2, '0');
        })();
        let projecao = saldoBase;
        (opcoes.transacoes || []).forEach(item => {
            const data = item.data_lancamento || '';
            if (!data.startsWith(mes) || data <= dataBase) return;
            projecao += (item.tipo === 'receita' ? 1 : -1) * numero(item.valor);
        });
        (opcoes.contasAgendadas || []).forEach(conta => {
            if (conta.pago) return;
            const vencimento = conta.data_vencimento || '';
            if (!vencimento.startsWith(mes) || vencimento <= dataBase || vencimento > fimDoMes) return;
            projecao += (conta.tipo === 'receita' ? 1 : -1) * numero(conta.valor);
        });
        return { saldoProjetado: projecao, saldoBase, mes };
    }
    function comparativoMesAMes(atual, anterior) {
        const categorias = [...new Set([...Object.keys(atual || {}), ...Object.keys(anterior || {})])];
        return categorias
            .map(categoria => {
                const valorAtual = numero((atual || {})[categoria]);
                const valorAnterior = numero((anterior || {})[categoria]);
                return {
                    categoria,
                    atual: valorAtual,
                    anterior: valorAnterior,
                    variacaoReais: valorAtual - valorAnterior,
                    variacaoPercentual: valorAnterior > 0 ? ((valorAtual - valorAnterior) / valorAnterior) * 100 : null
                };
            })
            .sort((a, b) => Math.abs(b.variacaoReais) - Math.abs(a.variacaoReais));
    }
    function acertoCasal(opcoes) {
        const planejamento = opcoes.planejamento || {};
        const rendaEwerton = numero(planejamento.renda_ewerton);
        const rendaBlenda = numero(planejamento.renda_blenda);
        const regras = {};
        (opcoes.regrasRateio || []).forEach(item => { regras[item.categoria] = item.regra; });
        let parteEwerton = 0;
        let parteBlenda = 0;
        let pagoEwerton = 0;
        let pagoBlenda = 0;
        (opcoes.transacoes || [])
            .filter(item => item && item.tipo === 'despesa')
            .forEach(item => {
                const valor = numero(item.valor);
                let percentual = Number(item.percentual_ewerton);
                if (!Number.isFinite(percentual)) {
                    const regra = regras[item.categoria];
                    if (regra === 'igual') percentual = 50;
                    else if (regra === 'individual_ewerton') percentual = 100;
                    else if (regra === 'individual_blenda') percentual = 0;
                    else if (regra === 'proporcional') percentual = (rendaEwerton + rendaBlenda) > 0 ? (rendaEwerton / (rendaEwerton + rendaBlenda)) * 100 : 50;
                    else if (item.responsavel === 'Ewerton') percentual = 100;
                    else if (item.responsavel === 'Blenda') percentual = 0;
                    else percentual = 50;
                }
                parteEwerton += valor * (percentual / 100);
                parteBlenda += valor * (1 - percentual / 100);
                if (item.responsavel === 'Ewerton') pagoEwerton += valor;
                else if (item.responsavel === 'Blenda') pagoBlenda += valor;
                else { pagoEwerton += valor / 2; pagoBlenda += valor / 2; }
            });
        const saldoEwerton = parteEwerton - pagoEwerton;
        const saldoBlenda = parteBlenda - pagoBlenda;
        const quemDeve = saldoEwerton > 0.005 ? 'Ewerton' : (saldoBlenda > 0.005 ? 'Blenda' : null);
        return {
            parteEwerton,
            parteBlenda,
            pagoEwerton,
            pagoBlenda,
            quemDeve,
            valor: quemDeve === 'Ewerton' ? saldoEwerton : (quemDeve === 'Blenda' ? saldoBlenda : 0)
        };
    }
    function projecaoFaturaCartao(opcoes) {
        const mesAtual = opcoes.mesAtual || '';
        const meses = [];
        for (let i = 1; i <= 2; i++) {
            const parts = mesAtual.split('-').map(Number);
            const data = new Date(parts[0], parts[1] - 1 + i, 1);
            meses.push(`${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`);
        }
        const paga = (cartaoId, mesFatura) => (opcoes.faturasMarcadas || []).some(fatura =>
            String(fatura.cartao_id) === String(cartaoId) && fatura.mes_referencia === `${mesFatura}-01` && fatura.status === 'paga');
        const porMes = meses.map(mes => {
            const porCartao = (opcoes.cartoes || []).map(cartao => {
                const valor = (opcoes.transacoes || [])
                    .filter(item => item && item.tipo === 'despesa' && item.cartao === cartao.nome && item.fatura_mes === mes && !paga(cartao.id, mes))
                    .reduce((soma, item) => soma + numero(item.valor), 0);
                return { cartao: cartao.nome, valor };
            }).filter(item => item.valor > 0);
            return { mes, total: porCartao.reduce((soma, item) => soma + item.valor, 0), porCartao };
        });
        return { meses: porMes, totalProximos2Meses: porMes.reduce((soma, item) => soma + item.total, 0) };
    }
    function alertaMetaAtrasada(metas, dataReferencia) {
        const hoje = dataReferencia ? new Date(dataReferencia) : new Date();
        return (metas || []).map(meta => {
            const atual = numero(meta.valor_atual);
            const alvo = numero(meta.valor_alvo);
            const falta = Math.max(0, alvo - atual);
            if (falta <= 0) return { nome: meta.nome, status: 'atingida', falta: 0, mesesRestantes: 0, aporteSugerido: 0 };
            if (!meta.data_limite) return { nome: meta.nome, status: 'sem_prazo', falta, mesesRestantes: null, aporteSugerido: null };
            const prazo = new Date(`${meta.data_limite}T00:00:00`);
            const meses = Math.max(0, (prazo.getFullYear() - hoje.getFullYear()) * 12 + prazo.getMonth() - hoje.getMonth() + 1);
            if (meses === 0) return { nome: meta.nome, status: 'prazo_encerrado', falta, mesesRestantes: 0, aporteSugerido: falta };
            const aporteSugerido = falta / meses;
            return { nome: meta.nome, status: meses <= 2 ? 'atencao' : 'no_prazo', falta, mesesRestantes: meses, aporteSugerido, dataLimite: meta.data_limite };
        });
    }
    function resumoFechamento(opcoes) {
        const receitas = numero(opcoes.receitas);
        const despesas = numero(opcoes.despesas);
        const poupanca = calcularTaxaPoupanca(receitas, despesas);
        const gastos = opcoes.gastosPorCategoria || {};
        const topCategorias = Object.keys(gastos)
            .map(categoria => ({ categoria, valor: gastos[categoria], percentual: despesas > 0 ? (gastos[categoria] / despesas) * 100 : 0 }))
            .sort((a, b) => b.valor - a.valor)
            .slice(0, 3);
        let decisao;
        if (poupanca.taxa === null) decisao = 'Sem receitas no mês: revise o planejamento antes de fechar o próximo mês.';
        else if (poupanca.taxa < 0) decisao = `Mês no vermelho: cortar primeiro ${topCategorias[0] ? topCategorias[0].categoria : 'a maior despesa'} no próximo mês.`;
        else if (topCategorias[0] && topCategorias[0].percentual > 40) decisao = `Revisar o orçamento de ${topCategorias[0].categoria}, que concentrou ${topCategorias[0].percentual.toFixed(0)}% das despesas.`;
        else if (poupanca.taxa >= 20) decisao = 'Ritmo bom: direcionar o saldo do mês para a meta mais próxima do prazo.';
        else decisao = 'Manter o ritmo e tentar elevar a poupança em 5 pontos no próximo mês.';
        return { receitas, despesas, saldo: receitas - despesas, taxaPoupanca: poupanca.taxa, topCategorias, decisao };
    }
    const api = { numero, somarPorTipo, gastosPorCategoria, calcularTaxaPoupanca, gastoVsPrevisto, saldoProjetadoFimMes, comparativoMesAMes, acertoCasal, projecaoFaturaCartao, alertaMetaAtrasada, resumoFechamento };
    if (global) global.CasalFinancasKPIs = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
