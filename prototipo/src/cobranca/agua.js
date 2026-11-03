import { nomeMes } from '../datas.js';
import { fmtReais, podeOperar } from './regras.js';
import { SO_SINDICO, comFinanceiro, comAuditoria } from './acoes.js';
import { primeiraNaoEmitida } from './composicao.js';
import { METODOS_AGUA, MAX_AREAS_COMUNS, lancamentosAgua } from './agua-regras.js';

// Lançamento da conta de água: o síndico lança a conta na competência em que ela será cobrada e escolhe como dividir.
function erroAgua(estado, mensagem) {
  return { estado, erro: mensagem };
}

function lerConsumo(valor) {
  const texto = String(valor ?? '').trim().replace(',', '.');
  return texto === '' ? NaN : Number(texto);
}

export function lancarAgua(estado, dados, perfil, agora) {
  if (!podeOperar(perfil)) return erroAgua(estado, SO_SINDICO);
  const fin = estado.financeiro;
  const minimo = primeiraNaoEmitida(fin);
  if (!dados.competencia || dados.competencia < minimo) return erroAgua(estado, `Lance a água a partir da cobrança de ${nomeMes(minimo)}`);
  if (!METODOS_AGUA[dados.metodo]) return erroAgua(estado, 'Escolha como dividir a conta');
  const valor = Math.round(dados.valor);
  if (!(valor > 0)) return erroAgua(estado, 'Informe o valor da conta de água');
  let leituras = {};
  let areasComunsPct = 0;
  if (dados.metodo === 'hidrometro') {
    areasComunsPct = String(dados.areasComunsPct ?? '').trim() === '' ? 0 : lerConsumo(dados.areasComunsPct);
    if (!(areasComunsPct >= 0 && areasComunsPct <= MAX_AREAS_COMUNS)) return erroAgua(estado, `A parte das áreas comuns deve ser de 0% a ${MAX_AREAS_COMUNS}%`);
    for (const u of Object.keys(fin.unidades)) {
      const m3 = lerConsumo((dados.leituras || {})[u]);
      if (!(m3 >= 0)) return erroAgua(estado, `Informe o consumo da unidade ${u}`);
      leituras[u] = m3;
    }
    if (!Object.values(leituras).some((m3) => m3 > 0)) return erroAgua(estado, 'Informe o consumo de ao menos uma unidade');
  }
  const referencia = String(dados.referencia || '').trim();
  const lancamento = { valor, metodo: dados.metodo, areasComunsPct, leituras, referencia, lancadoEm: agora.toISOString() };
  // A prévia ajustada à mão guarda os itens inteiros: com a água nova ela ficaria velha.
  const { [dados.competencia]: desfeito, ...ajustesPrevia } = fin.ajustesPrevia;
  return {
    estado: comFinanceiro(estado, {
      agua: { lancamentos: { ...lancamentosAgua(fin), [dados.competencia]: lancamento } },
      ajustesPrevia,
      auditoria: comAuditoria(estado, agora, 'Conta de água lançada', `Cobrança de ${nomeMes(dados.competencia)} · ${fmtReais(valor)} · ${METODOS_AGUA[dados.metodo].toLowerCase()}`),
    }),
    desfeitos: desfeito ? Object.keys(desfeito).length : 0,
  };
}

export function removerAgua(estado, competencia, perfil, agora) {
  if (!podeOperar(perfil)) return erroAgua(estado, SO_SINDICO);
  const fin = estado.financeiro;
  if (!lancamentosAgua(fin)[competencia]) return erroAgua(estado, 'Não há água lançada nesta competência');
  if (competencia < primeiraNaoEmitida(fin)) return erroAgua(estado, 'A cobrança desta competência já foi emitida');
  const { [competencia]: removido, ...lancamentos } = lancamentosAgua(fin);
  const { [competencia]: desfeito, ...ajustesPrevia } = fin.ajustesPrevia;
  return {
    estado: comFinanceiro(estado, {
      agua: { lancamentos },
      ajustesPrevia,
      auditoria: comAuditoria(estado, agora, 'Conta de água removida', `Cobrança de ${nomeMes(competencia)} · ${fmtReais(removido.valor)}`),
    }),
  };
}
