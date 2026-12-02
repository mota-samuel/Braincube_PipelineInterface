# Braincube ETL — Frontend

Painel web que consome a API do Braincube ETL.

HTML, CSS e JavaScript puros, em módulos ES nativos. Sem build: o
navegador carrega os arquivos como estão. O `npm` só é usado nos testes.
Organização e regras em [`ARQUITETURA.md`](ARQUITETURA.md).

## Como o front é servido

O próprio ETL serve estes arquivos. Não há servidor web separado.

O backend aponta para esta pasta em `config/settings.yaml`:

```yaml
api:
  host: 0.0.0.0
  porta: 8765
  frontend_dir: frontend
  sessao_horas: 12
```

`frontend_dir` é relativo à raiz do repositório do ## Primeiro acesso

No repositório do ETL, crie o primeiro usuário e suba o serviço:

```powershell
.\.venv\Scripts\python.exe -m src.usuarios --usuario seu_nome --papel desenvolvedor
```

```powershell
.\run_scheduler_loop.bat
```

Acesse `http://localhost:8765/`.

## Telas

| Página | Quem acessa | O que faz |
|---|---|---|
| `index.html` | todos | painel: execução ao vivo, indicadores, gráficos, jobs, eventos; reiniciar serviço (admin) |
| `agenda.html` | admin | jobs do `schedule.yaml` e execução manual |
| `consultas.html` | admin | editor de consultas, pré-visualização e publicação |
| `usuarios.html` | admin | usuários, papéis e senhas |
| `configuracao.html` | desenvolvedor | Braincube, e-mail, Teams, ambiente e `settings.yaml` |
| `login.html` | todos | entrada |

## Contrato consumido

Todas as rotas ficam em `js/servicos/`, uma função por chamada:

| Serviço | Rotas |
|---|---|
| `identidade.js` | `/login`, `/logout`, `/usuarios` |
| `painel.js` | `/estado`, `/historico`, `/serie`, `/duracoes`, `/eventos`, `/logos` |
| `agenda.js` | `/jobs`, `/execucoes` |
| `consultas.js` | `/queries/...` |
| `configuracao.js` | `/configuracao`, `/servico` |

`/sessao` fica em `js/nucleo/sessao.js`. Todas exigem sessão, exceto `login`.

s?dia=` | duração por job |
| `GET /api/v1/eventos?dia=&nivel=` | log filtrado |

Todas exigem sessão, exceto `login` e `logout`.

## Limitações conhecidas

- Os gráficos mostram duração **por job**. Duração por consulta individual
  existe apenas ao vivo, porque `execucoes.jsonl` registra por job.
- As logos estão atrás de autenticação, então não aparecem na tela de login.
- Não há modo offline: sem API, o painel mostra o indicador de desconexão.
- A página precisa ser aberta por HTTP (pela API ou pelo Live Server):
  módulos ES não carregam de `file://`.