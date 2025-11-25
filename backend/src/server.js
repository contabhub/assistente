console.log("Iniciando servidor...");
const express = require("express");
const cors = require("cors");
const http = require("http");
require("dotenv").config();
const routes = require("./routes");
const WebSocketServer = require("./websocket/server");

const app = express();

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(routes);

// Definir porta dinâmica para produção ou desenvolvimento
const port = process.env.PORT || 3000;

// Criar servidor HTTP
const server = http.createServer(app);

// Inicializar WebSocket Server
let wsServer = null;
if (process.env.ENABLE_WEBSOCKET !== "false") {
  wsServer = new WebSocketServer(server);
  console.log("WebSocket Server inicializado");
}

// Iniciar o servidor apenas se rodando localmente
if (require.main === module) {
    server.listen(port, () => {
        console.log(`Servidor rodando na porta ${port}`);
        if (wsServer) {
          console.log(`WebSocket disponível em ws://localhost:${port}`);
        }
    });

    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            console.log(`Porta ${port} em uso, tentando outra...`);
            server.listen(0, () => {
                console.log(`Servidor rodando em uma porta aleatória`);
            });
        } else {
            console.error(err);
        }
    });
}

// Exportamos o app e o servidor para a Vercel
module.exports = { app, server, wsServer };
