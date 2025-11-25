const express = require("express");
const supabase = require("../config/database");
const verifyToken = require("../middlewares/auth");

const router = express.Router();

// GET /lembretes - Listar todos os lembretes do usuário
router.get("/", verifyToken, async (req, res) => {
  const { pendentes } = req.query; // Se true, retorna apenas não enviados

  try {
    let query = supabase
      .from("lembretes")
      .select("*")
      .eq("usuario_id", req.user.id);

    if (pendentes === "true") {
      query = query.is("enviado_em", null);
    }

    const { data: lembretes, error } = await query.order("lembrar_em", { ascending: true });

    if (error) {
      console.error("Erro ao buscar lembretes:", error);
      return res.status(500).json({ error: "Erro ao buscar lembretes." });
    }

    res.json(lembretes || []);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar lembretes." });
  }
});

// GET /lembretes/:id - Obter um lembrete específico
router.get("/:id", verifyToken, async (req, res) => {
  try {
    const { data: lembrete, error } = await supabase
      .from("lembretes")
      .select("*")
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .single();

    if (error || !lembrete) {
      return res.status(404).json({ error: "Lembrete não encontrado." });
    }

    res.json(lembrete);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar lembrete." });
  }
});

// POST /lembretes - Criar novo lembrete
router.post("/", verifyToken, async (req, res) => {
  const { tarefa_id, lembrar_em, canal, payload } = req.body;

  if (!lembrar_em) {
    return res.status(400).json({ error: "Data/hora do lembrete é obrigatória." });
  }

  try {
    const { data: lembrete, error } = await supabase
      .from("lembretes")
      .insert({
        usuario_id: req.user.id,
        tarefa_id: tarefa_id || null,
        lembrar_em,
        canal: canal || "push",
        payload: payload || {}
      })
      .select()
      .single();

    if (error) {
      console.error("Erro ao criar lembrete:", error);
      return res.status(500).json({ error: "Erro ao criar lembrete." });
    }

    res.status(201).json(lembrete);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao criar lembrete." });
  }
});

// PUT /lembretes/:id - Atualizar lembrete
router.put("/:id", verifyToken, async (req, res) => {
  const { lembrar_em, canal, payload } = req.body;

  try {
    const updateData = {};
    if (lembrar_em !== undefined) updateData.lembrar_em = lembrar_em;
    if (canal !== undefined) updateData.canal = canal;
    if (payload !== undefined) updateData.payload = payload;

    const { data: lembrete, error } = await supabase
      .from("lembretes")
      .update(updateData)
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .select()
      .single();

    if (error || !lembrete) {
      return res.status(404).json({ error: "Lembrete não encontrado." });
    }

    res.json(lembrete);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao atualizar lembrete." });
  }
});

// DELETE /lembretes/:id - Deletar lembrete
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const { error } = await supabase
      .from("lembretes")
      .delete()
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id);

    if (error) {
      console.error("Erro ao deletar lembrete:", error);
      return res.status(500).json({ error: "Erro ao deletar lembrete." });
    }

    res.json({ message: "Lembrete deletado com sucesso." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao deletar lembrete." });
  }
});

module.exports = router;

