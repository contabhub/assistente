const webSearchTool = require("./webSearch");
const tuyaTool = require("./tuya");
const tarefasTool = require("./tarefas");
const memoriasTool = require("./memorias");

class ToolRegistry {
  constructor() {
    this.tools = new Map();
    this.registerDefaultTools();
  }

  /**
   * Registra ferramentas padrão
   */
  registerDefaultTools() {
    // Pesquisa web
    this.register("pesquisar_web", {
      description: "Pesquisa informações na internet. Use quando o usuário pedir para pesquisar algo.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Termo de busca"
          }
        },
        required: ["query"]
      },
      execute: webSearchTool.pesquisar
    });

    // Controle Tuya
    this.register("controlar_dispositivo_tuya", {
      description: "Controla dispositivos Tuya (ligar/desligar, ajustar brilho, cor, etc).",
      parameters: {
        type: "object",
        properties: {
          dispositivo_id: {
            type: "string",
            description: "ID do dispositivo"
          },
          comando: {
            type: "string",
            description: "Comando a executar (ligar, desligar, ajustar_brilho, mudar_cor)"
          },
          valor: {
            type: "string",
            description: "Valor do comando (ex: '50' para brilho, '#FF0000' para cor)"
          }
        },
        required: ["dispositivo_id", "comando"]
      },
      execute: tuyaTool.controlar
    });

    // Listar dispositivos Tuya
    this.register("listar_dispositivos_tuya", {
      description: "Lista todos os dispositivos Tuya do usuário.",
      parameters: {
        type: "object",
        properties: {},
        required: []
      },
      execute: tuyaTool.listar
    });

    // Criar tarefa
    this.register("criar_tarefa", {
      description: "Cria uma nova tarefa para o usuário.",
      parameters: {
        type: "object",
        properties: {
          titulo: {
            type: "string",
            description: "Título da tarefa"
          },
          descricao: {
            type: "string",
            description: "Descrição da tarefa"
          },
          prazo_em: {
            type: "string",
            description: "Data/hora do prazo (ISO 8601)"
          }
        },
        required: ["titulo"]
      },
      execute: tarefasTool.criar
    });

    // Listar tarefas
    this.register("listar_tarefas", {
      description: "Lista tarefas do usuário, opcionalmente filtradas por status.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            description: "Status da tarefa (aberta, concluida, arquivada)",
            enum: ["aberta", "concluida", "arquivada"]
          }
        },
        required: []
      },
      execute: tarefasTool.listar
    });

    // Salvar memória
    this.register("salvar_memoria", {
      description: "Salva uma memória sobre o usuário (fato, preferência, rotina).",
      parameters: {
        type: "object",
        properties: {
          tipo: {
            type: "string",
            description: "Tipo de memória",
            enum: ["fato", "preferencia", "rotina", "nota"]
          },
          chave: {
            type: "string",
            description: "Chave da memória (ex: 'nome', 'cor_favorita', 'rotina_manha')"
          },
          valor: {
            type: "string",
            description: "Valor da memória"
          }
        },
        required: ["tipo", "chave", "valor"]
      },
      execute: memoriasTool.salvar
    });

    // Consultar memória
    this.register("consultar_memoria", {
      description: "Consulta uma memória específica do usuário.",
      parameters: {
        type: "object",
        properties: {
          chave: {
            type: "string",
            description: "Chave da memória a consultar"
          }
        },
        required: ["chave"]
      },
      execute: memoriasTool.consultar
    });
  }

  /**
   * Registra uma nova ferramenta
   */
  register(name, config) {
    this.tools.set(name, config);
  }

  /**
   * Obtém definições de ferramentas no formato Groq
   */
  getToolsDefinitions() {
    const definitions = [];

    this.tools.forEach((config, name) => {
      definitions.push({
        type: "function",
        function: {
          name,
          description: config.description,
          parameters: config.parameters
        }
      });
    });

    return definitions;
  }

  /**
   * Executa uma ferramenta
   */
  async executeTool(name, args) {
    const tool = this.tools.get(name);

    if (!tool) {
      throw new Error(`Ferramenta ${name} não encontrada`);
    }

    return await tool.execute(args);
  }
}

module.exports = new ToolRegistry();

