/* Menu lateral compartilhado.
 *
 * Injeta o menu em qualquer pagina que carregue este script, marca o item
 * da pagina atual e esconde itens restritos a admin quando o papel nao
 * permite. Nao exige alteracao no HTML das paginas, alem da tag <script>.
 */
(() => {
  // Ícones em SVG (traço herda a cor do texto) para o menu recolhido
  // continuar legível só com eles.
  const svg = (d) => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>";
  const ICONES = {
    painel: svg('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/>' +
      '<rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
    agenda: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2M14 14h2M8 18h2"/>'),
    consultas: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
    usuarios: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>'),
    sair: svg('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l4-4-4-4M14 12H4"/>'),
    recolher: svg('<path d="M15 6l-6 6 6 6"/>'),
    configuracao: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/>' +
      '<circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  };

  const ITENS = [
    { href: "index.html", titulo: "Painel", icone: ICONES.painel },
    { href: "agenda.html", titulo: "Agenda", icone: ICONES.agenda, soAdmin: true },
    { href: "consultas.html", titulo: "Consultas", icone: ICONES.consultas, soAdmin: true },
    { href: "usuarios.html", titulo: "Usuários", icone: ICONES.usuarios, soAdmin: true },
    { href: "configuracao.html", titulo: "Configuração", icone: ICONES.configuracao, soDev: true },
  ];

  // Menu recolhido (só a faixa de ícones): preferência guardada no navegador.
  const CHAVE_RECOLHIDO = "menu:recolhido";
  const lerRecolhido = () => {
    try { return localStorage.getItem(CHAVE_RECOLHIDO) === "1"; } catch (_) { return false; }
  };
  const gravarRecolhido = (valor) => {
    try { localStorage.setItem(CHAVE_RECOLHIDO, valor ? "1" : "0"); } catch (_) { /* sem persistência */ }
  };

  const paginaAtual = () => {
    const partes = location.pathname.split("/").filter(Boolean);
    return partes.length ? partes[partes.length - 1] : "index.html";
  };

  const esc = (valor) =>
    String(valor == null ? "" : valor).replace(/[&<>"]/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]
    ));

  function criar() {
    const atual = paginaAtual();
    const menu = document.createElement("aside");
    menu.className = "menu-lateral";
    menu.dataset.aberto = "false";

    const itens = ITENS.map((item) => {
      const ativo = item.href === atual;
      return (
        '<a href="' + item.href + '"' +
        (ativo ? ' aria-current="page"' : "") +
        (item.soAdmin ? ' data-so-admin="1"' : "") +
        // Só para desenvolvedor: escondido até a sessão confirmar o papel.
        (item.soDev ? ' data-so-dev="1" hidden' : "") +
        ' title="' + esc(item.titulo) + '">' +
        '<span class="icone">' + item.icone + "</span>" +
        '<span class="rotulo">' + esc(item.titulo) + "</span>" +
        "</a>"
      );
    }).join("");

    menu.innerHTML =
      '<div class="menu-marca">' +
        '<img src="img/icone.svg" alt="" width="34" height="34">' +
        "<div><strong>Braincube ETL</strong>" +
        "<span>monitoramento</span></div>" +
      "</div>" +
      '<nav class="menu-itens" aria-label="Principal">' + itens + "</nav>" +
      '<button type="button" class="menu-recolher" aria-controls="menu-lateral">' +
        '<span class="icone">' + ICONES.recolher + '</span><span class="rotulo">Recolher menu</span>' +
      "</button>" +
      '<div class="menu-rodape">' +
        '<span id="menu-usuario"></span>' +
        '<button type="button" id="menu-sair" title="Sair">' +
          '<span class="icone">' + ICONES.sair + '</span><span class="rotulo">Sair</span></button>' +
      "</div>";
    menu.id = "menu-lateral";

    const recolher = menu.querySelector(".menu-recolher");
    const aplicarRecolhido = (recolhido) => {
      document.body.classList.toggle("menu-recolhido", recolhido);
      recolher.setAttribute("aria-expanded", String(!recolhido));
      recolher.title = recolhido ? "Expandir menu" : "Recolher menu";
      recolher.querySelector(".rotulo").textContent = recolhido ? "Expandir menu" : "Recolher menu";
    };
    aplicarRecolhido(lerRecolhido());
    recolher.addEventListener("click", () => {
      const recolhido = !document.body.classList.contains("menu-recolhido");
      aplicarRecolhido(recolhido);
      gravarRecolhido(recolhido);
      // Gráficos e tabelas recalculam a largura disponível.
      window.dispatchEvent(new Event("resize"));
    });

    const alternar = document.createElement("button");
    alternar.type = "button";
    alternar.className = "menu-toggle";
    alternar.textContent = "\u2261";
    alternar.setAttribute("aria-label", "Abrir menu");
    alternar.addEventListener("click", () => {
      const aberto = menu.dataset.aberto === "true";
      menu.dataset.aberto = aberto ? "false" : "true";
    });

    document.body.prepend(alternar);
    document.body.prepend(menu);
    document.body.classList.add("com-menu");

    return menu;
  }

  async function iniciar() {
    const menu = criar();

    const sair = menu.querySelector("#menu-sair");
    const rotulo = menu.querySelector("#menu-usuario");

    try {
      const sessao = await api.sessao();
      rotulo.textContent = sessao.usuario + " (" + sessao.papel + ")";
      rotulo.title = sessao.usuario;

      if (!api.ehAdmin(sessao.papel)) {
        menu.querySelectorAll("[data-so-admin]").forEach((el) => {
          el.hidden = true;
        });
      }
      if (sessao.papel === "desenvolvedor") {
        menu.querySelectorAll("[data-so-dev]").forEach((el) => {
          el.hidden = false;
        });
      }
    } catch (_) {
      // api.js ja redireciona para o login em 401. Sem sessao, o menu
      // continua visivel apenas com os itens publicos.
      rotulo.textContent = "";
    }

    sair.addEventListener("click", async () => {
      sair.disabled = true;
      try {
        await api.sair();
      } catch (_) {
        // sessao já expirada: o redirecionamento acontece de qualquer forma
      }
      location.href = "login.html";
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else {
    iniciar();
  }
})();