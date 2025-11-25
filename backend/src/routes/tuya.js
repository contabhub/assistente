const express = require("express");
const supabase = require("../config/database");
const verifyToken = require("../middlewares/auth");
const tuyaService = require("../services/tuyaService");

const router = express.Router();

// GET /tuya/oauth/authorize - Inicia fluxo OAuth
router.get("/oauth/authorize", verifyToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const redirectUri = `${process.env.FRONTEND_URL || "http://localhost:3001"}/tuya/callback`;
    const state = `${userId}_${Date.now()}`;

    const authUrl = tuyaService.gerarUrlOAuth(redirectUri, state);

    res.json({
      authUrl,
      state,
      redirectUri
    });
  } catch (error) {
    console.error("Erro ao gerar URL OAuth:", error);
    res.status(500).json({ error: "Erro ao gerar URL de autorização" });
  }
});

// GET /tuya/oauth/callback - Callback OAuth (recebe código)
router.get("/oauth/callback", verifyToken, async (req, res) => {
  try {
    const { code, state } = req.query;
    const userId = req.user.id;

    if (!code) {
      return res.status(400).json({ error: "Código de autorização não fornecido" });
    }

    const redirectUri = `${process.env.FRONTEND_URL || "http://localhost:3001"}/tuya/callback`;

    // Troca código por token
    const tokenData = await tuyaService.trocarCodigoPorToken(code, redirectUri);

    // Salva integração no banco
    const { data: integracao, error: integracaoError } = await supabase
      .from("integracoes")
      .upsert({
        usuario_id: userId,
        provedor: "tuya",
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token,
        expira_em: new Date(tokenData.expire_time * 1000).toISOString(),
        metadados: {
          uid: tokenData.uid,
          state
        },
        atualizado_em: new Date().toISOString()
      }, {
        onConflict: "usuario_id,provedor"
      })
      .select()
      .single();

    if (integracaoError) {
      console.error("Erro ao salvar integração:", integracaoError);
      return res.status(500).json({ error: "Erro ao salvar integração" });
    }

    // Sincroniza dispositivos automaticamente
    try {
      await tuyaService.listarDispositivos(userId);
    } catch (syncError) {
      console.error("Erro ao sincronizar dispositivos:", syncError);
      // Não falha o OAuth se a sincronização falhar
    }

    res.json({
      sucesso: true,
      mensagem: "Integração Tuya configurada com sucesso!",
      integracao: {
        id: integracao.id,
        provedor: integracao.provedor
      }
    });
  } catch (error) {
    console.error("Erro no callback OAuth:", error);
    res.status(500).json({ 
      error: "Erro ao processar autorização",
      detalhes: error.message
    });
  }
});

// POST /tuya/dispositivos/sincronizar - Sincroniza dispositivos
router.post("/dispositivos/sincronizar", verifyToken, async (req, res) => {
  try {
    const userId = req.user.id;

    const dispositivos = await tuyaService.listarDispositivos(userId);

    res.json({
      sucesso: true,
      dispositivos: dispositivos.length,
      mensagem: `${dispositivos.length} dispositivo(s) sincronizado(s)`
    });
  } catch (error) {
    console.error("Erro ao sincronizar dispositivos:", error);
    res.status(500).json({ 
      error: "Erro ao sincronizar dispositivos",
      detalhes: error.message
    });
  }
});

// GET /tuya/dispositivos - Lista dispositivos (do banco local)
router.get("/dispositivos", verifyToken, async (req, res) => {
  try {
    const userId = req.user.id;

    const { data: dispositivos, error } = await supabase
      .from("dispositivos")
      .select("*")
      .eq("usuario_id", userId)
      .eq("provedor", "tuya")
      .order("nome", { ascending: true });

    if (error) {
      throw error;
    }

    res.json(dispositivos || []);
  } catch (error) {
    console.error("Erro ao listar dispositivos:", error);
    res.status(500).json({ error: "Erro ao listar dispositivos" });
  }
});

// POST /tuya/dispositivos/:id/comando - Envia comando para dispositivo
router.post("/dispositivos/:id/comando", verifyToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const { comando, valor } = req.body;

    if (!comando) {
      return res.status(400).json({ error: "Comando é obrigatório" });
    }

    // Busca dispositivo no banco
    const { data: dispositivo, error: deviceError } = await supabase
      .from("dispositivos")
      .select("id_externo")
      .eq("id", id)
      .eq("usuario_id", userId)
      .eq("provedor", "tuya")
      .single();

    if (deviceError || !dispositivo) {
      return res.status(404).json({ error: "Dispositivo não encontrado" });
    }

    // Envia comando
    const resultado = await tuyaService.enviarComando(
      userId,
      dispositivo.id_externo,
      comando,
      valor
    );

    // Log do comando
    await supabase.from("log_comandos_dispositivos").insert({
      usuario_id: userId,
      dispositivo_id: id,
      comando: { comando, valor },
      status: resultado.sucesso ? "sucesso" : "erro",
      mensagem_erro: resultado.erro || null
    });

    res.json(resultado);
  } catch (error) {
    console.error("Erro ao enviar comando:", error);
    res.status(500).json({ 
      error: "Erro ao enviar comando",
      detalhes: error.message
    });
  }
});

// GET /tuya/dispositivos/:id/status - Obtém status atual do dispositivo
router.get("/dispositivos/:id/status", verifyToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    // Busca dispositivo no banco
    const { data: dispositivo, error: deviceError } = await supabase
      .from("dispositivos")
      .select("id_externo")
      .eq("id", id)
      .eq("usuario_id", userId)
      .eq("provedor", "tuya")
      .single();

    if (deviceError || !dispositivo) {
      return res.status(404).json({ error: "Dispositivo não encontrado" });
    }

    // Obtém status da API Tuya
    const status = await tuyaService.obterStatusDispositivo(
      userId,
      dispositivo.id_externo
    );

    res.json({ status });
  } catch (error) {
    console.error("Erro ao obter status:", error);
    res.status(500).json({ 
      error: "Erro ao obter status do dispositivo",
      detalhes: error.message
    });
  }
});

module.exports = router;

