
export default async function handler(req, res) {
  res.setHeader(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate"
  );

  if (req.method !== "GET") {
    return res.status(405).send("Método não permitido");
  }

  try {
    const origem = "https://la18hd.su/vivo/canales.php?stream=espn2";

    const resposta = await fetch(origem, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml"
      },
      redirect: "follow",
      cache: "no-store"
    });

    if (!resposta.ok) {
      return res.status(502).json({
        success: false,
        error: "Falha ao consultar a origem",
        status: resposta.status
      });
    }

    const html = await resposta.text();

    const posicao = html.indexOf("cdnpeer.clappr");

    if (posicao === -1) {
      return res.status(404).json({
        success: false,
        error: "Player CDNPeer não encontrado no HTML"
      });
    }

    const trecho = html.slice(posicao, posicao + 20000);

    const encontrado = trecho.match(
      /["']src["']\s*:\s*["'](https?:\/\/[^"'\\]+\.m3u8[^"']*)["']/
    );

    if (!encontrado) {
      return res.status(404).json({
        success: false,
        error: "Endereço M3U8 não encontrado"
      });
    }

    const m3u8 = encontrado[1]
      .replace(/\\\//g, "/")
      .replace(/&amp;/g, "&");

    const url = new URL(m3u8);

    if (!["http:", "https:"].includes(url.protocol)) {
      return res.status(400).json({
        success: false,
        error: "Protocolo inválido"
      });
    }

    // Retorna o endereço encontrado para conferência.
    return res.status(200).json({
      success: true,
      channel: "espn2",
      type: "m3u8",
      url: m3u8
    });

  } catch (erro) {
    return res.status(500).json({
      success: false,
      error: erro.message
    });
  }
}
