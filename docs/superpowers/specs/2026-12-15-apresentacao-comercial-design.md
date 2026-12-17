# Apresentação comercial (design)

Data: 2026-12-15. Status: aprovado pelo usuário e pelo cliente (proposta de R$ 500).

**Para quê:** o cliente visita empresas para fechar contratos e precisa mostrar, por link ou impresso, o que a Olimach faz e todos os cursos.

**Abordagem escolhida:** página `/apresentacao` no site, lida do cadastro, com versão A4 por CSS de impressão. Descartadas: PDF gerado no painel (fica desatualizado a cada mudança) e cartão digital simples (raso para vender).

## Conteúdo

1. Capa: logo, foto, frase e botões "Falar no WhatsApp" e "Imprimir ou salvar PDF".
2. Sobre: texto neutro já publicado no site, até o cliente aprovar o definitivo.
3. Cursos ativos em três grupos, nesta ordem: Normas Regulamentadoras (por número), Profissionalizantes, Técnicos em parceria. Cada um com carga horária, modalidade, validade e resumo. Sem resumo: só os dados. Sem as capas: são artes de divulgação ao aluno, e há capa com preço.
4. Certificado verificável pelo QR code. Não vale para os cursos em parceria, que a Olimach não certifica; validade também não aparece neles.
5. Contatos, razão social, CNPJ e QR code para a página com `?origem=apresentacao`.

## Regras

- Impressão em A4, meta de 3 a 4 páginas, sem fotos, menu, rodapé nem botões; legível com a impressão de fundos desligada.
- Validade vem de `public_courses()` (migração 27). Sem a migração, a página funciona e só omite a validade.
- Fora do menu do site. Acessos e cliques por curso contam em Gestão.
- Sem alegações não confirmadas (CLAUDE.md).

## Testes

Agrupamento e ordem, rótulo de validade, dados exibidos por curso, RPC com validade, caminho conhecido na contagem. Conferência visual no celular, no computador e no PDF gerado.

## Vídeo no topo (2026-12-17, pedido do cliente)

- Topo dividido ao meio no computador: texto e botões à esquerda, vídeo do YouTube à direita. No celular, vídeo abaixo do texto. Na impressão, sem vídeo.
- Configurado no painel em **Portfólio** (só administradores): link, título, início, fim, iniciar sozinho, som, repetir, controles e exibir ou não.
- Navegadores bloqueiam início automático com som: com as duas opções, o vídeo começa mudo e mostra o botão "Ativar som".
- O banco guarda só o código do vídeo (migração 28). O player usa `youtube-nocookie.com`, único domínio liberado em `frame-src`.
- Sem vídeo cadastrado, a metade direita mostra só a foto de fundo.

## Textos editáveis (2026-12-17, pedido do cliente)

- Em **Portfólio**: título e texto do topo, de "Sobre a empresa" e de "Certificado" (migração 29, tabela `portfolio_texts`).
- Campo vazio usa o texto padrão, com o nome e a cidade da empresa. Valem também para a impressão.
- A página espera os textos do painel antes de mostrá-los, para não trocar de texto na frente do visitante.

## Imagem do portfólio por treinamento (2026-12-17, pedido do cliente)

- Campo opcional no cadastro de treinamentos, separado da capa (migração 31, `courses.portfolio_path`, bucket `course-covers`).
- Aparece acima do treinamento na página e no PDF, em 16:9. Sem imagem, o treinamento sai só com o texto; a capa nunca é usada no lugar.
- O botão de imprimir espera as imagens carregarem (no máximo 8 s).
