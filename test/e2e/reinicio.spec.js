const { test, expect } = require("@playwright/test");
const { entrar, ADMIN, LEITOR, DEV } = require("./apoio");

// O servidor de teste não tem o laço do serviço: /servico é simulado.
async function simularReinicio(page) {
  const estado = { iniciado_em: "2026-12-01T08:00:00", ocupado: false, reinicio_pedido: false };
  let consultasDepois = 0;
  let pedidos = 0;
  await page.route(/\/api\/v1\/servico(\/reiniciar)?$/, async (rota) => {
    if (rota.request().method() === "POST") {
      pedidos += 1;
      Object.assign(estado, { reinicio_pedido: true, ocupado: true });
      return rota.fulfill({ status: 202, json: estado });
    }
    if (estado.reinicio_pedido) {
      consultasDepois += 1;
      if (consultasDepois === 2) return rota.abort("connectionrefused");  // serviço fora do ar
      if (consultasDepois >= 3) estado.iniciado_em = "2026-12-01T08:05:00";  // voltou
    }
    return rota.fulfill({ json: estado });
  });
  return () => pedidos;
}

test("admin reinicia pelo menu lateral e a página recarrega quando o serviço volta", async ({ page }) => {
  await entrar(page, ADMIN);
  const pedidos = await simularReinicio(page);
  await page.goto("/index.html");
  const botao = page.locator("#menu-reiniciar");
  await expect(botao).toBeVisible();

  page.once("dialog", (d) => d.accept());
  const recarga = page.waitForEvent("load");
  await botao.click();
  await expect(page.locator("#aviso-reinicio-servico")).toContainText(/Reinício pedido|Reiniciando/);
  await recarga;
  expect(pedidos()).toBe(1);
});

test("cancelar a confirmação não pede o reinício", async ({ page }) => {
  await entrar(page, ADMIN);
  const pedidos = await simularReinicio(page);
  await page.goto("/index.html");
  page.once("dialog", (d) => d.dismiss());
  await page.click("#menu-reiniciar");
  await expect(page.locator("#menu-reiniciar")).toBeEnabled();
  expect(pedidos()).toBe(0);
});

test("usuário comum não vê o botão e a API recusa", async ({ page }) => {
  await entrar(page, LEITOR);
  await page.goto("/index.html");
  await expect(page.locator("#status-conexao")).toHaveText("Scheduler ativo");
  await expect(page.locator("#menu-reiniciar")).toBeHidden();
  expect((await page.request.post("/api/v1/servico/reiniciar", { data: {} })).status()).toBe(403);
});

test("configuração oferece reiniciar quando há alteração pendente", async ({ page }) => {
  await entrar(page, DEV);
  await page.goto("/configuracao.html");
  const servidor = page.locator('[data-secao="servidor"]');
  await servidor.locator('[data-campo="api.sessao_horas"]').fill("6");
  await servidor.locator('button[data-acao="salvar"]').click();
  await page.fill("#confirmar-senha", DEV.senha);
  await page.click('#form-confirmar button[type="submit"]');
  await expect(page.locator("#aviso-reinicio-bloco")).toBeVisible();
  await expect(page.locator("#aviso-reinicio-bloco #btn-reiniciar")).toBeVisible();
});

test("o botão de reiniciar fica no menu lateral de todas as telas", async ({ page }) => {
  await entrar(page, ADMIN);
  for (const tela of ["/index.html", "/agenda.html", "/consultas.html", "/usuarios.html"]) {
    await page.goto(tela);
    await expect(page.locator("#menu-reiniciar"), tela).toBeVisible();
  }
  await expect(page.locator(".painel-filtros #btn-reiniciar")).toHaveCount(0);
});
