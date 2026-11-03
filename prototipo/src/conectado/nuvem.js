// Condomínios criados pela implantação ficam no servidor (condofacil.cloud): o mesmo condomínio abre em qualquer aparelho.
// A chave de acesso vai no link do convite; sem servidor (claude.ai, arquivo local) tudo segue só no navegador.
export class ConflitoNuvem extends Error {
  constructor(versao, dados) {
    super('Atualizado em outro aparelho');
    this.versao = versao;
    this.dados = dados;
  }
}

async function pedirNuvem(metodo, caminho, corpo) {
  let r;
  try {
    r = await fetch(caminho, {
      method: metodo,
      headers: { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error('Sem conexão com o servidor do CondoFácil');
  }
  const dados = await r.json().catch(() => ({}));
  if (r.status === 409 && dados.dados) throw new ConflitoNuvem(dados.versao, dados.dados);
  if (!r.ok) throw Object.assign(new Error(dados.erro || `O servidor respondeu ${r.status}`), { status: r.status });
  return dados;
}

export function baixarCondominio(chave) {
  return pedirNuvem('GET', `/api/estado?k=${encodeURIComponent(chave)}`);
}

// versao 0 cria o condomínio no servidor; depois, a versão tem de ser a última que este aparelho viu.
export function enviarCondominio(chave, versao, dados) {
  return pedirNuvem('PUT', '/api/estado', { k: chave, versao, dados });
}

// Chave que chegou pelo link (?k=...): lida uma vez e tirada da barra de endereço.
export function chaveDoEndereco() {
  if (typeof location === 'undefined') return null;
  const params = new URLSearchParams(location.search);
  const k = params.get('k');
  if (!k || !/^[A-Za-z0-9_-]{24,64}$/.test(k)) return null;
  params.delete('k');
  const resto = params.toString();
  history.replaceState(null, '', `${location.pathname}${resto ? `?${resto}` : ''}${location.hash}`);
  return k;
}
