"""Servidor para os testes de ponta a ponta do front.

Sobe a API real do back servindo este front, sobre CÓPIAS temporárias de
config/queries, config/schedule.yaml e config/inputs: publicar ou excluir
durante os testes nunca toca os arquivos de verdade. Não chama a API do
Braincube (a pré-visualização não é exercitada aqui).

Usuários criados: admin / senha-admin-e2e e leitor / senha-leitor-e2e.

Uso:
    python test/e2e/servidor_teste.py --porta 8799 [--back CAMINHO_DO_BACK]

Sem --back, usa a variável BACK_DIR ou procura a pasta do back ao lado
desta (BrainCube_ETL ou BraincubeETL_TableCSV).
"""
from __future__ import annotations

import argparse
import os
import shutil
import sys
import tempfile
import time
from pathlib import Path

FRONT = Path(__file__).resolve().parents[2]


def achar_back(informado: str | None) -> Path:
    candidatos = [informado, os.environ.get("BACK_DIR"),
                  FRONT.parent / "BrainCube_ETL", FRONT.parent / "BraincubeETL_TableCSV"]
    for candidato in candidatos:
        if candidato and ((Path(candidato) / "src" / "bootstrap.py").exists()
                          or (Path(candidato) / "src" / "api.py").exists()):
            return Path(candidato).resolve()
    sys.exit("back não encontrado: use --back ou BACK_DIR")


def semear_saida(queries: Path, saida: Path, nome: str) -> None:
    """Arquivo de "última execução" para o teste de exportar dados (o
    Braincube não é chamado aqui)."""
    import yaml
    arquivos = list(queries.rglob(nome + ".yaml"))
    if not arquivos:
        return
    output = (yaml.safe_load(arquivos[0].read_text(encoding="utf-8-sig")) or {}).get("output") or {}
    colunas = output.get("columns") or ["Timestamp", "Valor"]
    destino = saida / output.get("file", nome + ".csv")
    destino.parent.mkdir(parents=True, exist_ok=True)
    linhas = [";".join(colunas)] + [";".join(f"{c}_{i}" for c in colunas) for i in range(3)]
    destino.write_text("\n".join(linhas) + "\n", encoding="utf-8-sig")


def main() -> None:
    argumentos = argparse.ArgumentParser()
    argumentos.add_argument("--porta", type=int, default=8799)
    argumentos.add_argument("--back")
    opcoes = argumentos.parse_args()

    back = achar_back(opcoes.back)
    sys.path.insert(0, str(back))
    os.environ.setdefault("BRAINCUBE_API_KEY", "e2e")

    try:  # back organizado por contexto (DDD)
        from src.agendamento.aplicacao.execucao_manual import ExecutorManual
        from src.agendamento.infraestrutura.repositorio_agenda import RepositorioAgenda, consultas_disponiveis
        from src.compartilhado.configuracao import Settings
        from src.consultas.aplicacao.formulario import EditorFormulario
        from src.consultas.infraestrutura.catalogo_local import catalogo_variaveis
        from src.identidade.aplicacao.autenticacao import Autenticador
        from src.identidade.infraestrutura.repositorio_usuarios import RepositorioUsuarios
        from src.interfaces.http.servidor import Rotas, ServidorApi
    except ImportError:  # layout antigo, módulos soltos em src/
        from src.agenda import ExecutorManual, RepositorioAgenda, consultas_disponiveis
        from src.api import Rotas, ServidorApi
        from src.auth import Autenticador
        from src.config import Settings
        from src.consultas_form import EditorFormulario, catalogo_variaveis
        from src.usuarios import RepositorioUsuarios

    raiz = Path(tempfile.mkdtemp(prefix="etl-e2e-"))
    config = raiz / "config"
    shutil.copytree(back / "config" / "queries", config / "queries")
    if (back / "config" / "inputs").is_dir():
        shutil.copytree(back / "config" / "inputs", config / "inputs")
    shutil.copy(back / "config" / "schedule.yaml", config / "schedule.yaml")

    settings = Settings(base_url="http://braincube.invalido", braincube="e2e", api_key="e2e",
                        data_dir=raiz / "dados", consultas_dir=config / "queries")
    semear_saida(config / "queries", raiz / "dados" / "output", "time_running_dia_mb15")
    usuarios = RepositorioUsuarios(raiz / "usuarios.json")
    usuarios.criar("admin", "senha-admin-e2e", "admin")
    usuarios.criar("leitor", "senha-leitor-e2e", "usuario")
    try:  # nível Operador (back com os níveis de acesso)
        usuarios.criar("opera", "senha-opera-e2e", "operador")
    except Exception:
        pass
    try:  # papel e tela de Configuração (back com o nível desenvolvedor)
        from src.ambiente.aplicacao.servico import ServicoConfiguracao
        from src.ambiente.infraestrutura.repositorio import RepositorioInstancia
        usuarios.criar("dev", "senha-dev-e2e", "desenvolvedor")
        repositorio = RepositorioInstancia(raiz / "instancia")
        servidor = None
        try:  # seção "Servidor e pastas" (settings.yaml temporário)
            from src.ambiente.aplicacao.servidor import ServicoServidor
            from src.bootstrap import _e_desenvolvedor_ativo
            arquivo_settings = raiz / "settings.yaml"
            arquivo_settings.write_text(
                f"data_dir: {settings.data_dir}\nmax_workers: 1\nconsultas_dir: {config / 'queries'}\n"
                f"api:\n  host: 127.0.0.1\n  porta: {opcoes.porta}\n  frontend_dir: {FRONT}\n"
                f"  arquivo_usuarios: {raiz / 'usuarios.json'}\n  cookie_secure: false\n",
                encoding="utf-8")
            settings.api.arquivo_usuarios = raiz / "usuarios.json"
            settings.api.porta, settings.api.host, settings.api.frontend_dir = opcoes.porta, "127.0.0.1", FRONT
            settings.api.cookie_secure = False
            servidor = ServicoServidor(arquivo_settings, settings, repositorio.pasta / "backups", _e_desenvolvedor_ativo)
        except ImportError:
            pass
        configuracao = ServicoConfiguracao(repositorio, servidor=servidor) if servidor else ServicoConfiguracao(repositorio)
        configuracao.migrar_se_preciso(settings, None)
        extras = {"configuracao": configuracao, "settings": settings}
    except ImportError:
        extras = {}
    try:  # reinício pelo painel (aqui só responde; não há laço do serviço)
        from src.interfaces.controle_servico import ControleServico
        extras["controle"] = ControleServico(lambda: False)
    except ImportError:
        pass
    agenda = RepositorioAgenda(config / "schedule.yaml")

    editor = EditorFormulario(settings, config / "queries")

    class BraincubeFalso:
        """Catálogo previsível: as variáveis de config/inputs do dataset e
        duas extras, no formato de variables_summary da API."""
        def __init__(self, _settings):
            pass

        def variables_summary(self, data_source, numero):
            itens = [{"bcId": int(v["uuid"].split("/d")[1]), "standard": v["nome"]}
                     for v in catalogo_variaveis(config / "inputs") if v["uuid"].startswith(data_source + "/")]
            return itens + [{"bcId": 999001, "standard": "Variável de teste – Pressão"},
                            {"bcId": 999002, "standard": "Variável de teste – Temperatura"}]

    editor.catalogo._fabrica = BraincubeFalso

    rotas = Rotas(
        estado=lambda: {"agora": "01/12/2026 10:00:00",
                        "resumo": {"total": 0, "concluidas": 0, "falhas": 0, "percentual": 0},
                        "consultas": [], "jobs": []},
        historico=lambda dia: {"data": dia, "total": 0, "datas": []},
        serie=lambda: {"dias": []},
        duracoes=lambda dia: {"data": dia, "jobs": []},
        eventos=lambda dia, nivel: {"total": 0, "eventos": [], "truncado": False,
                                    "niveis": ["INFO", "WARNING", "ERROR"]},
        logos=lambda nome: None,
        agenda=agenda,
        executor=ExecutorManual(settings, agenda),
        consultas=lambda: consultas_disponiveis(config / "queries"),
        editor=editor,
        **extras,
    )
    try:  # cadastro por e-mail e senha inicial (back com a política de senha); só valores de teste
        from src.identidade.aplicacao.email_empresa import RegraEmail
        rotas.regra_email = lambda: RegraEmail(dominios=["exemplo.com"])
        rotas.senha_inicial = lambda: "Inicial@2026"
    except ImportError:
        pass
    try:  # CPU e memória reais do processo de teste (back com o medidor)
        from src.ambiente.infraestrutura.recursos import MonitorRecursos
        rotas.recursos = MonitorRecursos(intervalo_s=1).iniciar().estado
    except ImportError:
        pass
    ServidorApi(rotas, Autenticador(usuarios, b"e2e-segredo-" * 3, 12), usuarios,
                frontend=FRONT, host="127.0.0.1", porta=opcoes.porta, cookie_secure=False).iniciar()
    print(f"servidor de teste em http://127.0.0.1:{opcoes.porta}/ (dados em {raiz})", flush=True)
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        pass
    finally:
        shutil.rmtree(raiz, ignore_errors=True)


if __name__ == "__main__":
    main()
