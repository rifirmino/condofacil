// Rateio da conta de água: cálculo puro, usado na prévia da cobrança.
export const METODOS_AGUA = {
  igual: 'Dividir igual entre as unidades',
  fracao: 'Pela fração ideal',
  hidrometro: 'Pelo consumo do hidrômetro de cada unidade',
};
export const MAX_AREAS_COMUNS = 50;

export function lancamentosAgua(fin) {
  return (fin.agua && fin.agua.lancamentos) || {};
}

export function ultimoMetodoAgua(fin) {
  const lista = Object.entries(lancamentosAgua(fin)).sort(([a], [b]) => a.localeCompare(b));
  return lista.length ? lista.at(-1)[1].metodo : 'hidrometro';
}

// Valor da água de uma unidade numa competência. No hidrômetro, a parte das áreas comuns é dividida igual e o resto pelo consumo.
export function aguaDaUnidade(fin, unidade, competencia) {
  const l = lancamentosAgua(fin)[competencia];
  if (!l) return 0;
  const unidades = Object.keys(fin.unidades);
  if (l.metodo === 'fracao') return Math.round(l.valor * fin.unidades[unidade].fracao);
  if (l.metodo === 'igual') return Math.round(l.valor / unidades.length);
  const comum = (l.valor * l.areasComunsPct) / 100;
  const total = unidades.reduce((s, u) => s + (l.leituras[u] || 0), 0);
  const consumo = total ? ((l.valor - comum) * (l.leituras[unidade] || 0)) / total : (l.valor - comum) / unidades.length;
  return Math.round(comum / unidades.length + consumo);
}

export function itemAgua(fin, unidade, competencia) {
  const l = lancamentosAgua(fin)[competencia];
  if (!l) return null;
  const detalhe = l.metodo === 'hidrometro' ? ` · ${String(l.leituras[unidade] || 0).replace('.', ',')} m³` : l.metodo === 'fracao' ? ' · fração ideal' : '';
  return { tipo: 'agua', descricao: `Água${l.referencia ? ` (${l.referencia})` : ''}${detalhe}`, valor: aguaDaUnidade(fin, unidade, competencia) };
}

