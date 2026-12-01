// Endereço da API, calculado a partir do endereço da própria página.
// Não há IP fixo aqui: se o IP ou o nome da máquina mudar, nada precisa
// ser editado.
//
// - Padrão: a página é servida pela própria API (frontend_dir no
//   settings.yaml do back), em qualquer porta. A base é relativa ("") e
//   não é preciso CORS. Mudar a porta da API no settings.yaml não quebra
//   o front.
// - Live Server do VS Code (portas 5500 a 5599, desenvolvimento): a API
//   está na mesma máquina, porta 8765. Neste modo a origem exata da
//   página (ex.: http://127.0.0.1:5500) precisa estar em api.origens_cors.
// - Arquivo aberto direto do disco (file://): API em localhost:8765.
//
// Para forçar um endereço, defina window.ETL_API antes deste arquivo.
(function () {
  if (window.ETL_API) return;
  var PORTA_API_DESENVOLVIMENTO = "8765";
  var porta = Number(location.port);
  if (location.protocol === "file:") {
    window.ETL_API = "http://localhost:" + PORTA_API_DESENVOLVIMENTO;
  } else if (porta >= 5500 && porta <= 5599) {
    window.ETL_API = location.protocol + "//" + location.hostname + ":" + PORTA_API_DESENVOLVIMENTO;
  } else {
    window.ETL_API = "";
  }
})();
