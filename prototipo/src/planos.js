// Planos da fase 2. Para apresentação só o Avançado aparece; os outros seguem no código para os testes e para voltar depois.
export const PLANOS = [
  { id: 'basico', nome: 'Básico', multiplicador: 1.0 },
  { id: 'intermediario', nome: 'Intermediário', multiplicador: 1.5 },
  { id: 'avancado', nome: 'Avançado', multiplicador: 2.2 },
];

export const PLANO_APRESENTACAO = 'avancado';
// ?planos=todos traz de volta a troca de plano (usada pelos roteiros e2e).
export const TODOS_PLANOS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('planos') === 'todos';

// Tabela oficial do Avançado (2026-12-01), em centavos: mensalidade fixa do condomínio pela faixa de unidades
// (não multiplica pelo número de unidades) e implantação paga uma vez.
export const FAIXAS_PRECO = [
  { ate: 30, rotulo: '1 a 30', implantacao: 49900, mensal: 29900 },
  { ate: 70, rotulo: '31 a 70', implantacao: 89900, mensal: 69900 },
  { ate: 100, rotulo: '71 a 100', implantacao: 99900, mensal: 79900 },
  { ate: 200, rotulo: '101 a 200', implantacao: 119900, mensal: 99900 },
  { ate: 500, rotulo: '201 a 500', implantacao: 149900, mensal: 129900 },
  { ate: Infinity, rotulo: '501 ou mais', implantacao: 199900, mensal: 149900 },
];

export function faixaDePreco(unidades) {
  return FAIXAS_PRECO.find((f) => unidades <= f.ate);
}

const RECURSOS_PLANO = {
  cobranca: 'basico',
  enquetes: 'basico',
  enqueteCompleta: 'intermediario',
  enquetePeso: 'avancado',
  composicaoCompleta: 'intermediario',
  fracaoIdeal: 'intermediario',
  taxaExtra: 'intermediario',
  reguaCompleta: 'intermediario',
  notificacaoFormal: 'avancado',
  dashboardCompleto: 'intermediario',
  orcadoRealizado: 'avancado',
  acordos: 'intermediario',
  termoConfissao: 'avancado',
  notificacoesPrazo: 'intermediario',
  zelador: 'intermediario',
  indicadorAtendimento: 'avancado',
  cotacoes: 'avancado',
  caixaPequeno: 'avancado',
  escala: 'intermediario',
  multasDefesa: 'intermediario',
  simuladorTaxa: 'intermediario',
  contasPagar: 'intermediario',
  assistente: 'intermediario',
  assistenteIA: 'avancado',
  prestacaoContas: 'intermediario',
  aprovacaoConselho: 'avancado',
  fluxoCaixa: 'avancado',
  checkin: 'avancado',
  relatorioHoras: 'avancado',
};

const ORDEM_PLANOS = ['basico', 'intermediario', 'avancado'];

export function liberado(plano, recurso) {
  return ORDEM_PLANOS.indexOf(plano) >= ORDEM_PLANOS.indexOf(RECURSOS_PLANO[recurso]);
}

export function planoMinimo(recurso) {
  return PLANOS.find((p) => p.id === RECURSOS_PLANO[recurso]);
}

export function mensalidade(planoId, unidades) {
  const plano = PLANOS.find((p) => p.id === planoId);
  const avancado = PLANOS.find((p) => p.id === 'avancado');
  return Math.round(faixaDePreco(unidades).mensal * plano.multiplicador / avancado.multiplicador);
}
