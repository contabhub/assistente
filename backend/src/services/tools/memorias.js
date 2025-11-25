const supabase = require("../../config/database");

/**
 * Salva uma memória
 */
async function salvar({ userId, tipo, chave, valor }) {
  try {
    // Verifica se já existe
    const { data: existing } = await supabase
      .from("memorias")
      .select("id")
      .eq("usuario_id", userId)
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
          atualizado_em: new Date().toISOString()
        })
        .eq("id", existing.id)
        .select()
        .single();

      if (error) throw error;
      memoria = data;
    } else {
      // Cria
      const { data, error } = await supabase
        .from("memorias")
        .insert({
          usuario_id: userId,
          tipo,
          chave,
          valor,
          confianca: 0.80
        })
        .select()
        .single();

      if (error) throw error;
      memoria = data;
    }

    return {
      sucesso: true,
      memoria: {
        chave: memoria.chave,
        valor: memoria.valor,
        tipo: memoria.tipo
      }
    };
  } catch (error) {
    console.error("Erro ao salvar memória:", error);
    return {
      erro: "Não foi possível salvar a memória.",
      detalhes: error.message
    };
  }
}

/**
 * Consulta uma memória
 */
async function consultar({ userId, chave }) {
  try {
    const { data: memoria, error } = await supabase
      .from("memorias")
      .select("*")
      .eq("usuario_id", userId)
      .eq("chave", chave)
      .single();

    if (error || !memoria) {
      return {
        encontrada: false,
        mensagem: "Memória não encontrada."
      };
    }

    return {
      encontrada: true,
      memoria: {
        chave: memoria.chave,
        valor: memoria.valor,
        tipo: memoria.tipo,
        confianca: memoria.confianca
      }
    };
  } catch (error) {
    console.error("Erro ao consultar memória:", error);
    return {
      erro: "Não foi possível consultar a memória.",
      detalhes: error.message
    };
  }
}

module.exports = {
  salvar,
  consultar
};

