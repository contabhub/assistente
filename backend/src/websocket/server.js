const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const supabase = require("../config/database");
const groqService = require("../services/groqService");
const realtimeService = require("../services/realtimeService");

class WebSocketServer {
  constructor(httpServer) {
    this.io = new Server(httpServer, {
      cors: {
        origin: process.env.FRONTEND_URL || "*",
        methods: ["GET", "POST"],
        credentials: true
      },
      transports: ["websocket", "polling"]
    });

    // Armazena sessões ativas por usuário
    this.sessions = new Map(); // usuario_id -> Set de socketIds

    // Instância singleton para acesso externo
    WebSocketServer.instance = this;

    this.setupMiddleware();
    this.setupEventHandlers();
  }

  // Método para obter instância (para Realtime Service)
  static getInstance() {
    return WebSocketServer.instance;
  }

  // Middleware de autenticação
  setupMiddleware() {
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace("Bearer ", "");

        if (!token) {
          return next(new Error("Token não fornecido"));
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.userId = decoded.id;
        socket.userEmail = decoded.email;

        next();
      } catch (error) {
        console.error("Erro na autenticação WebSocket:", error);
        next(new Error("Token inválido"));
      }
    });
  }

  // Configura handlers de eventos
  setupEventHandlers() {
    this.io.on("connection", (socket) => {
      const userId = socket.userId;

      console.log(`Usuário conectado: ${userId} (socket: ${socket.id})`);

      // Adiciona à sessão do usuário
      if (!this.sessions.has(userId)) {
        this.sessions.set(userId, new Set());
      }
      this.sessions.get(userId).add(socket.id);

      // Notifica o usuário que está conectado
      socket.emit("connected", {
        userId,
        socketId: socket.id,
        timestamp: new Date().toISOString()
      });

      // Handler: Iniciar sessão de voz (Realtime API)
      socket.on("voice:start", async (data) => {
        try {
          const { conversa_id } = data;

          // Cria conversa se não existir
          let conversaId = conversa_id;
          if (!conversaId) {
            const { data: novaConversa, error: convError } = await supabase
              .from("conversas")
              .insert({
                usuario_id: userId,
                modo: "voz",
                titulo: "Conversa de voz"
              })
              .select()
              .single();

            if (convError) {
              console.error("Erro ao criar conversa:", convError);
              return socket.emit("error", { message: "Erro ao criar conversa" });
            }

            conversaId = novaConversa.id;
            socket.emit("conversa:created", { conversaId: novaConversa.id });
          }

          // Cria sessão Realtime
          const sessao = await realtimeService.criarSessao(userId, socket.id, conversaId);

          socket.emit("voice:started", {
            sessionId: sessao.sessionId,
            conversaId: sessao.conversaId,
            timestamp: new Date().toISOString()
          });
        } catch (error) {
          console.error("Erro ao iniciar sessão de voz:", error);
          socket.emit("error", { 
            message: "Erro ao iniciar sessão de voz",
            detalhes: error.message
          });
        }
      });

      // Handler: Áudio (chunks de áudio do frontend para Realtime)
      socket.on("audio:chunk", async (data) => {
        try {
          if (!realtimeService.temSessaoAtiva(userId)) {
            return socket.emit("error", { message: "Sessão de voz não iniciada" });
          }

          // Converte base64 para Buffer se necessário
          let audioBuffer;
          if (typeof data.chunk === "string") {
            audioBuffer = Buffer.from(data.chunk, "base64");
          } else {
            audioBuffer = Buffer.from(data.chunk);
          }

          // Envia áudio para Realtime API
          await realtimeService.enviarAudio(userId, audioBuffer);

          // Emite confirmação de recebimento
          socket.emit("audio:received", {
            chunkId: data.chunkId,
            timestamp: new Date().toISOString()
          });
        } catch (error) {
          console.error("Erro ao processar áudio:", error);
          socket.emit("error", { 
            message: "Erro ao processar áudio",
            detalhes: error.message
          });
        }
      });

      // Handler: Parar sessão de voz
      socket.on("voice:stop", async () => {
        try {
          await realtimeService.fecharSessao(userId);
          socket.emit("voice:stopped", {
            timestamp: new Date().toISOString()
          });
        } catch (error) {
          console.error("Erro ao parar sessão de voz:", error);
          socket.emit("error", { 
            message: "Erro ao parar sessão de voz",
            detalhes: error.message
          });
        }
      });

      // Handler: Texto (mensagens de texto do frontend)
      socket.on("message:text", async (data) => {
        try {
          const { conversa_id, conteudo } = data;

          if (!conteudo) {
            return socket.emit("error", { message: "Conteúdo da mensagem é obrigatório" });
          }

          // Cria conversa se não existir
          let conversaId = conversa_id;
          if (!conversaId) {
            const { data: novaConversa, error: convError } = await supabase
              .from("conversas")
              .insert({
                usuario_id: userId,
                modo: "texto",
                titulo: conteudo.substring(0, 50) // Primeiros 50 chars como título
              })
              .select()
              .single();

            if (convError) {
              console.error("Erro ao criar conversa:", convError);
              return socket.emit("error", { message: "Erro ao criar conversa" });
            }

            conversaId = novaConversa.id;
            socket.emit("conversa:created", { conversaId: novaConversa.id });
          }

          // Salva mensagem do usuário no banco
          const { data: mensagem, error: msgError } = await supabase
            .from("mensagens")
            .insert({
              conversa_id: conversaId,
              usuario_id: userId,
              papel: "usuario",
              conteudo
            })
            .select()
            .single();

          if (msgError) {
            console.error("Erro ao salvar mensagem:", msgError);
            return socket.emit("error", { message: "Erro ao salvar mensagem" });
          }

          // Emite confirmação
          socket.emit("message:saved", {
            mensagemId: mensagem.id,
            timestamp: new Date().toISOString()
          });

          // Busca histórico de mensagens da conversa
          const { data: historico } = await supabase
            .from("mensagens")
            .select("*")
            .eq("conversa_id", conversaId)
            .eq("usuario_id", userId)
            .order("criado_em", { ascending: true })
            .limit(20);

          // Cria mensagem do assistente ANTES do streaming (para ter ID correto)
          const { data: respostaMsg, error: respostaError } = await supabase
            .from("mensagens")
            .insert({
              conversa_id: conversaId,
              usuario_id: userId,
              papel: "assistente",
              conteudo: "" // Começa vazia, será preenchida durante streaming
            })
            .select()
            .single();

          if (respostaError) {
            console.error("Erro ao criar mensagem do assistente:", respostaError);
            return socket.emit("error", { message: "Erro ao criar mensagem do assistente" });
          }

          // Emite que começou a processar
          socket.emit("message:processing", {
            mensagemId: mensagem.id,
            respostaId: respostaMsg.id
          });

          let respostaCompleta = "";

          // Callback para cada chunk recebido
          const onChunk = (chunk) => {
            respostaCompleta += chunk;
            // Usa o ID da mensagem do ASSISTENTE, não do usuário
            socket.emit("message:chunk", {
              chunk,
              mensagemId: respostaMsg.id, // ID da mensagem do assistente
              conversaId: conversaId
            });
          };

          // Processa mensagem com Groq
          const resposta = await groqService.processarMensagem(
            userId,
            conversaId,
            conteudo,
            (historico || []).filter(m => m.id !== mensagem.id), // Exclui a mensagem atual
            onChunk
          );

          // Atualiza mensagem do assistente com resposta completa
          const { error: updateError } = await supabase
            .from("mensagens")
            .update({
              conteudo: respostaCompleta || resposta
            })
            .eq("id", respostaMsg.id);

          if (updateError) {
            console.error("Erro ao atualizar resposta:", updateError);
          }

          // Atualiza conversa
          await supabase
            .from("conversas")
            .update({ atualizado_em: new Date().toISOString() })
            .eq("id", conversaId);

          // Emite resposta completa
          socket.emit("message:complete", {
            mensagemId: respostaMsg.id, // ID da mensagem do assistente
            resposta: respostaCompleta || resposta,
            timestamp: new Date().toISOString()
          });
        } catch (error) {
          console.error("Erro ao processar mensagem de texto:", error);
          socket.emit("error", { 
            message: "Erro ao processar mensagem",
            detalhes: error.message
          });
        }
      });

      // Handler: Comando (comandos de voz/texto)
      socket.on("command", async (data) => {
        try {
          const { comando, parametros } = data;
          console.log(`Comando recebido de ${userId}: ${comando}`, parametros);

          // Aqui será processado pelos services (Tuya, Alexa, etc)
          socket.emit("command:received", {
            comando,
            timestamp: new Date().toISOString()
          });
        } catch (error) {
          console.error("Erro ao processar comando:", error);
          socket.emit("error", { message: "Erro ao processar comando" });
        }
      });

      // Handler: Desconexão
      socket.on("disconnect", async () => {
        console.log(`Usuário desconectado: ${userId} (socket: ${socket.id})`);

        // Fecha sessão Realtime se existir
        if (realtimeService.temSessaoAtiva(userId)) {
          try {
            await realtimeService.fecharSessao(userId);
          } catch (error) {
            console.error("Erro ao fechar sessão Realtime:", error);
          }
        }

        // Remove da sessão
        if (this.sessions.has(userId)) {
          this.sessions.get(userId).delete(socket.id);
          if (this.sessions.get(userId).size === 0) {
            this.sessions.delete(userId);
          }
        }
      });

      // Handler: Ping/Pong para manter conexão viva
      socket.on("ping", () => {
        socket.emit("pong", { timestamp: new Date().toISOString() });
      });
    });
  }

  // Envia mensagem para um usuário específico
  sendToUser(userId, event, data) {
    const userSockets = this.sessions.get(userId);
    if (userSockets) {
      userSockets.forEach((socketId) => {
        this.io.to(socketId).emit(event, data);
      });
    }
  }

  // Envia mensagem para todos os usuários conectados
  broadcast(event, data) {
    this.io.emit(event, data);
  }

  // Retorna o número de usuários conectados
  getConnectedUsersCount() {
    return this.sessions.size;
  }

  // Retorna se um usuário está conectado
  isUserConnected(userId) {
    return this.sessions.has(userId) && this.sessions.get(userId).size > 0;
  }
}

module.exports = WebSocketServer;

