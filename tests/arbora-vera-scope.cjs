const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('docs/gestao.html', 'utf8');
const sidebar = html.match(/<aside class="rail">([\s\S]*?)<\/aside>/)?.[1] || '';
const menu = sidebar.match(/<div class="rail-menu">([\s\S]*?)<\/div>/)?.[1] || '';

const expected = [
  'Inspeções e cadastros',
  'Extrair Template',
  'Rotas de Vistoria',
  'KPI de rotas',
  'Projeção T1/T2',
  'Avanço VERA e oportunidades',
  'Risco VERA',
  'Sugestões',
  'Produtividade',
  'Auditoria',
  'Equipe',
];

const labels = [...menu.matchAll(/<span>([^<]+)<\/span>/g)].map((match) => match[1]);
assert.deepEqual(labels, expected, 'o menu deve conter somente o escopo aprovado');
assert.match(sidebar, /href="\.\/" class="field-link">Abrir aplicativo de campo/);

for (const forbidden of [
  'Visão geral',
  'Manutenção',
  'Orçamento',
  'Plano de ciclo de poda',
  'Manejo especial T1/T2',
  'Parque de poda',
  'Árvores e equipe de poda',
  'Limpeza de faixa',
  'Meta de poda 2027',
]) {
  assert.ok(!sidebar.includes(forbidden), `item removido ainda aparece no menu: ${forbidden}`);
}

for (const removedScript of [
  'central-core.js',
  'ciclo-poda-core.js',
  'ciclo-conjuntos.js',
  'carteira-territorial-core.js',
  'sigora-acre.js',
  'gestao-territorial.js',
  'gestao-ciclo.js',
  'gestao-central.js',
]) {
  assert.ok(!html.includes(`src="${removedScript}`), `módulo fora do escopo ainda é carregado: ${removedScript}`);
}

for (const retainedScript of [
  'gestao.js',
  'gestao-fotos.js',
  'gestao-corrections.js',
  'gestao-suggestions.js',
  'gestao-gerencial-acessos.js',
  'tree-history.js',
  'campo-risco.js',
  'route-core.js',
  'route-planner.js',
  'coverage-projection-core.js',
  'gestao-coverage-projection.js',
  'vera-progress-core.js',
  'gestao-vera-progress.js',
]) {
  assert.ok(html.includes(`src="${retainedScript}`), `infraestrutura aprovada não é carregada: ${retainedScript}`);
}

assert.ok(!html.includes('id="areaCentral"'), 'o contêiner dos módulos gerais deve sair do ÁRBORA');
assert.match(html, /<title>ÁRBORA · Mapeamento VERA<\/title>/);

console.log('PASS ÁRBORA/VERA: escopo do menu e dependências aprovadas conferidos.');
