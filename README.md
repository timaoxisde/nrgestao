# NRGestão

Plataforma local de gestão de certificados NR com alertas automáticos por e-mail.

---

## Requisitos

- **Node.js** v18 ou superior → https://nodejs.org
- **npm** (já vem com o Node)

---

## Instalação

```bash
# 1. Entre na pasta do projeto
cd nrgestao

# 2. Instale as dependências
npm install

# 3. Inicie o servidor
npm start
```

Acesse no navegador: **http://localhost:3000**

---

## Estrutura de pastas

```
nrgestao/
├── src/
│   └── server.js       # Servidor Node.js (API + cron de alertas)
├── public/
│   ├── index.html      # Interface principal
│   ├── style.css       # Estilos
│   └── app.js          # Lógica do frontend
├── data/
│   └── nrgestao.json   # Banco de dados JSON (criado automaticamente)
└── package.json
```

---

## Configuração de e-mail (alertas automáticos)

Os alertas são enviados **todo dia às 8h** para o e-mail configurado.

### Usando Gmail

1. Ative a **verificação em duas etapas** na sua conta Google
2. Acesse: https://myaccount.google.com/apppasswords
3. Crie um "App Password" com nome "NRGestão"
4. Copie a senha gerada (16 caracteres)
5. Na plataforma, vá em **Configurações** e preencha:
   - Servidor SMTP: `smtp.gmail.com`
   - Porta: `587`
   - Usuário: seu e-mail Gmail
   - Senha: a App Password gerada
6. Clique em **Salvar configurações**
7. Clique em **Enviar teste agora** para confirmar

### Outros provedores

| Provedor    | Servidor SMTP         | Porta |
|-------------|----------------------|-------|
| Gmail       | smtp.gmail.com       | 587   |
| Outlook     | smtp.office365.com   | 587   |
| Yahoo       | smtp.mail.yahoo.com  | 587   |

---

## NRs configuradas

| NR    | Validade | Times                    |
|-------|----------|--------------------------|
| NR 5  | 2 anos   | Administrativo           |
| NR 6  | 2 anos   | Técnico                  |
| NR 10 | 2 anos   | Técnico                  |
| NR 23 | 1 ano    | Técnico + Administrativo |
| NR 26 | 2 anos   | Técnico                  |
| NR 35 | 2 anos   | Técnico                  |

---

## Acesso na rede local

Para acessar de outros dispositivos na mesma rede:

1. Descubra o IP da máquina que roda o servidor:
   - Windows: `ipconfig` no terminal
   - Mac/Linux: `ifconfig` ou `ip a`

2. Nos outros dispositivos, acesse: `http://[IP-DA-MAQUINA]:3000`
   - Exemplo: `http://192.168.1.100:3000`

---

## Rodando em segundo plano (opcional)

```bash
# Instalar PM2 globalmente
npm install -g pm2

# Iniciar com PM2
pm2 start src/server.js --name nrgestao

# Iniciar automaticamente ao ligar o computador
pm2 startup
pm2 save
```

---

## Backup dos dados

O banco de dados fica em `data/nrgestao.json`.
Basta copiar esse arquivo para fazer backup de todos os dados.
