// Service worker do kriterion: guarda a página, os arquivos e as últimas bases para o app
// instalado abrir sem internet. Mude VERSAO para descartar os caches antigos.
const VERSAO = "v1";
const CACHE_PAGINAS = `kriterion-paginas-${VERSAO}`;
const CACHE_DADOS = `kriterion-dados-${VERSAO}`;
const CACHE_ARQUIVOS = `kriterion-arquivos-${VERSAO}`;
const CACHES = [CACHE_PAGINAS, CACHE_DADOS, CACHE_ARQUIVOS];
/** Cada deploy gera arquivos com nomes novos: sem limite, o cache só cresceria. */
const MAX_ARQUIVOS = 150;

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE_PAGINAS)
      .then((cache) => cache.add("/"))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes
            .filter((nome) => nome.startsWith("kriterion-") && !CACHES.includes(nome))
            .map((nome) => caches.delete(nome)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function limitar(nomeCache, maximo) {
  const cache = await caches.open(nomeCache);
  const chaves = await cache.keys();
  await Promise.all(chaves.slice(0, Math.max(0, chaves.length - maximo)).map((c) => cache.delete(c)));
}

/** Rede primeiro: com conexão, sempre o dado mais novo; sem ela, a última cópia guardada. */
async function redePrimeiro(requisicao, nomeCache, reserva) {
  const cache = await caches.open(nomeCache);
  try {
    const resposta = await fetch(requisicao);
    if (resposta.ok) await cache.put(requisicao, resposta.clone());
    return resposta;
  } catch (erro) {
    const guardada = (await cache.match(requisicao)) ?? (reserva ? await cache.match(reserva) : undefined);
    if (guardada) return guardada;
    throw erro;
  }
}

/** Cache primeiro: os arquivos de /_next/static têm o conteúdo no nome e nunca mudam. */
async function cachePrimeiro(requisicao) {
  const cache = await caches.open(CACHE_ARQUIVOS);
  const guardada = await cache.match(requisicao);
  if (guardada) return guardada;
  const resposta = await fetch(requisicao);
  if (resposta.ok) {
    await cache.put(requisicao, resposta.clone());
    limitar(CACHE_ARQUIVOS, MAX_ARQUIVOS);
  }
  return resposta;
}

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    // O link compartilhado vive depois do #, então a página "/" serve para qualquer estado.
    evento.respondWith(redePrimeiro(request, CACHE_PAGINAS, "/"));
  } else if (url.pathname.startsWith("/api/")) {
    evento.respondWith(redePrimeiro(request, CACHE_DADOS));
  } else if (url.pathname.startsWith("/_next/static/")) {
    evento.respondWith(cachePrimeiro(request));
  } else {
    evento.respondWith(redePrimeiro(request, CACHE_ARQUIVOS));
  }
});
