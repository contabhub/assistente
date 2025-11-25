const express = require("express");
const supabase = require("../config/database");
const verifyToken = require("../middlewares/auth");

const router = express.Router();

// GET /usuarios/me - Obter perfil do usuário logado
router.get("/me", verifyToken, async (req, res) => {
  try {
    const { data: usuario, error } = await supabase
      .from("usuarios")
      .select("id, nome, email, foto_url, fuso_horario, idioma, criado_em, atualizado_em")
      .eq("id", req.user.id)
      .single();

    if (error || !usuario) {
      return res.status(404).json({ error: "Usuário não encontrado." });
    }

    res.json(usuario);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar perfil." });
  }
});

// PUT /usuarios/me - Atualizar perfil do usuário logado
router.put("/me", verifyToken, async (req, res) => {
  const { nome, foto_url, fuso_horario, idioma } = req.body;

  try {
    const updateData = {};
    if (nome !== undefined) updateData.nome = nome;
    if (foto_url !== undefined) updateData.foto_url = foto_url;
    if (fuso_horario !== undefined) updateData.fuso_horario = fuso_horario;
    if (idioma !== undefined) updateData.idioma = idioma;
    updateData.atualizado_em = new Date().toISOString();

    const { data: usuario, error } = await supabase
      .from("usuarios")
      .update(updateData)
      .eq("id", req.user.id)
      .select("id, nome, email, foto_url, fuso_horario, idioma, criado_em, atualizado_em")
      .single();

    if (error) {
      console.error("Erro ao atualizar usuário:", error);
      return res.status(500).json({ error: "Erro ao atualizar perfil." });
    }

    res.json(usuario);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao atualizar perfil." });
  }
});

module.exports = router;

