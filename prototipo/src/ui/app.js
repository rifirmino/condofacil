import { html, render, useState, useEffect, useRef } from '../vendor.js';
import { dadosIniciais } from '../dados.js';
import { isoDia } from '../datas.js';
import { carregarEstado, salvarEstado, limparEstado, carregarCondominios, salvarCondominios } from '../armazenamento.js';
import { TelaImplantacao } from './implantacao.js';
import { trocarPlano } from '../cobranca/acoes.js';
import { fmtReais } from '../cobranca/regras.js';
import { PLANOS, PLANO_APRESENTACAO, TODOS_PLANOS, FAIXAS_PRECO, faixaDePreco, mensalidade } from '../planos.js';
import { CASOS_DADOS } from '../casos/dados.js';
import { CASOS_REGRAS } from '../casos/regras.js';
import { CASOS_ACOES } from '../casos/acoes.js';
import { CASOS_VENDAS } from '../casos/vendas.js';
import { CASOS_COBRANCA_DADOS } from '../casos/cobranca-dados.js';
import { CASOS_COBRANCA_REGRAS } from '../casos/cobranca-regras.js';
import { CASOS_COBRANCA_ACOES } from '../casos/cobranca-acoes.js';
import { CASOS_ACORDOS } from '../casos/acordos.js';
import { CASOS_NOTIFICACOES } from '../casos/notificacoes.js';
import { CASOS_MANUTENCAO } from '../casos/manutencao.js';
import { CASOS_ESCALA } from '../casos/escala.js';
import { CASOS_COMPOSICAO } from '../casos/composicao.js';
import { CASOS_INFRACOES } from '../casos/infracoes.js';
import { CASOS_ORCAMENTO } from '../casos/orcamento.js';
import { CASOS_FINANCEIRO } from '../casos/financeiro.js';
import { CASOS_ENQUETES } from '../casos/enquetes.js';
import { CASOS_IMPLANTACAO } from '../casos/implantacao.js';
import { CASOS_CONECTADO } from '../casos/conectado.js';
import { CASOS_ASSISTENTE } from '../casos/assistente.js';
import { PERFIS, lerRota, ir, Selo, Icone, CONDOMINIO_ATUAL } from './comum.js';
import { TelaPortaria } from './portaria.js';
import { TelaMorador } from './morador.js';
import { TelaSindico } from './sindico.js';
import { TelaZelador } from './zelador.js';
import { TelaConselho } from './conselho.js';
import { SrAbel } from './assistente.js';
import { CONEXAO, detectarServidor, lerCodigoPiloto, guardarCodigoPiloto, chamarApi, usaAsaasReal } from '../conectado/cliente.js';
import { aplicarSituacoes } from '../conectado/acoes.js';
import { ConflitoNuvem, baixarCondominio, enviarCondominio, chaveDoEndereco } from '../conectado/nuvem.js';
import { gerarChaveAcesso } from '../implantacao/regras.js';

const TELAS_PERFIL = { sindico: TelaSindico, morador: TelaMorador, portaria: TelaPortaria, zelador: TelaZelador, conselho: TelaConselho };
const ultimaRota = {};
// A montagem troca pelo dia e hora em que a página foi gerada.
const VERSAO_PAGINA = '__VERSAO__';

function estadoDeHoje() {
  const salvo = carregarEstado();
  return salvo && salvo.geradoEm === isoDia(new Date()) ? salvo : dadosIniciais(new Date());
}

// O condomínio ativo pode ser a demonstração (refeita a cada dia) ou um condomínio criado pela implantação (guardado).
function estadoDoAtivo(condominios) {
  const salvo = condominios.ativo !== 'demo' && condominios.lista[condominios.ativo];
  return salvo || estadoDeHoje();
}

function App() {
  const [condominios, setCondominios] = useState(carregarCondominios);
  const [estado, setEstado] = useState(() => estadoDoAtivo(condominios));
  const estadoAtual = useRef(estado);
  estadoAtual.current = estado;
  const [rota, setRota] = useState(lerRota);
  const [selo, setSelo] = useState(null);
  const [geracao, setGeracao] = useState(0);
  const [mostrarPrecos, setMostrarPrecos] = useState(false);

  useEffect(() => {
    const mudou = () => setRota(lerRota());
    window.addEventListener('hashchange', mudou);
    return () => window.removeEventListener('hashchange', mudou);
  }, []);

  useEffect(() => {
    if (estado.origem !== 'novo') { salvarEstado(estado); return; }
    setCondominios((c) => {
      const novo = { ...c, ativo: estado.condominio.id, lista: { ...c.lista, [estado.condominio.id]: estado } };
      salvarCondominios(novo);
      return novo;
    });
  }, [estado]);

  CONDOMINIO_ATUAL.nome = estado.condominio.nome;

  useEffect(() => {
    if (!TODOS_PLANOS && estado.plano !== PLANO_APRESENTACAO) executar((e) => trocarPlano(e, PLANO_APRESENTACAO));
  }, [estado.plano]);

  function guardarCondominios(mudanca) {
    setCondominios((c) => {
      const novo = { ...c, ...mudanca };
      salvarCondominios(novo);
      return novo;
    });
  }

  function trocarCondominio(id) {
    if (id === 'novo') { ir('implantacao', 'condominio'); return; }
    guardarCondominios({ ativo: id });
    setEstado(id === 'demo' ? estadoDeHoje() : condominios.lista[id]);
    setSelo(null);
    setGeracao(geracao + 1);
    ir('sindico', 'inicio');
  }

  function ativarCondominio(novoEstado) {
    guardarCondominios({ ativo: novoEstado.condominio.id, lista: { ...condominios.lista, [novoEstado.condominio.id]: novoEstado }, rascunho: null });
    setEstado(novoEstado);
    setGeracao(geracao + 1);
    ir('sindico', 'inicio');
  }

  useEffect(() => {
    if (!selo) return undefined;
    const t = setTimeout(() => setSelo(null), 4500);
    return () => clearTimeout(t);
  }, [selo]);

  ultimaRota[rota.perfil] = rota;

  // Lê sempre o estado mais recente: o Sr. Abel pode encadear várias ações numa mesma resposta.
  function executar(acao) {
    const resultado = acao(estadoAtual.current);
    if (!resultado.erro) {
      estadoAtual.current = resultado.estado;
      setEstado(resultado.estado);
      if (resultado.notificacao) setSelo({ ...resultado.notificacao, chave: Date.now() });
    }
    return resultado;
  }

  function trocarPerfil(id) {
    const anterior = ultimaRota[id];
    const perfil = PERFIS.find((p) => p.id === id);
    ir(id, anterior ? anterior.tela : perfil.inicial, anterior ? anterior.id : null);
  }

  function reiniciar() {
    limparEstado();
    setEstado(dadosIniciais(new Date()));
    setSelo(null);
    setGeracao(geracao + 1);
  }

  // Modo conectado: só em app.condofacil.cloud (ou na máquina local) com o servidor respondendo.
  const [conexao, setConexao] = useState({ servidor: false, codigo: null, erro: null });
  useEffect(() => {
    detectarServidor().then((achou) => {
      if (!achou) return;
      CONEXAO.ativa = true;
      CONEXAO.codigo = lerCodigoPiloto();
      setConexao({ servidor: true, codigo: CONEXAO.codigo, erro: null });
    });
  }, []);

  async function conectar(codigo) {
    try {
      await chamarApi('GET', '/api/cobrancas?condominio=teste', undefined, codigo);
      CONEXAO.codigo = codigo;
      guardarCodigoPiloto(codigo);
      setConexao({ servidor: true, codigo, erro: null });
    } catch (e) {
      setConexao({ servidor: true, codigo: null, erro: e.message });
    }
  }

  const real = conexao.codigo && usaAsaasReal(estado);
  const telaFinanceira = (rota.perfil === 'sindico' && rota.tela === 'cobranca') || (rota.perfil === 'morador' && rota.tela === 'financeiro');
  useEffect(() => {
    if (!real) return undefined;
    const id = estado.condominio.id;
    const sincronizar = () => chamarApi('GET', `/api/cobrancas?condominio=${encodeURIComponent(id)}`)
      .then((r) => { if (estadoAtual.current.condominio.id === id) executar((e) => aplicarSituacoes(e, r.cobrancas, new Date())); })
      .catch(() => {});
    sincronizar();
    const t = setInterval(sincronizar, 15000);
    return () => clearInterval(t);
  }, [real, estado.condominio.id, telaFinanceira]);

  // Condomínios criados ficam no servidor: cada mudança sobe (com espera curta) e a cada 10 s o app busca a versão mais nova.
  const nuvem = useRef({ versoes: { ...(condominios.versoes || {}) }, timer: null, enviando: false, deNovo: false, doServidor: false, visto: null });
  const [statusNuvem, setStatusNuvem] = useState(null);
  const sincroniza = conexao.servidor && estado.origem === 'novo';

  function guardarVersao(id, versao) {
    nuvem.current.versoes[id] = versao;
    guardarCondominios({ versoes: { ...nuvem.current.versoes } });
  }

  // Estado que veio do servidor: entra na tela sem voltar a subir.
  function aplicarDoServidor(dados, versao) {
    nuvem.current.doServidor = true;
    guardarVersao(dados.condominio.id, versao);
    estadoAtual.current = dados;
    setEstado(dados);
  }

  async function enviarNuvem() {
    const n = nuvem.current;
    if (n.enviando) { n.deNovo = true; return; }
    const atual = estadoAtual.current;
    if (atual.origem !== 'novo' || !atual.condominio.chaveAcesso) return;
    n.enviando = true;
    setStatusNuvem('salvando');
    try {
      const r = await enviarCondominio(atual.condominio.chaveAcesso, n.versoes[atual.condominio.id] || 0, atual);
      guardarVersao(atual.condominio.id, r.versao);
      setStatusNuvem('salvo');
    } catch (e) {
      if (e instanceof ConflitoNuvem) {
        if (estadoAtual.current.condominio.id === atual.condominio.id) aplicarDoServidor(e.dados, e.versao);
        setSelo({ canal: 'Servidor', para: 'Este aparelho', texto: 'O condomínio foi alterado em outro aparelho. A tela mostra a versão mais recente: confira a sua última alteração.', chave: Date.now() });
        setStatusNuvem('salvo');
      } else setStatusNuvem('erro');
    } finally {
      n.enviando = false;
      if (n.deNovo) { n.deNovo = false; enviarNuvem(); }
    }
  }

  async function buscarNuvem() {
    const atual = estadoAtual.current;
    const n = nuvem.current;
    if (atual.origem !== 'novo' || !atual.condominio.chaveAcesso || n.enviando || n.timer) return;
    try {
      const r = await baixarCondominio(atual.condominio.chaveAcesso);
      if (estadoAtual.current.condominio.id === atual.condominio.id && r.versao > (n.versoes[atual.condominio.id] || 0) && !n.enviando && !n.timer) aplicarDoServidor(r.dados, r.versao);
      setStatusNuvem('salvo');
    } catch (e) {
      // Ainda não está no servidor (criado antes desta versão): sobe agora, como novo.
      if (e.status === 404) { guardarVersao(atual.condominio.id, 0); enviarNuvem(); }
      else setStatusNuvem('erro');
    }
  }

  // Sobe cada mudança do condomínio ativo; condomínios antigos ganham a chave de acesso na primeira vez.
  useEffect(() => {
    if (!sincroniza) return;
    if (!estado.condominio.chaveAcesso) { executar((e) => ({ estado: { ...e, condominio: { ...e.condominio, chaveAcesso: gerarChaveAcesso() } } })); return; }
    const visto = nuvem.current.visto;
    nuvem.current.visto = estado;
    if (nuvem.current.doServidor) { nuvem.current.doServidor = false; return; }
    // Condomínio recém-aberto neste aparelho: primeiro busca o do servidor, não sobe nada.
    if (!visto || visto.condominio.id !== estado.condominio.id) return;
    clearTimeout(nuvem.current.timer);
    nuvem.current.timer = setTimeout(() => { nuvem.current.timer = null; enviarNuvem(); }, 800);
  }, [estado, sincroniza]);

  useEffect(() => {
    if (!sincroniza) return undefined;
    buscarNuvem();
    const t = setInterval(() => { if (document.visibilityState !== 'hidden') buscarNuvem(); }, 10000);
    return () => clearInterval(t);
  }, [sincroniza, estado.condominio.id]);

  // Link do convite (ou "abrir em outro aparelho") com ?k=: baixa o condomínio e passa a usá-lo neste aparelho.
  useEffect(() => {
    if (!conexao.servidor) return;
    const k = chaveDoEndereco();
    if (!k) return;
    baixarCondominio(k).then((r) => {
      const dados = { ...r.dados, condominio: { ...r.dados.condominio, chaveAcesso: k } };
      nuvem.current.doServidor = true;
      nuvem.current.versoes[dados.condominio.id] = r.versao;
      guardarCondominios({ ativo: dados.condominio.id, lista: { ...carregarCondominios().lista, [dados.condominio.id]: dados }, versoes: { ...nuvem.current.versoes } });
      estadoAtual.current = dados;
      setEstado(dados);
      setGeracao((g) => g + 1);
    }).catch(() => setSelo({ canal: 'Servidor', para: 'Este aparelho', texto: 'Não foi possível abrir este condomínio. Confira o link do convite.', chave: Date.now() }));
  }, [conexao.servidor]);

  const Tela = TELAS_PERFIL[rota.perfil];
  return html`
    <header class="barra-demo">
      <div class="marca"><span class="logo"><${Icone} nome="predio" tamanho=${20} /></span><strong class="marca-nome">CondoFácil</strong><span class="sub">${estado.condominio.nome} · ${estado.condominio.unidades.length} unidades</span></div>
      <label class="seletor-condominio"><span class="so-leitor">Condomínio</span><select id="seletor-condominio" value=${rota.perfil === 'implantacao' ? 'novo' : estado.origem === 'novo' ? estado.condominio.id : 'demo'} onChange=${(ev) => trocarCondominio(ev.target.value)}>
        <option value="demo">Residencial Ipê Amarelo (demonstração)</option>
        ${Object.values(condominios.lista).map((c) => html`<option key=${c.condominio.id} value=${c.condominio.id}>${c.condominio.nome}</option>`)}
        <option value="novo">+ Novo condomínio</option>
      </select></label>
      <div class="ver-como" role="group" aria-label="Ver como">
        <span>Ver como</span>
        ${PERFIS.map((p) => html`<button type="button" key=${p.id} aria-pressed=${rota.perfil === p.id} onClick=${() => trocarPerfil(p.id)}>${p.nome}</button>`)}
      </div>
      <div class="ver-como plano" role="group" aria-label="Plano">
        <span>Plano</span>
        ${!TODOS_PLANOS && html`<span class="plano-unico">Avançado</span>`}
        ${TODOS_PLANOS && PLANOS.map((p) => html`<button type="button" key=${p.id} aria-pressed=${estado.plano === p.id} onClick=${() => executar((e) => trocarPlano(e, p.id))}>${p.nome}</button>`)}
        <button type="button" class="precos" aria-expanded=${mostrarPrecos} onClick=${() => setMostrarPrecos(!mostrarPrecos)}>Preços</button>
      </div>
      ${estado.origem !== 'novo' && html`<button type="button" class="reiniciar" onClick=${reiniciar}>Reiniciar demonstração</button>`}
      ${VERSAO_PAGINA !== '__VERSAO__' && html`<small class="versao-pagina">Versão de ${VERSAO_PAGINA}</small>`}
      ${sincroniza && statusNuvem && html`<small class=${`status-nuvem nuvem-${statusNuvem}`} role="status">${{ salvando: 'Salvando…', salvo: 'Salvo no servidor', erro: 'Sem conexão: salvo só neste aparelho' }[statusNuvem]}</small>`}
      ${conexao.servidor && (conexao.codigo
        ? html`<span class="selo-conexao">Asaas sandbox conectado</span>`
        : html`<${ConectarPiloto} erro=${conexao.erro} aoConectar=${conectar} />`)}
    </header>
    ${mostrarPrecos && html`<${PainelPrecos} plano=${estado.plano} unidades=${estado.condominio.unidades.length} aoFechar=${() => setMostrarPrecos(false)} />`}
    <main class=${`palco palco-${rota.perfil}`}>
      ${rota.perfil === 'implantacao'
        ? html`<${TelaImplantacao} rota=${rota} rascunho=${condominios.rascunho} aoSalvarRascunho=${(r) => guardarCondominios({ rascunho: r })} aoAtivar=${ativarCondominio} />`
        : html`<${Tela} key=${`${rota.perfil}-${geracao}`} estado=${estado} rota=${rota} executar=${executar} agora=${new Date()} />`}
    </main>
    ${rota.perfil !== 'implantacao' && rota.tela !== 'convite' && html`<${SrAbel} estado=${estado} rota=${rota} agora=${new Date()} executar=${executar} obterEstado=${() => estadoAtual.current} />`}
    ${selo && html`<${Selo} key=${selo.chave} canal=${selo.canal} para=${selo.para} texto=${selo.texto} />`}
  `;
}

function ConectarPiloto({ erro, aoConectar }) {
  const [codigo, setCodigo] = useState('');
  return html`<form class="conectar-piloto" onSubmit=${(ev) => { ev.preventDefault(); if (codigo.trim()) aoConectar(codigo.trim()); }}>
    <label><span class="so-leitor">Código do piloto</span><input id="codigo-piloto" type="password" autocomplete="off" placeholder="Código do piloto" value=${codigo} onInput=${(ev) => setCodigo(ev.target.value)} /></label>
    <button type="submit" data-acao="conectar-piloto">Conectar ao Asaas</button>
    ${erro && html`<span class="erro-conexao" role="alert">${erro}</span>`}
  </form>`;
}

function PainelPrecos({ plano, unidades, aoFechar }) {
  const faixa = faixaDePreco(unidades);
  return html`<div class="painel-precos" role="dialog" aria-label="Preços do plano Avançado">
    <div class="linha-entre"><strong>Plano Avançado · ${unidades} unidades: ${fmtReais(mensalidade('avancado', unidades))}/mês</strong><button type="button" class="btn-link" onClick=${aoFechar}>Fechar</button></div>
    <div class="tabela-rolagem"><table class="tabela">
      <thead><tr><th>Unidades</th><th>Implantação</th><th>Mensalidade por unidade</th></tr></thead>
      <tbody>${FAIXAS_PRECO.map((f) => html`<tr key=${f.rotulo} class=${f === faixa ? 'plano-atual' : ''}><td>${f.rotulo}</td><td>${fmtReais(f.implantacao)}</td><td>${fmtReais(f.porUnidade)}</td></tr>`)}</tbody>
    </table></div>
    ${TODOS_PLANOS && html`<ul class="itens-sacola">${PLANOS.map((p) => html`<li key=${p.id} class=${p.id === plano ? 'plano-atual' : ''}><span>${p.nome}</span><strong>${fmtReais(mensalidade(p.id, unidades))}/mês</strong></li>`)}</ul>`}
    <small class="sub">Implantação de ${fmtReais(faixa.implantacao)}, paga uma vez. As tarifas do Asaas por boleto ou Pix são do condomínio e aparecem à parte.</small>
  </div>`;
}

function PainelTestes() {
  const resultados = [...CASOS_DADOS, ...CASOS_REGRAS, ...CASOS_ACOES, ...CASOS_VENDAS, ...CASOS_COBRANCA_DADOS, ...CASOS_COBRANCA_REGRAS, ...CASOS_COBRANCA_ACOES, ...CASOS_ACORDOS, ...CASOS_NOTIFICACOES, ...CASOS_MANUTENCAO, ...CASOS_ESCALA, ...CASOS_COMPOSICAO, ...CASOS_INFRACOES, ...CASOS_ORCAMENTO, ...CASOS_FINANCEIRO, ...CASOS_ENQUETES, ...CASOS_ASSISTENTE, ...CASOS_IMPLANTACAO, ...CASOS_CONECTADO].map((caso) => {
    try {
      caso.rodar();
      return { nome: caso.nome, ok: true };
    } catch (e) {
      return { nome: caso.nome, ok: false, erro: e.message };
    }
  });
  const falhas = resultados.filter((r) => !r.ok);
  console.log(`Autoteste CondoFácil: ${resultados.length - falhas.length} de ${resultados.length} passaram`, falhas);
  return html`<main class="painel-testes">
    <h1>Autoteste das regras</h1>
    <p><strong>${resultados.length - falhas.length} de ${resultados.length} passaram · falhas: ${falhas.length}</strong></p>
    <ul>${resultados.map((r) => html`<li key=${r.nome} class=${r.ok ? 'ok' : 'falha'}>${r.ok ? '✓' : '✗'} ${r.nome}${r.erro ? html`<br /><small>${r.erro}</small>` : ''}</li>`)}</ul>
  </main>`;
}

const modoTeste = new URLSearchParams(location.search).get('teste') === '1';
render(modoTeste ? html`<${PainelTestes} />` : html`<${App} />`, document.getElementById('app'));
