// Teste: gráfico de barrinhas desenhado por nós, no estilo antigo
// do Sofascore, calculado dos eventos do 365Scores.
// Publicar por cima do api/grafico.js e abrir:
// /api/grafico?home=Famalicao&away=Porto&data=21/12/2026

export default async function handler(req, res) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const home = req.query.home || "Famalicao";
  const away = req.query.away || "Porto";
  const data = req.query.data || "21/12/2026";
  const scorebat = req.query.scorebat || "";
  const corte = parseInt(req.query.corte, 10) || 118;
  const altura = parseInt(req.query.altura, 10) || 235;
  res.status(200).send(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gráfico de pressão — teste</title>
<style>
  body{font-family:-apple-system,system-ui,sans-serif;margin:16px;color:#111}
  h1{font-size:17px;margin:0 0 4px}
  #info{color:#666;font-size:13px;margin-bottom:12px}
  #grafico{width:100%;height:auto;display:block}
  #scorebat{display:none;width:100%;overflow:hidden;border-radius:12px;
    background:#fff;margin-bottom:16px}
  #scorebat iframe{width:100%;height:1000px;border:0;display:block;pointer-events:none}
</style></head><body>
<h1 id="titulo">Carregando…</h1>
<div id="info"></div>
<div id="scorebat"></div>
<svg id="grafico" viewBox="0 0 720 220"></svg>
<script>
const HOME = ${JSON.stringify(home)};
const AWAY = ${JSON.stringify(away)};
const DATA = ${JSON.stringify(data)};
const SCOREBAT = ${JSON.stringify(scorebat)};
const CORTE = ${corte};
const ALTURA = ${altura};
if(SCOREBAT){
  const caixa = document.getElementById("scorebat");
  caixa.style.display = "block";
  caixa.style.height = ALTURA + "px";
  caixa.innerHTML = '<iframe title="ScoreBat momentum" ' +
    'src="https://www.scorebat.com/embed/matchstats/' + SCOREBAT +
    '/?pref=%7B%22statsview%22%3A%22momentum%22%2C%22nomaxwidth%22%3Atrue%2C%22nopadding%22%3Atrue%2C%22language%22%3A%22pt-br%22%7D" ' +
    'scrolling="no" style="margin-top:-' + CORTE + 'px" loading="lazy"></iframe>';
}
const BASE = "https://webws.365scores.com/web";
const PARAMS = "appTypeId=5&langId=29&timezoneName=America/Sao_Paulo";

function chave(nome){
  return String(nome||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"")
    .toLowerCase().replace(/[^a-z0-9 ]/g," ").split(" ")
    .filter(p=>p && !/^(fc|sc|ec|ac|cd|ud|rc|cf|sl|as|fk|sk|de|do|da|al|club|bilbao)$/.test(p))
    .join(" ");
}
function mesmo(a,b){
  const ca=chave(a), cb=chave(b);
  if(!ca||!cb) return false;
  if(ca===cb) return true;
  const pa=ca.split(" "), pb=cb.split(" ");
  return pa.every(p=>pb.includes(p)) || pb.every(p=>pa.includes(p));
}

async function carregar(){
  const resp = await fetch(BASE+"/games/?"+PARAMS+
    "&startDate="+DATA+"&endDate="+DATA);
  const dados = await resp.json();
  const nomes = c => [c&&c.name, c&&c.shortName, c&&c.longName];
  const jogo = (dados.games||[]).find(j =>
    nomes(j.homeCompetitor).some(n=>mesmo(n,HOME)) &&
    nomes(j.awayCompetitor).some(n=>mesmo(n,AWAY)));
  if(!jogo){ document.getElementById("titulo").textContent =
    "Jogo não achado: "+HOME+" x "+AWAY; return; }

  const respJogo = await fetch(BASE+"/game/?"+PARAMS+"&gameId="+jogo.id);
  const detalhe = await respJogo.json();
  const g = detalhe.game || jogo;
  document.getElementById("titulo").textContent =
    g.homeCompetitor.name+" "+(g.homeCompetitor.score??"-")+
    " x "+(g.awayCompetitor.score??"-")+" "+g.awayCompetitor.name;
  document.getElementById("info").textContent =
    "Barrinhas calculadas dos eventos (chutes, escanteios, gols) — teste";

  // Peso por tipo de evento do 365Scores. Gol pesa mais, chute e
  // escanteio pesam médio, o resto pouco. Tipos desconhecidos
  // entram com peso pequeno pra não sumir pressão.
  const PESO = {1:100, 2:10, 3:10, 4:25, 5:15, 6:20, 7:20, 8:30,
                9:15, 10:15, 11:25, 12:25, 13:20, 14:20};
  const casaId = g.homeCompetitor.id;
  const pontos = new Array(101).fill(0);
  const gols = [];
  const marcadores = [];
  for(const e of (Array.isArray(g.events)?g.events:[])){
    const minuto = Math.min(100, Math.max(1,
      (e.gameTime||0) + (e.addedTime||0)));
    const peso = PESO[e.eventType && e.eventType.id] ?? 8;
    const sinal = e.competitorId === casaId ? 1 : -1;
    // espalha o peso numa janela de 5 minutos, pra barrinha
    // não ficar um pico isolado
    for(let m=Math.max(1,minuto-2); m<=Math.min(100,minuto+2); m++){
      pontos[m] += sinal * peso * (1 - Math.abs(m-minuto)/3);
    }
    if(e.eventType && e.eventType.id === 1){
      gols.push({minuto, casa: sinal > 0});
    }
    const nomeEvento = String(
      (e.eventType && (e.eventType.name || e.eventType.shortName)) ||
      e.name || "").toLowerCase();
    const tipoId = e.eventType && e.eventType.id;
    if(/corner|escanteio|esquina|córner/.test(nomeEvento)){
      marcadores.push({minuto, casa: sinal > 0, icone: "🚩"});
    } else if(/yellow|amarilla|amarelo/.test(nomeEvento) || tipoId === 2){
      marcadores.push({minuto, casa: sinal > 0, icone: "🟨"});
    } else if(/red card|tarjeta roja|vermelho/.test(nomeEvento) || tipoId === 3){
      marcadores.push({minuto, casa: sinal > 0, icone: "🟥"});
    }
  }
  // chutes do chartEvents: vêm em chartEvents.events, com o
  // minuto em texto ("5'", "45 + 2'") e o lado em competitorNum
  // (1 = casa, 2 = visitante)
  const chutes = Array.isArray(g.chartEvents) ? g.chartEvents
    : (g.chartEvents && Array.isArray(g.chartEvents.events)
      ? g.chartEvents.events : []);
  for(const c of chutes){
    const bruto = c.gameTime ?? c.minute ?? c.time ?? 0;
    const minutoBruto = typeof bruto === "number" ? bruto
      : String(bruto).split("+")
          .reduce((soma, parte) => soma + (parseInt(parte, 10) || 0), 0);
    const minuto = Math.min(100, Math.max(1, minutoBruto));
    if(!minutoBruto) continue;
    const sinal = (c.competitorNum === 1 || c.competitorId === casaId)
      ? 1 : -1;
    const peso = 20 + 80 * (parseFloat(c.xg ?? c.xG) || 0);
    for(let m=Math.max(1,minuto-2); m<=Math.min(100,minuto+2); m++){
      pontos[m] += sinal * peso * (1 - Math.abs(m-minuto)/3);
    }
  }

  // Escanteios/cartões nem sempre vêm como evento com minuto.
  // Amostra as estatísticas a cada minuto e marca a bandeirinha
  // quando a contagem sobe (guardado no navegador).
  try{
    const respStats = await fetch(BASE+"/game/stats/?"+PARAMS+
      "&games="+jogo.id);
    const estatisticas = await respStats.json();
    const valor = (id, competitorId) => {
      const item = (estatisticas.statistics||[]).find(
        e => e.id === id && e.competitorId === competitorId);
      return parseInt(item && item.value, 10) || 0;
    };
    const atual = {
      escCasa: valor(8, casaId), escFora: valor(8, g.awayCompetitor.id),
      amaCasa: valor(1, casaId), amaFora: valor(1, g.awayCompetitor.id),
      verCasa: valor(2, casaId), verFora: valor(2, g.awayCompetitor.id),
      posseCasa: valor(10, casaId), posseFora: valor(10, g.awayCompetitor.id),
      chutesCasa: valor(3, casaId), chutesFora: valor(3, g.awayCompetitor.id),
      noGolCasa: valor(4, casaId), noGolFora: valor(4, g.awayCompetitor.id),
      ataquesCasa: valor(11, casaId), ataquesFora: valor(11, g.awayCompetitor.id),
      perigososCasa: valor(12, casaId),
      perigososFora: valor(12, g.awayCompetitor.id),
      golsCasa: g.homeCompetitor.score || 0,
      golsFora: g.awayCompetitor.score || 0,
    };
    const chaveStorage = "grafico-marcadores-"+jogo.id;
    const guardado = JSON.parse(
      localStorage.getItem(chaveStorage) || "null");
    const minutoAgora = Math.min(100, Math.max(1, g.gameTime || 1));
    // Barrinhas da posse + variação de chutes/escanteios entre
    // amostras, pra jogo sem eventos na fonte também ter gráfico.
    // Lógica tipo Flashscore/Sofascore: pressão do minuto pelos
    // eventos daquele trecho (ataques, perigosos, chutes, no gol,
    // escanteios), sem base acumulada e sem posse. O valor espalha
    // numa janela de 5 minutos, caindo pros lados.
    const aplicarAmostras = (amostras) => {
      let anterior = null;
      for(const amostra of amostras){
        const minuto = amostra.minuto;
        if(anterior){
          const delta = campo =>
            (typeof amostra[campo] === "number" &&
             typeof anterior[campo] === "number")
              ? Math.max(0, amostra[campo] - anterior[campo]) : 0;
          const minutos = Math.max(1, minuto - anterior.minuto);
          const valor = (
            (delta("ataquesCasa") - delta("ataquesFora")) * 6 +
            (delta("perigososCasa") - delta("perigososFora")) * 16 +
            (delta("chutesCasa") - delta("chutesFora")) * 24 +
            (delta("noGolCasa") - delta("noGolFora")) * 32 +
            (delta("escCasa") - delta("escFora")) * 18) / minutos;
          // Espalha por todo o trecho sem amostra e numa janela
          // larga, pra não ficar espaço vazio entre as barrinhas.
          const inicio = Math.max(1, anterior.minuto - 3);
          const fim = Math.min(100, minuto + 3);
          for(let m=inicio; m<=fim; m++){
            const dentro = m > anterior.minuto && m <= minuto;
            const peso = dentro ? 1
              : 1 - Math.min(Math.abs(m-anterior.minuto),
                             Math.abs(m-minuto))/4;
            pontos[m] += valor * Math.max(0, peso);
          }
        }
        anterior = amostra;
      }
    };
    if(guardado){
      guardado.amostras = guardado.amostras || [];
      const ultima = guardado.amostras[guardado.amostras.length-1];
      if(!ultima || ultima.minuto !== minutoAgora){
        guardado.amostras.push({minuto: minutoAgora, ...atual});
      } else {
        Object.assign(ultima, atual);
      }
      aplicarAmostras(guardado.amostras);
      const novos = [
        ["escCasa", true, "🚩"], ["escFora", false, "🚩"],
        ["amaCasa", true, "🟨"], ["amaFora", false, "🟨"],
        ["verCasa", true, "🟥"], ["verFora", false, "🟥"],
      ];
      for(const [campo, casa, icone] of novos){
        for(let i=guardado.contagem[campo]; i<atual[campo]; i++){
          guardado.marcadores.push({minuto: minutoAgora, casa, icone});
        }
      }
      for(const [campo, casa] of [["golsCasa",true],["golsFora",false]]){
        const antes = guardado.contagem[campo] || 0;
        for(let i=antes; i<atual[campo]; i++){
          guardado.marcadores.push(
            {minuto: minutoAgora, casa, icone: "⚽"});
        }
      }
      guardado.contagem = atual;
      localStorage.setItem(chaveStorage, JSON.stringify(guardado));
      marcadores.push(...guardado.marcadores);
    } else {
      const iniciais = [];
      const campos = [
        ["escCasa", true, "🚩"], ["escFora", false, "🚩"],
        ["amaCasa", true, "🟨"], ["amaFora", false, "🟨"],
        ["verCasa", true, "🟥"], ["verFora", false, "🟥"],
      ];
      for(const [campo, casa, icone] of campos){
        for(let i=0; i<atual[campo]; i++){
          iniciais.push({minuto: minutoAgora, casa, icone});
        }
      }
      for(let i=0;i<atual.golsCasa;i++)
        iniciais.push({minuto: minutoAgora, casa:true, icone:"⚽"});
      for(let i=0;i<atual.golsFora;i++)
        iniciais.push({minuto: minutoAgora, casa:false, icone:"⚽"});
      const amostras = [{minuto: minutoAgora, ...atual}];
      aplicarAmostras(amostras);
      localStorage.setItem(chaveStorage, JSON.stringify(
        {contagem: atual, marcadores: iniciais, amostras}));
      marcadores.push(...iniciais);
    }
  }catch(e){ /* sem estatísticas, segue só com eventos */ }

  desenhar(pontos, gols, marcadores, g.gameTime || 90,
    g.homeCompetitor, g.awayCompetitor);
}

function desenhar(pontos, gols, marcadores, minutoAtual, casa, fora){
  const svg = document.getElementById("grafico");
  const L=720, A=220, meio=104, margem=24;
  const larguraUtil = L - margem*2;
  const maximo = 20;
  let html = "";
  // fundo dos dois tempos, centrado na linha do meio (14 a 194)
  html += '<rect x="'+margem+'" y="14" width="'+(larguraUtil/2)+
    '" height="180" fill="#f4f6f8"/>';
  html += '<rect x="'+(margem+larguraUtil/2)+'" y="14" width="'+
    (larguraUtil/2)+'" height="180" fill="#eef1f4"/>';
  // linha do meio
  html += '<line x1="'+margem+'" y1="'+meio+'" x2="'+(L-margem)+
    '" y2="'+meio+'" stroke="#bbb" stroke-width="1"/>';
  const xDe = m => margem + (Math.min(90,m)/90)*(larguraUtil-10) + (m>45?10:0);
  const escudo = t => "https://imagecache.365scores.com/image/upload/"+
    "f_png,w_64,h_64,c_limit,q_auto:eco,dpr_2,"+
    "d_Competitors:default1.png/v"+(t.imageVersion||1)+
    "/Competitors/"+t.id;
  if(casa) html += '<image href="'+escudo(casa)+'" x="'+(margem+4)+
    '" y="18" width="26" height="26"/>';
  if(fora) html += '<image href="'+escudo(fora)+'" x="'+(margem+4)+
    '" y="164" width="26" height="26"/>';
  const larguraBarra = Math.max(2, larguraUtil/90 - 1.5);
  const suave = pontos.map((p,m) =>
    ((pontos[m-1]||p) + p*2 + (pontos[m+1]||p)) / 4);
  for(let m=1;m<=100;m++){
    const v = suave[m];
    if(!v || m > minutoAtual) continue;
    const altura = Math.max(2, Math.abs(v)/maximo*82);
    const x = xDe(m) - larguraBarra/2;
    const y = v > 0 ? meio-altura : meio;
    const cor = v > 0 ? "#37474f" : "#b0bec5";
    html += '<rect x="'+x+'" y="'+y+'" width="'+larguraBarra+
      '" height="'+altura+'" fill="'+cor+'"/>';
  }
  for(const gol of gols){
    const x = xDe(gol.minuto);
    const y = gol.casa ? meio-22 : meio+34;
    html += '<text x="'+x+'" y="'+y+'" font-size="15" '+
      'text-anchor="middle">⚽</text>';
  }
  // Marcadores do mesmo minuto e lado formam um grupo centrado
  // no minuto, espaçado, sem colar nem deslocar pra direita.
  const totais = {};
  for(const marcador of marcadores){
    const chaveGrupo = marcador.minuto+"-"+marcador.casa;
    totais[chaveGrupo] = (totais[chaveGrupo] || 0) + 1;
  }
  const vistos = {};
  for(const marcador of marcadores){
    const chaveGrupo = marcador.minuto+"-"+marcador.casa;
    const ordem = vistos[chaveGrupo] || 0;
    vistos[chaveGrupo] = ordem + 1;
    const x = xDe(marcador.minuto) +
      (ordem - (totais[chaveGrupo]-1)/2) * 15;
    const y = marcador.casa ? 31 : 177;
    html += '<text x="'+x+'" y="'+y+'" font-size="12" '+
      'dominant-baseline="central" text-anchor="middle">'+
      marcador.icone+'</text>';
  }
  // pontinho vermelho no minuto atual
  html += '<style>@keyframes piscar{0%,100%{opacity:1}'+
    '50%{opacity:.15}}.piscando{animation:piscar 1s infinite}</style>';
  html += '<circle class="piscando" cx="'+
    xDe(Math.min(100,minutoAtual))+'" cy="'+meio+
    '" r="4" fill="#e53935" stroke="#fff" stroke-width="1.5"/>';
  for(const m of [0,15,30,45,60,75,90]){
    const ancora = m===0 ? "start" : (m===90 ? "end" : "middle");
    html += '<text x="'+xDe(m)+'" y="'+(A-8)+'" font-size="12" '+
      'fill="#888" text-anchor="'+ancora+'">'+m+"'</text>";
  }
  svg.innerHTML = html;
}

carregar().catch(e=>{
  document.getElementById("titulo").textContent = "Erro: "+e.message;
});
setInterval(carregar, 60000);
</script></body></html>`);
}
