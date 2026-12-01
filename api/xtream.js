
const ALLOWED_ACTIONS = new Set([
    "",
    "get_live_categories",
    "get_live_streams",
    "get_m3u"
]);

function normalizeServer(server) {
    const url = new URL(server.trim());

    if (!["http:", "https:"].includes(url.protocol)) {
        throw new Error("Servidor inválido.");
    }

    return url.origin;
}

function parseM3U(content) {
    const lines = content.split(/\r?\n/);
    const channels = [];
    let current = null;

    for (const line of lines) {
        const value = line.trim();

        if (value.startsWith("#EXTINF:")) {
            const name = value.split(",").slice(1).join(",").trim();
            const group = value.match(/group-title="([^"]*)"/i);
            const logo = value.match(/tvg-logo="([^"]*)"/i);
            const id = value.match(/tvg-id="([^"]*)"/i);

            current = {
                name: name || "Canal sem nome",
                category: group ? group[1] : "Outros",
                logo: logo ? logo[1] : "",
                stream_id: id ? id[1] : "",
                url: ""
            };
        } else if (value && !value.startsWith("#") && current) {
            current.url = value;
            channels.push(current);
            current = null;
        }
    }

    return channels;
}

export default async function handler(req, res) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");

    if (req.method === "GET" && !req.query.action) {
        return res.status(200).json({
            ok: true,
            message: "FUTANIUM M3U API ONLINE"
        });
    }

    if (req.method !== "POST") {
        return res.status(405).json({
            success: false,
            error: "Método não permitido."
        });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    try {
        const {
            server,
            username,
            password,
            action = "get_m3u",
            category = ""
        } = req.body || {};

        if (
            typeof server !== "string" ||
            typeof username !== "string" ||
            typeof password !== "string" ||
            !server.trim() ||
            !username.trim() ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                error: "Preencha servidor, usuário e senha."
            });
        }

        if (!ALLOWED_ACTIONS.has(action)) {
            return res.status(400).json({
                success: false,
                error: "Ação não permitida."
            });
        }

        const baseURL = normalizeServer(server);

        const params = new URLSearchParams({
            username,
            password,
            type: "m3u_plus",
            output: "hls"
        });

        const url = `${baseURL}/get.php?${params.toString()}`;

        const response = await fetch(url, {
            headers: {
                "Accept": "application/x-mpegURL, text/plain, */*",
                "User-Agent": "Mozilla/5.0"
            },
            signal: controller.signal
        });

        if (!response.ok) {
            return res.status(502).json({
                success: false,
                error: "Erro ao obter lista M3U.",
                status: response.status
            });
        }

        const content = await response.text();

        if (!content.includes("#EXTM3U")) {
            throw new Error("O servidor não retornou uma lista M3U válida.");
        }

        const channels = parseM3U(content);

        const categories = [
            ...new Set(channels.map(channel => channel.category))
        ].map((name, index) => ({
            category_id: String(index + 1),
            category_name: name
        }));

        if (action === "get_live_categories") {
            return res.status(200).json(categories);
        }

        if (action === "get_live_streams") {
            const filtered = category
                ? channels.filter(channel => channel.category === category)
                : channels;

            return res.status(200).json(filtered);
        }

        return res.status(200).json({
            success: true,
            total: channels.length,
            categories,
            channels
        });

    } catch (error) {
        console.error("ERRO M3U:", error.message);

        return res.status(502).json({
            success: false,
            error: error.name === "AbortError"
                ? "Tempo limite ao baixar a lista M3U."
                : error.message
        });
    } finally {
        clearTimeout(timeout);
    }
}
