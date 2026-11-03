import { isoDia } from '../datas.js';

// Documentos do condomínio: o síndico inclui, corrige os dados e envia novas versões; o histórico de versões nunca se perde.
export const PASTAS_SUGERIDAS = ['Convenção', 'Regimento interno', 'Atas', 'Balancetes', 'AVCB', 'Apólice de seguro', 'Laudos', 'Contratos', 'Comunicados'];
export const VISIBILIDADES = { todos: 'Todos os moradores', conselho: 'Só síndico e conselho' };

function erroDoc(estado, mensagem) {
  return { estado, erro: mensagem };
}

function proximoIdDocumento(estado) {
  return `d${estado.documentos.reduce((m, d) => Math.max(m, Number(String(d.id).slice(1)) || 0), 0) + 1}`;
}

function nomeArquivoDocumento(arquivo) {
  return String(arquivo || '').split(/[\\/]/).pop().trim() || null;
}

function validarDocumento(dados) {
  if (!String(dados.titulo || '').trim()) return 'Informe o título do documento';
  if (!String(dados.pasta || '').trim()) return 'Escolha ou digite a pasta';
  if (!VISIBILIDADES[dados.visibilidade]) return 'Escolha quem pode ver';
  if (dados.vencimento && !/^\d{4}-\d{2}-\d{2}$/.test(dados.vencimento)) return 'Vencimento inválido';
  return null;
}

function avisoDocumento(doc, texto) {
  return doc.visibilidade === 'todos' ? { canal: 'App', para: 'Moradores', texto } : { canal: 'App', para: 'Conselho', texto };
}

export function incluirDocumento(estado, dados, perfil, agora) {
  if (perfil !== 'sindico') return erroDoc(estado, 'Somente o síndico pode incluir documentos');
  const falha = validarDocumento(dados);
  if (falha) return erroDoc(estado, falha);
  const id = proximoIdDocumento(estado);
  const doc = {
    id, titulo: dados.titulo.trim(), pasta: dados.pasta.trim(), visibilidade: dados.visibilidade,
    ...(dados.vencimento ? { vencimento: dados.vencimento } : {}),
    versoes: [{ versao: 1, data: isoDia(agora), arquivo: nomeArquivoDocumento(dados.arquivo) }],
  };
  return { estado: { ...estado, documentos: [...estado.documentos, doc] }, id, notificacao: avisoDocumento(doc, `Novo documento em ${doc.pasta}: ${doc.titulo}`) };
}

export function editarDocumento(estado, id, dados, perfil) {
  if (perfil !== 'sindico') return erroDoc(estado, 'Somente o síndico pode alterar documentos');
  const atual = estado.documentos.find((d) => d.id === id);
  if (!atual) return erroDoc(estado, 'Documento não encontrado');
  const falha = validarDocumento(dados);
  if (falha) return erroDoc(estado, falha);
  const { vencimento, ...resto } = atual;
  const doc = { ...resto, titulo: dados.titulo.trim(), pasta: dados.pasta.trim(), visibilidade: dados.visibilidade, ...(dados.vencimento ? { vencimento: dados.vencimento } : {}) };
  return { estado: { ...estado, documentos: estado.documentos.map((d) => (d.id === id ? doc : d)) } };
}

// Nova versão (ex.: AVCB renovado): pode trazer o novo vencimento.
export function novaVersaoDocumento(estado, id, dados, perfil, agora) {
  if (perfil !== 'sindico') return erroDoc(estado, 'Somente o síndico pode enviar versões');
  const atual = estado.documentos.find((d) => d.id === id);
  if (!atual) return erroDoc(estado, 'Documento não encontrado');
  if (dados.vencimento && !/^\d{4}-\d{2}-\d{2}$/.test(dados.vencimento)) return erroDoc(estado, 'Vencimento inválido');
  if (!nomeArquivoDocumento(dados.arquivo)) return erroDoc(estado, 'Escolha o arquivo da nova versão');
  const versao = { versao: atual.versoes.length + 1, data: isoDia(agora), arquivo: nomeArquivoDocumento(dados.arquivo) };
  const doc = { ...atual, versoes: [...atual.versoes, versao], ...(dados.vencimento ? { vencimento: dados.vencimento } : {}) };
  return {
    estado: { ...estado, documentos: estado.documentos.map((d) => (d.id === id ? doc : d)) },
    notificacao: avisoDocumento(doc, `${doc.titulo}: versão ${versao.versao} publicada`),
  };
}
