
import { lookup } from "node:dns/promises";
import { isIPv4, isIPv6, isIP } from "node:net";

const ALLOWED_ACTIONS = new Set([
    "",
    "get_live_categories",
    "get_live_streams"
]);

// ===================================
// VALIDAR IP PRIVADO
// ===================================

function isPrivateIP(ip) {

    if (isIPv4(ip)) {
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

    if (isIPv6(ip)) {
        const normalized = ip.toLowerCase();

        if (normalized.startsWith("::ffff:")) {
            const mapped = normalized.substring(7);

            if (isIPv4(mapped)) {
                return isPrivateIP(mapped);
            }
        }

        return (
            normalized === "::1" ||
            normalized === "::" ||
            normalized.startsWith("fc") ||
            normalized.startsWith("fd") ||
            normalized.startsWith("fe80:") ||
            normalized.startsWith("ff")
        );
    }

    return true;
}

// ===================================
// VALIDAR SERVIDOR
// ===================================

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

    if (isIP(hostname)) {

        if (isPrivateIP(hostname)) {
            throw new Error("Endereço IP não permitido.");
        }

    } else {

        const addresses = await lookup(hostname, {
            all: true,
            verbatim: true
        });

        if (
            !addresses.length ||
            addresses.some(a => isPrivateIP(a.address))
        ) {
            throw new Error("Servidor não permitido.");
        }
    }

    return url.origin;
}

// ===================================
// API XTREAM
// ===================================

export default async function handler(req, res) {

    res.setHeader(
        "Content-Type",
        "application/json; charset=utf-8"
    );

    res.setHeader("Cache-Control", "no-store");

    // TESTE DA API
    if (req.method === "GET") {

        return res.status(200).json({
            ok: true,
            message: "FUTANIUM XTREAM API ONLINE"
        });

    }

    // SOMENTE POST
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

        // VALIDAR CAMPOS
        if (!server || !username || !password) {

            return res.status(400).json({
                success: false,
                error: "Preencha servidor, usuário e senha."
            });

        }

        if (
            typeof server !== "string" ||
            typeof username !== "string" ||
            typeof password !== "string" ||
            typeof action !== "string"
        ) {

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

        // VALIDAR URL
        const baseURL = await validateServer(server);

        // MONTAR PARÂMETROS
        const params = new URLSearchParams({
            username,
            password
        });

        if (action) {
            params.set("action", action);
        }

        // URL DA API XTREAM
        const apiURL =
            baseURL +
            "/player_api.php?" +
            params.toString();

        // TIMEOUT
        const controller = new AbortController();

        const timeout = setTimeout(() => {
            controller.abort();
        }, 20000);

        let response;
        let responseText;

        try {

            response = await fetch(apiURL, {
                method: "GET",

                headers: {
                    "Accept": "application/json"
                },

                // Não seguir redirecionamentos
                redirect: "manual",

                signal: controller.signal
            });

            if (response.status >= 300 && response.status < 400) {
                throw new Error(
                    "O servidor IPTV tentou redirecionar a conexão."
                );
            }

            if (!response.ok) {

                throw new Error(
                    "Servidor IPTV respondeu com erro HTTP " +
                    response.status
                );

            }

            // LER RESPOSTA
            responseText = await response.text();

        } finally {

            clearTimeout(timeout);

        }

        // CONVERTER JSON
        let data;

        try {

            data = JSON.parse(responseText);

        } catch {

            throw new Error(
                "O servidor IPTV não retornou um JSON válido."
            );

        }

        // RETORNAR RESULTADO
        return res.status(200).json(data);

    } catch (error) {

        console.error("ERRO XTREAM:", {
            name: error.name,
            message: error.message
        });

        return res.status(502).json({

            success: false,

            error: error.name === "AbortError"
                ? "Tempo limite de conexão excedido."
                : "Falha na conexão com o servidor IPTV.",

            details: error.message,

            type: error.name

        });

    }

}
