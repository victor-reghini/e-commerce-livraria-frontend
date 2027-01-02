# Changelog

Todas as alterações notáveis deste projeto serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Semantic Versioning](https://semver.org/lang/pt-BR/).

---

## [Não lançado] - 2027-01-02

> Publique **depois** do backend. Guia de uso para a equipe: `deploy/docs/ADMIN.md` §16.8, no repositório do backend.

### Livro impresso, e-book ou os dois
- **Corrigido:** livro impresso com arquivo (sumário, exercícios) aparecia como e-book, sem frete. Agora vale o formato da variação.
- **Novo:** livro com os dois formatos pede a escolha na página do livro, e o frete só aparece no impresso. Na vitrine, o botão é "Escolher formato".
- **Novo:** impresso esgotado que tem e-book mostra só o e-book.
- **Alterado:** carrinho e compra só com e-books não mostram frete. O endereço aparece como "Endereço de Cobrança".
- **Alterado:** quem compra e-book sem entrar na conta é avisado de que o download fica na conta.
- **Novo (Catálogo):** criar a versão e-book a partir do arquivo do impresso, publicar ou remover amostras e juntar fichas do mesmo livro.
- **Corrigido:** "Comprar Agora" deixava o carrinho aberto por cima da tela de pagamento.
- **Corrigido:** editar um impresso com arquivo zerava o peso, usado no frete.

---

## [2026-12-28]

> Publique **depois** do backend. Guias de uso para a equipe: `deploy/docs/ADMIN.md` §16, no repositório do backend.

### Livro digital em vários arquivos
- **Novo:** livro dividido em capítulos mostra a lista de arquivos para baixar cada um. Antes, o cliente só conseguia baixar o primeiro.
- **Alterado:** o download fica só na página do livro, para quem comprou (avulso ou em kit) e no download gratuito. Saiu da vitrine, da conta do cliente e da lista do Catálogo; nelas, o cartão ou o título abre o livro. No Catálogo, a equipe baixa pela edição do produto.
- **Corrigido:** pedido ainda não pago aparecia como "Adquirido" na biblioteca.
- **Alterado:** arquivos enviados juntos no catálogo entram na ordem do nome ("Capítulo 2" antes de "Capítulo 10").
- **Corrigido:** compra, doação e orçamento mostram qual campo está errado, por exemplo a cidade, em vez de "Erro de validação".

### Históricos completos e catálogo inteiro na loja
- **Corrigido:** Pedidos, Fiscal e Orçamentos mostravam e somavam só os registros mais recentes. Agora a lista vem paginada do servidor, com todo o histórico.
- **Novo:** filtro por período nas três telas. Os totais do topo são do período; os outros filtros mudam só a lista.
- **Corrigido:** a aba de emissão do Fiscal lista todos os pedidos sem nota ativa, não só os recentes. "Selecionar página" marca a página visível e mantém o que já foi marcado nas outras.
- **Corrigido:** a página inicial da loja parava em 500 livros. A conta do cliente procurava e-books só nos 200 primeiros e podia não mostrar um e-book comprado.
- **Interno:** `useServerPage` (`src/lib/hooks/useServerPage.ts`) pagina no servidor e descarta respostas atrasadas. `PeriodFilter` é o filtro de período.

### Aviso quando uma consulta falha
- **Corrigido:** o PDV mostrava o caixa como fechado quando a consulta do turno falhava. Agora mantém o último turno conhecido da unidade ou diz "Turno não consultado", com opção de tentar de novo. Sem conexão, segue com o que está guardado no aparelho, sem aviso de falha.
- **Corrigido:** Catálogo, Estoque e Feiras & Stands mostravam estoque 0 quando a consulta falhava. Agora mostram "não consultado", e a inclusão de itens em remessa ou evento espera o saldo.
- **Corrigido:** a busca de nota por chave só responde "nenhuma encontrada" quando a nota não existe.
- **Corrigido:** o simulador de frete mostra o motivo da falha e não chama de "Grátis" a transportadora que não respondeu.
- **Corrigido:** Orçamentos, Promoções, Fiscal, Auditoria e Pagamentos avisam o que não carregou. No orçamento, isso inclui a consulta de boletos em aberto do cliente.
- **Corrigido:** na loja, a vitrine, a página do livro, a doação e a conta do cliente separam "não existe" de "não carregou".
- **Interno:** as telas usam `trackLoadFailures` (`src/lib/utils/loadFailures.ts`) e o componente `LoadError`. Resposta 403 não conta como falha: a pessoa só não tem acesso àquela parte.

### Livro desativado ou sem saldo no PDV
- **Alterado:** livro desativado aparece na busca do PDV com o aviso "Desativado: só para consulta" e o estoque da filial. Não entra no cupom.
- **Corrigido:** a busca escondia livros sem saldo. Agora aparecem com "Est: 0".
- **Alterado:** ao bipar ou teclar Enter, vale o item com saldo, mesmo que exista outro cadastro com o mesmo ISBN. Com mais de um resultado, o PDV pede para escolher na lista.

### Lista de produtos nas telas da equipe
- **Corrigido:** Feiras & Stands e Estoque mostravam só os 500 primeiros produtos em ordem alfabética; Catálogo, 700; Orçamentos, 500 ativos. Agora carregam todos.

### Turno do caixa
- **Corrigido:** a tela recusava qualquer sangria com o turno aberto. Agora quem valida o valor é a API.
- **Alterado:** o cartão "Saldo Esperado Gaveta", que mostrava sempre R$ 0,00, virou "Fundo de Troco". O valor esperado só aparece depois do fechamento.

### PDV, preços e telas da equipe
- **Corrigido:** abrir ou recarregar a loja já logado não gera mais o erro 418 do React nem redesenha a página inteira.
- **Corrigido:** o CEP já informado volta preenchido ao recarregar o checkout, a página do produto e o carrinho, também para quem não está logado.
- **Novo:** modo claro no PDV, com botão no topo. A escolha fica guardada no aparelho; o padrão continua sendo o escuro.
- **Corrigido:** o botão "Cancelar" das janelas do PDV ficava invisível no modo escuro; a sombra das janelas do turno não cobria o topo da tela.
- **Alterado:** os preços se chamam "Preço de Capa" e "Preço Promocional" em todas as telas, no relatório impresso e no CSV do evento. No PDV, os selos "Promo Site" e "Promo Evento" viraram "Preço Promocional" e "Preço Evento".
- **Corrigido:** quando a API falha, as telas da equipe mostram o erro em vez de dados inventados: importação de planilha ("147 de 150 importados"), usuários, categorias/autores/editoras, filial ativa e painel inicial.
- **Corrigido:** o resultado da importação mostra o total de linhas e o motivo de cada linha recusada (antes ficavam em branco).
- **Corrigido:** Pedidos, Fiscal e Auditoria avisam quando parte dos dados não carregou, em vez de mostrar zeros. No Fiscal, sem a lista de notas, os pedidos pendentes ficam ocultos para evitar emissão em dobro.
- **Corrigido:** não dá mais para criar usuário quando as filiais não carregaram (ele nasceria com acesso a todas).
- **Corrigido:** o cupom do PDV gerado no navegador traz o CNPJ da filial, ou nenhum, em vez de 00.000.000/0001-00.
- **Corrigido:** ao salvar um kit, a tela avisa se as imagens dos livros não foram ligadas a ele.

### Central de Promoções
- Nova tela **Central de Promoções** no menu do Admin.
- PDV recalcula o preço promocional pela data, mesmo sem internet ou aberto na virada do dia.
- "Vistos recentemente" não mostra preço promocional guardado em outro dia.
- Minha Conta mostra o Preço Promocional dos e-books em promoção.

### Pagamentos
- O cartão é digitado no nosso checkout e enviado direto ao Pagar.me; a nossa API só recebe o token.
- Avisos de modo simulado e de teste no checkout e em Admin > Pagamentos; botão "Remover chave".
- Cancelar um pedido pago estorna o valor; há a opção "Já devolvi o dinheiro de outra forma".

### Venda a prazo, tipos de pedido e doações
- Orçamento com endereço de entrega, tipo (a prazo ou consignada), aviso da trava, liberação com motivo e envio do espelho.
- Página do comprador (`/orcamento`) para aprovar ou recusar, sem login.
- Pedidos mostra o tipo, imprime a etiqueta de endereço e reenvia o boleto.
- Solicitação de doação e download gratuito na loja; tela Doações no painel.

### Conferência diária dos eventos
- Aba "Conferência Diária" em Feiras & Stands e no PDV do evento, com impressão e CSV.

---

## [Não lançado] - 2026-12-22

### Corrigido
- **Carrinho e checkout (26/12)**: o dono do carrinho e do pedido passa a ser o usuário do login (token); o frontend não envia mais `customerId`.
- **Quantidades no checkout (26/12)**: o carrinho do servidor é igualado ao da tela antes de cotar frete e de cobrar. Antes os itens eram somados de novo e a compra podia sair com a quantidade dobrada; a simulação de frete na página do produto também deixava 1 unidade escondida no carrinho. Se não for possível igualar, a compra não é finalizada.
- **Meus Pedidos (26/12)**: mostra só as compras de quem está logado, inclusive para a equipe (`GET /ecommerce/orders?mine=true`); a gestão de todos os pedidos continua em `/admin/orders`.
- **Loja (`/store`)**: aviso de erro de hidratação do Next.js. `suppressHydrationWarning` em `<html>` e `<body>` (`src/app/layout.tsx`), pois extensões do navegador e o tema do tenant (`applyBrandColors`) alteram atributos antes da hidratação. Não reproduzido em dev; se persistir, enviar o texto completo do console.

---

## [1.5.1] - 2026-12-02

### Adicionado
- **Revisão do Sistema — 5 Novos Menus Administrativos & Backend Integrado**:
  - **Gestão de Pedidos (`/admin/orders`)**: KPIs, busca, filtros por status, detalhes de itens/pagamentos, emissão de NF-e, despacho com código de rastreio, confirmação de entrega e cancelamento com estorno.
  - **Configuração de Frete & Correios (`/admin/shipping`)**: CEP de origem, credenciais Correios (SEDEX, PAC e Impresso Módico para livros), Melhor Envio, retirada no balcão, regra de frete grátis e simulador de cotação ao vivo integrados ao `ShippingCalculatorAdapter`.
  - **Configuração do Pagar.me V5 (`/admin/payments`)**: chaves pública/secreta com mascaramento no backend, segredo HMAC de webhook, botão para copiar endpoint do webhook, Sandbox/Produção, PIX, parcelamento de cartão e boleto integrados ao `PagarmeGatewayAdapter`.
  - **Configuração da Livraria (`/admin/settings`)**: upload direto da logo para o MinIO, seletor de cores da marca, mensagens da vitrine, dados cadastrais, atendimento e rodapé persistidos em `tenants.settings_json` e refletidos imediatamente no Admin e na Loja (`/store`).
  - **Banners da Loja (`/admin/banners`)**: upload de imagem no MinIO, pré-visualização ao vivo, reordenação, ativação/desativação e agendamento de exibição integrados ao carrossel dinâmico em `/store` (`GET /api/v1/store/banners` e `/api/v1/store/config`).

## [1.5.0-sprint6] - 2026-12-02

### Adicionado
- **Módulo Fiscal & Homologação SEFAZ (`/admin/fiscal`, `src/lib/api/fiscal.ts`, `src/types/fiscal.ts`)**:
  - Monitor em tempo real da SEFAZ por UF (`GET /api/v1/fiscal/status-sefaz`) com indicador de latência, ambiente e chaveamento para modo **Contingência Offline**.
  - Listagem e consulta direta por Chave de Acesso (44 dígitos) de NF-e Modelo 55 e NFC-e Modelo 65, exibição de imunidade tributária para livros, espelho DANFE imprimível em modal e download do XML autorizado.
  - Cancelamento homologado perante a SEFAZ com validação legal mínima de 15 caracteres (`POST /api/v1/fiscal/invoices/{id}/cancel`).
  - Aba de **Emissão Manual & em Lote** para faturamento fiscal de pedidos pendentes em série configurável e emissão direta por UUID de pedido/venda PDV.
- **Trilha de Auditoria Imutável & Observabilidade (`/admin/audit`, `src/lib/api/audit.ts`)**:
  - Grid paginado de conformidade LGPD / PCI-DSS (`GET /api/v1/audit/logs`) com filtros dinâmicos de ação, recurso e intervalo de datas, além de inspeção de payload com mascaramento de CPF, cartão e segredos.
  - Painel de telemetria em tempo real (com auto-refresh opcional de 15s) consumindo `/api/v1/observability/summary`, `/api/v1/health`, `/actuator/health` e parsing de `/actuator/prometheus` (Heap JVM, Threads Loom, HikariCP, CPU e latência HTTP).
- **Melhorias na Vitrine & PDP (`/store`, `/store/products/[slug]`)**:
  - Sanitização de URLs brutas na ficha catalográfica (`src/lib/utils/catalogHelpers.ts`), mantendo links apenas em botões clicáveis.
  - Carrosséis estilo Amazon de **Livros relacionados a este item** e **Seu histórico de navegação** persistido em Zustand (`src/components/store/BookCarouselShelf.tsx`, `src/lib/stores/browsingHistoryStore.ts`).

### Alterado
- **Dashboard Admin & Sidebar (`src/app/(admin)/admin/page.tsx`, `src/app/(admin)/layout.tsx`)**:
  - Cartões superiores conectados ao status ao vivo do backend, SEFAZ e telemetria, além de card e item de navegação atualizados para **Auditoria & Telemetria**.

---

## [1.4.0-sprint5] - 2026-12-02

### Adicionado
- **Vitrine Pública, Busca Autocomplete e PDP (`/store`, `/store/products/[slug]`)**:
  - Clientes REST (`src/lib/api/ecommerce.ts`, `src/lib/api/budgets.ts`) e tipagens (`src/types/ecommerce.ts`).
  - Busca em tempo real com debounce e autocomplete de capas/preços no cabeçalho da loja (`src/app/(store)/store/layout.tsx`).
  - Página de Detalhe do Produto (PDP) com galeria de imagens, ficha técnica completa, seletor de variações (Brochura, Capa Dura, E-book), anexos PDF e simulador de frete por CEP.
- **Carrinho Persistido (Zustand) & Gaveta Lateral (`src/lib/stores/cartStore.ts`, `src/components/store/CartDrawer.tsx`)**:
  - Carrinho sincronizado com `/api/v1/ecommerce/cart/**` via `sessionId`, edição de quantidades e cotação de frete (Correios/Melhor Envio).
- **Checkout Transparente Pagar.me V5 (`/store/checkout`) & Área do Cliente (`/store/account`)**:
  - Fluxo completo com PIX (QR Code / Copia e Cola e polling), Cartão de Crédito (`src/lib/utils/cardValidation.ts` com validação Luhn, detecção de bandeira e parcelamento) e Boleto Bancário.
  - Histórico de pedidos e biblioteca de e-books com download via URL pré-assinada do MinIO.
- **Módulo B2B de Orçamentos Corporativos (`/admin/budgets`)**:
  - Cadastro de cotações institucionais a prazo, fluxo `RASCUNHO` → `AGUARDANDO_APROVACAO` → `APROVADO` → `FATURADO`, faturamento em pedido e **Trava Visual de Inadimplência (`422`)** para CNPJs com títulos vencidos.

---

## [1.3.0-sprint4] - 2026-12-01

### Adicionado
- **PDV Mobile PWA Offline-First (`/pdv`)**:
  - Manifesto PWA (`public/manifest.json`) e Service Worker seguro para produção (`public/sw.js`).
  - Contratos e cliente REST (`src/types/pos.ts`, `src/lib/api/pos.ts`) alinhados ao `/api/v1/pos/*` e Dexie v3 (`src/lib/db/index.ts`) com preços por evento, fila offline e idempotência por `clientUuid`.
  - **Frente de Caixa (`PdvTerminalTab`)**: busca rápida, leitura óptica via câmera (`CameraBarcodeScanner` com `@zxing/library`) e leitor USB, atalhos `F2` / `F4` / `ESC`, preços exclusivos de evento, múltiplas formas de pagamento com cálculo de troco, fallback offline automático e cupom térmico 80mm (`src/lib/utils/thermalReceiptPrint.ts`).
  - **Controle de Turno (`PdvShiftTab`)**: abertura com fundo de troco, suprimento, sangria com trava de saldo, fechamento cego de gaveta e histórico de vendas/reimpressão.
  - **Sincronização Offline (`PdvSyncTab`)**: sincronização delta do catálogo por unidade (`syncCatalog`), envio automático ao reconectar e disparo manual via `/api/v1/pos/sync/offline-sales`.
- **Ciclo Completo de Eventos em 4 Estágios (`/admin/events` e `/api/v1/fair-events`)**:
  - Fluxo `PREPARACAO` → `ATIVO` → `FECHAMENTO` → `FINALIZADO` com gestão de produtos/preços/estoque, vendas, extravios, conferência financeira e relatório imprimível A4 paisagem (`src/lib/utils/eventReportPrint.ts`).

---

## [1.2.0-sprint3] - 2026-12-01

### Adicionado
- **Contratos e SDK de Estoque & Eventos (`src/types/stock.ts`, `src/lib/api/stock.ts`)**:
  - Tipagens e cliente REST alinhados ao OpenAPI do backend para filiais/stands (`/api/v1/companies`), transferências (`/api/v1/transfers`), romaneio (`/romaneio`), conferência cega (`/api/v1/audits`), dashboard de eventos (`/api/v1/events/{companyId}/dashboard`) e extrato ledger (`/api/v1/stock/movements`).
- **Gestão de Múltiplos Estoques, Filiais e Ledger (`/admin/stock`)**:
  - **Remessas & Romaneios**: criação de transferências com reserva temporária, despacho físico, modal imprimível de Romaneio de Carga e recebimento no destino com detecção visual de divergências.
  - **Filiais & Stands**: listagem, cadastro, edição com endereço e regime tributário, além de ativação/inativação (`PATCH /api/v1/companies/{id}/status`).
  - **Extrato Ledger Contábil**: visualização append-only paginada com filtros por tipo de movimentação e busca por SKU/motivo.
- **Feiras, Stands & Conferência Cega (`/admin/events`)**:
  - **Dashboard Operacional em Tempo Real**: KPIs de faturamento, exemplares vendidos, carga remetida, saldo físico e alertas de ruptura/estoque baixo com modo auto-refresh (15s).
  - **Conferência Cega Pós-Feira**: abertura de auditoria vinculada ou geral, bipagem contínua com foco automático e feedback sonoro via Web Audio API (`src/lib/utils/audio.ts`), finalização com revelação de divergências e conciliação direta no ledger.

---

## [1.1.0-sprint2] - 2026-11-12

### Adicionado
- **Taxonomia do Acervo (`/admin/taxonomy`)**:
  - CRUD completo em interface com abas para **Categorias**, **Autores** e **Editoras** integrados ao `taxonomyApi` (`/api/v1/taxonomy/*`).
- **Gestão Hierárquica de Produtos e Variações de SKU (`/admin/catalog`)**:
  - Modal com separação clara entre Produto Pai (Título, Slug, Sinopse, Categoria, Autor, Editora) e Variações de SKU.
  - Validação algorítmica em tempo real de ISBN-10 e ISBN-13 com cálculo de dígito verificador ponderado e detecção de erros em `lib/utils/isbn.ts`.
  - Campos de pesos e dimensões cúbicas para frete, preço de venda e custo.
  - Upload direto para MinIO/S3 via **Presigned URLs** com barra de progresso visual (`/upload-cover-url` e `/upload-ebook-url`) desacoplando o backend.
- **Construtor Visual de Kits Virtuais**:
  - Seleção de múltiplos SKUs e quantidades constituintes.
  - Cálculo e exibição em tempo real do **Saldo Virtual Disponível** e identificação do SKU gargalo (`/skus/{skuId}/stock`).
  - Simulador de **Decomposição Fiscal** para emissão de NF-e Modelo 55 com rateio proporcional e ajuste de centavos (*Penny Rounding*).
- **Importação em Lote de Planilhas (Streaming XLSX/CSV)**:
  - Dropzone com drag-and-drop e barra de progresso de upload (`POST /api/v1/products/import`).
  - Painel de auditoria detalhado com total de linhas, contagem de sucessos e grid de falhas linha a linha (linha, motivo e dado inválido).

---

## [1.0.0-sprint1] - 2026-11-12

### Adicionado
- **Arquitetura Base**:
  - Inicialização do projeto com **Next.js 15 (App Router)**, **React 19** e **TypeScript 5** em strict mode.
  - Configuração do **Tailwind CSS** com suporte a variáveis CSS dinâmicas para multi-tenancy.
  - Setup do **TanStack Query v5** para controle inteligente de cache e revalidação de dados remotos.
  - Setup do **Dexie.js (IndexedDB)** com banco local versionado `PdvOfflineDb` (`catalog`, `cashShifts`, `offlineSales`, `syncQueue`).
- **Cliente HTTP & Segurança**:
  - Cliente Axios centralizado (`lib/api/client.ts`) com base URL configurável via `NEXT_PUBLIC_API_URL`.
  - Injeção automática dos cabeçalhos `X-Tenant-ID`, `X-Correlation-ID` (UUID v4) e `Authorization: Bearer <token>`.
  - Interceptor de resposta 401 com **fila de espera assíncrona** (`failedQueue`) para requisições concorrentes e rotação atômica de Refresh Token via `/api/v1/auth/refresh`.
  - Persistência e sincronização de tokens via `localStorage` e cookies em `lib/api/tokens.ts`.
- **Multi-Tenancy & Branding Dinâmico**:
  - Store Zustand `useTenantStore` para consumo de `GET /api/v1/auth/tenant-info`.
  - Injeção em tempo de execução das cores da marca via variáveis CSS (`--primary`, `--primary-hover`).
- **Autenticação & RBAC**:
  - Store Zustand `useAuthStore` com persistência de sessão e helpers de papéis de usuário.
  - Tela de login unificada (`/login`) com validação via **Zod** e **React Hook Form**.
  - Botão de auto-preenchimento das credenciais padrão de homologação (Seed Admin) para testes locais.
  - Componente guardião de rotas `ProtectedRoute` com redirecionamento para `/unauthorized` e `/login`.
  - Tela de consulta e atualização cadastral do operador (`/admin/profile`) consumindo `/api/v1/users/me`.
  - CRUD completo de colaboradores (`/admin/users`) consumindo `/api/v1/users` com atribuição de filiais autorizadas.
- **Layouts & Design System**:
  - Backoffice layout com sidebar expansível, navbar, seletor dinâmico de filial ativa e atalhos para os módulos.
  - Primitivas de interface em `components/ui/` (`Button`, `Input`, `Label`, `Card`, `Badge`).
  - Portal inicial `/` roteando para os módulos Backoffice, PDV e Loja.

