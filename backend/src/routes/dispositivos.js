const express = require("express");
const supabase = require("../config/database");
const verifyToken = require("../middlewares/auth");

const router = express.Router();

// GET /dispositivos - Listar todos os dispositivos do usuário
router.get("/", verifyToken, async (req, res) => {
  try {
    const { data: dispositivos, error } = await supabase
      .from("dispositivos")
      .select("*")
      .eq("usuario_id", req.user.id)
      .order("nome", { ascending: true });

    if (error) {
      console.error("Erro ao buscar dispositivos:", error);
      return res.status(500).json({ error: "Erro ao buscar dispositivos." });
    }

    res.json(dispositivos || []);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar dispositivos." });
  }
});

// GET /dispositivos/:id - Obter um dispositivo específico
router.get("/:id", verifyToken, async (req, res) => {
  try {
    const { data: dispositivo, error } = await supabase
      .from("dispositivos")
      .select("*")
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .single();

    if (error || !dispositivo) {
      return res.status(404).json({ error: "Dispositivo não encontrado." });
    }

    res.json(dispositivo);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar dispositivo." });
  }
});

// POST /dispositivos - Criar novo dispositivo (geralmente via sincronização)
router.post("/", verifyToken, async (req, res) => {
  const { provedor, id_externo, nome, categoria, capacidades, comodo, online, ultimo_estado } = req.body;

  if (!provedor || !id_externo || !nome) {
    return res.status(400).json({ error: "Dados incompletos." });
  }

  try {
    const { data: dispositivo, error } = await supabase
      .from("dispositivos")
      .insert({
        usuario_id: req.user.id,
        provedor,
        id_externo,
        nome,
        categoria: categoria || null,
        capacidades: capacidades || {},
        comodo: comodo || null,
        online: online !== undefined ? online : true,
        ultimo_estado: ultimo_estado || {}
      })
      .select()
      .single();

    if (error) {
      console.error("Erro ao criar dispositivo:", error);
      return res.status(500).json({ error: "Erro ao criar dispositivo." });
    }

    res.status(201).json(dispositivo);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao criar dispositivo." });
  }
});

// PUT /dispositivos/:id - Atualizar dispositivo
router.put("/:id", verifyToken, async (req, res) => {
  const { nome, categoria, comodo, online, ultimo_estado } = req.body;

  try {
    const updateData = {};
    if (nome !== undefined) updateData.nome = nome;
    if (categoria !== undefined) updateData.categoria = categoria;
    if (comodo !== undefined) updateData.comodo = comodo;
    if (online !== undefined) updateData.online = online;
    if (ultimo_estado !== undefined) updateData.ultimo_estado = ultimo_estado;
    updateData.atualizado_em = new Date().toISOString();

    const { data: dispositivo, error } = await supabase
      .from("dispositivos")
      .update(updateData)
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id)
      .select()
      .single();

    if (error || !dispositivo) {
      return res.status(404).json({ error: "Dispositivo não encontrado." });
    }

    res.json(dispositivo);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao atualizar dispositivo." });
  }
});

// DELETE /dispositivos/:id - Deletar dispositivo
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const { error } = await supabase
      .from("dispositivos")
      .delete()
      .eq("id", req.params.id)
      .eq("usuario_id", req.user.id);

    if (error) {
      console.error("Erro ao deletar dispositivo:", error);
      return res.status(500).json({ error: "Erro ao deletar dispositivo." });
    }

    res.json({ message: "Dispositivo deletado com sucesso." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao deletar dispositivo." });
  }
});

module.exports = router;

