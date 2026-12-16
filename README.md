# ODDS LAB

Dashboard de análise esportiva e registro de previsões hipotéticas, em português brasileiro, com moeda DKK e modo demo identificado.

## Rodar localmente

```bash
npm install
npm run dev
```

Para validar a versão de produção:

```bash
npm run build
npm run preview
```

## O que já está funcional

- Visão geral com métricas, gráfico de evolução e performance por esporte.
- Jogos do dia com filtros por modalidade e origem demo explícita.
- Value bets com filtro conservador: consenso normalizado entre casas, odd justa, faixa de preço e edge limitado; sem consenso suficiente, nenhuma sugestão é exibida.
- Comparador de mercados com todas as linhas que a API disponibilizar por evento, melhor preço e bookmaker.
- Registro de previsões hipotéticas com valor personalizado e persistência no navegador.
- Gestão de banca e histórico de previsões.
- Perfil configurável com nome, e-mail, banca inicial, moeda, perfil de risco e alertas.
- Catálogo de mercados de futebol com resultado, dupla chance, ambas marcam, gols, placar, escanteios, cartões e mercados por jogador; a disponibilidade é sinalizada conforme o retorno real da API.
- Calculadora de probabilidade implícita, retorno, lucro e EV.
- Layout responsivo para desktop e celular.

## Dados e integrações

A aplicação agora possui integração real opcional com The Odds API através do proxy Express (`/api/games`), mantendo `THE_ODDS_API_KEY` no servidor. Sem essa chave, o app permanece em modo DEMO. Para Supabase, copie `supabase/schema.sql` no SQL Editor, configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, e habilite autenticação por e-mail no projeto. A sincronização de previsões exige um usuário autenticado; sem login, a aplicação continua persistindo localmente.

A banca de início da versão operacional é 100 DKK e o histórico local foi separado da versão de testes para começar zerado. A API não garante todos os mercados para todos os eventos: mercados especiais podem exigir consulta por evento e dependem da cobertura do bookmaker/plano.

A tela “Jogos do dia” filtra as partidas pelo dia corrente no fuso `Europe/Copenhagen` e pode ser atualizada pelo botão “Atualizar jogos de hoje”. Uma resposta LIVE vazia não é substituída por partidas demo.

O app não faz scraping automático do Flashscore: a fonte de jogos e odds é a The Odds API. O Flashscore proíbe agregação/scraping sem autorização nos seus termos; uma integração oficial/licenciada poderia ser adicionada no futuro sem comprometer a estabilidade do app.

O sistema é exclusivamente educacional e de simulação: não executa apostas nem conecta contas de operadores.
