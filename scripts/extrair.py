"""Leitor do layout PIM de dezembro de 2026. Saída privada para o importador."""
import hashlib
import json
import re
import sys
from datetime import datetime
from openpyxl import load_workbook


def texto(valor):
    return " ".join(str(valor).split()) if valor is not None else ""


def extrair(arquivo):
    aba = load_workbook(arquivo, data_only=True, read_only=True).active
    linhas = list(aba.values)
    cab = linhas[1]
    if (len(linhas) != 378 or hashlib.sha256(repr(cab).encode()).hexdigest()
            != "97f8a3ad5d03c0bbfeffde7a86a9e5f59d8f06a7e92f31fdf0d8171d3ff067dd"):
        raise ValueError("Layout diferente do homologado")
    if [(i, x) for i, x in enumerate(linhas[-1]) if x is not None] != [(38, "SIM")]:
        raise ValueError("Conferir linha 378")

    cursos, turmas, registros = {}, {}, []
    for n, r in enumerate(linhas[2:-1], 3):
        codigo, unidade, nome, curso, periodo = map(texto, (r[2], r[3], r[4], r[6], r[8]))
        curso = cursos.setdefault(curso.casefold(), curso)
        if not all((codigo, unidade, nome, curso, periodo)):
            raise ValueError(f"Identificação incompleta na linha {n}")
        turmas.setdefault(codigo, set()).add((unidade, curso, periodo))
        falta = None if r[5] is None else float(texto(r[5]).replace(",", "."))
        if falta is not None and not 0 <= falta <= 100:
            raise ValueError(f"Frequência inválida na linha {n}")
        def marcadas(inicio, fim):
            return [texto(cab[i]) for i in range(inicio, fim) if texto(r[i]) == "SIM"]

        avaliacoes = [i for i in range(41, 58, 2) if texto(r[i])]
        if len(avaliacoes) != int(r[60] == "Atendimento registrado"):
            raise ValueError(f"Conferir avaliação na linha {n}")
        registro = dict(linha=n, nome=nome, codigo=codigo, unidade=unidade, curso=curso,
                        periodo=periodo, falta=falta, instrutor=r[1], dias=r[7],
                        competencias=marcadas(9, 20), barreiras=marcadas(20, 32),
                        oficinas=marcadas(32, 40), situacao=r[61], evidencia=r[62],
                        questionario=r[9] is not None, atividade=r[59])
        for i in avaliacoes:
            data = re.search(r"\d{2}/\d{2}/\d{4}", cab[i]).group()
            registro.update(data=datetime.strptime(data, "%d/%m/%Y").date().isoformat(),
                            horario=r[i-1], relato=r[i])
        registros.append(registro)
    for r in registros:
        variantes = sorted(turmas[r["codigo"]])
        r["turma"] = r["codigo"]
        if len(variantes) > 1:
            indice = variantes.index((r["unidade"], r["curso"], r["periodo"]))
            r["turma"] += f"~{indice+1}"
    return registros


if __name__ == "__main__":
    print(json.dumps(extrair(sys.argv[1]), allow_nan=False))
