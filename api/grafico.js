// Gráfico do ScoreBat + busca do ID do jogo.
// Publicar por cima do api/grafico.js e abrir:
// /api/grafico?home=Braga&away=Academico%20Viseu&scorebat=ID


// Busca do ID no ScoreBat (?buscar=1&home=&away=&data=AAAA-MM-DD).
// Token só na variável SCOREBAT_API_TOKEN da Vercel.
const cacheBusca = new Map();
function chaveBusca(nome){const apelidos={milao:"milan",munique:"munich",madri:"madrid",napoles:"napoli",naples:"napoli",genova:"genoa",turim:"torino",bolonha:"bologna",veneza:"venezia",estugarda:"stuttgart",colonia:"koln",cologne:"koln",hanover:"hannover",nuremberga:"nurnberg",marselha:"marseille",sevilha:"sevilla",maiorca:"mallorca",sociedade:"sociedad",espanhol:"espanyol",wolves:"wolverhampton",olympiacos:"olympiakos",olympiakos:"olympiacos"};return String(nome||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," ").split(" ").map(p=>apelidos[p]||p).map(p=>p.replace(/ph/g,"f").replace(/c(?=[aou])/g,"k").replace(/y/g,"i").replace(/(.)\1+/g,"$1")).filter(p=>p&&!/^(fc|sc|ec|ac|cd|ud|rc|cf|sl|as|fk|sk|de|do|da|al|club)$/.test(p)).join(" ");}
function mesmoBusca(a,b){const ca=chaveBusca(a),cb=chaveBusca(b);if(!ca||!cb)return false;if(ca===cb)return true;const pa=ca.split(" ").filter(p=>!/^\d+$/.test(p)),pb=cb.split(" ").filter(p=>!/^\d+$/.test(p));const parecida=(p,q)=>p===q||(Math.min(p.length,q.length)>=5&&(p.startsWith(q)||q.startsWith(p)));return pa.every(p=>pb.some(q=>parecida(p,q)))||pb.every(q=>pa.some(p=>parecida(p,q)))||pa.some(p=>p.length>=6&&pb.some(q=>parecida(p,q)));}
async function buscarScoreBat(req,res){
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin","*");
  const home=String(req.query.home||"").trim(),away=String(req.query.away||"").trim(),data=String(req.query.data||"").trim();
  if(!home||!away){res.setHeader("Cache-Control","no-store");return res.status(400).json({success:false,erro:"faltou home/away"});}
  const chave=chaveBusca(home)+"|"+chaveBusca(away)+"|"+data;
  const guardado=cacheBusca.get(chave);
  if(guardado&&guardado.ate>Date.now()){res.setHeader("Cache-Control","public, s-maxage=3600, stale-while-revalidate=86400");return res.status(200).json(guardado.corpo);}
  const token=process.env.SCOREBAT_API_TOKEN;
  if(!token){res.setHeader("Cache-Control","no-store");return res.status(200).json({success:false,erro:"sem token na Vercel"});}
  // Tenta o nome inteiro e, se não achar, só a primeira palavra
  // de cada lado ("Erzincan Refahiyespor" -> "Erzincan").
  const primeira=n=>n.split(" ")[0];
  const tentativas=[[home,away],[home,primeira(away)],[primeira(home),away],[home,""],["",away]];
  let jogo=null;
  for(const [lado1,lado2] of tentativas){
    const url=new URL("https://www.scorebat.com/football-api/v1/widget/search/matches/");
    url.searchParams.set("side1",lado1);url.searchParams.set("side2",lado2);
    if(/^\d{4}-\d{2}-\d{2}$/.test(data))url.searchParams.set("date",data);
    let resposta;
    try{resposta=await fetch(url,{headers:{Authorization:"Bearer "+token}});}
    catch(e){res.setHeader("Cache-Control","no-store");return res.status(200).json({success:false,erro:"ScoreBat não respondeu"});}
    if(!resposta.ok){res.setHeader("Cache-Control","no-store");return res.status(200).json({success:false,erro:"ScoreBat respondeu "+resposta.status});}
    const dados=await resposta.json().catch(()=>({}));
    const resultados=dados?.response?.results||[];
    const comum=(a,b)=>{const pa=chaveBusca(a).split(" ").filter(x=>x.length>=3),pb=chaveBusca(b).split(" ").filter(x=>x.length>=3);return pa.some(x=>pb.some(y=>x===y||(Math.min(x.length,y.length)>=4&&(x.startsWith(y)||y.startsWith(x)))));};
    jogo=resultados.find(m=>mesmoBusca(m.home_team?.name,home)&&mesmoBusca(m.away_team?.name,away))
      ||resultados.find(m=>mesmoBusca(m.home_team?.name,away)&&mesmoBusca(m.away_team?.name,home))
      ||resultados.find(m=>(mesmoBusca(m.home_team?.name,home)&&comum(m.away_team?.name,away))||(mesmoBusca(m.away_team?.name,away)&&comum(m.home_team?.name,home))||(comum(m.home_team?.name,home)&&comum(m.away_team?.name,away)));
    if(jogo)break;
  }
  if(!jogo){const corpo={success:false,erro:"jogo não achado"};cacheBusca.set(chave,{ate:Date.now()+2*60*1000,corpo});res.setHeader("Cache-Control","public, s-maxage=120, stale-while-revalidate=120");return res.status(200).json(corpo);}
  const corpo={success:true,id:String(jogo.id),home:jogo.home_team?.name||home,away:jogo.away_team?.name||away,competicao:jogo.competition?.name||"",inicio:jogo.kickoff||"",previsao:jogo.prediction||jogo.ai_prediction||jogo.predictions||null,chaves:Object.keys(jogo)};
  cacheBusca.set(chave,{ate:Date.now()+24*60*60*1000,corpo});
  res.setHeader("Cache-Control","public, s-maxage=86400, stale-while-revalidate=86400");
  return res.status(200).json(corpo);
}

export default async function handler(req, res) {
  if (req.query.buscar) return buscarScoreBat(req, res);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const home = req.query.home || "Famalicao";
  const away = req.query.away || "Porto";
  const data = req.query.data || "21/12/2026";
  const scorebat = req.query.scorebat || "";
  const corte = parseInt(req.query.corte, 10) || 178;
  const altura = parseInt(req.query.altura, 10) || 112;
  res.status(200).send(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gráfico de pressão</title>
<style>
  body{font-family:-apple-system,system-ui,sans-serif;margin:16px;color:#111}
  h1{font-size:17px;margin:0 0 12px}
  #scorebat{width:100%;overflow:hidden;border-radius:12px;background:#fff}
  #scorebat iframe{width:100%;height:1000px;border:0;display:block;pointer-events:none}
</style></head><body>
<h1>${home} x ${away}</h1>
<div id="scorebat" style="height:${altura}px"></div>
<script>
const SCOREBAT = ${JSON.stringify(scorebat)};
const CORTE = ${corte};
if(SCOREBAT){
  document.getElementById("scorebat").innerHTML =
    '<iframe title="ScoreBat momentum" ' +
    'src="https://www.scorebat.com/embed/matchstats/' + SCOREBAT +
    '/?pref=%7B%22statsview%22%3A%22momentum%22%2C%22nomaxwidth%22%3Atrue%2C%22nopadding%22%3Atrue%2C%22language%22%3A%22pt-br%22%7D" ' +
    'scrolling="no" style="margin-top:-' + CORTE + 'px" loading="lazy"></iframe>';
}
</script></body></html>`);
}
