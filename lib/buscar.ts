/** Pausa antes da segunda tentativa: o bastante para a rede do celular se recuperar. */
const ESPERA_NOVA_TENTATIVA_MS = 800;

/**
 * Busca uma base em JSON e tenta mais uma vez se falhar. No celular, uma falha passageira de
 * rede, ou o service worker assumindo a página na primeira visita, não deve virar mensagem de erro.
 */
export async function buscarJson<T>(url: string): Promise<T> {
  const tentar = async () => {
    const resposta = await fetch(url);
    if (!resposta.ok) throw new Error(`${resposta.status} em ${url}`);
    return (await resposta.json()) as T;
  };
  try {
    return await tentar();
  } catch {
    await new Promise((resolver) => setTimeout(resolver, ESPERA_NOVA_TENTATIVA_MS));
    return tentar();
  }
}
