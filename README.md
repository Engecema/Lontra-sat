# Lontra Sat — Corporação Engecema

Plataforma web leve de comunicação, telemetria RF e monitoramento de rede via satélite desenvolvida pela **Corporação Engecema**, otimizada para execução nativa no navegador do ecossistema **XIQI OS**.

## Arquitetura do Projeto

- **`src/` (Vite + React + TypeScript + Tailwind CSS):** Interface da Estação Terrestre com autenticação corporativa, simulador orbital LEO/MEO/GEO, gráfico de telemetria em tempo real, diagrama vetorial orbital, matriz ACM DVB-S2X, diagnóstico de gateway IP e auditoria de segurança.
- **`rf-link/`:** Motor de cálculo de *Link Budget* para enlaces via satélite (Bandas L, C, Ku e Ka), perda no espaço livre (FSPL), ganho de antena parabólica, EIRP, relação portadora-ruído ($C/N_0$), atenuação por chuva, desvio Doppler e capacidade máxima (Shannon).
- **`server.js` (Node.js / Express):** Gateway de API, roteamento estático em produção, middleware Vite em desenvolvimento, autenticação scrypt, proteção CSRF e persistência local em JSON (`./config/`).

## Diretrizes Técnicas e de Segurança

- **Zero Dependências Externas Críticas:** O painel e a API operam integralmente no servidor local sem depender de CDNs, fontes externas ou serviços de terceiros.
- **Segurança Estrita:** Zero uso de `localStorage`, `sessionStorage`, `eval()` ou `Function()` no cliente; sessões protegidas com `HttpOnly`, CSRF e limitação de tentativas.
- **Compatibilidade XIQI OS:** Interface limpa, responsiva e de baixo consumo de memória e CPU para o navegador **XIQI OS**.

## Organização

- **Proprietário:** Corporação Engecema
- **Ecossistema Alvo:** Navegador XIQI OS
