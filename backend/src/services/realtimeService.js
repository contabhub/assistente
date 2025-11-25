const OpenAI = require("openai");
const supabase = require("../config/database");
const toolRegistry = require("./tools/registry");

class RealtimeService {
  constructor() {
    this.client = new OpenAI({
      apiKey: process.env.REALTIME_API_KEY
    });

    // Armazena sessões Realtime ativas por usuário
    this.sessions = new Map(); // userId -> { socket, session, conversationId }
  }

  /**
   * Cria uma nova sessão Realtime para o usuário
   * @param {string} userId - ID do usuário
   * @param {string} socketId - ID do socket WebSocket do nosso servidor
   * @param {string} conversaId - ID da conversa (opcional)
   * @returns {Promise<Object>} - Sessão criada
   */
  async criarSessao(userId, socketId, conversaId = null) {
    try {
      // Busca memórias do usuário para contexto
      const memorias = await this.buscarMemorias(userId);

      // Monta instruções do sistema
      const systemInstructions = this.montarSystemInstructions(memorias);

      // Obtém ferramentas disponíveis
      const tools = toolRegistry.getToolsDefinitions();

      // Cria sessão Realtime usando SDK OpenAI
      // Nota: A API Realtime pode ter mudanças - verificar documentação oficial
      const session = await this.client.beta.realtime.connect({
        model: "gpt-4o-realtime-preview-2024-12-17",
        voice: "alloy", // Opções: alloy, echo, fable, onyx, nova, shimmer
        instructions: systemInstructions,
        tools: tools.length > 0 ? tools : undefined,
        temperature: 0.8,
        max_response_output_tokens: 4096,
        modalities: ["text", "audio"],
        input_audio_format: "pcm16",
        output_audio_format: "pcm16",
        turn_detection: {
          type: "server_vad",
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 500
        }
      });

      // Armazena sessão
      this.sessions.set(userId, {
        socketId,
        session,
        conversaId,
        userId,
        createdAt: new Date()
      });

      // Configura handlers de eventos da sessão Realtime
      this.setupSessionHandlers(userId, session, conversaId);

      console.log(`Sessão Realtime criada para usuário ${userId}`);

      return {
        sessionId: session.id,
        userId,
        conversaId
      };
    } catch (error) {
      console.error("Erro ao criar sessão Realtime:", error);
      throw error;
    }
  }

  /**
   * Configura handlers de eventos da sessão Realtime
   */
  setupSessionHandlers(userId, session, conversaId) {
    const wsServer = require("../websocket/server").getInstance();

    // Event: Áudio de entrada (do Realtime para nosso servidor)
    session.on("input_audio_buffer.speech_started", async (event) => {
      console.log(`[Realtime] Usuário ${userId} começou a falar`);
      // Pode notificar frontend se necessário
    });

    session.on("input_audio_buffer.speech_stopped", async (event) => {
      console.log(`[Realtime] Usuário ${userId} parou de falar`);
    });

    // Event: Transcrição de áudio
    session.on("conversation.item.input_audio_transcription.completed", async (event) => {
      const texto = event.transcript;
      console.log(`[Realtime] Transcrição: ${texto}`);

      // Salva mensagem do usuário no banco
      if (conversaId && texto) {
        await supabase.from("mensagens").insert({
          conversa_id: conversaId,
          usuario_id: userId,
          papel: "usuario",
          conteudo: texto,
          audio_url: null // Áudio já foi processado
        });
      }
    });

    // Event: Áudio de saída (resposta do assistente)
    session.on("response.audio_transcript.delta", async (event) => {
      // Envia chunk de áudio para o frontend via nosso WebSocket
      if (wsServer) {
        wsServer.sendToUser(userId, "audio:chunk", {
          audio: event.delta,
          timestamp: new Date().toISOString()
        });
      }
    });

    // Event: Resposta completa
    session.on("response.audio_transcript.done", async (event) => {
      const texto = event.transcript;
      console.log(`[Realtime] Resposta completa: ${texto}`);

      // Salva resposta do assistente no banco
      if (conversaId && texto) {
        await supabase.from("mensagens").insert({
          conversa_id: conversaId,
          usuario_id: userId,
          papel: "assistente",
          conteudo: texto
        });

        // Atualiza conversa
        await supabase
          .from("conversas")
          .update({ atualizado_em: new Date().toISOString() })
          .eq("id", conversaId);
      }
    });

    // Event: Tool calls (ferramentas)
    session.on("response.audio_transcript.done", async (event) => {
      if (event.response?.output?.item?.tool_calls) {
        const toolCalls = event.response.output.item.tool_calls;
        
        for (const toolCall of toolCalls) {
          try {
            const result = await toolRegistry.executeTool(toolCall.name, {
              userId,
              conversaId,
              ...toolCall.arguments
            });

            // Log da execução
            await this.logarExecucaoFerramenta(userId, conversaId, toolCall.name, toolCall.arguments, result);

            // Envia resultado de volta para Realtime
            session.submitToolOutputs({
              tool_call_id: toolCall.id,
              output: JSON.stringify(result)
            });
          } catch (error) {
            console.error(`Erro ao executar ferramenta ${toolCall.name}:`, error);
          }
        }
      }
    });

    // Event: Erro
    session.on("error", (error) => {
      console.error(`[Realtime] Erro na sessão do usuário ${userId}:`, error);
      if (wsServer) {
        wsServer.sendToUser(userId, "error", {
          message: "Erro na sessão de voz",
          detalhes: error.message
        });
      }
    });

    // Event: Fim da sessão
    session.on("session.updated", (event) => {
      if (event.session.status === "closed") {
        console.log(`[Realtime] Sessão do usuário ${userId} fechada`);
        this.sessions.delete(userId);
      }
    });
  }

  /**
   * Envia áudio para a sessão Realtime
   */
  async enviarAudio(userId, audioBuffer) {
    const sessao = this.sessions.get(userId);
    
    if (!sessao || !sessao.session) {
      throw new Error("Sessão Realtime não encontrada");
    }

    // Envia áudio para Realtime API
    sessao.session.inputAudioBuffer.append(audioBuffer);
  }

  /**
   * Fecha sessão Realtime
   */
  async fecharSessao(userId) {
    const sessao = this.sessions.get(userId);
    
    if (sessao && sessao.session) {
      await sessao.session.close();
      this.sessions.delete(userId);
      console.log(`Sessão Realtime fechada para usuário ${userId}`);
    }
  }

  /**
   * Busca memórias do usuário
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
   * Monta instruções do sistema
   */
  montarSystemInstructions(memorias) {
    let instructions = `Você é Jarvis, um assistente pessoal inteligente e prestativo com voz natural.
Você ajuda o usuário com tarefas, comandos e informações através de conversação por voz.

Contexto sobre o usuário:`;

    if (memorias.length > 0) {
      memorias.forEach(mem => {
        instructions += `\n- ${mem.chave}: ${mem.valor} (confiança: ${mem.confianca})`;
      });
    } else {
      instructions += "\n- Nenhuma memória específica ainda.";
    }

    instructions += `\n\nVocê tem acesso a ferramentas para:
- Pesquisar na web
- Controlar dispositivos inteligentes (Tuya/Alexa)
- Gerenciar tarefas e lembretes
- Consultar e salvar memórias

Seja natural, útil e direto nas respostas. Fale de forma conversacional, como um assistente real.`;

    return instructions;
  }

  /**
   * Loga execução de ferramenta
   */
  async logarExecucaoFerramenta(userId, conversaId, toolName, entrada, saida) {
    try {
      const { data: ferramenta } = await supabase
        .from("ferramentas")
        .select("id")
        .eq("nome", toolName)
        .single();

      let ferramentaId = ferramenta?.id;

      if (!ferramentaId) {
        const { data: novaFerramenta } = await supabase
          .from("ferramentas")
          .insert({
            nome: toolName,
            descricao: `Ferramenta: ${toolName}`,
            ativa: true
          })
          .select()
          .single();

        ferramentaId = novaFerramenta?.id;
      }

      if (ferramentaId) {
        await supabase.from("execucoes_ferramentas").insert({
          usuario_id: userId,
          conversa_id: conversaId,
          ferramenta_id: ferramentaId,
          entrada,
          saida,
          status: "ok"
        });
      }
    } catch (error) {
      console.error("Erro ao logar execução de ferramenta:", error);
    }
  }

  /**
   * Verifica se usuário tem sessão ativa
   */
  temSessaoAtiva(userId) {
    return this.sessions.has(userId);
  }

  /**
   * Obtém sessão do usuário
   */
  obterSessao(userId) {
    return this.sessions.get(userId);
  }
}

module.exports = new RealtimeService();

