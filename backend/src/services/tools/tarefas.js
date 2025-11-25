const supabase = require("../../config/database");

/**
 * Cria uma nova tarefa
 */
async function criar({ userId, titulo, descricao, prazo_em }) {
  try {
    const { data: tarefa, error } = await supabase
      .from("tarefas")
      .insert({
        usuario_id: userId,
        titulo,
        descricao: descricao || null,
        prazo_em: prazo_em || null,
        status: "aberta",
        prioridade: 0
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    return {
      sucesso: true,
      tarefa: {
        id: tarefa.id,
        titulo: tarefa.titulo,
        descricao: tarefa.descricao,
        status: tarefa.status
      }
    };
  } catch (error) {
    console.error("Erro ao criar tarefa:", error);
    return {
      erro: "Não foi possível criar a tarefa.",
      detalhes: error.message
    };
  }
}

/**
 * Lista tarefas do usuário
 */
async function listar({ userId, status }) {
  try {
    let query = supabase
      .from("tarefas")
      .select("*")
      .eq("usuario_id", userId);

    if (status) {
      query = query.eq("status", status);
    }

    const { data: tarefas, error } = await query.order("criado_em", { ascending: false });

    if (error) {
      throw error;
    }

    return {
      tarefas: tarefas || [],
      total: tarefas?.length || 0
    };
  } catch (error) {
    console.error("Erro ao listar tarefas:", error);
    return {
      erro: "Não foi possível listar tarefas.",
      detalhes: error.message
    };
  }
}

module.exports = {
  criar,
  listar
};

