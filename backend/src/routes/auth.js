const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const supabase = require("../config/database");

const router = express.Router();
const saltRounds = 10;

// Rota de registro de usuário
router.post("/register", async (req, res) => {
  const { email, password, nome } = req.body;

  try {
    // Verifica se o usuário já existe
    const { data: existingUser, error: checkError } = await supabase
      .from("usuarios")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (existingUser) {
      return res.status(400).json({ error: "E-mail já cadastrado." });
    }

    // Criptografa a senha
    const senha_hash = await bcrypt.hash(password, saltRounds);

    // Insere o usuário no banco de dados
    const { data: newUser, error: insertError } = await supabase
      .from("usuarios")
      .insert({
        email,
        senha_hash,
        nome
      })
      .select()
      .single();

    if (insertError) {
      console.error("Erro ao inserir usuário:", insertError);
      return res.status(500).json({ error: "Erro ao registrar usuário." });
    }

    res.status(201).json({ message: "Usuário cadastrado com sucesso!" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao registrar usuário." });
  }
});

// Rota de login
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  try {
    // Busca o usuário no banco de dados
    const { data: userData, error: userError } = await supabase
      .from("usuarios")
      .select("id, email, nome, senha_hash, foto_url")
      .eq("email", email)
      .single();

    if (userError || !userData) {
      return res.status(400).json({ error: "E-mail ou senha inválidos." });
    }

    // Verifica se a senha está correta
    const validPassword = await bcrypt.compare(password, userData.senha_hash);

    if (!validPassword) {
      return res.status(400).json({ error: "E-mail ou senha inválidos." });
    }

    // Gera o token JWT
    const token = jwt.sign(
      { id: userData.id, email: userData.email },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    // Retorna tudo que o frontend precisa (sem senha_hash)
    res.json({
      token,
      user: {
        id: userData.id,
        email: userData.email,
        nome: userData.nome,
        foto_url: userData.foto_url
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao fazer login." });
  }
});

// Rota de redefinição de senha (sem autenticação)
router.post("/reset-password", async (req, res) => {
  const { email, newPassword, confirmPassword } = req.body;

  if (!email || !newPassword || !confirmPassword) {
    return res.status(400).json({ error: "Preencha todos os campos." });
  }

  if (newPassword !== confirmPassword) {
    return res.status(400).json({ error: "As senhas não coincidem." });
  }

  try {
    // Verifica se o usuário existe
    const { data: user, error: userError } = await supabase
      .from("usuarios")
      .select("id")
      .eq("email", email)
      .single();

    // Não expõe se existe ou não
    if (userError || !user) {
      return res.status(200).json({ message: "Se o e-mail existir, a senha será redefinida." });
    }

    // Criptografa a nova senha
    const senha_hash = await bcrypt.hash(newPassword, saltRounds);

    // Atualiza a senha no banco
    const { error: updateError } = await supabase
      .from("usuarios")
      .update({ senha_hash })
      .eq("email", email);

    if (updateError) {
      console.error("Erro ao atualizar senha:", updateError);
      return res.status(500).json({ error: "Erro ao redefinir senha." });
    }

    res.status(200).json({ message: "Se o e-mail existir, a senha será redefinida." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao redefinir senha." });
  }
});

module.exports = router;
