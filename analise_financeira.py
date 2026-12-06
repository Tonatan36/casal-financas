import os
import pandas as pd
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()
url = os.getenv("SUPABASE_URL")
key = os.getenv("SUPABASE_KEY")

if not url or not key:
    raise ValueError("Credenciais SUPABASE_URL ou SUPABASE_KEY não encontradas no .env")

supabase: Client = create_client(url, key)


def executar_pipeline_analitico():
    print("🔄 Extraindo dados do Supabase...")

    res_transacoes = supabase.table("transacoes").select("*").execute()
    res_orcamentos = supabase.table("orcamentos_categoria").select("*").execute()

    df_trans = pd.DataFrame(res_transacoes.data)
    df_orc = pd.DataFrame(res_orcamentos.data)

    if df_trans.empty:
        print("⚠️ Nenhuma transação encontrada na base de dados.")
        return

    df_trans["valor"] = pd.to_numeric(df_trans["valor"], errors="coerce").fillna(0)
    # O app grava a data em "data_lancamento"; versões antigas usavam "data".
    coluna_data = "data_lancamento" if "data_lancamento" in df_trans.columns else "data"
    if coluna_data not in df_trans.columns:
        raise ValueError("Coluna de data não encontrada (esperado data_lancamento ou data)")
    df_trans["data"] = pd.to_datetime(df_trans[coluna_data])
    df_trans["mes_ano"] = df_trans["data"].dt.to_period("M").astype(str)

    mes_atual = df_trans["mes_ano"].max()
    df_mes = df_trans[df_trans["mes_ano"] == mes_atual]

    receitas = df_mes[df_mes["tipo"] == "receita"]["valor"].sum()
    despesas = df_mes[df_mes["tipo"] == "despesa"]["valor"].sum()
    saldo = receitas - despesas
    taxa_poupanca = ((receitas - despesas) / receitas * 100) if receitas > 0 else 0

    print(f"\n📊 RESUMO EXECUTIVO ({mes_atual})")
    print("-" * 40)
    print(f"Total Receitas:   R$ {receitas:,.2f}")
    print(f"Total Despesas:   R$ {despesas:,.2f}")
    print(f"Saldo Líquido:    R$ {saldo:,.2f}")
    print(f"Taxa de Poupança: {taxa_poupanca:.1f}%")
    print("-" * 40)

    gastos_cat = (
        df_mes[df_mes["tipo"] == "despesa"]
        .groupby("categoria")["valor"]
        .sum()
        .reset_index()
        .rename(columns={"valor": "gasto_realizado"})
    )

    if not df_orc.empty and "mes_referencia" in df_orc.columns:
        df_orc["mes_ano"] = pd.to_datetime(df_orc["mes_referencia"]).dt.to_period("M").astype(str)
        orc_mes = df_orc[df_orc["mes_ano"] == mes_atual][["categoria", "limite"]]

        analise_desvio = pd.merge(gastos_cat, orc_mes, on="categoria", how="outer").fillna(0)
        analise_desvio["desvio_reais"] = analise_desvio["limite"] - analise_desvio["gasto_realizado"]
        analise_desvio["uso_percentual"] = analise_desvio.apply(
            lambda x: (x["gasto_realizado"] / x["limite"] * 100) if x["limite"] > 0 else 0,
            axis=1,
        )

        print("\n🎯 ORÇADO VS. REALIZADO POR CATEGORIA:")
        print(analise_desvio.to_string(index=False))

    os.makedirs("exports", exist_ok=True)
    caminho_csv = f"exports/base_analitica_{mes_atual}.csv"
    df_trans.to_csv(caminho_csv, index=False, sep=";", decimal=",")
    print(f"\n✅ Base normalizada exportada com sucesso para: {caminho_csv}")

    # Resumo de fechamento do mês (mesma lógica de resumoFechamento em kpis.js)
    gastos_mes = df_mes[df_mes["tipo"] == "despesa"].groupby("categoria")["valor"].sum()
    top3 = [
        {
            "categoria": cat,
            "valor": float(val),
            "percentual": (float(val) / despesas * 100) if despesas > 0 else 0,
        }
        for cat, val in gastos_mes.sort_values(ascending=False).head(3).items()
    ]
    if receitas <= 0:
        decisao = "Sem receitas no mês: revise o planejamento antes de fechar o próximo mês."
    elif taxa_poupanca < 0:
        maior = top3[0]["categoria"] if top3 else "a maior despesa"
        decisao = f"Mês no vermelho: cortar primeiro {maior} no próximo mês."
    elif top3 and top3[0]["percentual"] > 40:
        decisao = f"Revisar o orçamento de {top3[0]['categoria']}, que concentrou {top3[0]['percentual']:.0f}% das despesas."
    elif taxa_poupanca >= 20:
        decisao = "Ritmo bom: direcionar o saldo do mês para a meta mais próxima do prazo."
    else:
        decisao = "Manter o ritmo e tentar elevar a poupança em 5 pontos no próximo mês."

    print(f"\n🔒 RESUMO DE FECHAMENTO ({mes_atual})")
    print("-" * 40)
    for item in top3:
        print(f"{item['categoria']}: R$ {item['valor']:,.2f} ({item['percentual']:.0f}% das despesas)")
    print(f"Decisão: {decisao}")
    print("-" * 40)

    caminho_md = f"exports/resumo_fechamento_{mes_atual}.md"
    linhas_md = [
        f"# Resumo de fechamento — {mes_atual}",
        "",
        f"- Receitas: R$ {receitas:,.2f}",
        f"- Despesas: R$ {despesas:,.2f}",
        f"- Saldo: R$ {saldo:,.2f}",
        f"- Taxa de poupança: {taxa_poupanca:.1f}%",
        "",
        "## Top 3 categorias",
        "",
    ]
    for item in top3:
        linhas_md.append(f"- {item['categoria']}: R$ {item['valor']:,.2f} ({item['percentual']:.0f}% das despesas)")
    linhas_md += ["", f"## Decisão para o próximo mês", "", decisao, ""]
    with open(caminho_md, "w", encoding="utf-8") as arquivo_md:
        arquivo_md.write("\n".join(linhas_md))
    print(f"✅ Resumo de fechamento salvo em: {caminho_md}")


if __name__ == "__main__":
    executar_pipeline_analitico()