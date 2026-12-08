
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

  if (req.method !== "GET") {
    return res.status(405).send("Método não permitido");
  }

  try {
    const response = await fetch(
      "https://la18hd.su/vivo/canales.php?stream=espn2",
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml"
        },
        cache: "no-store",
        redirect: "follow"
      }
    );

    if (!response.ok) {
      return res.status(502).send(
        `Erro na origem: HTTP ${response.status}`
      );
    }

    const html = await response.text();

    const position = html.indexOf("cdnpeer.clappr");

    if (position === -1) {
      return res.status(404).send(
        "Configuração do player não encontrada."
      );
    }

    const playerCode = html.slice(position, position + 20000);

    const match = playerCode.match(
      /["']src["']\s*:\s*["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/
    );

    if (!match) {
      return res.status(404).send(
        "Endereço M3U8 não encontrado."
      );
    }

    const m3u8 = match[1]
      .replace(/\\\//g, "/")
      .replace(/&amp;/g, "&");

    const parsed = new URL(m3u8);

    if (
      parsed.protocol !== "https:" &&
      parsed.protocol !== "http:"
    ) {
      return res.status(400).send("Protocolo inválido.");
    }

    return res.redirect(302, m3u8);

  } catch (error) {
    return res.status(500).send(
      "Erro: " + error.message
    );
  }
}
