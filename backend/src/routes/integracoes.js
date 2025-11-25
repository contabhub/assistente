const express = require("express");
const supabase = require("../config/database");
const verifyToken = require("../middlewares/auth");

const router = express.Router();

// GET /integracoes - Listar todas as integrações do usuário
router.get("/", verifyToken, async (req, res) => {
  try {
    const { data: integracoes, error } = await supabase
      .from("integracoes")
      .select("*")
      .eq("usuario_id", req.user.id)
      .order("criado_em", { ascending: false });

    if (error) {
      console.error("Erro ao buscar integrações:", error);
      return res.status(500).json({ error: "Erro ao buscar integrações." });
    }

    // Não retornar tokens completos por segurança
    const integracoesSeguras = (integracoes || []).map(integ => ({
      ...integ,
      access_token: integ.access_token ? "***" : null,
      refresh_token: integ.refresh_token ? "***" : null
    }));

    res.json(integracoesSeguras);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar integrações." });
  }
});

// GET /integracoes/:provedor - Obter integração por provedor
router.get("/:provedor", verifyToken, async (req, res) => {
  try {
    const { data: integracao, error } = await supabase
      .from("integracoes")
      .select("*")
      .eq("usuario_id", req.user.id)
      .eq("provedor", req.params.provedor)
      .single();

    if (error || !integracao) {
      return res.status(404).json({ error: "Integração não encontrada." });
    }

    // Não retornar tokens completos por segurança
    const integracaoSegura = {
      ...integracao,
      access_token: integracao.access_token ? "***" : null,
      refresh_token: integracao.refresh_token ? "***" : null
    };

    res.json(integracaoSegura);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar integração." });
  }
});

// POST /integracoes - Criar ou atualizar integração
router.post("/", verifyToken, async (req, res) => {
  const { provedor, access_token, refresh_token, expira_em, metadados } = req.body;

  if (!provedor || !access_token) {
    return res.status(400).json({ error: "Dados incompletos." });
  }

  try {
    // Verifica se já existe
    const { data: existing } = await supabase
      .from("integracoes")
      .select("id")
      .eq("usuario_id", req.user.id)
      .eq("provedor", provedor)
      .maybeSingle();

    let integracao;
    if (existing) {
      // Atualiza
      const { data, error } = await supabase
        .from("integracoes")
        .update({
          access_token,
          refresh_token: refresh_token || null,
          expira_em: expira_em || null,
          metadados: metadados || {},
          atualizado_em: new Date().toISOString()
        })
        .eq("id", existing.id)
        .select()
        .single();

      if (error) {
        console.error("Erro ao atualizar integração:", error);
        return res.status(500).json({ error: "Erro ao atualizar integração." });
      }
      integracao = data;
    } else {
      // Cria
      const { data, error } = await supabase
        .from("integracoes")
        .insert({
          usuario_id: req.user.id,
          provedor,
          access_token,
          refresh_token: refresh_token || null,
          expira_em: expira_em || null,
          metadados: metadados || {}
        })
        .select()
        .single();

      if (error) {
        console.error("Erro ao criar integração:", error);
        return res.status(500).json({ error: "Erro ao criar integração." });
      }
      integracao = data;
    }

    // Não retornar tokens completos por segurança
    const integracaoSegura = {
      ...integracao,
      access_token: "***",
      refresh_token: integracao.refresh_token ? "***" : null
    };

    res.status(existing ? 200 : 201).json(integracaoSegura);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao salvar integração." });
  }
});

// DELETE /integracoes/:provedor - Deletar integração
router.delete("/:provedor", verifyToken, async (req, res) => {
  try {
    const { error } = await supabase
      .from("integracoes")
      .delete()
      .eq("usuario_id", req.user.id)
      .eq("provedor", req.params.provedor);

    if (error) {
      console.error("Erro ao deletar integração:", error);
      return res.status(500).json({ error: "Erro ao deletar integração." });
    }

    res.json({ message: "Integração deletada com sucesso." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao deletar integração." });
  }
});

module.exports = router;

