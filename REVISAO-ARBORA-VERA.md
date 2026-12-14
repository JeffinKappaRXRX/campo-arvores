# Prévia de limpeza do ÁRBORA/VERA

Data: 14/12/2026  
Branch local: `codex/arbora-vera-preview-20261214`  
Estado: prévia reversível, não publicada.

## Permanece no menu

1. Inspeções e cadastros
2. Extrair Template
3. Rotas de Vistoria
4. KPI de rotas
5. Avanço VERA e oportunidades
6. Risco VERA
7. Sugestões
8. Produtividade
9. Auditoria
10. Equipe
11. Abrir aplicativo de campo

## Infraestrutura preservada

- Fotos e cadastro pelo painel.
- Histórico e rastreabilidade.
- Correções e retornos a campo.
- Recursos de sincronização offline, GPS e rede usados pelo aplicativo de campo.
- Mapas, buscas e dados de rede necessários às inspeções e rotas.
- Gerenciamento de usuários ligado à Equipe.
- Autenticação, permissões e auditoria.
- Base, tabelas, registros, APIs e histórico do servidor.

## Retirado desta prévia

- Navegação geral do SIGORA.
- Manutenção, orçamento, programação, obras, materiais, CAPEX/OPEX e DEC.
- Plano de ciclo de poda, manejo T1/T2, parque de poda, limpeza de faixa e meta de poda.
- Contêiner e scripts que carregavam as telas gerais de distribuição.

Os arquivos dos módulos retirados não foram apagados nesta etapa. Eles apenas deixaram de ser carregados pelo ÁRBORA, permitindo revisão e rollback antes de qualquer limpeza definitiva.

## Garantias desta etapa

- `docs/index.html`, o aplicativo de inspeção de campo, não foi alterado.
- Nenhuma base operacional foi copiada ou modificada.
- Nenhum deploy, push ou alteração na produção foi executado.
- O SIGORA não foi alterado.

## Validação

- `node tests/arbora-vera-scope.cjs`
- Verificação de sintaxe dos scripts preservados com `node --check`.

