
export default async function handler(req, res) {
  try {
    // Consulta novamente a página a cada acesso.
    const response = await fetch(
      "https://la18hd.su/vivo/canales.php?stream=espn2",
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml"
        },
        redirect: "follow",
        cache: "no-store"
      }
    );

    if (!response.ok) {
      return res.status(502).send(
        "Erro ao consultar a página de origem: " + response.status
      );
    }

    const html = await response.text();

    // Procura a configuração do Clappr/CDNPeer.
    const position = html.indexOf("cdnpeer.clappr");

    if (position === -1) {
      return res.status(404).send(
        "Player CDNPeer não encontrado."
      );
    }

    const code = html.slice(position, position + 20000);

    // Extrai o endereço M3U8 do parâmetro src.
    const match = code.match(
      /["']src["']\s*:\s*["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/
    );

    if (!match) {
      return res.status(404).send(
        "M3U8 não encontrado na configuração do player."
      );
    }

    const m3u8 = match[1]
      .replace(/\\\//g, "/")
      .replace(/&amp;/g, "&");

    // Redireciona diretamente para o M3U8 atual.
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Location", m3u8);

    return res.status(302).end();

  } catch (error) {
    return res.status(500).send(
      "Erro ao buscar M3U8: " + error.message
    );
  }
}
