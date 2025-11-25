const Groq = require("groq-sdk");
const supabase = require("../config/database");
const toolRegistry = require("./tools/registry");

class GroqService {
  constructor() {
    this.client = new Groq({
      apiKey: process.env.GROQ_API_KEY || process.env.GROK_API_KEY
    });

    // Modelo atualizado (llama-3.1-70b-versatile foi descomissionado)
    this.model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
  }

  /**
   * Processa uma mensagem com streaming
   * @param {string} userId - ID do usuário
   * @param {string} conversaId - ID da conversa
   * @param {string} mensagem - Texto da mensagem
   * @param {Array} historico - Histórico de mensagens anteriores
   * @param {Function} onChunk - Callback para cada chunk recebido
   * @returns {Promise<string>} - Resposta completa
   */
  async processarMensagem(userId, conversaId, mensagem, historico = [], onChunk = null) {
    try {
      // Busca memórias do usuário para contexto
      const memorias = await this.buscarMemorias(userId);

      // Monta mensagens do sistema com contexto
      const systemMessage = this.montarSystemMessage(memorias);

      // Monta histórico de mensagens
      const messages = [
        { role: "system", content: systemMessage },
        ...historico.map(msg => ({
          role: msg.papel === "usuario" ? "user" : "assistant",
          content: msg.conteudo
        })),
        { role: "user", content: mensagem }
      ];

      // Obtém ferramentas disponíveis
      const tools = toolRegistry.getToolsDefinitions();

      // Chama Groq com streaming
      const stream = await this.client.chat.completions.create({
        model: this.model,
        messages,
        tools: tools.length > 0 ? tools : undefined,
        tool_choice: "auto",
        stream: true,
        temperature: 0.7,
        max_tokens: 2048
      });

      let respostaCompleta = "";
      let toolCalls = [];

      // Processa stream
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta;

        if (delta?.tool_calls) {
          // Acumula tool calls
          delta.tool_calls.forEach((toolCall, index) => {
            if (!toolCalls[index]) {
              toolCalls[index] = {
                id: toolCall.id,
                type: toolCall.type,
                function: {
                  name: toolCall.function?.name || "",
                  arguments: toolCall.function?.arguments || ""
                }
              };
            } else {
              toolCalls[index].function.arguments += toolCall.function?.arguments || "";
            }
          });
        }

        if (delta?.content) {
          respostaCompleta += delta.content;
          // Chama callback de streaming
          if (onChunk) {
            onChunk(delta.content);
          }
        }
      }

      // Se houver tool calls, executa
      if (toolCalls.length > 0) {
        const toolResults = await this.executarToolCalls(userId, conversaId, toolCalls);
        
        // Faz segunda chamada com resultados das ferramentas
        const finalMessages = [
          ...messages,
          { role: "assistant", content: respostaCompleta, tool_calls: toolCalls },
          ...toolResults.map(result => ({
            role: "tool",
            tool_call_id: result.tool_call_id,
            content: JSON.stringify(result.result)
          }))
        ];

        const finalStream = await this.client.chat.completions.create({
          model: this.model,
          messages: finalMessages,
          stream: true,
          temperature: 0.7
        });

        let respostaFinal = "";
        for await (const chunk of finalStream) {
          const delta = chunk.choices[0]?.delta;
          if (delta?.content) {
            respostaFinal += delta.content;
            if (onChunk) {
              onChunk(delta.content);
            }
          }
        }

        respostaCompleta = respostaFinal || respostaCompleta;
      }

      return respostaCompleta;
    } catch (error) {
      console.error("Erro ao processar mensagem com Groq:", error);
      throw error;
    }
  }

  /**
   * Executa tool calls
   */
  async executarToolCalls(userId, conversaId, toolCalls) {
    const results = [];

    for (const toolCall of toolCalls) {
      try {
        const toolName = toolCall.function.name;
        const args = JSON.parse(toolCall.function.arguments || "{}");

        // Executa a ferramenta
        const result = await toolRegistry.executeTool(toolName, {
          userId,
          conversaId,
          ...args
        });

        // Log da execução
        await this.logarExecucaoFerramenta(userId, conversaId, toolName, args, result);

        results.push({
          tool_call_id: toolCall.id,
          result
        });
      } catch (error) {
        console.error(`Erro ao executar ferramenta ${toolCall.function.name}:`, error);
        results.push({
          tool_call_id: toolCall.id,
          result: { error: error.message }
        });
      }
    }

    return results;
  }

  /**
   * Busca memórias do usuário para contexto
   */
  async buscarMemorias(userId) {
    try {
      const { data: memorias, error } = await supabase
        .from("memorias")
        .select("tipo, chave, valor, confianca")
        .eq("usuario_id", userId)
        .order("confianca", { ascending: false })
        .limit(20);

      if (error) {
        console.error("Erro ao buscar memórias:", error);
        return [];
      }

      return memorias || [];
    } catch (error) {
      console.error("Erro ao buscar memórias:", error);
      return [];
    }
  }

  /**
   * Monta mensagem do sistema com contexto
   */
  montarSystemMessage(memorias) {
    let context = `Você é Jarvis, um assistente pessoal inteligente e prestativo. 
Você ajuda o usuário com tarefas, comandos e informações.

Contexto sobre o usuário:`;

    if (memorias.length > 0) {
      memorias.forEach(mem => {
        context += `\n- ${mem.chave}: ${mem.valor} (confiança: ${mem.confianca})`;
      });
    } else {
      context += "\n- Nenhuma memória específica ainda.";
    }

    context += `\n\nVocê tem acesso a ferramentas para:
- Pesquisar na web
- Controlar dispositivos inteligentes (Tuya/Alexa)
- Gerenciar tarefas e lembretes
- Consultar e salvar memórias

Seja natural, útil e direto nas respostas.`;

    return context;
  }

  /**
   * Loga execução de ferramenta no banco
   */
  async logarExecucaoFerramenta(userId, conversaId, toolName, entrada, saida) {
    try {
      // Busca ID da ferramenta
      const { data: ferramenta } = await supabase
        .from("ferramentas")
        .select("id")
        .eq("nome", toolName)
        .single();

      if (!ferramenta) {
        // Cria ferramenta se não existir
        const { data: novaFerramenta } = await supabase
          .from("ferramentas")
          .insert({
            nome: toolName,
            descricao: `Ferramenta: ${toolName}`,
            ativa: true
          })
          .select()
          .single();

        if (novaFerramenta) {
          await supabase.from("execucoes_ferramentas").insert({
            usuario_id: userId,
            conversa_id: conversaId,
            ferramenta_id: novaFerramenta.id,
            entrada,
            saida,
            status: "ok"
          });
        }
      } else {
        await supabase.from("execucoes_ferramentas").insert({
          usuario_id: userId,
          conversa_id: conversaId,
          ferramenta_id: ferramenta.id,
          entrada,
          saida,
          status: "ok"
        });
      }
    } catch (error) {
      console.error("Erro ao logar execução de ferramenta:", error);
    }
  }
}

module.exports = new GroqService();

