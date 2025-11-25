const express = require("express");
const supabase = require("../config/database");
const verifyToken = require("../middlewares/auth");

const router = express.Router();

// GET /automacoes - Listar todas as automações do usuário
router.get("/", verifyToken, async (req, res) => {
  const { ativa } = req.query; // Se true, retorna apenas ativas

  try {
    let query = supabase
      .from("automacoes")
      .select("*")
      .eq("usuario_id", req.user.id);

    if (ativa === "true") {
      query = query.eq("ativa", true);
    }

    const { data: automacoes, error } = await query.order("criado_em", { ascending: false });

    if (error) {
      console.error("Erro ao buscar automações:", error);
      return res.status(500).json({ error: "Erro ao buscar automações." });
    }

    res.json(automacoes || []);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar automações." });
  }
});

// GET /automacoes/:id - Obter uma automação específica
router.get("/:id", verifyToken, async (req, res) => {
  try {
    const { data: automacao, error } = await supabase
      .from("automacoes")
      .select("*")
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .single();

    if (error || !automacao) {
      return res.status(404).json({ error: "Automação não encontrada." });
    }

    res.json(automacao);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar automação." });
  }
});

// POST /automacoes - Criar nova automação
router.post("/", verifyToken, async (req, res) => {
  const { nome, tipo_gatilho, config_gatilho, tipo_acao, config_acao, ativa } = req.body;

  if (!nome || !tipo_gatilho || !tipo_acao) {
    return res.status(400).json({ error: "Dados incompletos." });
  }

  try {
    const { data: automacao, error } = await supabase
      .from("automacoes")
      .insert({
        usuario_id: req.user.id,
        nome,
        tipo_gatilho,
        config_gatilho: config_gatilho || {},
        tipo_acao,
        config_acao: config_acao || {},
        ativa: ativa !== undefined ? ativa : true
      })
      .select()
      .single();

    if (error) {
      console.error("Erro ao criar automação:", error);
      return res.status(500).json({ error: "Erro ao criar automação." });
    }

    res.status(201).json(automacao);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao criar automação." });
  }
});

// PUT /automacoes/:id - Atualizar automação
router.put("/:id", verifyToken, async (req, res) => {
  const { nome, tipo_gatilho, config_gatilho, tipo_acao, config_acao, ativa } = req.body;

  try {
    const updateData = {};
    if (nome !== undefined) updateData.nome = nome;
    if (tipo_gatilho !== undefined) updateData.tipo_gatilho = tipo_gatilho;
    if (config_gatilho !== undefined) updateData.config_gatilho = config_gatilho;
    if (tipo_acao !== undefined) updateData.tipo_acao = tipo_acao;
    if (config_acao !== undefined) updateData.config_acao = config_acao;
    if (ativa !== undefined) updateData.ativa = ativa;
    updateData.atualizado_em = new Date().toISOString();

    const { data: automacao, error } = await supabase
      .from("automacoes")
      .update(updateData)
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .select()
      .single();

    if (error || !automacao) {
      return res.status(404).json({ error: "Automação não encontrada." });
    }

    res.json(automacao);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao atualizar automação." });
  }
});

// DELETE /automacoes/:id - Deletar automação
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const { error } = await supabase
      .from("automacoes")
      .delete()
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id);

    if (error) {
      console.error("Erro ao deletar automação:", error);
      return res.status(500).json({ error: "Erro ao deletar automação." });
    }

    res.json({ message: "Automação deletada com sucesso." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao deletar automação." });
  }
});

module.exports = router;

