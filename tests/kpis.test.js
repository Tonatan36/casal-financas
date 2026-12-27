'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
    calcularTaxaPoupanca,
    gastoVsPrevisto,
    saldoProjetadoFimMes,
    acertoCasal,
    resumoFechamento,
} = require('../kpis.js');

describe('calcularTaxaPoupanca', () => {
    it('calcula taxa e saldo corretamente para receita positiva', () => {
        const res = calcularTaxaPoupanca(5000, 3500);
        assert.equal(res.receitas, 5000);
        assert.equal(res.despesas, 3500);
        assert.equal(res.saldo, 1500);
        assert.equal(res.taxa, 30);
    });

    it('retorna taxa null quando receita é zero', () => {
        const res = calcularTaxaPoupanca(0, 1200);
        assert.equal(res.receitas, 0);
        assert.equal(res.despesas, 1200);
        assert.equal(res.saldo, -1200);
        assert.equal(res.taxa, null);
    });

    it('calcula taxa negativa quando o mês fecha no vermelho', () => {
        const res = calcularTaxaPoupanca(3000, 3600);
        assert.equal(res.receitas, 3000);
        assert.equal(res.despesas, 3600);
        assert.equal(res.saldo, -600);
        assert.equal(res.taxa, -20);
    });
});

describe('gastoVsPrevisto', () => {
    it('usa despesasPrevistas quando informado e positivo', () => {
        const res = gastoVsPrevisto({
            despesasRealizadas: 1500,
            despesasPrevistas: 2000,
            orcamentos: [
                { categoria: 'Alimentação', limite: 800 },
                { categoria: 'Lazer', limite: 400 },
            ],
            gastosPorCategoria: {
                Alimentação: 950,
                Lazer: 350,
            },
        });

        assert.equal(res.realizado, 1500);
        assert.equal(res.previsto, 2000);
        assert.equal(res.percentual, 75);
        assert.equal(res.topEstouradas.length, 1);
        assert.equal(res.topEstouradas[0].categoria, 'Alimentação');
        assert.equal(res.topEstouradas[0].excedente, 150);
    });

    it('faz fallback para a soma dos limites de orçamentos quando despesasPrevistas é zero', () => {
        const res = gastoVsPrevisto({
            despesasRealizadas: 900,
            despesasPrevistas: 0,
            orcamentos: [
                { categoria: 'Alimentação', limite: 800 },
                { categoria: 'Lazer', limite: 400 },
            ],
            gastosPorCategoria: {
                Alimentação: 500,
                Lazer: 400,
            },
        });

        assert.equal(res.realizado, 900);
        assert.equal(res.previsto, 1200);
        assert.equal(res.percentual, 75);
        assert.deepEqual(res.topEstouradas, []);
    });

    it('retorna percentual null quando não há previsto nem orçamentos', () => {
        const res = gastoVsPrevisto({
            despesasRealizadas: 500,
            despesasPrevistas: 0,
            orcamentos: [],
        });

        assert.equal(res.previsto, 0);
        assert.equal(res.percentual, null);
    });
});

describe('saldoProjetadoFimMes', () => {
    it('respeita o último dia real de fevereiro em ano não bissexto (28 dias)', () => {
        const res = saldoProjetadoFimMes({
            saldoBase: 1000,
            dataBase: '2026-02-10',
            mes: '2026-02',
            transacoes: [
                { data_lancamento: '2026-02-05', tipo: 'despesa', valor: 200 },
                { data_lancamento: '2026-02-15', tipo: 'receita', valor: 500 },
            ],
            contasAgendadas: [
                { data_vencimento: '2026-02-28', tipo: 'despesa', valor: 300, pago: false },
                { data_vencimento: '2026-02-29', tipo: 'despesa', valor: 999, pago: false },
                { data_vencimento: '2026-02-20', tipo: 'despesa', valor: 150, pago: true },
            ],
        });

        assert.equal(res.saldoProjetado, 1200);
        assert.equal(res.saldoBase, 1000);
        assert.equal(res.mes, '2026-02');
    });

    it('inclui o dia 29 em fevereiro de ano bissexto', () => {
        const res = saldoProjetadoFimMes({
            saldoBase: 1000,
            dataBase: '2024-02-20',
            mes: '2024-02',
            transacoes: [],
            contasAgendadas: [
                { data_vencimento: '2024-02-29', tipo: 'despesa', valor: 250, pago: false },
                { data_vencimento: '2024-02-30', tipo: 'despesa', valor: 400, pago: false },
            ],
        });

        assert.equal(res.saldoProjetado, 750);
    });

    it('respeita o último dia real em meses de 30 dias', () => {
        const res = saldoProjetadoFimMes({
            saldoBase: 2000,
            dataBase: '2026-04-15',
            mes: '2026-04',
            transacoes: [],
            contasAgendadas: [
                { data_vencimento: '2026-04-30', tipo: 'despesa', valor: 600, pago: false },
                { data_vencimento: '2026-04-31', tipo: 'despesa', valor: 500, pago: false },
            ],
        });

        assert.equal(res.saldoProjetado, 1400);
    });
});

describe('acertoCasal', () => {
    it('aplica rateio explícito via percentual_ewerton', () => {
        const res = acertoCasal({
            transacoes: [
                { tipo: 'despesa', valor: 1000, responsavel: 'Ewerton', percentual_ewerton: 70 },
                { tipo: 'receita', valor: 5000, responsavel: 'Ewerton' },
            ],
        });

        assert.equal(res.parteEwerton, 700);
        assert.ok(Math.abs(res.parteBlenda - 300) < 1e-9);
        assert.equal(res.pagoEwerton, 1000);
        assert.equal(res.pagoBlenda, 0);
        assert.equal(res.quemDeve, 'Blenda');
        assert.ok(Math.abs(res.valor - 300) < 1e-9);
    });

    it('aplica regra de categoria quando percentual_ewerton não está definido', () => {
        const res = acertoCasal({
            planejamento: { renda_ewerton: 6000, renda_blenda: 4000 },
            regrasRateio: [
                { categoria: 'Moradia', regra: 'proporcional' },
                { categoria: 'Mercado', regra: 'igual' },
                { categoria: 'Assinatura Ewerton', regra: 'individual_ewerton' },
                { categoria: 'Assinatura Blenda', regra: 'individual_blenda' },
            ],
            transacoes: [
                { tipo: 'despesa', valor: 1000, categoria: 'Moradia', responsavel: 'Ewerton' },
                { tipo: 'despesa', valor: 400, categoria: 'Mercado', responsavel: 'Blenda' },
                { tipo: 'despesa', valor: 100, categoria: 'Assinatura Ewerton', responsavel: 'Blenda' },
                { tipo: 'despesa', valor: 200, categoria: 'Assinatura Blenda', responsavel: 'Ewerton' },
            ],
        });

        assert.equal(res.parteEwerton, 900);
        assert.equal(res.parteBlenda, 800);
        assert.equal(res.pagoEwerton, 1200);
        assert.equal(res.pagoBlenda, 500);
        assert.equal(res.quemDeve, 'Blenda');
        assert.equal(res.valor, 300);
    });

    it('divide despesa do Casal em 50/50 sem gerar dívida', () => {
        const res = acertoCasal({
            transacoes: [
                { tipo: 'despesa', valor: 500, categoria: 'Outros', responsavel: 'Casal' },
            ],
        });

        assert.equal(res.parteEwerton, 250);
        assert.equal(res.parteBlenda, 250);
        assert.equal(res.pagoEwerton, 250);
        assert.equal(res.pagoBlenda, 250);
        assert.equal(res.quemDeve, null);
        assert.equal(res.valor, 0);
    });
});

describe('resumoFechamento', () => {
    it('retorna apenas as top 3 categorias ordenadas por valor e decisão para taxa >= 20%', () => {
        const res = resumoFechamento({
            receitas: 10000,
            despesas: 7000,
            gastosPorCategoria: {
                Alimentação: 2500,
                Moradia: 2000,
                Transporte: 1500,
                Lazer: 1000,
            },
        });

        assert.equal(res.saldo, 3000);
        assert.equal(res.taxaPoupanca, 30);
        assert.deepEqual(
            res.topCategorias.map(item => item.categoria),
            ['Alimentação', 'Moradia', 'Transporte']
        );
        assert.equal(res.decisao, 'Ritmo bom: direcionar o saldo do mês para a meta mais próxima do prazo.');
    });

    it('gera decisão de revisão quando a maior categoria concentra mais de 40% das despesas', () => {
        const res = resumoFechamento({
            receitas: 5000,
            despesas: 4000,
            gastosPorCategoria: {
                Moradia: 2000,
                Alimentação: 1200,
                Lazer: 800,
            },
        });

        assert.equal(
            res.decisao,
            'Revisar o orçamento de Moradia, que concentrou 50% das despesas.'
        );
    });

    it('gera decisão de manter o ritmo quando poupança está entre 0% e 20% sem concentração acima de 40%', () => {
        const res = resumoFechamento({
            receitas: 10000,
            despesas: 9000,
            gastosPorCategoria: {
                Moradia: 3000,
                Alimentação: 3000,
                Transporte: 3000,
            },
        });

        assert.equal(res.taxaPoupanca, 10);
        assert.equal(res.decisao, 'Manter o ritmo e tentar elevar a poupança em 5 pontos no próximo mês.');
    });

    it('gera decisão de mês no vermelho quando despesas superam receitas', () => {
        const res = resumoFechamento({
            receitas: 3000,
            despesas: 3600,
            gastosPorCategoria: {
                Cartão: 2200,
                Mercado: 1400,
            },
        });

        assert.equal(res.taxaPoupanca, -20);
        assert.equal(res.decisao, 'Mês no vermelho: cortar primeiro Cartão no próximo mês.');
    });

    it('gera decisão para mês sem receitas', () => {
        const res = resumoFechamento({
            receitas: 0,
            despesas: 1000,
            gastosPorCategoria: {
                Mercado: 1000,
            },
        });

        assert.equal(res.taxaPoupanca, null);
        assert.equal(res.decisao, 'Sem receitas no mês: revise o planejamento antes de fechar o próximo mês.');
    });
});
