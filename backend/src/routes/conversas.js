const express = require("express");
const supabase = require("../config/database");
const verifyToken = require("../middlewares/auth");

const router = express.Router();

// GET /conversas - Listar todas as conversas do usuário
router.get("/", verifyToken, async (req, res) => {
  try {
    const { data: conversas, error } = await supabase
      .from("conversas")
      .select("*")
      .eq("usuario_id", req.user.id)
      .order("atualizado_em", { ascending: false });

    if (error) {
      console.error("Erro ao buscar conversas:", error);
      return res.status(500).json({ error: "Erro ao buscar conversas." });
    }

    res.json(conversas || []);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar conversas." });
  }
});

// GET /conversas/:id - Obter uma conversa específica
router.get("/:id", verifyToken, async (req, res) => {
  try {
    const { data: conversa, error } = await supabase
      .from("conversas")
      .select("*")
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .single();

    if (error || !conversa) {
      return res.status(404).json({ error: "Conversa não encontrada." });
    }

    res.json(conversa);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar conversa." });
  }
});

// POST /conversas - Criar nova conversa
router.post("/", verifyToken, async (req, res) => {
  const { titulo, modo } = req.body;

  try {
    const { data: conversa, error } = await supabase
      .from("conversas")
      .insert({
        usuario_id: req.user.id,
        titulo: titulo || null,
        modo: modo || "texto"
      })
      .select()
      .single();

    if (error) {
      console.error("Erro ao criar conversa:", error);
      return res.status(500).json({ error: "Erro ao criar conversa." });
    }

    res.status(201).json(conversa);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao criar conversa." });
  }
});

// PUT /conversas/:id - Atualizar conversa
router.put("/:id", verifyToken, async (req, res) => {
  const { titulo, modo } = req.body;

  try {
    const updateData = {};
    if (titulo !== undefined) updateData.titulo = titulo;
    if (modo !== undefined) updateData.modo = modo;
    updateData.atualizado_em = new Date().toISOString();

    const { data: conversa, error } = await supabase
      .from("conversas")
      .update(updateData)
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .select()
      .single();

    if (error || !conversa) {
      return res.status(404).json({ error: "Conversa não encontrada." });
    }

    res.json(conversa);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao atualizar conversa." });
  }
});

// DELETE /conversas/:id - Deletar conversa
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const { error } = await supabase
      .from("conversas")
      .delete()
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id);

    if (error) {
      console.error("Erro ao deletar conversa:", error);
      return res.status(500).json({ error: "Erro ao deletar conversa." });
    }

    res.json({ message: "Conversa deletada com sucesso." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao deletar conversa." });
  }
});

module.exports = router;

