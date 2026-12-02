# Testes do front (Braincube ETL)

Precisa do [Node.js](https://nodejs.org) 22 ou mais novo.

## Testes de unidade (rápidos, sem navegador)

```bash
npm test
```

Cobrem a lógica pura, importando os módulos (`test/unit/*.test.mjs`):
o núcleo (formatos pt-BR, escape, query string, papéis), o endereço da API
(`config.js`), o editor visual de filtros, incluindo todos os exemplos da
documentação de operadores do Braincube, o seletor de definições, os
gráficos e o rodapé de métricas, as regras de agendamento da Agenda, a árvore de pastas das Consultas e a
**arquitetura** (`arquitetura.test.mjs`: camadas, telas que não se importam,
único `fetch`, nada em `window`, páginas com um só módulo de entrada).

## Testes de ponta a ponta (navegador de verdade)

Sobem a API **real** do back servindo este front e percorrem as telas como
uma pessoa: login, menu por perfil, Consultas (configurações avançadas,
filtro visual, etapas, publicar, descartar, excluir), Agenda, Usuários,
Painel (com dados de exemplo de `test/e2e/dados_painel.js`: gráficos,
tooltip, troca de dia, filtros), menu lateral recolhível, a tela de Configuração (papel desenvolvedor: senha
para salvar, segredos que nunca voltam, conta protegida em Usuários) e a
versão de celular.

Na primeira vez:

```bash
npm install
```

```bash
npx playwright install chromium
```

Para rodar:

```bash
npm run test:e2e
```

O back é procurado ao lado desta pasta (`BrainCube_ETL` ou
`BraincubeETL_TableCSV`). Em outro lugar, informe o caminho em `BACK_DIR`
(PowerShell: `$env:BACK_DIR = "C:\caminho\do\back"`). As consultas, a agenda
e os usuários são **cópias temporárias**: os testes nunca alteram seus
arquivos reais nem chamam a API do Braincube.

Quando um teste falha, o relatório com captura de tela e o passo a passo
fica em `playwright-report/` (`npx playwright show-report`).

A integração contínua (`.github/workflows/testes.yml`) roda os dois grupos a
cada push na `main` e em todo pull request, usando a `main` do back.
