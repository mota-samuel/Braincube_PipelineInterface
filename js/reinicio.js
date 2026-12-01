/* Reinício do serviço pelo painel (admin e desenvolvedor).
 *
 * Pede o reinício, mostra um aviso fixo e acompanha o serviço até ele
 * voltar com outro horário de início; aí recarrega a página. Enquanto o
 * serviço está fora do ar, as chamadas falham por rede: isso é esperado.
 */
(function () {
  "use strict";

  const INTERVALO_MS = 1500;
  const LIMITE_MS = 35 * 60 * 1000;  // o back espera até 30 min pelas execuções

  function aviso() {
    let el = document.getElementById("aviso-reinicio-servico");
    if (!el) {
      el = document.createElement("div");
      el.id = "aviso-reinicio-servico";
      el.className = "reinicio-aviso";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.append(el);
    }
    return el;
  }

  function mostrar(texto, tipo) {
    const el = aviso();
    el.textContent = texto;
    el.dataset.tipo = tipo || "andamento";
    el.hidden = false;
  }

  async function acompanhar(antes) {
    const inicio = Date.now();
    let fora = false;
    while (Date.now() - inicio < LIMITE_MS) {
      await new Promise((ok) => setTimeout(ok, INTERVALO_MS));
      let estado = null;
      try {
        estado = await api.servico.estado();
      } catch (_) {
        fora = true;
        mostrar("Reiniciando o serviço… aguardando ele voltar.");
        continue;
      }
      if (estado.iniciado_em !== antes) {
        mostrar("Serviço reiniciado. Recarregando…", "ok");
        setTimeout(() => location.reload(), 600);
        return true;
      }
      if (!fora) {
        mostrar(estado.ocupado
          ? "Reinício pedido: aguardando as execuções em curso terminarem…"
          : "Reinício pedido: encerrando o serviço…");
      }
    }
    mostrar("O serviço não voltou a tempo. Confira a janela do run_scheduler_loop.bat no servidor.", "erro");
    return false;
  }

  async function reiniciar() {
    if (!window.confirm(
      "Reiniciar o serviço?\n\nExecuções em andamento terminam antes; " +
      "o painel fica indisponível por alguns segundos e recarrega sozinho.")) {
      return false;
    }
    let antes;
    try {
      antes = (await api.servico.estado()).iniciado_em;
      const pedido = await api.servico.reiniciar();
      mostrar(pedido.ocupado
        ? "Reinício pedido: aguardando as execuções em curso terminarem…"
        : "Reinício pedido: encerrando o serviço…");
    } catch (erro) {
      mostrar("Não foi possível pedir o reinício: " + erro.message, "erro");
      return false;
    }
    return acompanhar(antes);
  }

  /* Liga um botão: só aparece para admin e desenvolvedor. */
  async function ligar(botao) {
    if (!botao) return;
    try {
      const sessao = await api.sessao();
      if (!api.ehAdmin(sessao.papel)) return;
    } catch (_) {
      return;
    }
    botao.hidden = false;
    botao.addEventListener("click", async () => {
      botao.disabled = true;
      const ok = await reiniciar();
      if (!ok) botao.disabled = false;
    });
  }

  window.ReinicioServico = { reiniciar, ligar };
})();
