# Site institucional Plena-Lab

Projeto existente em HTML, CSS e JavaScript. A área de revendedores usa PHP para autenticação e entrega restrita dos arquivos, sem banco de dados.

## Desenvolvimento local

Execute no PowerShell `./tools/servidor-local.ps1` e abra http://127.0.0.1:4185/. O script usa o PHP portátil preparado no workspace; também aceita `-PhpPath` e `-PrivatePath` explícitos.

A pasta pública é **dist**. **Não sirva a raiz do projeto**. O servidor Python simples continua adequado apenas para páginas estáticas; ele não executa o login PHP.

Na primeira configuração local, abra http://127.0.0.1:4185/configurar-acesso-local.php e escolha os dados de acesso. Essa rota existe somente no roteador de desenvolvimento, apenas em loopback, e deixa de aceitar configuração depois de salvar. Nunca envie senhas pelo chat ou coloque credenciais no Git.

Veja [REVENDORES_IMPLANTACAO.md](REVENDORES_IMPLANTACAO.md) para armazenamento privado, troca de senha e publicação em hospedagem PHP.

## Teste do controle de acesso

`python tests/revenda_http.py --php CAMINHO_DO_PHP`

O teste usa arquivos fictícios e credenciais aleatórias em uma pasta temporária fora do repositório. Valida login, CSRF, expiração, downloads, troca da credencial, limite de tentativas e parâmetros do cookie; nunca usa as listas comerciais reais.

## Avaliações do Google na página inicial

Configure `PLENA_GOOGLE_PLACES_API_KEY` no ambiente do processo PHP. O endpoint usa o Place ID público `ChIJeYQN_bNezpQRrgVl_VDrZA8` da Plena-Lab na Rua Itaqueri, 1100. A Places API (New) precisa estar habilitada no projeto do Google Cloud com faturamento e o servidor precisa da extensão PHP cURL. No Windows, o inicializador local ativa a extensão quando encontra o módulo no PHP portátil.

O bloco aparece antes do convite de contato quando recebe avaliações com texto. A consulta é feita ao chegar ao bloco, com atribuição ao Google Maps e sem armazenamento das avaliações no servidor. O endpoint retorna `204` enquanto a chave estiver ausente.

## Histórico e publicação

Registrar alterações em commits e no CHANGELOG.md. Enviar código ao GitHub guarda o histórico; não autoriza publicar o site. Não configurar implantação automática sem autorização expressa.

Contratos, tabelas comerciais, planilhas, PDFs de revenda, configuração privada e credenciais ficam fora do repositório. Somente o catálogo institucional público está em dist/downloads.

O manifesto de hospedagem estática existente corresponde à proposta pública anterior. Ele não executa PHP e não serve para publicar a área restrita. A publicação oficial precisa de hospedagem PHP, HTTPS e armazenamento fora da raiz pública.
