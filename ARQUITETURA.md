# Arquitetura do front

HTML, CSS e JavaScript **sem build**: módulos ES nativos (`import`/`export`)
servidos pela própria API do back. As regras abaixo são conferidas por
`test/unit/arquitetura.test.mjs`.

## Camadas (`js/`)

```text
telas/<tela>/   uma pasta por página; main.js monta a tela
     │
componentes/    peças reutilizáveis: menu, reinício, tooltip, gráficos,
     │          filtro visual, seletor de definições, métricas do preview
servicos/       endpoints da API por contexto (identidade, painel, agenda,
     │          consultas, configuracao); as telas não montam URL
nucleo/         http (único fetch), html (esc, criar), formatos pt-BR, sessão
```

- Dependências só descem: `telas → componentes → servicos → nucleo`.
- Uma tela **não importa** outra tela.
- Só `nucleo/http.js` chama `fetch`: 401 volta ao login, erros viram
  `ErroApi` com a mensagem do back, falha de rede tem orientação.
- Nenhum módulo pendura objetos em `window`; tudo chega por `import`.
- `esc()` existe só em `nucleo/html.js`. Valores da API entram em HTML por
  `esc()` ou por `textContent`.
- Cada página carrega só `config.js` (script clássico que define a URL da
  API) e o `main.js` da sua tela.

## Telas

| Tela | Módulos |
|---|---|
| Painel (`telas/painel`) | contexto, vivo, indicadores, graficos, execucoes, eventos, carregamentos |
| Agenda (`telas/agenda`) | contexto, agendamento (regras puras, testadas), lista, formulario, acoes |
| Consultas (`telas/consultas`) | contexto, lista, controles, avancado, faixa, etapa, salvamento, abrir, preview, publicar, duplicar, ajuda |
| Usuários, Configuração, Login | `main.js` |

O `main.js` de Consultas documenta as regras contra perda de dados
(sincronizar antes de redesenhar, fila de salvamento, geração).

## CSS (`css/`)

```text
base/         tokens.css (cores e superfícies), base.css (reset, corpo, títulos, utilitários)
componentes/  menu, secao, tabela, formulario, dialogo, reinicio
telas/        painel, agenda, consultas, configuracao, login
```

Ordem nas páginas: base → componentes → tela. Cores só por tokens
(`var(--...)`) definidos em `base/tokens.css`.

## Onde colocar código novo

- Nova chamada à API → função em `servicos/<contexto>.js`.
- Formato de data/número, escape, sessão → `nucleo/`.
- Peça usada por mais de uma tela → `componentes/`.
- Regra que não precisa de DOM (como `telas/agenda/agendamento.js`) →
  função pura no módulo da tela, com teste em `test/unit/`.
- Estilo de uma tela → `css/telas/<tela>.css`; reutilizável →
  `css/componentes/`.

## Por que sem build

O painel é servido pela API do ETL na rede interna: sem Node no servidor,
sem etapa de empacotamento. Módulos ES nativos dão imports explícitos e
escopo por arquivo. O custo: a página precisa ser aberta por HTTP (pela API
ou pelo Live Server); abrir o HTML direto do disco (`file://`) não carrega
módulos.
