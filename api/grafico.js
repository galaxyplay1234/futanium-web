// Termômetro da partida — vai na pasta api/ do projeto da Vercel
// (futaniumwebapp), do lado do games.js que já existe lá.
// O Sofascore barra o IP da Cloudflare e o navegador do painel,
// mas aceita pedido daqui com o Referer dele mesmo.
// Uso: /api/grafico?home=Chelsea&away=Aston+Villa&data=2026-12-21

import fetch from "node-fetch";

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
  "Accept": "application/json",
  "Referer": "https://www.sofascore.com/",
  "Origin": "https://www.sofascore.com",
};

function chave(nome) {
  return String(nome || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9 ]/g, " ")
    .split(" ")
    .filter(p => p && !/^(fc|sc|ec|ac|cd|ud|rc|cf|sl|as|fk|sk|de|do|da|al|club|bilbao)$/.test(p))
    .join(" ");
}

function mesmoTime(a, b) {
  const ca = chave(a), cb = chave(b);
  if (!ca || !cb) return false;
  if (ca === cb) return true;
  const pa = ca.split(" "), pb = cb.split(" ");
  return pa.every(p => pb.includes(p)) || pb.every(p => pa.includes(p));
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "public, max-age=60");
  try {
    const home = req.query.home || "";
    const away = req.query.away || "";
    const data = req.query.data || "";

    // Ao vivo primeiro; se não achar, os jogos do dia (encerrado
    // também ganha gráfico).
    let eventos = [];
    const resp = await fetch(
      "https://www.sofascore.com/api/v1/sport/football/events/live",
      { headers: HEADERS });
    if (!resp.ok) throw new Error("Sofascore live: " + resp.status);
    eventos = (await resp.json()).events || [];

    let evento = eventos.find(e =>
      mesmoTime(e.homeTeam?.name, home) &&
      mesmoTime(e.awayTeam?.name, away));

    if (!evento && /^\d{4}-\d{2}-\d{2}$/.test(data)) {
      const respDia = await fetch(
        "https://www.sofascore.com/api/v1/sport/football/" +
        `scheduled-events/${data}`,
        { headers: HEADERS });
      if (respDia.ok) {
        eventos = (await respDia.json()).events || [];
        evento = eventos.find(e =>
          mesmoTime(e.homeTeam?.name, home) &&
          mesmoTime(e.awayTeam?.name, away));
      }
    }
    if (!evento) return res.json({ success: false, erro: "jogo nao achado" });

    const [grafico, incidentes] = await Promise.all([
      fetch(`https://www.sofascore.com/api/v1/event/${evento.id}/graph`,
        { headers: HEADERS }).then(r => r.json()).catch(() => null),
      fetch(`https://www.sofascore.com/api/v1/event/${evento.id}/incidents`,
        { headers: HEADERS }).then(r => r.json()).catch(() => null),
    ]);

    return res.json({
      success: true,
      pontos: grafico?.graphPoints || [],
      gols: (incidentes?.incidents || [])
        .filter(i => i.incidentType === "goal")
        .map(i => ({ time: i.time, isHome: i.isHome })),
    });
  } catch (e) {
    return res.json({ success: false, erro: String(e.message || e) });
  }
}
