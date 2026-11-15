const express = require('express');
const path = require('path');
const { calculateLinkBudget } = require('./rf-link/link-budget');

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const HOST = '0.0.0.0';

app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';"
  );
  next();
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/api/telemetry', (req, res) => {
  res.json({
    ok: true,
    system: 'Lontra Sat — Corporação Engecema',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

app.post('/api/link-budget', (req, res) => {
  const result = calculateLinkBudget(req.body || {});
  res.json({ ok: true, ...result });
});

app.listen(PORT, HOST, () => {
  console.log(`Lontra Sat ativo em http://localhost:${PORT}`);
});
