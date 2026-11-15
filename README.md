# Lontra Sat — Corporação Engecema

Infraestrutura completa de comunicação, telemetria e conectividade via satélite desenvolvida do zero pela **Corporação Engecema**, projetada para operar de forma nativa e integrada ao ecossistema **XIQI OS (x86_64)**.

## Arquitetura do Projeto

- **`rf-link/`**: Motor de cálculo de *Link Budget* para enlaces via satélite (Bandas C, Ku, Ka e L), perda no espaço livre (FSPL), ganho de antena parabólica, EIRP, relação portadora-ruído ($C/N_0$), atenuação por chuva e capacidade máxima de transmissão (Mbps).
- **`gateway/`**: Servidor Node.js / Express para roteamento IP via satélite, controle de latência orbital, gerenciamento de banda (QoS), fila de pacotes e API de telemetria em tempo real.
- **`ground-station/`**: Painel web ultraleve da Estação Terrestre (Ground Station) com rastreamento orbital, medidores de sinal (SNR / EIRP), simulador de enlace e diagnóstico de rede integrado ao **XIQI OS**.

## Diretrizes Técnicas e de Segurança

- **Zero Dependências Externas Críticas:** O painel e a API devem operar localmente no servidor sem depender de serviços externos de terceiros.
- **Segurança Estrita:** Proibido o uso de `localStorage`, `sessionStorage`, `eval()` ou `Function()` no front-end. Proibido senhas, tokens ou chaves criptográficas fixas no código-fonte.
- **Persistência Segura:** Configurações, logs de telemetria e perfis devem ser gravados exclusivamente no disco do servidor em diretório protegido (`/opt/lontra-sat/config/` ou `./config/`).
- **Compatibilidade XIQI OS:** Interface responsiva, leve e preparada para ser executada como aplicativo nativo dentro do **XIQI OS**.

## Organização

- **Proprietário:** Corporação Engecema
- **Sistema Operacional Base:** XIQI OS (Alpine Linux Core x86_64)
