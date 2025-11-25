const express = require("express");
const supabase = require("../config/database");
const verifyToken = require("../middlewares/auth");

const router = express.Router();

// GET /memorias - Listar todas as memórias do usuário
router.get("/", verifyToken, async (req, res) => {
  const { tipo } = req.query; // Filtro opcional por tipo

  try {
    let query = supabase
      .from("memorias")
      .select("*")
      .eq("usuario_id", req.user.id);

    if (tipo) {
      query = query.eq("tipo", tipo);
    }

    const { data: memorias, error } = await query.order("criado_em", { ascending: false });

    if (error) {
      console.error("Erro ao buscar memórias:", error);
      return res.status(500).json({ error: "Erro ao buscar memórias." });
    }

    res.json(memorias || []);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar memórias." });
  }
});

// GET /memorias/:chave - Obter memória por chave
router.get("/:chave", verifyToken, async (req, res) => {
  try {
    const { data: memoria, error } = await supabase
      .from("memorias")
      .select("*")
      .eq("usuario_id", req.user.id)
      .eq("chave", req.params.chave)
      .single();

    if (error || !memoria) {
      return res.status(404).json({ error: "Memória não encontrada." });
    }

    res.json(memoria);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar memória." });
  }
});

// POST /memorias - Criar ou atualizar memória
router.post("/", verifyToken, async (req, res) => {
  const { tipo, chave, valor, confianca, expira_em } = req.body;

  if (!tipo || !chave || !valor) {
    return res.status(400).json({ error: "Dados incompletos." });
  }

  try {
    // Verifica se já existe
    const { data: existing } = await supabase
      .from("memorias")
      .select("id")
      .eq("usuario_id", req.user.id)
      .eq("chave", chave)
      .maybeSingle();

    let memoria;
    if (existing) {
      // Atualiza
      const { data, error } = await supabase
        .from("memorias")
        .update({
          tipo,
          valor,
          confianca: confianca || 0.80,
          expira_em: expira_em || null,
          atualizado_em: new Date().toISOString()
        })
        .eq("id", existing.id)
        .select()
        .single();

      if (error) {
        console.error("Erro ao atualizar memória:", error);
        return res.status(500).json({ error: "Erro ao atualizar memória." });
      }
      memoria = data;
    } else {
      // Cria
      const { data, error } = await supabase
        .from("memorias")
        .insert({
          usuario_id: req.user.id,
          tipo,
          chave,
          valor,
          confianca: confianca || 0.80,
          expira_em: expira_em || null
        })
        .select()
        .single();

      if (error) {
        console.error("Erro ao criar memória:", error);
        return res.status(500).json({ error: "Erro ao criar memória." });
      }
      memoria = data;
    }

    res.status(existing ? 200 : 201).json(memoria);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao salvar memória." });
  }
});

// DELETE /memorias/:chave - Deletar memória por chave
router.delete("/:chave", verifyToken, async (req, res) => {
  try {
    const { error } = await supabase
      .from("memorias")
      .delete()
      .eq("usuario_id", req.user.id)
      .eq("chave", req.params.chave);

    if (error) {
      console.error("Erro ao deletar memória:", error);
      return res.status(500).json({ error: "Erro ao deletar memória." });
    }

    res.json({ message: "Memória deletada com sucesso." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao deletar memória." });
  }
});

module.exports = router;

