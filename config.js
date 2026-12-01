// Endereço da API, calculado a partir do endereço da própria página.
// Não há IP fixo aqui: se o IP ou o nome da máquina mudar, nada precisa
// ser editado.
//
// - Página servida pela própria API (porta 8765; frontend_dir no
//   settings.yaml do back) — o modo recomendado: base relativa (""), mesmo
//   endereço, sem CORS.
// - Página servida por outra porta (Live Server do VS Code em 5500, 5501…):
//   a API está no mesmo host, porta 8765. Neste modo a origem exata da
//   página (ex.: http://127.0.0.1:5500) precisa estar em api.origens_cors.
// - Arquivo aberto direto do disco (file://): API em localhost:8765.
//
// Se a API usar outra porta, ajuste PORTA_API. Para forçar um endereço,
// defina window.ETL_API antes deste arquivo.
(function () {
  if (window.ETL_API) return;
  var PORTA_API = "8765";
  if (location.protocol === "file:") {
    window.ETL_API = "http://localhost:" + PORTA_API;
  } else if (location.port === PORTA_API) {
    window.ETL_API = "";
  } else {
    window.ETL_API = location.protocol + "//" + location.hostname + ":" + PORTA_API;
  }
})();
