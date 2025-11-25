const express = require("express");
const supabase = require("../config/database");
const verifyToken = require("../middlewares/auth");

const router = express.Router();

// GET /mensagens/conversa/:conversa_id - Listar mensagens de uma conversa
router.get("/conversa/:conversa_id", verifyToken, async (req, res) => {
  const { conversa_id } = req.params;
  const { limit = 50, offset = 0 } = req.query;

  try {
    // Verifica se a conversa pertence ao usuário
    const { data: conversa, error: conversaError } = await supabase
      .from("conversas")
      .select("id")
      .eq("id", conversa_id)
      .eq("usuario_id", req.user.id)
      .single();

    if (conversaError || !conversa) {
      return res.status(404).json({ error: "Conversa não encontrada." });
    }

    const { data: mensagens, error } = await supabase
      .from("mensagens")
      .select("*")
      .eq("conversa_id", conversa_id)
      .eq("usuario_id", req.user.id)
      .order("criado_em", { ascending: true })
      .range(parseInt(offset), parseInt(offset) + parseInt(limit) - 1);

    if (error) {
      console.error("Erro ao buscar mensagens:", error);
      return res.status(500).json({ error: "Erro ao buscar mensagens." });
    }

    res.json(mensagens || []);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar mensagens." });
  }
});

// POST /mensagens - Criar nova mensagem
router.post("/", verifyToken, async (req, res) => {
  const { conversa_id, papel, conteudo, conteudo_json, audio_url } = req.body;

  if (!conversa_id || !papel || !conteudo) {
    return res.status(400).json({ error: "Dados incompletos." });
  }

  try {
    // Verifica se a conversa pertence ao usuário
    const { data: conversa, error: conversaError } = await supabase
      .from("conversas")
      .select("id")
      .eq("id", conversa_id)
      .eq("usuario_id", req.user.id)
      .single();

    if (conversaError || !conversa) {
      return res.status(404).json({ error: "Conversa não encontrada." });
    }

    const { data: mensagem, error } = await supabase
      .from("mensagens")
      .insert({
        conversa_id,
        usuario_id: req.user.id,
        papel,
        conteudo,
        conteudo_json: conteudo_json || null,
        audio_url: audio_url || null
      })
      .select()
      .single();

    if (error) {
      console.error("Erro ao criar mensagem:", error);
      return res.status(500).json({ error: "Erro ao criar mensagem." });
    }

    // Atualiza a data de atualização da conversa
    await supabase
      .from("conversas")
      .update({ atualizado_em: new Date().toISOString() })
      .eq("id", conversa_id);

    res.status(201).json(mensagem);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao criar mensagem." });
  }
});

// GET /mensagens/:id - Obter uma mensagem específica
router.get("/:id", verifyToken, async (req, res) => {
  try {
    const { data: mensagem, error } = await supabase
      .from("mensagens")
      .select("*")
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .single();

    if (error || !mensagem) {
      return res.status(404).json({ error: "Mensagem não encontrada." });
    }

    res.json(mensagem);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar mensagem." });
  }
});

// DELETE /mensagens/:id - Deletar mensagem
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const { error } = await supabase
      .from("mensagens")
      .delete()
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id);

    if (error) {
      console.error("Erro ao deletar mensagem:", error);
      return res.status(500).json({ error: "Erro ao deletar mensagem." });
    }

    res.json({ message: "Mensagem deletada com sucesso." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao deletar mensagem." });
  }
});

module.exports = router;

