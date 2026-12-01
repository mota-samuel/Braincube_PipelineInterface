/* Gráficos do Painel, em SVG puro (sem biblioteca).
 *
 * Cada função recebe os dados da API e a largura disponível e devolve uma
 * string SVG. Toda marca com informação tem `data-tip` (linhas separadas por
 * "\n": a primeira é o título, as demais "rótulo|valor") e tabindex, para o
 * tooltip funcionar com mouse e teclado. Nada aqui toca no DOM: as funções
 * são puras e testadas em test/unit/graficos.test.js.
 *
 * Cores: verde-azulado (OK) e vermelho (falha) foram validados para
 * daltonismo; mesmo assim a falha sempre tem uma segunda pista (posição no
 * topo da coluna, forma de "x" na linha do tempo, rótulo no tooltip).
 */
(function () {
  "use strict";

  const COR = { ok: "var(--graf-ok)", falha: "var(--graf-falha)", dado: "var(--graf-dado)" };
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"]/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]
  ));
  const r1 = (n) => Math.round(n * 10) / 10;
  const numero = (n) => Number(n || 0).toLocaleString("pt-BR");
  const dataCurta = (iso) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) : "");

  function duracao(segundos) {
    if (segundos == null || Number.isNaN(Number(segundos))) return "-";
    const s = Number(segundos);
    if (s < 60) return s.toFixed(1).replace(".", ",") + " s";
    const m = Math.floor(s / 60);
    if (m < 60) return m + " min " + Math.round(s % 60) + " s";
    return Math.floor(m / 60) + " h " + (m % 60) + " min";
  }

  /* Escala "bonita": topo arredondado e 3–5 marcações inteiras. */
  function marcas(maximo, quantas = 4) {
    if (!(maximo > 0)) return [0, 1];
    const bruto = maximo / quantas;
    const potencia = Math.pow(10, Math.floor(Math.log10(bruto)));
    const passo = [1, 2, 2.5, 5, 10].map((f) => f * potencia).find((p) => p >= bruto) || bruto;
    const passoInteiro = Math.max(1, Math.round(passo));
    const lista = [];
    for (let v = 0; v < maximo + passoInteiro; v += passoInteiro) {
      lista.push(v);
      if (v >= maximo) break;
    }
    return lista;
  }

  const tip = (titulo, linhas) => esc([titulo].concat(linhas.map(([a, b]) => a + "|" + b)).join("\n"));

  /* Retângulo com cantos de 4px só no topo (base reta, presa ao eixo). */
  function colunaArredondada(x, y, w, h, cor, raio = 4) {
    if (h <= 0) return "";
    const r = Math.min(raio, w / 2, h);
    return '<path d="M' + r1(x) + "," + r1(y + h) + "V" + r1(y + r) +
      "Q" + r1(x) + "," + r1(y) + " " + r1(x + r) + "," + r1(y) +
      "H" + r1(x + w - r) + "Q" + r1(x + w) + "," + r1(y) + " " + r1(x + w) + "," + r1(y + r) +
      "V" + r1(y + h) + 'Z" fill="' + cor + '"></path>';
  }

  /* Barra horizontal: base reta à esquerda, ponta arredondada à direita. */
  function barraArredondada(x, y, w, h, cor, raio = 4) {
    if (w <= 0) return "";
    const r = Math.min(raio, h / 2, w);
    return '<path d="M' + r1(x) + "," + r1(y) + "H" + r1(x + w - r) +
      "Q" + r1(x + w) + "," + r1(y) + " " + r1(x + w) + "," + r1(y + r) +
      "V" + r1(y + h - r) + "Q" + r1(x + w) + "," + r1(y + h) + " " + r1(x + w - r) + "," + r1(y + h) +
      "H" + r1(x) + 'Z" fill="' + cor + '"></path>';
  }

  function vazio(texto) {
    return '<div class="graf-vazio">' + esc(texto) + "</div>";
  }

  /* ── Execuções por dia: colunas empilhadas OK + falha ─────────────── */

  function colunasPorDia(dias, { largura = 520, altura = 220, selecionado = "" } = {}) {
    dias = Array.isArray(dias) ? dias : [];
    if (!dias.length) return vazio("Sem histórico de execuções ainda.");

    const esq = 34, dir = 8, topo = 12, base = 26;
    const util = Math.max(largura - esq - dir, 60);
    const alturaUtil = altura - topo - base;
    const escala = marcas(Math.max(...dias.map((d) => d.total || 0), 1));
    const teto = escala[escala.length - 1];
    const banda = util / dias.length;
    const w = Math.max(6, Math.min(24, banda * 0.6));
    const y = (v) => topo + alturaUtil - (v / teto) * alturaUtil;
    const intervaloRotulo = Math.ceil(dias.length / Math.max(1, Math.floor(util / 44)));

    let grade = "";
    escala.forEach((v) => {
      grade += '<line class="graf-grade" x1="' + esq + '" x2="' + (largura - dir) + '" y1="' + r1(y(v)) +
        '" y2="' + r1(y(v)) + '"></line>' +
        '<text class="graf-eixo" x="' + (esq - 6) + '" y="' + r1(y(v) + 3.5) + '" text-anchor="end">' + numero(v) + "</text>";
    });

    let marcasSvg = "";
    dias.forEach((d, i) => {
      const x = esq + i * banda + (banda - w) / 2;
      const ok = d.ok || 0, falhas = d.falhas || 0, total = ok + falhas;
      const hOk = (ok / teto) * alturaUtil;
      const hFalha = (falhas / teto) * alturaUtil;
      const ativo = d.data === selecionado;
      const taxa = total ? Math.round((ok / total) * 1000) / 10 : 0;
      const dica = tip(dataCurta(d.data) + (ativo ? " (selecionado)" : ""), [
        ["Execuções", numero(total)], ["OK", numero(ok)], ["Falhas", numero(falhas)],
        ["Sucesso", String(taxa).replace(".", ",") + "%"],
      ]);
      // A falha fica no topo; 2px de fundo separam os dois segmentos.
      const vao = hOk > 0 && hFalha > 0 ? 2 : 0;
      marcasSvg += '<g class="graf-marca graf-coluna' + (ativo ? " ativo" : "") + '" tabindex="0" role="img" ' +
        'data-dia="' + esc(d.data) + '" data-tip="' + dica + '" aria-label="' +
        esc(dataCurta(d.data) + ": " + total + " execuções, " + falhas + " falhas") + '">' +
        (ativo ? '<rect class="graf-faixa" x="' + r1(esq + i * banda + 1) + '" y="' + topo + '" width="' +
          r1(banda - 2) + '" height="' + alturaUtil + '" rx="4"></rect>' : "") +
        '<rect class="graf-alvo" x="' + r1(esq + i * banda) + '" y="' + topo + '" width="' + r1(banda) +
        '" height="' + (alturaUtil + base) + '"></rect>' +
        (hFalha > 0
          ? colunaArredondada(x, y(total), w, Math.max(hFalha - vao, 1), COR.falha) +
            (hOk > 0 ? '<rect x="' + r1(x) + '" y="' + r1(y(ok)) + '" width="' + r1(w) + '" height="' + r1(Math.max(hOk, 0)) +
              '" fill="' + COR.ok + '"></rect>' : "")
          : colunaArredondada(x, y(ok), w, hOk, COR.ok)) +
        "</g>";
    });

    // Rótulos do eixo X: o dia selecionado e o último têm prioridade; os
    // demais entram a cada `intervaloRotulo` se não encostarem em nenhum.
    const centro = (i) => esq + i * banda + banda / 2;
    const prioridade = dias.map((d, i) => i).filter((i) => dias[i].data === selecionado || i === dias.length - 1);
    const escolhidos = prioridade.slice();
    dias.forEach((d, i) => {
      if (i % intervaloRotulo !== 0 || escolhidos.includes(i)) return;
      if (escolhidos.every((j) => Math.abs(centro(i) - centro(j)) >= 40)) escolhidos.push(i);
    });
    escolhidos.forEach((i) => {
      const ativo = dias[i].data === selecionado;
      marcasSvg += '<text class="graf-eixo' + (ativo ? " forte" : "") + '" x="' + r1(centro(i)) + '" y="' + (altura - 8) +
        '" text-anchor="middle">' + esc(dataCurta(dias[i].data)) + "</text>";
    });

    const base0 = '<line class="graf-base" x1="' + esq + '" x2="' + (largura - dir) + '" y1="' + r1(y(0)) + '" y2="' + r1(y(0)) + '"></line>';
    return '<svg class="graf" viewBox="0 0 ' + largura + " " + altura + '" width="' + largura + '" height="' + altura +
      '" role="group" aria-label="Execuções por dia, últimos ' + dias.length + ' dias">' + grade + marcasSvg + base0 + "</svg>";
  }

  /* ── Linha do tempo do dia: uma faixa por job, um ponto por execução ─ */

  function linhaDoTempo(registros, { largura = 520, alturaFaixa = 30 } = {}) {
    registros = (Array.isArray(registros) ? registros : []).filter((r) => r && r.hora);
    if (!registros.length) return vazio("Nenhuma execução registrada neste dia.");

    const jobs = [...new Set(registros.map((r) => r.job || "-"))].sort((a, b) => a.localeCompare(b));
    const nomeLargura = Math.min(150, Math.max(70, Math.max(...jobs.map((j) => j.length)) * 7 + 12));
    const esq = nomeLargura, dir = 12, topo = 6, base = 22;
    const util = Math.max(largura - esq - dir, 80);
    const altura = topo + jobs.length * alturaFaixa + base;
    const x = (hora) => {
      const [h, m, s] = String(hora).split(":").map(Number);
      return esq + (((h || 0) * 3600 + (m || 0) * 60 + (s || 0)) / 86400) * util;
    };

    let svg = "";
    [0, 3, 6, 9, 12, 15, 18, 21, 24].forEach((h) => {
      const xh = esq + (h / 24) * util;
      if (util < 300 && h % 6 !== 0) return;
      svg += '<line class="graf-grade" x1="' + r1(xh) + '" x2="' + r1(xh) + '" y1="' + topo + '" y2="' + (altura - base) + '"></line>' +
        '<text class="graf-eixo" x="' + r1(xh) + '" y="' + (altura - 6) + '" text-anchor="middle">' + String(h).padStart(2, "0") + "h</text>";
    });

    jobs.forEach((job, i) => {
      const yc = topo + i * alturaFaixa + alturaFaixa / 2;
      const rotulo = job.length > Math.floor((nomeLargura - 10) / 7) ? job.slice(0, Math.floor((nomeLargura - 10) / 7) - 1) + "…" : job;
      svg += '<line class="graf-faixa-linha" x1="' + esq + '" x2="' + (largura - dir) + '" y1="' + r1(yc) + '" y2="' + r1(yc) + '"></line>' +
        '<text class="graf-rotulo" x="' + (esq - 10) + '" y="' + r1(yc + 4) + '" text-anchor="end"><title>' + esc(job) + "</title>" + esc(rotulo) + "</text>";
    });

    // Jobs que rodam a cada poucos minutos geram pontos colados uns nos
    // outros (e o anel de um apaga o vizinho). Execuções a menos de
    // DISTANCIA_MIN px viram um grupo, desenhado como faixa contínua com
    // tooltip de resumo; execuções isoladas continuam como ponto.
    const DISTANCIA_MIN = 12;
    const hm = (hora) => String(hora || "").slice(0, 5);
    const pontoTip = (r) => {
      const falhou = r.status !== "ok";
      const linhas = [["Status", falhou ? "Falha" : "OK"], ["Duração", duracao(r.duracao)]];
      if (r.linhas != null) linhas.push(["Linhas", numero(r.linhas)]);
      if (falhou && r.erro) linhas.push(["Erro", String(r.erro).slice(0, 140)]);
      return tip(r.job + " · " + r.hora, linhas);
    };
    const falhaX = (xc, yc) => '<g transform="translate(' + r1(xc) + "," + r1(yc) + ')">' +
      '<circle r="7" fill="var(--card)"></circle><path d="M-4,-4L4,4M4,-4L-4,4" stroke="' + COR.falha +
      '" stroke-width="2.5" stroke-linecap="round"></path></g>';

    jobs.forEach((job, i) => {
      const yc = topo + i * alturaFaixa + alturaFaixa / 2;
      const doJob = registros
        .filter((r) => (r.job || "-") === job)
        .map((r) => ({ r, x: x(r.hora) }))
        .sort((a, b) => a.x - b.x);

      const grupos = [];
      doJob.forEach((item) => {
        const atual = grupos[grupos.length - 1];
        if (atual && item.x - atual[atual.length - 1].x < DISTANCIA_MIN) atual.push(item);
        else grupos.push([item]);
      });

      grupos.forEach((grupo) => {
        if (grupo.length === 1) {
          const { r, x: xc } = grupo[0];
          const falhou = r.status !== "ok";
          svg += '<g class="graf-marca graf-ponto" tabindex="0" role="img" data-tip="' + pontoTip(r) + '" aria-label="' +
            esc(r.job + " às " + r.hora + ": " + (falhou ? "falha" : "ok")) + '">' +
            '<circle class="graf-alvo" cx="' + r1(xc) + '" cy="' + r1(yc) + '" r="12"></circle>' +
            (falhou ? falhaX(xc, yc)
              : '<circle cx="' + r1(xc) + '" cy="' + r1(yc) + '" r="6" fill="var(--card)"></circle>' +
                '<circle cx="' + r1(xc) + '" cy="' + r1(yc) + '" r="4.5" fill="' + COR.ok + '"></circle>') +
            "</g>";
          return;
        }
        const x0 = grupo[0].x, x1 = grupo[grupo.length - 1].x;
        const falhas = grupo.filter((g) => g.r.status !== "ok");
        const duracoes = grupo.filter((g) => g.r.duracao != null).map((g) => Number(g.r.duracao));
        const comLinhas = grupo.filter((g) => g.r.linhas != null);
        const linhas = [
          ["Execuções", numero(grupo.length)],
          ["OK", numero(grupo.length - falhas.length)],
          ["Falhas", numero(falhas.length)],
        ];
        if (duracoes.length) linhas.push(["Duração média", duracao(duracoes.reduce((s, v) => s + v, 0) / duracoes.length)]);
        if (comLinhas.length) linhas.push(["Linhas", numero(comLinhas.reduce((s, g) => s + Number(g.r.linhas), 0))]);
        if (falhas.length) linhas.push(["Última falha", hm(falhas[falhas.length - 1].r.hora)]);
        const titulo = job + " · " + hm(grupo[0].r.hora) + " às " + hm(grupo[grupo.length - 1].r.hora);
        const altura = 10;
        svg += '<g class="graf-marca graf-grupo" tabindex="0" role="img" data-tip="' + tip(titulo, linhas) + '" aria-label="' +
          esc(titulo + ": " + grupo.length + " execuções, " + falhas.length + " falhas") + '">' +
          '<rect class="graf-alvo" x="' + r1(x0 - 8) + '" y="' + r1(yc - 12) + '" width="' + r1(x1 - x0 + 16) + '" height="24"></rect>' +
          '<rect x="' + r1(x0 - altura / 2) + '" y="' + r1(yc - altura / 2) + '" width="' + r1(x1 - x0 + altura) +
          '" height="' + altura + '" rx="' + altura / 2 + '" fill="' + COR.ok + '"></rect>' +
          falhas.map((g) => falhaX(g.x, yc)).join("") +
          "</g>";
      });
    });

    return '<svg class="graf" viewBox="0 0 ' + largura + " " + altura + '" width="' + largura + '" height="' + altura +
      '" role="group" aria-label="Linha do tempo das execuções do dia">' + svg + "</svg>";
  }

  /* ── Duração por job: barra da média, traço do mínimo ao máximo ─────── */

  function duracaoPorJob(jobs, { largura = 520, alturaFaixa = 34 } = {}) {
    jobs = (Array.isArray(jobs) ? jobs : []).slice().sort((a, b) => (b.media || 0) - (a.media || 0));
    if (!jobs.length) return vazio("Sem duração registrada neste período.");

    const nomeLargura = Math.min(150, Math.max(70, Math.max(...jobs.map((j) => (j.job || "").length)) * 7 + 12));
    const esq = nomeLargura, dir = 70, topo = 4, base = 4;
    const util = Math.max(largura - esq - dir, 60);
    const maximo = Math.max(...jobs.map((j) => j.maximo || j.media || 0), 0.1);
    const altura = topo + jobs.length * alturaFaixa + base;
    const escala = (v) => (v / maximo) * util;
    const h = Math.min(16, alturaFaixa - 14);

    let svg = "";
    jobs.forEach((j, i) => {
      const yc = topo + i * alturaFaixa + alturaFaixa / 2;
      const media = j.media || 0;
      const nome = j.job || "-";
      const caber = Math.floor((nomeLargura - 10) / 7);
      const rotulo = nome.length > caber ? nome.slice(0, caber - 1) + "…" : nome;
      const dica = tip(nome, [
        ["Média", duracao(media)], ["Mínimo", duracao(j.minimo)], ["Máximo", duracao(j.maximo)],
        ["Execuções", numero(j.execucoes)], ["Tempo total", duracao(j.total)],
      ]);
      const xMin = esq + escala(j.minimo || 0), xMax = esq + escala(j.maximo || 0);
      svg += '<g class="graf-marca graf-barra" tabindex="0" role="img" data-tip="' + dica + '" aria-label="' +
        esc(nome + ": média " + duracao(media)) + '">' +
        '<rect class="graf-alvo" x="0" y="' + r1(yc - alturaFaixa / 2) + '" width="' + largura + '" height="' + alturaFaixa + '"></rect>' +
        '<text class="graf-rotulo" x="' + (esq - 10) + '" y="' + r1(yc + 4) + '" text-anchor="end">' + esc(rotulo) + "</text>" +
        barraArredondada(esq, yc - h / 2, Math.max(escala(media), 2), h, COR.dado) +
        (xMax - xMin > 1
          ? '<line class="graf-intervalo" x1="' + r1(xMin) + '" x2="' + r1(xMax) + '" y1="' + r1(yc + h / 2 + 4) + '" y2="' + r1(yc + h / 2 + 4) + '"></line>' +
            '<line class="graf-intervalo" x1="' + r1(xMin) + '" x2="' + r1(xMin) + '" y1="' + r1(yc + h / 2 + 1) + '" y2="' + r1(yc + h / 2 + 7) + '"></line>' +
            '<line class="graf-intervalo" x1="' + r1(xMax) + '" x2="' + r1(xMax) + '" y1="' + r1(yc + h / 2 + 1) + '" y2="' + r1(yc + h / 2 + 7) + '"></line>'
          : "") +
        '<text class="graf-valor" x="' + r1(esq + Math.max(escala(media), 2) + 8) + '" y="' + r1(yc + 4) + '">' + esc(duracao(media)) + "</text>" +
        "</g>";
    });
    return '<svg class="graf" viewBox="0 0 ' + largura + " " + altura + '" width="' + largura + '" height="' + altura +
      '" role="group" aria-label="Duração média por job">' + svg + "</svg>";
  }

  /* ── Sparkline para os indicadores (série única, sem eixo) ─────────── */

  function sparkline(valores, { largura = 120, altura = 32, destaque = -1 } = {}) {
    valores = (Array.isArray(valores) ? valores : []).map((v) => Number(v) || 0);
    if (valores.length < 2) return "";
    const max = Math.max(...valores, 1), pad = 4;
    const px = (i) => pad + (i / (valores.length - 1)) * (largura - pad * 2);
    const py = (v) => altura - pad - (v / max) * (altura - pad * 2);
    const pontos = valores.map((v, i) => r1(px(i)) + "," + r1(py(v))).join(" ");
    const i = destaque >= 0 && destaque < valores.length ? destaque : valores.length - 1;
    return '<svg class="spark" viewBox="0 0 ' + largura + " " + altura + '" width="' + largura + '" height="' + altura + '" aria-hidden="true">' +
      '<polyline points="' + pontos + '" fill="none" stroke="var(--neutro)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"></polyline>' +
      '<circle cx="' + r1(px(i)) + '" cy="' + r1(py(valores[i])) + '" r="4" fill="' + COR.dado + '" stroke="var(--card)" stroke-width="2"></circle></svg>';
  }

  /* ── Barra segmentada fina (parte de um todo) ─────────────────────── */

  function segmentada(partes) {
    const total = partes.reduce((s, p) => s + (p.valor || 0), 0);
    if (!total) return '<div class="segmentada vazia"></div>';
    return '<div class="segmentada" role="img" aria-label="' +
      esc(partes.map((p) => p.nome + " " + p.valor).join(", ")) + '">' +
      partes.filter((p) => p.valor > 0).map((p) =>
        '<i style="flex:' + p.valor + ";background:" + p.cor + '"></i>').join("") + "</div>";
  }

  window.Graficos = { colunasPorDia, linhaDoTempo, duracaoPorJob, sparkline, segmentada, marcas, duracao, COR };
})();
