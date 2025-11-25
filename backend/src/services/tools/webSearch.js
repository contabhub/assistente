const axios = require("axios");

/**
 * Pesquisa na web usando DuckDuckGo (gratuito)
 */
async function pesquisar({ query }) {
  try {
    // Usando DuckDuckGo Instant Answer API (gratuito)
    const response = await axios.get("https://api.duckduckgo.com/", {
      params: {
        q: query,
        format: "json",
        no_html: "1",
        skip_disambig: "1"
      },
      timeout: 5000
    });

    const data = response.data;

    // Se tiver AbstractText, retorna
    if (data.AbstractText) {
      return {
        resultado: data.AbstractText,
        fonte: data.AbstractURL || "DuckDuckGo",
        tipo: "resumo"
      };
    }

    // Se tiver RelatedTopics, retorna os primeiros
    if (data.RelatedTopics && data.RelatedTopics.length > 0) {
      const resultados = data.RelatedTopics.slice(0, 3).map(topic => ({
        titulo: topic.Text?.split(" - ")[0] || "Resultado",
        descricao: topic.Text || "",
        url: topic.FirstURL || ""
      }));

      return {
        resultado: resultados.map(r => `${r.titulo}: ${r.descricao}`).join("\n"),
        resultados: resultados,
        tipo: "lista"
      };
    }

    return {
      resultado: "Não encontrei resultados específicos para essa pesquisa.",
      tipo: "sem_resultados"
    };
  } catch (error) {
    console.error("Erro ao pesquisar na web:", error);
    return {
      erro: "Não foi possível realizar a pesquisa no momento.",
      detalhes: error.message
    };
  }
}

module.exports = {
  pesquisar
};

