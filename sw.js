/* Service worker do Estúdio de Frases: funciona offline (menos a IA). */
const VERSAO = "estudio-v1";
const BASICO = ["./", "index.html", "app.css", "app.js", "motor.js", "manifest.webmanifest", "conteudo-inicial.json",
  "img/marca-dagua.png", "img/marca-dagua-com-nome.png", "img/icone-192.png", "img/icone-512.png",
  "fontes/Poppins-Bold.ttf", "fontes/Poppins-Regular.ttf", "fontes/Poppins-Medium.ttf", "fontes/Anton-Regular.ttf"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(BASICO)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;   // IA e imagens: direto na rede
  const ehCodigo = /\.(html|js|css|webmanifest|json)$/.test(url.pathname) || url.pathname.endsWith("/");
  if (ehCodigo) {   // código: rede primeiro (pega atualizações), cache se offline
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(VERSAO).then((k) => k.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request)));
  } else {          // fontes e imagens: cache primeiro
    e.respondWith(caches.match(e.request).then((m) => m || fetch(e.request).then((r) => {
      const c = r.clone(); caches.open(VERSAO).then((k) => k.put(e.request, c)); return r;
    })));
  }
});
