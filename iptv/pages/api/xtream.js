
const dns = require("dns").promises;
const net = require("net");

const ALLOWED_ACTIONS = new Set([
    "",
    "get_live_categories",
    "get_live_streams"
]);

function isPrivateIP(ip) {
    if (net.isIPv4(ip)) {
        const p = ip.split(".").map(Number);

        return (
            p[0] === 10 ||
            p[0] === 127 ||
            p[0] === 0 ||
            (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
            (p[0] === 192 && p[1] === 168) ||
            (p[0] === 169 && p[1] === 254) ||
            p[0] >= 224
        );
    }

    if (net.isIPv6(ip)) {
        const normalized = ip.toLowerCase();

        return (
            normalized === "::1" ||
            normalized === "::" ||
            normalized.startsWith("fc") ||
            normalized.startsWith("fd") ||
            normalized.startsWith("fe80:") ||
            normalized.startsWith("::ffff:127.")
        );
    }

    return true;
}

async function validateServer(server) {
    let url;

    try {
        url = new URL(server);
    } catch {
        throw new Error("URL do servidor inválida.");
    }

    if (!["http:", "https:"].includes(url.protocol)) {
        throw new Error("Protocolo não permitido.");
    }

    if (
        !url.hostname ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
    ) {
        throw new Error("Endereço do servidor inválido.");
    }

    const hostname = url.hostname.replace(/^\[|\]$/g, "");

    if (
        hostname === "localhost" ||
        hostname.endsWith(".localhost") ||
        hostname.endsWith(".local")
    ) {
        throw new Error("Endereço não permitido.");
    }

    if (net.isIP(hostname)) {
        if (isPrivateIP(hostname)) {
            throw new Error("Endereço IP não permitido.");
        }
    } else {
        const addresses = await dns.lookup(hostname, {
            all: true,
            verbatim: true
        });

        if (!addresses.length || addresses.some(a => isPrivateIP(a.address))) {
            throw new Error("Servidor não permitido.");
        }
    }

    return url.origin;
}

module.exports = async (req, res) => {
    
    if (req.method === "GET") {
    return res.status(200).json({
        ok: true,
        message: "FUTANIUM XTREAM API ONLINE"
    });
}

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");

    if (req.method !== "POST") {
        return res.status(405).json({
            success: false,
            error: "Método não permitido."
        });
    }

    try {

        const {
            server,
            username,
            password,
            action = ""
        } = req.body || {};

        if (!server || !username || !password) {
            return res.status(400).json({
                success: false,
                error: "Preencha servidor, usuário e senha."
            });
        }

        if (typeof server !== "string" ||
            typeof username !== "string" ||
            typeof password !== "string" ||
            typeof action !== "string") {
            return res.status(400).json({
                success: false,
                error: "Dados inválidos."
            });
        }

        if (
            username.length > 200 ||
            password.length > 200 ||
            server.length > 500
        ) {
            return res.status(400).json({
                success: false,
                error: "Dados muito extensos."
            });
        }

        if (!ALLOWED_ACTIONS.has(action)) {
            return res.status(400).json({
                success: false,
                error: "Ação não permitida."
            });
        }

        const baseURL = await validateServer(server);

        const params = new URLSearchParams({
            username,
            password
        });

        if (action) {
            params.set("action", action);
        }

        const apiURL =
            baseURL + "/player_api.php?" + params.toString();

        const controller = new AbortController();

        const timeout = setTimeout(() => {
            controller.abort();
        }, 20000);

        let response;

        try {
            response = await fetch(apiURL, {
                method: "GET",
                headers: {
                    "Accept": "application/json"
                },
                redirect: "manual",
                signal: controller.signal
            });
        } finally {
            clearTimeout(timeout);
        }

        if (!response.ok) {
            return res.status(502).json({
                success: false,
                error: "Servidor IPTV respondeu com erro HTTP " +
                    response.status
            });
        }

        const contentType = response.headers.get("content-type") || "";

        if (!contentType.includes("json")) {
            return res.status(502).json({
                success: false,
                error: "Resposta inválida do servidor IPTV."
            });
        }

        const data = await response.json();

        return res.status(200).json(data);

    } catch (error) {

    console.error("ERRO XTREAM:", {
        name: error.name,
        message: error.message,
        cause: error.cause
    });

    return res.status(502).json({
        success: false,
        error: "Falha na conexão com o servidor IPTV.",
        details: error.message,
        type: error.name
    });

}
};
