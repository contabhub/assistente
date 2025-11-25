const supabase = require("../../config/database");
const tuyaService = require("../tuyaService");

/**
 * Lista dispositivos Tuya do usuário
 */
async function listar({ userId }) {
  try {
    const { data: dispositivos, error } = await supabase
      .from("dispositivos")
      .select("*")
      .eq("usuario_id", userId)
      .eq("provedor", "tuya")
      .eq("online", true);

    if (error) {
      throw error;
    }

    return {
      dispositivos: dispositivos || [],
      total: dispositivos?.length || 0
    };
  } catch (error) {
    console.error("Erro ao listar dispositivos Tuya:", error);
    return {
      erro: "Não foi possível listar dispositivos.",
      detalhes: error.message
    };
  }
}

/**
 * Controla um dispositivo Tuya
 */
async function controlar({ userId, dispositivo_id, comando, valor }) {
  try {
    // Busca dispositivo
    const { data: dispositivo, error: deviceError } = await supabase
      .from("dispositivos")
      .select("*")
      .eq("id", dispositivo_id)
      .eq("usuario_id", userId)
      .eq("provedor", "tuya")
      .single();

    if (deviceError || !dispositivo) {
      return {
        erro: "Dispositivo não encontrado."
      };
    }

    // Executa comando via Tuya Service
    const resultado = await tuyaService.enviarComando(
      userId,
      dispositivo.id_externo,
      comando,
      valor
    );

    // Atualiza último estado
    await supabase
      .from("dispositivos")
      .update({
        ultimo_estado: resultado.estado || dispositivo.ultimo_estado,
        atualizado_em: new Date().toISOString()
      })
      .eq("id", dispositivo_id);

    // Log do comando
    await supabase.from("log_comandos_dispositivos").insert({
      usuario_id: userId,
      dispositivo_id: dispositivo_id,
      comando: { comando, valor },
      status: resultado.sucesso ? "sucesso" : "erro",
      mensagem_erro: resultado.erro || null
    });

    return resultado;
  } catch (error) {
    console.error("Erro ao controlar dispositivo Tuya:", error);
    return {
      erro: "Não foi possível executar o comando.",
      detalhes: error.message
    };
  }
}

module.exports = {
  listar,
  controlar
};

