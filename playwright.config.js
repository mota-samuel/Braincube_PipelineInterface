// Testes de ponta a ponta: navegador de verdade contra a API real do back.
// O back é encontrado ao lado desta pasta (BrainCube_ETL ou
// BraincubeETL_TableCSV) ou por BACK_DIR. Ver test/e2e/servidor_teste.py.
const { defineConfig, devices } = require("@playwright/test");

const PORTA = Number(process.env.E2E_PORTA || 8799);
const PYTHON = process.env.PYTHON || (process.platform === "win32" ? "python" : "python3");

module.exports = defineConfig({
  testDir: "test/e2e",
  timeout: 30_000,
  fullyParallel: false,   // os testes compartilham o mesmo servidor e arquivos
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORTA}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "computador", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "celular", use: { ...devices["Pixel 7"] }, testMatch: /responsivo\.spec\.js/ },
  ],
  webServer: {
    command: `${PYTHON} test/e2e/servidor_teste.py --porta ${PORTA}`,
    url: `http://127.0.0.1:${PORTA}/login.html`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
