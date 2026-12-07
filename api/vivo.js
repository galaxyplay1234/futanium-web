
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      error: "Método não permitido"
    });
  }

  const PAGE_URL =
    "https://la18hd.su/vivo/canales.php?stream=espn2";

  try {
    const response = await fetch(PAGE_URL, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml"
      },
      redirect: "follow"
    });

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        error: "A página de origem respondeu com erro",
        status: response.status
      });
    }

    const html = await response.text();

    // Localiza a configuração do player CDNPeer.
    const playerPosition = html.indexOf("cdnpeer.clappr");

    if (playerPosition === -1) {
      return res.status(404).json({
        success: false,
        error: "Configuração CDNPeer não encontrada no HTML",
        hint: "A página pode gerar o player dinamicamente."
      });
    }

    // Procura o src dentro da configuração do player.
    const playerCode = html.slice(
      playerPosition,
      playerPosition + 15000
    );

    const match = playerCode.match(
      /["']src["']\s*:\s*["'](https?:\\?\/\\?\/[^"']+\.m3u8[^"']*)["']/
    );

    if (!match) {
      return res.status(404).json({
        success: false,
        error: "Link M3U8 não encontrado na configuração do player"
      });
    }

    const m3u8 = match[1]
      .replace(/\\\//g, "/")
      .replace(/&amp;/g, "&");

    return res.status(200).json({
      success: true,
      channel: "espn2",
      type: "m3u8",
      url: m3u8
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      error: "Erro ao consultar a página",
      details: error.message
    });
  }
}
