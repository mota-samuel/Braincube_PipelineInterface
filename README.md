# Braincube ETL — Frontend

Painel web que consome a API do Braincube ETL.

HTML, CSS e JavaScript puros. Sem npm, sem build, sem dependências.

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

`frontend_dir` é relativo à raiz do repositório do ETL. Clone este
repositório ao lado dele:

```
BrainCube_ETL/
├── src/
├── config/
└── frontend/          <- este repositório
```

## Instalação

```powershell
git clone <url-deste-repo> frontend
```

Depois, no repositório do ETL:

```powershell
.\.venv\Scripts\python.exe -m src.auth --usuario seu_nome
```

Cole o hash em `config/auth.yaml` e suba:

```powershell
.\.venv\Scripts\python.exe -m src.scheduler --servidor
```

Acesse `http://localhost:8765/`.

## Estrutura

| Arquivo | Responsabilidade |
|---|---|
| `index.html` | estrutura do painel |
| `login.html` | autenticação |
| `config.js` | URL base da API |
| `css/estilo.css` | tema e layout |
| `js/api.js` | cliente HTTP e redirecionamento em 401 |
| `js/app.js` | lógica do painel e gráficos em SVG |

## Contrato consumido

| Rota | Retorno |
|---|---|
| `GET /api/v1/sessao` | `{usuario, restante_s}` ou 401 |
| `POST /api/v1/login` | cookie de sessão |
| `POST /api/v1/logout` | 204 |
| `GET /api/v1/estado` | estado ao vivo |
| `GET /api/v1/historico?dia=` | totais do dia |
| `GET /api/v1/serie` | execuções por dia |
| `GET /api/v1/duracoes?dia=` | duração por job |
| `GET /api/v1/eventos?dia=&nivel=` | log filtrado |

Todas exigem sessão, exceto `login` e `logout`.

## Limitações conhecidas

- Os gráficos mostram duração **por job**. Duração por consulta individual
  existe apenas ao vivo, porque `execucoes.jsonl` registra por job.
- As logos estão atrás de autenticação, então não aparecem na tela de login.
- Não há modo offline: sem API, o painel mostra o indicador de desconexão.