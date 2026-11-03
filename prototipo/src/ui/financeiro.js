import { html, useState } from '../vendor.js';
import { CATEGORIAS_DESPESA } from '../cobranca/dados.js';
import { fmtReais, fmtReaisCurto, indicadoresFinanceiros } from '../cobranca/regras.js';
import { fluxoProjetado, fraseDoFluxo } from '../financeiro/fluxo.js';
import { NOMES_SITUACAO_CONTA, FILTROS_CONTAS, situacaoConta, contasFiltradas, totalAPagar } from '../financeiro/contas.js';
import { novaConta, ajustarConta, pagarConta, fecharMes, comentarLancamento, anexarNota, responderComentario, reenviarAoConselho, registrarAjuste, publicarResumo } from '../financeiro/acoes.js';
import { NOMES_SITUACAO_BALANCETE, SITUACOES_TRAVADAS, balanceteDe, mesesDaPrestacao, totalReceitas, totalDespesas, totalCategoria, saldoFinal } from '../financeiro/balancete.js';
import { CONSELHEIRO } from '../financeiro/dados.js';
import { lerPreco } from '../vendas/regras.js';
import { liberado } from '../planos.js';
import { isoDia, nomeMes, fmtDataCurta, fmtDataHora } from '../datas.js';
import { Campo, Erro, Sucesso, Vazio, Etiqueta } from './comum.js';
import { Bloqueado } from './financeiro-sindico.js';

// Menu Financeiro do síndico: contas a pagar, prestação de contas, fluxo de caixa e auditoria.
const ABAS_FINANCEIRO = [['contas', 'Contas a pagar'], ['prestacao', 'Prestação de contas'], ['fluxo', 'Fluxo de caixa'], ['auditoria', 'Auditoria']];
const ETQ_SITUACAO_CONTA = { paga: 'ok', vencida: 'perigo', hoje: 'alerta', aberta: 'info' };

export function SFinanceiro(props) {
  const idRota = props.rota.id || '';
  const aba = idRota.startsWith('prestacao') ? 'prestacao' : ABAS_FINANCEIRO.some(([id]) => id === idRota) ? idRota : 'contas';
  const Conteudo = { contas: FContas, prestacao: FPrestacao, fluxo: FFluxo, auditoria: FAuditoria }[aba];
  return html`<section>
    <h1>Financeiro</h1>
    <nav class="chips" aria-label="Financeiro">${ABAS_FINANCEIRO.map(([id, nome]) => html`<a key=${id} class="chip" href=${`#sindico.financeiro.${id}`} aria-current=${aba === id ? 'page' : undefined}>${nome}</a>`)}</nav>
    <${Conteudo} ...${props} />
  </section>`;
}

function FormConta({ executar, hoje, aoConcluir }) {
  const [form, setForm] = useState({ fornecedor: '', categoria: 'manutencao', descricao: '', valor: '', vencimento: hoje, recorrente: false });
  const [erro, setErro] = useState(null);
  const campo = (chave) => (ev) => setForm({ ...form, [chave]: ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value });

  function salvar() {
    const r = executar((e) => novaConta(e, { ...form, valor: lerPreco(form.valor) }, 'sindico'));
    setErro(r.erro || null);
    if (!r.erro) aoConcluir(`Conta ${r.id} cadastrada.`);
  }

  return html`<div class="cartao pilha formulario">
    <strong>Nova conta</strong>
    <div class="edicao-anuncio">
      <${Campo} rotulo="Fornecedor"><input id="conta-fornecedor" value=${form.fornecedor} onInput=${campo('fornecedor')} placeholder="Ex.: Pinturas Sol" /><//>
      <${Campo} rotulo="Categoria"><select id="conta-categoria" value=${form.categoria} onChange=${campo('categoria')}>${Object.entries(CATEGORIAS_DESPESA).map(([id, nome]) => html`<option key=${id} value=${id}>${nome}</option>`)}</select><//>
      <${Campo} rotulo="Descrição"><input id="conta-descricao" value=${form.descricao} onInput=${campo('descricao')} placeholder="Ex.: Pintura do hall" /><//>
      <${Campo} rotulo="Valor (R$)"><input id="conta-valor" inputmode="decimal" value=${form.valor} onInput=${campo('valor')} placeholder="Ex.: 2.500,00" /><//>
      <${Campo} rotulo="Vencimento"><input id="conta-vencimento" type="date" value=${form.vencimento} onInput=${campo('vencimento')} /><//>
    </div>
    <label class="check"><input id="conta-recorrente" type="checkbox" checked=${form.recorrente} onChange=${campo('recorrente')} /><span>Repete todo mês</span></label>
    <${Erro} texto=${erro} />
    <button type="button" class="btn primario" data-acao="salvar-conta" onClick=${salvar}>Cadastrar conta</button>
  </div>`;
}

// Ajuste de valor antes do pagamento: novo valor e motivo, que vão para a auditoria.
function FormAjusteConta({ conta, executar, aoConcluir }) {
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState(null);
  function salvar() {
    const r = executar((e) => ajustarConta(e, conta.id, { valor: lerPreco(valor), motivo }, 'sindico', new Date()));
    setErro(r.erro || null);
    if (!r.erro) aoConcluir(`Valor da conta ${conta.id} ajustado para ${fmtReais(lerPreco(valor))}.`);
  }
  return html`<div class="pilha formulario" id=${`ajuste-${conta.id}`}>
    <div class="edicao-anuncio">
      <${Campo} rotulo="Novo valor (R$)" dica=${`Hoje: ${fmtReais(conta.valor)}`}><input id="ajuste-valor" inputmode="decimal" value=${valor} onInput=${(ev) => setValor(ev.target.value)} placeholder="Ex.: 1.180,00" /><//>
      <${Campo} rotulo="Motivo"><input id="ajuste-motivo" value=${motivo} onInput=${(ev) => setMotivo(ev.target.value)} placeholder="Ex.: desconto negociado, juros, conta corrigida" /><//>
    </div>
    <${Erro} texto=${erro} />
    <div class="acoes">
      <button type="button" class="btn secundario" onClick=${() => aoConcluir(null)}>Cancelar</button>
      <button type="button" class="btn primario" data-acao="salvar-ajuste" onClick=${salvar}>Salvar novo valor</button>
    </div>
  </div>`;
}

function FContas({ estado, executar, agora }) {
  const [filtro, setFiltro] = useState('proximas');
  const [ajustando, setAjustando] = useState(null);
  const [nova, setNova] = useState(false);
  const [erro, setErro] = useState(null);
  const [mensagem, setMensagem] = useState(null);
  if (!liberado(estado.plano, 'contasPagar')) return html`<${Bloqueado} estado=${estado} recurso="contasPagar" titulo="Contas a pagar com vencimento, boleto e pagamento pelo Asaas" />`;
  const hoje = isoDia(agora);
  const lista = contasFiltradas(estado, filtro, hoje);

  function pagar(id) {
    const r = executar((e) => pagarConta(e, id, 'sindico', new Date()));
    setErro(r.erro || null);
    setMensagem(r.erro ? null : `Conta ${id} paga.${r.seguinte ? ` A do próximo mês (${r.seguinte}) já foi criada.` : ''}`);
  }

  return html`<div class="pilha">
    <div class="linha-entre">
      <p class="sub">${fmtReais(totalAPagar(estado, hoje))} a pagar nos próximos 30 dias · saldo ${fmtReais(estado.financeiro.saldo)}</p>
      <button type="button" class="btn primario" aria-expanded=${nova} onClick=${() => { setNova(!nova); setMensagem(null); }}>Nova conta</button>
    </div>
    ${nova && html`<${FormConta} executar=${executar} hoje=${hoje} aoConcluir=${(t) => { setNova(false); setMensagem(t); }} />`}
    <${Campo} rotulo="Mostrar"><select id="contas-filtro" value=${filtro} onChange=${(ev) => setFiltro(ev.target.value)}>${FILTROS_CONTAS.map(([id, nome]) => html`<option key=${id} value=${id}>${nome}</option>`)}</select><//>
    <${Erro} texto=${erro} />
    <${Sucesso} texto=${mensagem} />
    ${lista.length
      ? html`<div class="tabela-rolagem"><table class="tabela">
          <thead><tr><th>Vencimento</th><th>Fornecedor</th><th>Descrição</th><th>Categoria</th><th>Valor</th><th>Situação</th><th>Ação</th></tr></thead>
          <tbody>${lista.map((c) => {
            const s = situacaoConta(c, hoje);
            return [html`<tr key=${c.id}>
              <td>${fmtDataCurta(c.vencimento)}</td>
              <td>${c.fornecedor}</td>
              <td>${c.descricao}${c.recorrente ? html` <${Etiqueta}>mensal<//>` : ''}<br /><small class="sub">${c.id} · ${c.boleto}</small></td>
              <td>${CATEGORIAS_DESPESA[c.categoria]}</td>
              <td>${fmtReais(c.valor)}${(c.ajustes || []).length ? html`<br /><small class="sub">ajustado de ${fmtReais(c.ajustes[0].de)}</small>` : ''}</td>
              <td><${Etiqueta} tipo=${ETQ_SITUACAO_CONTA[s]}>${NOMES_SITUACAO_CONTA[s]}<//>${c.pagaEm ? html`<br /><small class="sub">em ${fmtDataCurta(isoDia(new Date(c.pagaEm)))}</small>` : ''}</td>
              <td>${c.situacao === 'aberta' ? html`<div class="acoes"><button type="button" class="btn secundario" data-pagar=${c.id} onClick=${() => pagar(c.id)}>Pagar</button><button type="button" class="btn-link" data-ajustar=${c.id} onClick=${() => { setAjustando(c.id); setMensagem(null); }}>Ajustar valor</button></div>` : html`<small class="sub">${c.comprovante}</small>`}</td>
            </tr>`, ajustando === c.id && html`<tr key=${`${c.id}-ajuste`}><td colspan="7"><${FormAjusteConta} conta=${c} executar=${executar} aoConcluir=${(t) => { setAjustando(null); if (t) setMensagem(t); }} /></td></tr>`];
          })}</tbody>
        </table></div>`
      : html`<${Vazio} texto="Nenhuma conta neste filtro." />`}
    <small class="sub">O pagamento sai pela conta Asaas do condomínio, entra na despesa da categoria e na auditoria. O valor pode ser ajustado até o pagamento, com motivo; conta paga não se edita.</small>
  </div>`;
}

function FAuditoria({ estado }) {
  const fin = estado.financeiro;
  return html`<div class="pilha">
    <p class="sub">Toda ação financeira do síndico fica registrada aqui e não pode ser apagada.</p>
    ${fin.auditoria.length
      ? html`<ul class="auditoria">${[...fin.auditoria].reverse().map((a, n) => html`<li key=${n}><span class="lt-quando">${fmtDataHora(a.em)}</span> <strong>${a.acao}</strong> · ${a.detalhe} · ${a.quem}</li>`)}</ul>`
      : html`<${Vazio} texto="Nenhuma ação registrada nesta demonstração." />`}
  </div>`;
}

const ETQ_SITUACAO_BALANCETE = { aberto: 'info', fechado: 'neutro', aguardando: 'alerta', correcao: 'perigo', aprovado: 'ok' };

export function EtqBalancete({ b }) {
  return html`<${Etiqueta} tipo=${ETQ_SITUACAO_BALANCETE[b.situacao]}>${NOMES_SITUACAO_BALANCETE[b.situacao]}${b.parcial ? ' · parcial' : ''}<//>`;
}

export function ListaMesesPrestacao({ estado, hoje, base }) {
  return html`<div class="tabela-rolagem"><table class="tabela">
    <thead><tr><th>Mês</th><th>Situação</th><th>Saldo inicial</th><th>Receitas</th><th>Despesas</th><th>Saldo final</th></tr></thead>
    <tbody>${mesesDaPrestacao(estado, hoje).map((mes) => {
      const b = balanceteDe(estado, mes, hoje);
      return html`<tr key=${mes}>
        <td><a href=${`${base}${mes}`} data-mes=${mes}>${nomeMes(mes)}</a></td>
        <td><${EtqBalancete} b=${b} /></td>
        <td>${fmtReais(b.saldoInicial)}</td><td>${fmtReais(totalReceitas(b))}</td><td>${fmtReais(totalDespesas(b))}</td><td><strong>${fmtReais(saldoFinal(b))}</strong></td>
      </tr>`;
    })}</tbody>
  </table></div>`;
}

export function VisaoBalancete({ estado, mes, b, perfil, executar, aoResultado }) {
  const [comentando, setComentando] = useState(null);
  const [texto, setTexto] = useState('');
  const [respostas, setRespostas] = useState({});
  const comConselho = liberado(estado.plano, 'aprovacaoConselho');
  const sindicoEdita = perfil === 'sindico' && ['aberto', 'correcao'].includes(b.situacao) && !b.parcial;
  const conselhoAnalisa = perfil === 'conselho' && comConselho && b.situacao === 'aguardando';

  function rodar(acao, sucesso) {
    const r = executar(acao);
    aoResultado(r.erro || null, r.erro ? null : sucesso);
    return r;
  }

  const comentariosDe = (itemId) => b.comentarios.filter((c) => c.item === itemId);
  return html`<div class="pilha">
    <dl class="resumo">
      <dt>Saldo inicial</dt><dd>${fmtReais(b.saldoInicial)}</dd>
      <dt>Receitas</dt><dd>${fmtReais(totalReceitas(b))}</dd>
      <dt>Despesas</dt><dd>${fmtReais(totalDespesas(b))}</dd>
      <dt>Saldo final</dt><dd>${fmtReais(saldoFinal(b))}</dd>
      <dt>Inadimplência</dt><dd>${b.inadimplencia.unidades} unidades · ${fmtReais(b.inadimplencia.valor)}</dd>
      ${b.aprovadoPor && html`<dt>Aprovado</dt><dd>por ${b.aprovadoPor} em ${fmtDataCurta(isoDia(new Date(b.aprovadoEm)))}</dd>`}
    </dl>
    ${b.correcao && b.situacao === 'correcao' && html`<p class="erro">Correção pedida por ${b.correcao.autor}: ${b.correcao.motivo}</p>`}
    <h2>Receitas</h2>
    <ul class="itens-sacola">${b.receitas.map((r) => html`<li key=${r.nome}><span>${r.nome}</span><span>${fmtReais(r.valor)}</span></li>`)}</ul>
    <h2>Despesas por categoria</h2>
    ${b.despesas.map((d) => html`<div key=${d.categoria} class="cartao pilha">
      <div class="linha-entre"><strong>${CATEGORIAS_DESPESA[d.categoria]}</strong><strong>${fmtReais(totalCategoria(d))}</strong></div>
      <ul class="lancamentos-balancete">${d.itens.map((i) => html`<li key=${i.id}>
        <div class="linha-entre">
          <span>${i.descricao}</span>
          <span class="acoes">
            <span>${fmtReais(i.valor)}</span>
            ${i.nota === true && html`<${Etiqueta} tipo="ok">📎 nota<//>`}
            ${i.nota === false && html`<${Etiqueta} tipo="perigo">sem nota<//>`}
            ${sindicoEdita && i.nota === false && html`<button type="button" class="btn secundario" data-anexar=${i.id} onClick=${() => rodar((e) => anexarNota(e, mes, i.id, 'sindico'), 'Nota anexada.')}>Anexar nota</button>`}
            ${conselhoAnalisa && html`<button type="button" class="btn-link" data-comentar=${i.id} onClick=${() => { setComentando(comentando === i.id ? null : i.id); setTexto(''); }}>Comentar</button>`}
          </span>
        </div>
        ${comentariosDe(i.id).map((c) => html`<div key=${c.id} class="comentario-balancete">
          <small><strong>${c.autor}:</strong> ${c.texto}</small>
          ${c.resposta && html`<small><strong>Síndico:</strong> ${c.resposta.texto}</small>`}
          ${!c.resposta && perfil === 'sindico' && b.situacao === 'correcao' && html`<span class="acoes"><input aria-label="Resposta ao conselho" value=${respostas[c.id] || ''} onInput=${(ev) => setRespostas({ ...respostas, [c.id]: ev.target.value })} /><button type="button" class="btn secundario" onClick=${() => rodar((e) => responderComentario(e, mes, c.id, respostas[c.id], 'sindico', new Date()), 'Resposta enviada.')}>Responder</button></span>`}
        </div>`)}
        ${comentando === i.id && html`<span class="acoes"><input aria-label="Comentário do conselho" value=${texto} onInput=${(ev) => setTexto(ev.target.value)} placeholder="Ex.: falta a nota" /><button type="button" class="btn secundario" data-acao="enviar-comentario" onClick=${() => { const r = rodar((e) => comentarLancamento(e, mes, i.id, texto, 'conselho', new Date()), 'Comentário registrado.'); if (!r.erro) setComentando(null); }}>Enviar</button></span>`}
      </li>`)}</ul>
    </div>`)}
  </div>`;
}

function FormAjuste({ executar, mes, aoResultado }) {
  const [form, setForm] = useState({ descricao: '', categoria: 'administracao', valor: '' });
  const campo = (chave) => (ev) => setForm({ ...form, [chave]: ev.target.value });
  return html`<div class="cartao pilha">
    <strong>Registrar ajuste no mês corrente</strong>
    <small class="sub">O mês está travado. A correção entra como despesa do mês corrente, com referência a ${nomeMes(mes)}.</small>
    <div class="edicao-anuncio">
      <${Campo} rotulo="Descrição do ajuste"><input id="ajuste-descricao" value=${form.descricao} onInput=${campo('descricao')} placeholder="Ex.: tarifa bancária não lançada" /><//>
      <${Campo} rotulo="Categoria do ajuste"><select id="ajuste-categoria" value=${form.categoria} onChange=${campo('categoria')}>${Object.entries(CATEGORIAS_DESPESA).map(([id, nome]) => html`<option key=${id} value=${id}>${nome}</option>`)}</select><//>
      <${Campo} rotulo="Valor do ajuste (R$)"><input id="ajuste-valor" inputmode="decimal" value=${form.valor} onInput=${campo('valor')} /><//>
    </div>
    <button type="button" class="btn secundario" data-acao="registrar-ajuste" onClick=${() => { const r = executar((e) => registrarAjuste(e, mes, { ...form, valor: lerPreco(form.valor) }, 'sindico', new Date())); aoResultado(r.erro || null, r.erro ? null : `Ajuste ${r.id} lançado no mês corrente.`); }}>Registrar ajuste</button>
  </div>`;
}

function FPrestacao({ estado, executar, agora, rota }) {
  const [erro, setErro] = useState(null);
  const [mensagem, setMensagem] = useState(null);
  if (!liberado(estado.plano, 'prestacaoContas')) return html`<${Bloqueado} estado=${estado} recurso="prestacaoContas" titulo="Balancete mensal em PDF e resumo para os moradores" />`;
  const hoje = isoDia(agora);
  const mes = (rota.id || '').startsWith('prestacao-') ? rota.id.slice('prestacao-'.length) : null;
  const b = mes ? balanceteDe(estado, mes, hoje) : null;
  const aoResultado = (e, m) => { setErro(e); setMensagem(m); };
  if (!b) {
    return html`<div class="pilha">
      <p class="sub">${liberado(estado.plano, 'aprovacaoConselho') ? 'Ao fechar, o mês vai para o conselho fiscal aprovar. Depois de aprovado, fica travado.' : 'Ao fechar, o mês fica travado. A aprovação digital do conselho é do plano Avançado.'}</p>
      <${ListaMesesPrestacao} estado=${estado} hoje=${hoje} base="#sindico.financeiro.prestacao-" />
    </div>`;
  }
  const comConselho = liberado(estado.plano, 'aprovacaoConselho');
  const travado = SITUACOES_TRAVADAS.includes(b.situacao);
  const podePublicar = !b.resumo && (comConselho ? b.situacao === 'aprovado' : travado);
  const rodar = (acao, sucesso) => { const r = executar(acao); aoResultado(r.erro || null, r.erro ? null : sucesso); };
  return html`<div class="pilha">
    <a class="voltar" href="#sindico.financeiro.prestacao">‹ Prestação de contas</a>
    <div class="linha-entre"><h2>Balancete de ${nomeMes(mes)}</h2><${EtqBalancete} b=${b} /></div>
    ${b.parcial && html`<p class="sub">Mês em andamento: os números mudam a cada pagamento. O fechamento fica disponível depois que o mês terminar.</p>`}
    <div class="acoes">
      ${b.situacao === 'aberto' && !b.parcial && html`<button type="button" class="btn primario" data-acao="fechar-mes" onClick=${() => rodar((e) => fecharMes(e, mes, 'sindico', new Date()), comConselho ? 'Mês fechado e enviado ao conselho.' : 'Mês fechado e travado.')}>Fechar o mês</button>`}
      ${b.situacao === 'correcao' && html`<button type="button" class="btn primario" data-acao="reenviar-conselho" onClick=${() => rodar((e) => reenviarAoConselho(e, mes, 'sindico', new Date()), 'Balancete reenviado ao conselho.')}>Reenviar ao conselho</button>`}
      ${podePublicar && html`<button type="button" class="btn secundario" data-acao="publicar-resumo" onClick=${() => rodar((e) => publicarResumo(e, mes, 'sindico', new Date()), 'Resumo publicado para os moradores.')}>Publicar resumo para os moradores</button>`}
      ${b.resumo && html`<${Etiqueta} tipo="ok">Resumo publicado<//>`}
      ${b.situacao === 'aguardando' && html`<span class="sub">Aguardando a análise de ${CONSELHEIRO.nome}.</span>`}
    </div>
    <${Erro} texto=${erro} />
    <${Sucesso} texto=${mensagem} />
    <${VisaoBalancete} key=${mes} estado=${estado} mes=${mes} b=${b} perfil="sindico" executar=${executar} aoResultado=${aoResultado} />
    ${travado && html`<${FormAjuste} executar=${executar} mes=${mes} aoResultado=${aoResultado} />`}
  </div>`;
}


// Uma série (saldo dia a dia): sem legenda, título com a conclusão, reserva tracejada, mínimo rotulado, hover e tabela.
const GRAFICO_FLUXO = { largura: 760, altura: 260, esquerda: 64, direita: 16, topo: 16, base: 30 };

function passoBonito(bruto) {
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const n = bruto / potencia;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * potencia;
}

function GraficoFluxo({ fluxo, hoje }) {
  const [foco, setFoco] = useState(null);
  const g = GRAFICO_FLUXO;
  const valores = [...fluxo.serie.map((p) => p.saldo), fluxo.reserva];
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const folga = (max - min) * 0.08 || 100000;
  const y0 = min - folga;
  const y1 = max + folga;
  const larguraUtil = g.largura - g.esquerda - g.direita;
  const alturaUtil = g.altura - g.topo - g.base;
  const x = (i) => g.esquerda + (i / (fluxo.serie.length - 1)) * larguraUtil;
  const y = (v) => g.topo + (1 - (v - y0) / (y1 - y0)) * alturaUtil;
  const caminho = fluxo.serie.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.saldo).toFixed(1)}`).join(' ');
  const passo = passoBonito((y1 - y0) / 4);
  const marcas = [];
  for (let v = Math.ceil(y0 / passo) * passo; v <= y1; v += passo) marcas.push(v);
  const inicioMes = fluxo.serie.map((p, i) => ({ p, i })).filter(({ p, i }) => i === 0 || p.dia.endsWith('-01'));
  const iMin = fluxo.serie.indexOf(fluxo.minimo);
  const ponto = foco !== null ? fluxo.serie[foco] : null;

  function mover(ev) {
    const caixa = ev.currentTarget.getBoundingClientRect();
    const px = ((ev.clientX - caixa.left) / caixa.width) * g.largura;
    const i = Math.round(((px - g.esquerda) / larguraUtil) * (fluxo.serie.length - 1));
    setFoco(Math.max(0, Math.min(fluxo.serie.length - 1, i)));
  }

  return html`<div class="grafico-fluxo">
    <svg viewBox=${`0 0 ${g.largura} ${g.altura}`} role="img" aria-label=${`Saldo projetado de ${fmtDataCurta(hoje)} a ${fmtDataCurta(fluxo.serie.at(-1).dia)}`} onMouseMove=${mover} onMouseLeave=${() => setFoco(null)}>
      ${marcas.map((v) => html`<g key=${v}><line class="grade" x1=${g.esquerda} x2=${g.largura - g.direita} y1=${y(v)} y2=${y(v)} /><text class="eixo" x=${g.esquerda - 8} y=${y(v) + 4} text-anchor="end">${fmtReaisCurto(v)}</text></g>`)}
      ${inicioMes.map(({ p, i }) => html`<text key=${p.dia} class="eixo" x=${x(i)} y=${g.altura - 8} text-anchor=${i === 0 ? 'start' : 'middle'}>${i === 0 ? 'Hoje' : nomeMes(p.dia.slice(0, 7)).split(' de ')[0]}</text>`)}
      <line class="reserva" x1=${g.esquerda} x2=${g.largura - g.direita} y1=${y(fluxo.reserva)} y2=${y(fluxo.reserva)} />
      <text class="rotulo-reserva" x=${g.largura - g.direita} y=${y(fluxo.reserva) - 6} text-anchor="end">Reserva mínima ${fmtReaisCurto(fluxo.reserva)}</text>
      <path class="linha-saldo" d=${caminho} />
      <circle class="ponto-minimo" cx=${x(iMin)} cy=${y(fluxo.minimo.saldo)} r="5" />
      <text class="rotulo-minimo" x=${x(iMin)} y=${y(fluxo.minimo.saldo) + 20} text-anchor=${iMin > fluxo.serie.length * 0.8 ? 'end' : 'middle'}>Mínimo ${fmtReaisCurto(fluxo.minimo.saldo)} em ${fmtDataCurta(fluxo.minimo.dia).slice(0, 5)}</text>
      ${ponto && html`<g><line class="mira" x1=${x(foco)} x2=${x(foco)} y1=${g.topo} y2=${g.altura - g.base} /><circle class="ponto-foco" cx=${x(foco)} cy=${y(ponto.saldo)} r="4.5" /></g>`}
      <rect class="captura" x=${g.esquerda} y=${g.topo} width=${larguraUtil} height=${alturaUtil} />
    </svg>
    ${ponto && html`<div class="dica-fluxo" style=${`left:${Math.min(70, Math.max(2, (x(foco) / g.largura) * 100 - 10))}%`}>
      <strong>${fmtDataCurta(ponto.dia)} · ${fmtReais(ponto.saldo)}</strong>
      ${ponto.eventos.length ? ponto.eventos.map((e, n) => html`<small key=${n}>${e.valor >= 0 ? '+' : '−'}${fmtReais(Math.abs(e.valor))} · ${e.descricao}</small>`) : html`<small>Sem lançamentos no dia</small>`}
    </div>`}
  </div>`;
}

function FFluxo({ estado, agora }) {
  const hoje = isoDia(agora);
  const [margem, setMargem] = useState(String(indicadoresFinanceiros(estado, hoje).inadimplencia.pct).replace('.', ','));
  if (!liberado(estado.plano, 'fluxoCaixa')) return html`<${Bloqueado} estado=${estado} recurso="fluxoCaixa" titulo="Fluxo de caixa projetado para 90 dias" />`;
  const pct = Number(String(margem).replace(',', '.'));
  const valida = Number.isFinite(pct) && pct >= 0 && pct < 100;
  const fluxo = valida ? fluxoProjetado(estado, hoje, pct) : null;
  const saldoApos = (evento) => fluxo.serie.find((p) => p.dia === evento.dia).saldo;
  return html`<div class="pilha">
    <div class="edicao-anuncio">
      <${Campo} rotulo="Inadimplência esperada (%)" dica="Desconta as entradas previstas. Começa com a de hoje."><input id="fluxo-margem" inputmode="decimal" value=${margem} onInput=${(ev) => setMargem(ev.target.value)} /><//>
    </div>
    ${fluxo
      ? html`<section class="cartao pilha">
          <p class=${`titulo-grafico${fluxo.abaixo ? ' erro' : ''}`}>${fraseDoFluxo(fluxo)}.</p>
          <small class="sub">Saldo de hoje ${fmtReais(estado.financeiro.saldo)} · em 90 dias ${fmtReais(fluxo.final)} · reserva mínima = despesa média de um mês</small>
          <${GraficoFluxo} fluxo=${fluxo} hoje=${hoje} />
        </section>
        <h2>Próximos lançamentos</h2>
        <div class="tabela-rolagem"><table class="tabela">
          <thead><tr><th>Data</th><th>Lançamento</th><th>Entrada</th><th>Saída</th><th>Saldo no dia</th></tr></thead>
          <tbody>${fluxo.eventos.map((e, n) => html`<tr key=${n}>
            <td>${fmtDataCurta(e.dia)}</td><td>${e.descricao}</td>
            <td>${e.valor > 0 ? fmtReais(e.valor) : ''}</td><td>${e.valor < 0 ? fmtReais(-e.valor) : ''}</td>
            <td>${fmtReais(saldoApos(e))}</td>
          </tr>`)}</tbody>
        </table></div>`
      : html`<small class="sub">Informe uma inadimplência entre 0% e 99%.</small>`}
  </div>`;
}
