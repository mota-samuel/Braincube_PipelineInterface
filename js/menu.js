/* Menu lateral compartilhado.
 *
 * Injeta o menu em qualquer pagina que carregue este script, marca o item
 * da pagina atual e esconde itens restritos a admin quando o papel nao
 * permite. Nao exige alteracao no HTML das paginas, alem da tag <script>.
 */
(() => {
  const ITENS = [
    { href: "index.html", titulo: "Painel", icone: "\u25a6" },
    { href: "agenda.html", titulo: "Agenda", icone: "\u25f4", soAdmin: true },
    { href: "consultas.html", titulo: "Consultas", icone: "\u25a4", soAdmin: true },
    { href: "usuarios.html", titulo: "Usuarios", icone: "\u25cd", soAdmin: true },
  ];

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
        ">" +
        '<span class="icone">' + esc(item.icone) + "</span>" +
        "<span>" + esc(item.titulo) + "</span>" +
        "</a>"
      );
    }).join("");

    menu.innerHTML =
      '<div class="menu-marca">' +
        '<img src="img/icone.svg" alt="" width="34" height="34">' +
        "<div><strong>Braincube ETL</strong>" +
        "<span>monitoramento</span></div>" +
      "</div>" +
      '<nav class="menu-itens">' + itens + "</nav>" +
      '<div class="menu-rodape">' +
        '<span id="menu-usuario"></span>' +
        '<button type="button" id="menu-sair">Sair</button>' +
      "</div>";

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

      if (sessao.papel !== "admin") {
        menu.querySelectorAll("[data-so-admin]").forEach((el) => {
          el.hidden = true;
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