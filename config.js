// Endereço da API, calculado a partir do endereço da própria página.
// Não há IP fixo aqui: se o IP ou o nome da máquina mudar, nada precisa
// ser editado.
//
// - Front servido pela própria API (recomendado; frontend_dir no
//   settings.yaml do back): a API está no mesmo endereço, então a base é
//   relativa ("") e não é preciso CORS.
// - Front aberto pelo Live Server do VS Code (porta 5500, desenvolvimento):
//   a API está na mesma máquina, porta 8765. Neste modo a origem da página
//   precisa constar em api.origens_cors do back.
//
// Para forçar outro endereço, defina window.ETL_API antes deste arquivo.
(function () {
  if (window.ETL_API) return;
  var PORTA_LIVE_SERVER = "5500";
  var PORTA_API = "8765";
  window.ETL_API = location.port === PORTA_LIVE_SERVER
    ? location.protocol + "//" + location.hostname + ":" + PORTA_API
    : "";
})();
