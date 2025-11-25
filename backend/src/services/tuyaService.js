const supabase = require("../config/database");
const axios = require("axios");
const crypto = require("crypto");

/**
 * Service para integração com Tuya Cloud API
 */
class TuyaService {
  constructor() {
    this.accessId = process.env.TUYA_ACCESS_ID;
    this.accessSecret = process.env.TUYA_ACCESS_SECRET;
    this.region = process.env.TUYA_REGION || "us";
    this.baseUrl = process.env.TUYA_BASE_URL || "https://openapi.tuyaus.com";

    if (!this.accessId || !this.accessSecret) {
      console.warn("⚠️  Tuya credentials não configuradas no .env");
    }
  }

  /**
   * Gera assinatura para requisições Tuya
   */
  gerarAssinatura(method, path, timestamp, body = "") {
    const stringToSign = `${method}\n${crypto
      .createHash("sha256")
      .update(body || "", "utf8")
      .digest("hex")}\n\n${path}`;

    const signStr = `${this.accessId}${timestamp}${stringToSign}`;
    const sign = crypto
      .createHmac("sha256", this.accessSecret)
      .update(signStr, "utf8")
      .digest("hex")
      .toUpperCase();

    return sign;
  }

  /**
   * Obtém token de acesso Tuya (server token)
   */
  async obterServerToken() {
    try {
      const timestamp = Date.now().toString();
      const path = "/v1.0/token?grant_type=1";

      const headers = {
        client_id: this.accessId,
        t: timestamp,
        sign_method: "HMAC-SHA256",
        sign: this.gerarAssinatura("GET", path, timestamp)
      };

      const response = await axios.get(`${this.baseUrl}${path}`, { headers });

      if (response.data.success) {
        return {
          access_token: response.data.result.access_token,
          refresh_token: response.data.result.refresh_token,
          expire_time: response.data.result.expire_time
        };
      }

      throw new Error(response.data.msg || "Erro ao obter token Tuya");
    } catch (error) {
      console.error("Erro ao obter server token Tuya:", error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * Obtém token de acesso do usuário (via OAuth)
   * Este token é armazenado na tabela integracoes
   */
  async obterTokenUsuario(userId) {
    try {
      const { data: integracao, error } = await supabase
        .from("integracoes")
        .select("*")
        .eq("usuario_id", userId)
        .eq("provedor", "tuya")
        .single();

      if (error || !integracao) {
        throw new Error("Integração Tuya não configurada. Faça login OAuth primeiro.");
      }

      // Verifica se token expirou
      if (integracao.expira_em && new Date(integracao.expira_em) < new Date()) {
        // Tenta renovar token
        if (integracao.refresh_token) {
          return await this.renovarTokenUsuario(userId, integracao.refresh_token);
        }
        throw new Error("Token Tuya expirado. Reautenticação necessária.");
      }

      return integracao.access_token;
    } catch (error) {
      console.error("Erro ao obter token do usuário:", error);
      throw error;
    }
  }

  /**
   * Renova token do usuário usando refresh token
   */
  async renovarTokenUsuario(userId, refreshToken) {
    try {
      const timestamp = Date.now().toString();
      const path = `/v1.0/token/${refreshToken}`;

      const headers = {
        client_id: this.accessId,
        t: timestamp,
        sign_method: "HMAC-SHA256",
        sign: this.gerarAssinatura("GET", path, timestamp)
      };

      const response = await axios.get(`${this.baseUrl}${path}`, { headers });

      if (response.data.success) {
        const { access_token, refresh_token, expire_time } = response.data.result;

        // Atualiza no banco
        await supabase
          .from("integracoes")
          .update({
            access_token,
            refresh_token: refresh_token || refreshToken,
            expira_em: new Date(expire_time * 1000).toISOString(),
            atualizado_em: new Date().toISOString()
          })
          .eq("usuario_id", userId)
          .eq("provedor", "tuya");

        return access_token;
      }

      throw new Error("Erro ao renovar token");
    } catch (error) {
      console.error("Erro ao renovar token:", error);
      throw error;
    }
  }

  /**
   * Lista dispositivos do usuário
   */
  async listarDispositivos(userId) {
    try {
      const token = await this.obterTokenUsuario(userId);
      const timestamp = Date.now().toString();
      const path = "/v1.0/users/me/devices";

      const headers = {
        client_id: this.accessId,
        access_token: token,
        t: timestamp,
        sign_method: "HMAC-SHA256",
        sign: this.gerarAssinatura("GET", path, timestamp)
      };

      const response = await axios.get(`${this.baseUrl}${path}`, { headers });

      if (response.data.success) {
        const dispositivos = response.data.result || [];

        // Sincroniza com banco local
        for (const device of dispositivos) {
          await this.sincronizarDispositivo(userId, device);
        }

        return dispositivos;
      }

      throw new Error(response.data.msg || "Erro ao listar dispositivos");
    } catch (error) {
      console.error("Erro ao listar dispositivos Tuya:", error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * Sincroniza dispositivo no banco local
   */
  async sincronizarDispositivo(userId, deviceData) {
    try {
      const { data: existing } = await supabase
        .from("dispositivos")
        .select("id")
        .eq("usuario_id", userId)
        .eq("provedor", "tuya")
        .eq("id_externo", deviceData.id)
        .maybeSingle();

      const dispositivoData = {
        usuario_id: userId,
        provedor: "tuya",
        id_externo: deviceData.id,
        nome: deviceData.name || "Dispositivo Tuya",
        categoria: deviceData.category || null,
        capacidades: deviceData.status || {},
        comodo: null, // Pode ser extraído de deviceData.room se disponível
        online: deviceData.online || false,
        ultimo_estado: deviceData.status || {}
      };

      if (existing) {
        await supabase
          .from("dispositivos")
          .update({
            ...dispositivoData,
            atualizado_em: new Date().toISOString()
          })
          .eq("id", existing.id);
      } else {
        await supabase.from("dispositivos").insert(dispositivoData);
      }
    } catch (error) {
      console.error("Erro ao sincronizar dispositivo:", error);
    }
  }

  /**
   * Obtém status atual de um dispositivo
   */
  async obterStatusDispositivo(userId, deviceId) {
    try {
      const token = await this.obterTokenUsuario(userId);
      const timestamp = Date.now().toString();
      const path = `/v1.0/iot-03/devices/${deviceId}/status`;

      const headers = {
        client_id: this.accessId,
        access_token: token,
        t: timestamp,
        sign_method: "HMAC-SHA256",
        sign: this.gerarAssinatura("GET", path, timestamp)
      };

      const response = await axios.get(`${this.baseUrl}${path}`, { headers });

      if (response.data.success) {
        return response.data.result || [];
      }

      throw new Error(response.data.msg || "Erro ao obter status");
    } catch (error) {
      console.error("Erro ao obter status do dispositivo:", error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * Envia comando para dispositivo Tuya
   */
  async enviarComando(userId, deviceId, comando, valor) {
    try {
      const token = await this.obterTokenUsuario(userId);
      const timestamp = Date.now().toString();
      const path = `/v1.0/iot-03/devices/${deviceId}/commands`;

      // Mapeia comando para DP code
      const dpCode = this.mapearComandoParaDPCode(comando);
      const dpValue = this.processarValor(dpCode, valor);

      const body = {
        commands: [
          {
            code: dpCode,
            value: dpValue
          }
        ]
      };

      const bodyStr = JSON.stringify(body);
      const headers = {
        client_id: this.accessId,
        access_token: token,
        t: timestamp,
        sign_method: "HMAC-SHA256",
        sign: this.gerarAssinatura("POST", path, timestamp, bodyStr),
        "Content-Type": "application/json"
      };

      const response = await axios.post(`${this.baseUrl}${path}`, body, { headers });

      if (response.data.success) {
        // Atualiza estado no banco
        await this.atualizarEstadoDispositivo(userId, deviceId, dpCode, dpValue);

        return {
          sucesso: true,
          estado: {
            [dpCode]: dpValue
          }
        };
      }

      throw new Error(response.data.msg || "Erro ao enviar comando");
    } catch (error) {
      console.error("Erro ao enviar comando Tuya:", error.response?.data || error.message);
      return {
        sucesso: false,
        erro: error.response?.data?.msg || error.message
      };
    }
  }

  /**
   * Atualiza estado do dispositivo no banco
   */
  async atualizarEstadoDispositivo(userId, deviceId, dpCode, valor) {
    try {
      const { data: dispositivo } = await supabase
        .from("dispositivos")
        .select("ultimo_estado")
        .eq("usuario_id", userId)
        .eq("provedor", "tuya")
        .eq("id_externo", deviceId)
        .single();

      if (dispositivo) {
        const novoEstado = {
          ...(dispositivo.ultimo_estado || {}),
          [dpCode]: valor
        };

        await supabase
          .from("dispositivos")
          .update({
            ultimo_estado: novoEstado,
            atualizado_em: new Date().toISOString()
          })
          .eq("usuario_id", userId)
          .eq("provedor", "tuya")
          .eq("id_externo", deviceId);
      }
    } catch (error) {
      console.error("Erro ao atualizar estado:", error);
    }
  }

  /**
   * Mapeia comando natural para DP code Tuya
   */
  mapearComandoParaDPCode(comando) {
    const mapeamento = {
      ligar: "switch_led",
      desligar: "switch_led",
      ajustar_brilho: "bright_value",
      mudar_cor: "colour_data",
      switch: "switch_led",
      brightness: "bright_value",
      color: "colour_data"
    };

    return mapeamento[comando.toLowerCase()] || "switch_led";
  }

  /**
   * Processa valor conforme tipo de comando
   */
  processarValor(dpCode, valor) {
    if (dpCode === "switch_led") {
      return valor === "ligar" || valor === true || valor === "true" || valor === true;
    }

    if (dpCode === "bright_value") {
      const brilho = parseInt(valor);
      return Math.max(10, Math.min(1000, brilho || 50)); // Tuya usa 10-1000
    }

    if (dpCode === "colour_data") {
      // TODO: Converter cor hex para formato Tuya (HSV)
      return valor || "000000ff"; // Formato Tuya: RRGGBBHHSSVV
    }

    return valor;
  }

  /**
   * Gera URL de autorização OAuth
   */
  gerarUrlOAuth(redirectUri, state) {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: this.accessId,
      redirect_uri: redirectUri,
      state: state || crypto.randomBytes(16).toString("hex"),
      scope: "device"
    });

    return `${this.baseUrl}/v1.0/oauth/authorize?${params.toString()}`;
  }

  /**
   * Troca código OAuth por token de acesso
   */
  async trocarCodigoPorToken(code, redirectUri) {
    try {
      const timestamp = Date.now().toString();
      const path = "/v1.0/oauth/token";

      const body = {
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri
      };

      const bodyStr = JSON.stringify(body);
      const headers = {
        client_id: this.accessId,
        t: timestamp,
        sign_method: "HMAC-SHA256",
        sign: this.gerarAssinatura("POST", path, timestamp, bodyStr),
        "Content-Type": "application/json"
      };

      const response = await axios.post(`${this.baseUrl}${path}`, body, { headers });

      if (response.data.success) {
        return {
          access_token: response.data.result.access_token,
          refresh_token: response.data.result.refresh_token,
          expire_time: response.data.result.expire_time,
          uid: response.data.result.uid
        };
      }

      throw new Error(response.data.msg || "Erro ao trocar código por token");
    } catch (error) {
      console.error("Erro ao trocar código OAuth:", error.response?.data || error.message);
      throw error;
    }
  }
}

module.exports = new TuyaService();
