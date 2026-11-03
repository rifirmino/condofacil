// Planos da fase 2. Para apresentação só o Avançado aparece; os outros seguem no código para os testes e para voltar depois.
export const PLANOS = [
  { id: 'basico', nome: 'Básico', multiplicador: 1.0 },
  { id: 'intermediario', nome: 'Intermediário', multiplicador: 1.5 },
  { id: 'avancado', nome: 'Avançado', multiplicador: 2.2 },
];

export const PLANO_APRESENTACAO = 'avancado';
// ?planos=todos traz de volta a troca de plano (usada pelos roteiros e2e).
export const TODOS_PLANOS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('planos') === 'todos';

// Tabela do Avançado por faixa de unidades (centavos). Abaixo de 10 unidades vale a primeira faixa.
export const FAIXAS_PRECO = [
  { ate: 29, rotulo: '10 a 29', implantacao: 19900, porUnidade: 1990 },
  { ate: 69, rotulo: '30 a 69', implantacao: 44700, porUnidade: 1490 },
  { ate: 99, rotulo: '70 a 99', implantacao: 90300, porUnidade: 1290 },
  { ate: 199, rotulo: '100 a 199', implantacao: 109000, porUnidade: 1090 },
  { ate: 499, rotulo: '200 a 499', implantacao: 178000, porUnidade: 890 },
  { ate: Infinity, rotulo: '500 ou mais', implantacao: 245000, porUnidade: 490 },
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
  return Math.round(faixaDePreco(unidades).porUnidade * unidades * plano.multiplicador / avancado.multiplicador);
}
