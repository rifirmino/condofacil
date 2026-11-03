import { html, useState } from '../vendor.js';
import { incluirDocumento, editarDocumento, novaVersaoDocumento, PASTAS_SUGERIDAS, VISIBILIDADES } from '../documentos/acoes.js';
import { Campo, Erro } from './comum.js';

// Cadastro de documentos do síndico. O arquivo é simulado no protótipo: guarda só o nome escolhido.
export function FormDocumento({ estado, documento, executar, aoFechar }) {
  const [form, setForm] = useState(() => ({
    titulo: documento ? documento.titulo : '', pasta: documento ? documento.pasta : '', visibilidade: documento ? documento.visibilidade : 'todos',
    vencimento: (documento && documento.vencimento) || '', arquivo: '',
  }));
  const [erro, setErro] = useState(null);
  const campo = (chave) => (ev) => setForm({ ...form, [chave]: ev.target.files ? (ev.target.files[0] ? ev.target.files[0].name : '') : ev.target.value });
  const pastas = [...new Set([...estado.documentos.map((d) => d.pasta), ...PASTAS_SUGERIDAS])];
  function salvar() {
    const r = executar((e) => (documento ? editarDocumento(e, documento.id, form, 'sindico') : incluirDocumento(e, form, 'sindico', new Date())));
    if (r.erro) setErro(r.erro);
    else aoFechar(documento ? `${form.titulo.trim()} atualizado.` : `${form.titulo.trim()} incluído em ${form.pasta.trim()}.`);
  }
  return html`<div class="cartao pilha formulario" id="form-documento">
    <h2>${documento ? `Editar ${documento.titulo}` : 'Incluir documento'}</h2>
    <div class="edicao-anuncio">
      <${Campo} rotulo="Título"><input id="doc-titulo" value=${form.titulo} onInput=${campo('titulo')} placeholder="Ex.: Ata da assembleia de novembro/2026" /><//>
      <${Campo} rotulo="Pasta" dica="Escolha uma ou digite uma nova"><input id="doc-pasta" list="doc-pastas" value=${form.pasta} onInput=${campo('pasta')} placeholder="Ex.: Atas" /><datalist id="doc-pastas">${pastas.map((p) => html`<option key=${p} value=${p} />`)}</datalist><//>
      <${Campo} rotulo="Quem pode ver"><select id="doc-visibilidade" value=${form.visibilidade} onChange=${campo('visibilidade')}>${Object.entries(VISIBILIDADES).map(([k, n]) => html`<option key=${k} value=${k}>${n}</option>`)}</select><//>
      <${Campo} rotulo="Vencimento" dica="Opcional: AVCB, seguro, laudos"><input id="doc-vencimento" type="date" value=${form.vencimento} onInput=${campo('vencimento')} /><//>
      ${!documento && html`<${Campo} rotulo="Arquivo" dica="PDF ou imagem"><input id="doc-arquivo" type="file" accept=".pdf,image/*" onChange=${campo('arquivo')} /><//>`}
    </div>
    <div class="acoes">
      <button type="button" class="btn secundario" onClick=${() => aoFechar(null)}>Cancelar</button>
      <button type="button" class="btn primario" data-acao="salvar-documento" onClick=${salvar}>${documento ? 'Salvar alterações' : 'Incluir documento'}</button>
    </div>
    <${Erro} texto=${erro} />
  </div>`;
}

export function FormVersao({ documento, executar, aoFechar }) {
  const [form, setForm] = useState({ arquivo: '', vencimento: '' });
  const [erro, setErro] = useState(null);
  function salvar() {
    const r = executar((e) => novaVersaoDocumento(e, documento.id, form, 'sindico', new Date()));
    if (r.erro) setErro(r.erro);
    else aoFechar(`${documento.titulo}: versão ${documento.versoes.length + 1} publicada.`);
  }
  return html`<div class="pilha formulario" id=${`versao-${documento.id}`}>
    <div class="edicao-anuncio">
      <${Campo} rotulo="Arquivo da nova versão"><input id="versao-arquivo" type="file" accept=".pdf,image/*" onChange=${(ev) => setForm({ ...form, arquivo: ev.target.files[0] ? ev.target.files[0].name : '' })} /><//>
      ${documento.vencimento && html`<${Campo} rotulo="Novo vencimento" dica=${'Deixe vazio para manter o atual'}><input id="versao-vencimento" type="date" value=${form.vencimento} onInput=${(ev) => setForm({ ...form, vencimento: ev.target.value })} /><//>`}
    </div>
    <div class="acoes">
      <button type="button" class="btn secundario" onClick=${() => aoFechar(null)}>Cancelar</button>
      <button type="button" class="btn primario" data-acao="salvar-versao" onClick=${salvar}>Publicar nova versão</button>
    </div>
    <${Erro} texto=${erro} />
  </div>`;
}
