module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método não permitido." });
  }

  const apiKey = process.env.AGNES_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "A chave da Agnes AI não está configurada na Vercel." });
  }

  try {
    const body = req.body || {};
    const headers = {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    };

    if (body.action === "create") {
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (!prompt) return res.status(400).json({ error: "Escreva uma descrição para o vídeo." });
      if (prompt.length > 2000) return res.status(400).json({ error: "A descrição deve ter no máximo 2.000 caracteres." });

      const allowedSeconds = ["4", "5", "6", "8", "10", "12"];
      const seconds = allowedSeconds.includes(String(body.seconds)) ? String(body.seconds) : "5";
      const allowedRatios = ["9:16", "16:9", "1:1"];
      const aspect_ratio = allowedRatios.includes(body.aspect_ratio) ? body.aspect_ratio : "9:16";

      const response = await fetch("https://apihub.agnes-ai.com/v1/videos", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: "agnes-video-2.5-flash",
          prompt,
          seconds,
          mode: "text",
          size: "720P",
          aspect_ratio,
          n: 1
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = data.detail || data.error?.message || data.message || "A Agnes AI não aceitou a solicitação.";
        return res.status(response.status).json({ error: String(message) });
      }
      if (!data.video_id) {
        return res.status(502).json({ error: "A Agnes AI não retornou o identificador do vídeo.", details: data });
      }
      return res.status(200).json({ video_id: data.video_id, status: data.status || "queued" });
    }

    if (body.action === "status") {
      const videoId = typeof body.video_id === "string" ? body.video_id.trim() : "";
      if (!videoId || videoId.length > 300) {
        return res.status(400).json({ error: "Identificador do vídeo inválido." });
      }

      const url = new URL("https://apihub.agnes-ai.com/agnesapi");
      url.searchParams.set("video_id", videoId);
      url.searchParams.set("model_name", "agnes-video-2.5-flash");

      const response = await fetch(url.toString(), { method: "GET", headers: { "Authorization": `Bearer ${apiKey}` } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = data.detail || data.error?.message || data.message || "Não foi possível consultar o vídeo.";
        return res.status(response.status).json({ error: String(message) });
      }
      return res.status(200).json({
        status: data.status || "processing",
        progress: Number.isFinite(Number(data.progress)) ? Number(data.progress) : 0,
        url: data.status === "completed" ? data.url : undefined,
        error: data.status === "failed" ? (data.error || "A geração do vídeo falhou.") : undefined
      });
    }

    return res.status(400).json({ error: "Ação inválida." });
  } catch (error) {
    return res.status(500).json({ error: "Erro interno ao conectar à Agnes AI. Tente novamente." });
  }
};
