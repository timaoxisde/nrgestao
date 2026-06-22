const express = require('express');
const path = require('path');
const fs = require('fs');
const nodemailer = require('nodemailer');
const cron = require('node-cron');

const app = express();
const PORT = 3000;
const DB_PATH = path.join(__dirname, '../data/nrgestao.json');

// ─── Banco de dados em JSON ───────────────────────────────────────────────────
function lerDB() {
  if (!fs.existsSync(DB_PATH)) return criarDB();
  try { return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); }
  catch { return criarDB(); }
}

function criarDB() {
  const db = {
    alunos: [],
    certificados: [],
    config: {
      email_alerta: 'lmaffezzolli@escarre.com',
      dias_antecedencia: '30',
      smtp_host: 'smtp.gmail.com',
      smtp_port: '587',
      smtp_user: '',
      smtp_pass: ''
    },
    _nextAlunoId: 1,
    _nextCertId: 1
  };
  salvarDB(db);
  return db;
}

function salvarDB(db) {
  if (!fs.existsSync(path.dirname(DB_PATH))) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

// ─── Configuração NRs ────────────────────────────────────────────────────────
const NR_CONFIG = {
  'NR 5':  { validade: 24, desc: 'CIPA — Prevenção de acidentes',            times: ['administrativo'] },
  'NR 6':  { validade: 24, desc: 'EPI — Equipamentos de proteção individual', times: ['tecnico'] },
  'NR 10': { validade: 24, desc: 'Segurança em instalações elétricas',        times: ['tecnico'] },
  'NR 23': { validade: 12, desc: 'Proteção contra incêndios',                 times: ['tecnico', 'administrativo'] },
  'NR 26': { validade: 24, desc: 'Sinalização de segurança',                  times: ['tecnico'] },
  'NR 35': { validade: 24, desc: 'Trabalho em altura',                        times: ['tecnico'] },
};

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// ─── API: Alunos ──────────────────────────────────────────────────────────────
app.get('/api/alunos', (req, res) => {
  const db = lerDB();
  const result = db.alunos.map(a => ({
    ...a,
    nrs: db.certificados.filter(c => c.aluno_id === a.id).map(c => ({
      id: c.id, nr: c.nr, dataReal: c.data_realizacao,
      dataRenov: c.data_renovacao, agendado: c.agendado
    }))
  }));
  res.json(result.sort((a, b) => a.nome.localeCompare(b.nome)));
});

app.get('/api/alunos/:id', (req, res) => {
  const db = lerDB();
  const id = parseInt(req.params.id);
  const aluno = db.alunos.find(a => a.id === id);
  if (!aluno) return res.status(404).json({ erro: 'Colaborador não encontrado' });
  aluno.nrs = db.certificados.filter(c => c.aluno_id === id).map(c => ({
    id: c.id, nr: c.nr, dataReal: c.data_realizacao,
    dataRenov: c.data_renovacao, agendado: c.agendado
  }));
  res.json(aluno);
});

app.post('/api/alunos', (req, res) => {
  const { nome, cpf, email, telefone, cargo, time, nrs = [] } = req.body;
  if (!nome || !cpf || !time) return res.status(400).json({ erro: 'Nome, CPF e time são obrigatórios' });
  const db = lerDB();
  if (db.alunos.find(a => a.cpf === cpf)) return res.status(400).json({ erro: 'CPF já cadastrado' });
  const id = db._nextAlunoId++;
  db.alunos.push({ id, nome, cpf, email: email||'', telefone: telefone||'', cargo: cargo||'', time });
  salvarCerts(db, id, nrs);
  salvarDB(db);
  res.status(201).json({ id, mensagem: 'Colaborador cadastrado com sucesso' });
});

app.put('/api/alunos/:id', (req, res) => {
  const { nome, cpf, email, telefone, cargo, time, nrs = [] } = req.body;
  if (!nome || !cpf || !time) return res.status(400).json({ erro: 'Nome, CPF e time são obrigatórios' });
  const db = lerDB();
  const id = parseInt(req.params.id);
  const idx = db.alunos.findIndex(a => a.id === id);
  if (idx === -1) return res.status(404).json({ erro: 'Colaborador não encontrado' });
  db.alunos[idx] = { id, nome, cpf, email: email||'', telefone: telefone||'', cargo: cargo||'', time };
  db.certificados = db.certificados.filter(c => c.aluno_id !== id);
  salvarCerts(db, id, nrs);
  salvarDB(db);
  res.json({ mensagem: 'Colaborador atualizado com sucesso' });
});

app.delete('/api/alunos/:id', (req, res) => {
  const db = lerDB();
  const id = parseInt(req.params.id);
  db.alunos = db.alunos.filter(a => a.id !== id);
  db.certificados = db.certificados.filter(c => c.aluno_id !== id);
  salvarDB(db);
  res.json({ mensagem: 'Colaborador removido' });
});

function salvarCerts(db, alunoId, nrs) {
  for (const n of nrs) {
    if (n.nr && n.dataReal && n.dataRenov) {
      const id = db._nextCertId++;
      db.certificados.push({
        id, aluno_id: alunoId, nr: n.nr,
        data_realizacao: n.dataReal, data_renovacao: n.dataRenov, agendado: false
      });
    }
  }
}

// ─── API: Certificados ────────────────────────────────────────────────────────
app.get('/api/certificados', (req, res) => {
  const db = lerDB();
  const result = db.certificados.map(c => {
    const aluno = db.alunos.find(a => a.id === c.aluno_id) || {};
    return {
      id: c.id, alunoId: c.aluno_id, alunoNome: aluno.nome || '?',
      alunoTime: aluno.time || '', nr: c.nr,
      dataReal: c.data_realizacao, dataRenov: c.data_renovacao, agendado: c.agendado
    };
  }).sort((a, b) => new Date(a.dataRenov) - new Date(b.dataRenov));
  res.json(result);
});

app.patch('/api/certificados/:id/agendado', (req, res) => {
  const db = lerDB();
  const id = parseInt(req.params.id);
  const cert = db.certificados.find(c => c.id === id);
  if (!cert) return res.status(404).json({ erro: 'Certificado não encontrado' });
  cert.agendado = req.body.agendado;
  salvarDB(db);
  res.json({ mensagem: 'Atualizado' });
});

// ─── API: Config ──────────────────────────────────────────────────────────────
app.get('/api/config', (req, res) => {
  const db = lerDB();
  const { smtp_pass, ...rest } = db.config;
  res.json(rest);
});

app.put('/api/config', (req, res) => {
  const db = lerDB();
  db.config = { ...db.config, ...req.body };
  salvarDB(db);
  res.json({ mensagem: 'Configurações salvas' });
});

// ─── API: NR Config ───────────────────────────────────────────────────────────
app.get('/api/nr-config', (req, res) => res.json(NR_CONFIG));

// ─── API: Painel ──────────────────────────────────────────────────────────────
app.get('/api/painel', (req, res) => {
  const db = lerDB();
  const hoje = new Date().toISOString().split('T')[0];
  const em30 = new Date(Date.now() + 30 * 864e5).toISOString().split('T')[0];
  const certs = db.certificados;
  res.json({
    totalAlunos: db.alunos.length,
    validos:  certs.filter(c => c.data_renovacao > em30).length,
    avencer:  certs.filter(c => c.data_renovacao >= hoje && c.data_renovacao <= em30).length,
    vencidos: certs.filter(c => c.data_renovacao < hoje).length,
  });
});

// ─── Alertas por e-mail ───────────────────────────────────────────────────────
async function enviarAlertas() {
  const db = lerDB();
  const cfg = db.config;
  if (!cfg.smtp_user || !cfg.smtp_pass) {
    console.log('[Alertas] SMTP não configurado — configure em Configurações.');
    return;
  }
  const hoje = new Date().toISOString().split('T')[0];
  const em30 = new Date(Date.now() + 30 * 864e5).toISOString().split('T')[0];
  const pendentes = db.certificados.filter(c => !c.agendado && c.data_renovacao <= em30).map(c => {
    const aluno = db.alunos.find(a => a.id === c.aluno_id) || {};
    return { ...c, aluno_nome: aluno.nome || '?' };
  });
  if (!pendentes.length) { console.log('[Alertas] Nenhum alerta para enviar.'); return; }

  const vencidos = pendentes.filter(r => r.data_renovacao < hoje);
  const avencer  = pendentes.filter(r => r.data_renovacao >= hoje);

  const mkLinhas = (lista, cor) => lista.map(r => {
    const dias = Math.round(Math.abs((new Date(r.data_renovacao) - new Date()) / 864e5));
    const txt = new Date(r.data_renovacao) < new Date() ? `Vencido há ${dias} dia(s)` : `Vence em ${dias} dia(s)`;
    return `<tr><td style="padding:8px">${r.aluno_nome}</td><td>${r.nr}</td><td>${r.data_renovacao}</td><td style="color:${cor};font-weight:500">${txt}</td></tr>`;
  }).join('');

  const html = `<div style="font-family:sans-serif;max-width:600px;margin:auto">
    <div style="background:#1D9E75;padding:16px 20px;border-radius:8px 8px 0 0">
      <h2 style="color:#fff;margin:0;font-size:16px">NRGestão — Alertas de vencimento</h2>
    </div>
    <div style="border:1px solid #e0e0e0;border-top:none;padding:20px;border-radius:0 0 8px 8px">
      <p style="color:#555;font-size:14px">Resumo diário de certificados NR que precisam de atenção.</p>
      ${vencidos.length ? `<h3 style="color:#A32D2D">Vencidos (${vencidos.length})</h3>
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        <thead><tr style="background:#fef0f0"><th style="padding:8px;text-align:left">Colaborador</th><th>NR</th><th>Vencimento</th><th>Situação</th></tr></thead>
        <tbody>${mkLinhas(vencidos,'#A32D2D')}</tbody></table>` : ''}
      ${avencer.length ? `<h3 style="color:#854F0B;margin-top:20px">A vencer nos próximos 30 dias (${avencer.length})</h3>
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        <thead><tr style="background:#fdf6e3"><th style="padding:8px;text-align:left">Colaborador</th><th>NR</th><th>Vencimento</th><th>Situação</th></tr></thead>
        <tbody>${mkLinhas(avencer,'#854F0B')}</tbody></table>` : ''}
      <p style="color:#888;font-size:12px;margin-top:24px">
        Marque como "agendado" no painel para parar os alertas de um item.<br>
        Acesse: <a href="http://localhost:${PORT}">http://localhost:${PORT}</a>
      </p>
    </div></div>`;

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.smtp_host, port: parseInt(cfg.smtp_port), secure: false,
      auth: { user: cfg.smtp_user, pass: cfg.smtp_pass }
    });
    await transporter.sendMail({
      from: `"NRGestão" <${cfg.smtp_user}>`,
      to: cfg.email_alerta,
      subject: `⚠️ NRGestão — ${pendentes.length} certificado(s) precisam de atenção`,
      html
    });
    console.log(`[Alertas] E-mail enviado para ${cfg.email_alerta} — ${pendentes.length} itens`);
  } catch (e) {
    console.error('[Alertas] Erro ao enviar e-mail:', e.message);
  }
}

cron.schedule('0 8 * * *', () => { console.log('[Cron] Verificando alertas...'); enviarAlertas(); });

app.post('/api/alertas/testar', async (req, res) => {
  await enviarAlertas();
  res.json({ mensagem: 'Teste executado — verifique o console e seu e-mail.' });
});

// ─── Start ────────────────────────────────────────────────────────────────────
lerDB(); // garante que o arquivo é criado
app.listen(PORT, () => {
  console.log(`\n✅ NRGestão rodando em http://localhost:${PORT}`);
  console.log(`   Dados salvos em: data/nrgestao.json`);
  console.log(`   Alertas: todo dia às 8h\n`);
});
