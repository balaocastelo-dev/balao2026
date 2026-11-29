// Script do Google Ads — conta 1469182096.
// Colar em Ferramentas → Ações em massa → Scripts. Agendar de hora em hora.
// Troque <<ADS_INGEST_TOKEN>> pelo valor da variável ADS_INGEST_TOKEN da Vercel.
// O token fica só aqui, dentro da conta do Google. Não commitar o valor.

var ENDPOINT = 'https://www.balao.info/api/ads-ingest';
var TOKEN = '<<ADS_INGEST_TOKEN>>';
var DIAS = 35;

function main() {
  var tz = AdsApp.currentAccount().getTimeZone();
  var cid = AdsApp.currentAccount().getCustomerId().replace(/-/g, '');
  var fim = new Date();
  var ini = new Date(fim.getTime() - DIAS * 86400000);
  var f = function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); };
  var janela = "segments.date BETWEEN '" + f(ini) + "' AND '" + f(fim) + "'";

  var campanhas = [];
  var it = AdsApp.search(
    "SELECT segments.date, campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, " +
    "metrics.clicks, metrics.impressions, metrics.cost_micros, metrics.conversions, metrics.all_conversions " +
    "FROM campaign WHERE " + janela + " AND metrics.impressions > 0");
  while (it.hasNext()) {
    var r = it.next();
    campanhas.push({
      data: r.segments.date, campaignId: String(r.campaign.id), nome: r.campaign.name,
      status: String(r.campaign.status), canal: String(r.campaign.advertisingChannelType),
      cliques: Number(r.metrics.clicks), impressoes: Number(r.metrics.impressions),
      custoMicros: Number(r.metrics.costMicros), conversoes: Number(r.metrics.conversions),
      todasConversoes: Number(r.metrics.allConversions)
    });
  }

  var conversoes = [];
  it = AdsApp.search(
    "SELECT segments.date, segments.conversion_action_name, segments.conversion_action_category, " +
    "metrics.conversions, metrics.all_conversions FROM customer WHERE " + janela);
  while (it.hasNext()) {
    var c = it.next();
    conversoes.push({
      data: c.segments.date, acao: c.segments.conversionActionName,
      categoria: String(c.segments.conversionActionCategory),
      conversoes: Number(c.metrics.conversions), todas: Number(c.metrics.allConversions)
    });
  }

  var paginas = [];
  it = AdsApp.search(
    "SELECT segments.date, landing_page_view.unexpanded_final_url, metrics.clicks, metrics.impressions " +
    "FROM landing_page_view WHERE " + janela + " AND metrics.clicks > 0");
  while (it.hasNext()) {
    var p = it.next();
    paginas.push({
      data: p.segments.date, landing: p.landingPageView.unexpandedFinalUrl,
      cliques: Number(p.metrics.clicks), impressoes: Number(p.metrics.impressions)
    });
  }

  var resp = UrlFetchApp.fetch(ENDPOINT, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + TOKEN },
    payload: JSON.stringify({
      customerId: cid,
      geradoEm: Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX"),
      campanhas: campanhas, conversoes: conversoes, paginas: paginas
    })
  });
  Logger.log(resp.getResponseCode() + ' ' + resp.getContentText().slice(0, 200));
  if (resp.getResponseCode() !== 200) throw new Error('ads-ingest falhou: ' + resp.getResponseCode());
}
