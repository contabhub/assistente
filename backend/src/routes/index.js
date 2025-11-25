const express = require("express");
const router = express.Router();

const authRoutes = require('./auth');
const usuariosRoutes = require('./usuarios');
const conversasRoutes = require('./conversas');
const mensagensRoutes = require('./mensagens');
const dispositivosRoutes = require('./dispositivos');
const tarefasRoutes = require('./tarefas');
const lembretesRoutes = require('./lembretes');
const automacoesRoutes = require('./automacoes');
const memoriasRoutes = require('./memorias');
const integracoesRoutes = require('./integracoes');
const tuyaRoutes = require('./tuya');

// Rotas de autenticação (públicas)
router.use('/auth', authRoutes);

// Rotas protegidas (requerem autenticação via middleware)
router.use('/usuarios', usuariosRoutes);
router.use('/conversas', conversasRoutes);
router.use('/mensagens', mensagensRoutes);
router.use('/dispositivos', dispositivosRoutes);
router.use('/tarefas', tarefasRoutes);
router.use('/lembretes', lembretesRoutes);
router.use('/automacoes', automacoesRoutes);
router.use('/memorias', memoriasRoutes);
router.use('/integracoes', integracoesRoutes);
router.use('/tuya', tuyaRoutes);

router.get("/", (req, res) => {
  res.send("API rodando!");
});

module.exports = router;
