const express = require("express");
const supabase = require("../config/database");
const verifyToken = require("../middlewares/auth");

const router = express.Router();

// GET /tarefas - Listar todas as tarefas do usuário
router.get("/", verifyToken, async (req, res) => {
  const { status } = req.query;

  try {
    let query = supabase
      .from("tarefas")
      .select("*")
      .eq("usuario_id", req.user.id);

    if (status) {
      query = query.eq("status", status);
    }

    const { data: tarefas, error } = await query.order("criado_em", { ascending: false });

    if (error) {
      console.error("Erro ao buscar tarefas:", error);
      return res.status(500).json({ error: "Erro ao buscar tarefas." });
    }

    res.json(tarefas || []);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar tarefas." });
  }
});

// GET /tarefas/:id - Obter uma tarefa específica
router.get("/:id", verifyToken, async (req, res) => {
  try {
    const { data: tarefa, error } = await supabase
      .from("tarefas")
      .select("*")
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .single();

    if (error || !tarefa) {
      return res.status(404).json({ error: "Tarefa não encontrada." });
    }

    res.json(tarefa);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar tarefa." });
  }
});

// POST /tarefas - Criar nova tarefa
router.post("/", verifyToken, async (req, res) => {
  const { titulo, descricao, prazo_em, prioridade } = req.body;

  if (!titulo) {
    return res.status(400).json({ error: "Título é obrigatório." });
  }

  try {
    const { data: tarefa, error } = await supabase
      .from("tarefas")
      .insert({
        usuario_id: req.user.id,
        titulo,
        descricao: descricao || null,
        prazo_em: prazo_em || null,
        prioridade: prioridade || 0,
        status: "aberta"
      })
      .select()
      .single();

    if (error) {
      console.error("Erro ao criar tarefa:", error);
      return res.status(500).json({ error: "Erro ao criar tarefa." });
    }

    res.status(201).json(tarefa);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao criar tarefa." });
  }
});

// PUT /tarefas/:id - Atualizar tarefa
router.put("/:id", verifyToken, async (req, res) => {
  const { titulo, descricao, status, prazo_em, prioridade } = req.body;

  try {
    const updateData = {};
    if (titulo !== undefined) updateData.titulo = titulo;
    if (descricao !== undefined) updateData.descricao = descricao;
    if (status !== undefined) updateData.status = status;
    if (prazo_em !== undefined) updateData.prazo_em = prazo_em;
    if (prioridade !== undefined) updateData.prioridade = prioridade;
    updateData.atualizado_em = new Date().toISOString();

    const { data: tarefa, error } = await supabase
      .from("tarefas")
      .update(updateData)
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .select()
      .single();

    if (error || !tarefa) {
      return res.status(404).json({ error: "Tarefa não encontrada." });
    }

    res.json(tarefa);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao atualizar tarefa." });
  }
});

// DELETE /tarefas/:id - Deletar tarefa
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const { error } = await supabase
      .from("tarefas")
      .delete()
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id);

    if (error) {
      console.error("Erro ao deletar tarefa:", error);
      return res.status(500).json({ error: "Erro ao deletar tarefa." });
    }

    res.json({ message: "Tarefa deletada com sucesso." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao deletar tarefa." });
  }
});

module.exports = router;

