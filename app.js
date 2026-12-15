/* Estúdio de Frases — app de celular (PWA). Feito por LukBrDev. */
"use strict";

// =================================================================== estado
const CHAVE = { dados: "edf:dados", estilo: "edf:estilo", cfg: "edf:cfg", agenda: "edf:agenda" };
const CFG_PADRAO = {
  hashtags: "#silencioeresultado #mentalidade #disciplina #foco #reflexão #sucesso #frasesdodia",
  gemini_key: "", modelo: "gemini-3.5-flash",
  nicho: "Página de frases de reflexão, motivação, autoconhecimento e disciplina para adultos brasileiros. Tom maduro, direto e inspirador.",
  estilo_imagem: "Black and white pen-and-ink crosshatch illustration, engraving style, dramatic lighting, high detail, no text, no letters, no watermark",
  horarios: [
    { hora: "08:00", tipo: "frase", ativo: true }, { hora: "12:00", tipo: "carrossel", ativo: true },
    { hora: "15:30", tipo: "frase", ativo: true }, { hora: "19:00", tipo: "carrossel", ativo: true },
    { hora: "21:30", tipo: "frase", ativo: true }, { hora: "", tipo: "frase", ativo: false },
  ],
};
const IMAGENS_DO_APP = ["marca-dagua.png", "marca-dagua-com-nome.png"];
const MODELOS_RESERVA = ["gemini-3.5-flash", "gemini-3-flash-preview", "gemini-2.5-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];
const TONS = ["Reflexivo", "Motivacional", "Direto e provocativo", "Espiritual / cristão", "Relacionamentos e amor-próprio", "Sabedoria e parábolas", "Humor leve"];

const S = { dados: { frases: [], carrosseis: [] }, estilo: {}, cfg: {}, aba: "posts", sub: "frase", ed: null, ocupado: false };

function ler(k, padrao) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? padrao; } catch { return padrao; } }
function gravar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("Sem espaço para salvar no celular."); } }
const salvarDados = () => gravar(CHAVE.dados, S.dados);
const salvarEstilo = () => gravar(CHAVE.estilo, S.estilo);
const salvarCfg = () => gravar(CHAVE.cfg, S.cfg);
const uidNovo = () => Math.random().toString(16).slice(2, 12);
const $ = (s, r = document) => r.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function iniciar() {
  S.estilo = Object.assign({}, Motor.PADRAO, ler(CHAVE.estilo, {}));
  S.cfg = Object.assign({}, CFG_PADRAO, ler(CHAVE.cfg, {}));
  const d = ler(CHAVE.dados, null);
  if (d && Array.isArray(d.frases)) S.dados = d;
  else {
    try { S.dados = await (await fetch("conteudo-inicial.json")).json(); } catch { S.dados = { frases: [], carrosseis: [] }; }
  }
  for (const x of [...S.dados.frases, ...S.dados.carrosseis]) { x.uid = x.uid || uidNovo(); x.estilo = x.estilo || {}; }
  salvarDados();
  document.querySelectorAll("#abas button").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.aba)));
  $("#chipArroba").addEventListener("click", () => irPara("ajustes"));
  atualizarChip();
  irPara("posts");
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}

function atualizarChip() { $("#chipArroba").textContent = Motor.arroba(S.estilo) || "defina seu @"; }

function esconderToast() { $("#toast").hidden = true; clearTimeout(toastTimer); }

function irPara(aba) {
  esconderToast();
  S.aba = aba;
  document.querySelectorAll("#abas button").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === aba));
  ({ posts: telaPosts, hoje: telaHoje, estilo: telaEstilo, ajustes: telaAjustes })[aba]();
  window.scrollTo(0, 0);
}

// ================================================================== imagens
let db = null;
function abrirDB() {
  if (db) return Promise.resolve(db);
  return new Promise((ok, erro) => {
    const r = indexedDB.open("estudio-de-frases", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("imagens");
    r.onsuccess = () => { db = r.result; ok(db); };
    r.onerror = () => erro(r.error);
  });
}
async function idb(modo, fn) {
  const d = await abrirDB();
  return new Promise((ok, erro) => {
    const tx = d.transaction("imagens", modo), st = tx.objectStore("imagens");
    const r = fn(st);
    tx.oncomplete = () => ok(r && r.result); tx.onerror = () => erro(tx.error);
  });
}
const idbPut = (k, blob) => idb("readwrite", (s) => s.put(blob, k));
const idbGet = (k) => idb("readonly", (s) => s.get(k));
const idbDel = (k) => idb("readwrite", (s) => s.delete(k));
const idbChaves = () => idb("readonly", (s) => s.getAllKeys());

async function carregarImagem(nome) {
  if (!nome || Motor.imagens.has(nome)) return;
  let url = null;
  if (nome.startsWith("idb:")) {
    const blob = await idbGet(nome).catch(() => null);
    if (blob) url = URL.createObjectURL(blob);
  } else if (IMAGENS_DO_APP.includes(nome)) url = "img/" + nome;
  if (!url) return;
  const img = new Image();
  img.src = url;
  try { await img.decode(); Motor.imagens.set(nome, img); } catch { /* imagem inválida */ }
}

async function guardarImagem(blob) {
  const nome = "idb:" + uidNovo();
  await idbPut(nome, blob);
  return nome;
}

// =============================================================== renderização
function itemDe(tipo, i) { return tipo === "frase" ? S.dados.frases[i] : S.dados.carrosseis[i]; }
function estiloDe(item) { return Motor.mesclar(S.estilo, item && item.estilo); }

async function prepararPara(e, item) {
  await Motor.prepararFontes(e);
  await Promise.all([e.logo, e.imagem_fundo, item && item.imagem].map(carregarImagem));
}

async function desenhar(tipo, i, slide = 0) {
  const item = itemDe(tipo, i), e = estiloDe(item);
  await prepararPara(e, item);
  return tipo === "frase" ? Motor.frase(item.frase, e) : Motor.carrosselSlide(item, slide, e);
}

function jpeg(canvas) { return new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.92)); }

async function arquivosDoPost(tipo, i) {
  const item = itemDe(tipo, i);
  const total = tipo === "frase" ? 1 : Math.min(Motor.totalSlides(item), 10);
  const idx = tipo === "frase" ? [0] : [...Array(total).keys()];
  if (tipo === "carrossel" && Motor.totalSlides(item) > 10) idx[9] = Motor.totalSlides(item) - 1; // Instagram aceita até 10
  const nome = (tipo === "frase" ? "frase" : "carrossel") + "-" + (item.uid || "post");
  const out = [];
  for (const [k, s] of idx.entries()) {
    const blob = await jpeg(await desenhar(tipo, i, s));
    out.push(new File([blob], `${nome}-${String(k + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" }));
  }
  return out;
}

function legendaFinal(item) {
  const t = String(item.legenda || "").trim(), tags = String(S.cfg.hashtags || "").trim();
  let l = tags ? `${t}\n\n${tags}` : t;
  if (l.length > 2200) l = t.slice(0, Math.max(0, 2200 - tags.length - 4)).trimEnd() + "…\n\n" + tags;
  return l.slice(0, 2200);
}

async function copiar(txt) {
  try { await navigator.clipboard.writeText(txt); return true; }
  catch {
    const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { /* sem cópia */ }
    ta.remove(); return ok;
  }
}

function baixar(arquivos) {
  for (const f of arquivos) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
}

// Postar: copia a legenda, gera as imagens e abre o compartilhamento (escolha o Instagram).
async function postar(tipo, i) {
  const item = itemDe(tipo, i);
  const copiou = copiar(legendaFinal(item));
  toast("Preparando as imagens…");
  const t0 = Date.now();
  const arquivos = await arquivosDoPost(tipo, i);
  const legOk = await copiou;
  const podeCompartilhar = navigator.canShare && navigator.canShare({ files: arquivos });
  const abrir = async () => {
    try {
      await navigator.share({ files: arquivos, title: "Post" });
      perguntarPostado(tipo, i);
    } catch (e) {
      if (e && e.name === "AbortError") return toast("Compartilhamento cancelado.");
      baixar(arquivos); toast("Imagens salvas no celular.");
    }
  };
  if (!podeCompartilhar) {
    baixar(arquivos);
    return toast(`${arquivos.length > 1 ? arquivos.length + " imagens salvas" : "Imagem salva"}. ${legOk ? "Legenda copiada!" : ""} Abra o Instagram e poste.`, "Já postei", () => marcarPostado(tipo, i, true));
  }
  const dica = legOk ? "Legenda copiada! No Instagram, segure no campo da legenda e cole." : "";
  if (Date.now() - t0 > 3500) return toast(`Pronto. ${dica}`, "Abrir Instagram", abrir, 0);   // o navegador exige um toque novo
  if (dica) toast(dica);
  await abrir();
}

function perguntarPostado(tipo, i) { toast("Postou? Marque para não repetir.", "Marcar postado", () => marcarPostado(tipo, i, true), 9000); }
function marcarPostado(tipo, i, v) {
  const item = itemDe(tipo, i); if (!item) return;
  item.postado = v; if (v) item.postado_em = new Date().toISOString();
  salvarDados(); toast(v ? "✅ Marcado como postado." : "Desmarcado.");
  if (S.ed && S.ed.tipo === tipo && S.ed.i === i) desenharEditor(); else irPara(S.aba);
}

async function salvarNaGaleria(tipo, i) {
  toast("Gerando as imagens…");
  baixar(await arquivosDoPost(tipo, i));
  toast("Imagens salvas na pasta Downloads (aparecem na galeria).");
}

// ===================================================================== toast
let toastTimer = null;
function toast(msg, botao, acao, ms = 4500) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(msg)}</span>${botao ? `<button type="button">${esc(botao)}</button>` : ""}`;
  t.hidden = false;
  if (botao) t.querySelector("button").onclick = () => { t.hidden = true; acao(); };
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => (t.hidden = true), botao ? Math.max(ms, 8000) : ms);
}

// ================================================================= tela Posts
function telaPosts() {
  const fr = S.dados.frases, ca = S.dados.carrosseis;
  const lista = S.sub === "frase" ? fr : ca;
  const livres = lista.filter((x) => !x.postado).length;
  $("#tela").innerHTML = `
    <div class="seg"><button data-s="frase" class="${S.sub === "frase" ? "ativo" : ""}">Frases (${fr.length})</button>
      <button data-s="carrossel" class="${S.sub === "carrossel" ? "ativo" : ""}">Carrosséis (${ca.length})</button></div>
    <div class="linha-bot"><button class="bot acento cheio" id="bIA">✨ Gerar com IA</button><button class="bot" id="bNovo">+ Novo</button></div>
    <p class="suave">${livres} ainda não postados. Toque em um post para editar e postar.</p>
    <div class="lista">${lista.length ? lista.map((x, i) => cardPost(S.sub, x, i)).join("") : `<div class="vazio">Nada aqui ainda. Use ✨ Gerar com IA.</div>`}</div>`;
  $("#tela").querySelectorAll(".seg button").forEach((b) => (b.onclick = () => { S.sub = b.dataset.s; telaPosts(); }));
  $("#bIA").onclick = () => abrirIA(S.sub);
  $("#bNovo").onclick = () => novoPost(S.sub);
  $("#tela").querySelectorAll(".card[data-i]").forEach((c) => (c.onclick = () => abrirEditor(S.sub, +c.dataset.i)));
}

function cardPost(tipo, x, i) {
  const tit = tipo === "frase" ? x.frase.replace(/\s*\/\s*/g, " ") : x.capa;
  const sub = tipo === "frase" ? x.legenda : `${(x.slides || []).length + 2} slides · ${x.legenda || ""}`;
  return `<button class="card" data-i="${i}"><div class="topo-card"><div class="tit">${esc(tit)}</div>
    ${x.postado ? `<span class="selo ok">✅ postado</span>` : ""}</div><div class="sub">${esc(sub)}</div></button>`;
}

function novoPost(tipo) {
  if (tipo === "frase") {
    S.dados.frases.push({ frase: "Sua nova frase aqui. / Use a barra / para quebrar a linha.", legenda: "Escreva a legenda.", estilo: {}, uid: uidNovo() });
    salvarDados(); abrirEditor("frase", S.dados.frases.length - 1);
  } else {
    S.dados.carrosseis.push({ id: "novo-" + uidNovo().slice(0, 4), capa: "TÍTULO DO SEU CARROSSEL AQUI.", imagem: "", prompt_imagem: "",
      slides: [["Primeiro ponto", "Explique em uma ou duas frases."], ["Segundo ponto", "Explique em uma ou duas frases."]],
      final: "Qual desses você mais precisava ouvir? Comente.", legenda: "Escreva a legenda.", estilo: {}, uid: uidNovo() });
    salvarDados(); abrirEditor("carrossel", S.dados.carrosseis.length - 1);
  }
}

// ================================================================== editor
function abrirEditor(tipo, i, slide = 0) {
  S.ed = { tipo, i, slide };
  esconderToast();
  $("#editor").hidden = false;
  document.body.style.overflow = "hidden";
  desenharEditor();
  history.pushState({ editor: true }, "");
}
function fecharEditor() {
  if ($("#editor").hidden) return;
  $("#editor").hidden = true; document.body.style.overflow = ""; S.ed = null; irPara(S.aba);
}
window.addEventListener("popstate", () => { if (!$("#folhaIA").hidden) return fecharIA(); fecharEditor(); });

function desenharEditor() {
  const { tipo, i } = S.ed, item = itemDe(tipo, i);
  if (!item) return fecharEditor();
  const total = tipo === "frase" ? 1 : Motor.totalSlides(item);
  S.ed.slide = Math.max(0, Math.min(S.ed.slide, total - 1));
  const s = S.ed.slide;
  let campos = "";
  if (tipo === "frase") {
    campos = campoTxt("frase", "Frase (use / para quebrar a linha)", item.frase, 4);
  } else if (s === 0) {
    campos = campoTxt("capa", "Título da capa", item.capa, 2) + `
      <div class="campo"><span>Imagem da capa</span><div class="linha-bot" style="margin:0">
        <button class="bot" id="bImgIA">✨ Gerar com IA</button><button class="bot" id="bImgGal">📷 Da galeria</button>
        ${item.imagem ? `<button class="bot perigo" id="bImgRem">✕</button>` : ""}</div></div>` +
      campoTxt("prompt_imagem", "Cena da imagem (em inglês funciona melhor)", item.prompt_imagem, 3);
  } else if (s === total - 1) {
    campos = campoTxt("final", "Chamada final (pergunta para comentarem)", item.final, 2);
  } else {
    campos = campoTxt("slideTit", "Título do slide", item.slides[s - 1][0], 2) + campoTxt("slideTxt", "Texto do slide", item.slides[s - 1][1], 3) +
      `<div class="linha-bot"><button class="bot" id="bSlEsq">◀ Mover</button><button class="bot" id="bSlDir">Mover ▶</button>
       <button class="bot" id="bSlAdd">+ Slide</button><button class="bot perigo" id="bSlDel">Excluir slide</button></div>`;
  }
  const ed = $("#editor");
  ed.innerHTML = `
    <div class="folha-topo"><button class="icone" id="bVoltar" aria-label="Voltar">‹</button>
      <div class="t">${tipo === "frase" ? `Frase ${i + 1}` : `Carrossel ${i + 1}`}${item.postado ? " · ✅ postado" : ""}</div>
      <button class="icone" id="bDup" aria-label="Duplicar">⧉</button><button class="icone" id="bDel" aria-label="Excluir">🗑</button></div>
    <div class="folha-corpo">
      <div class="previa" id="previa" style="max-width:420px"><canvas></canvas></div>
      ${tipo === "carrossel" ? `<div class="nav-slides"><button id="bAnt">‹</button><span>${s + 1} / ${total}</span><button id="bProx">›</button></div>` : ""}
      ${campos}
      ${campoTxt("legenda", "Legenda (as hashtags entram sozinhas no fim)", item.legenda, 5)}
      <div class="linha-bot"><button class="bot" id="bCopiar">📋 Copiar legenda</button>
        <button class="bot" id="bPostado">${item.postado ? "↩ Desmarcar postado" : "✅ Marcar postado"}</button></div>
    </div>
    <div class="barra-acao"><button class="bot acento" id="bPostar">📤 Postar no Instagram</button>
      <button class="bot" id="bSalvar">💾 Salvar</button><button class="bot" id="bIAed">✨ IA</button></div>`;
  $("#bVoltar").onclick = () => history.back();
  $("#bDup").onclick = () => duplicar(tipo, i);
  $("#bDel").onclick = () => excluir(tipo, i);
  $("#bCopiar").onclick = async () => toast((await copiar(legendaFinal(item))) ? "Legenda com hashtags copiada." : "Não consegui copiar.");
  $("#bPostado").onclick = () => marcarPostado(tipo, i, !item.postado);
  $("#bPostar").onclick = () => postar(tipo, i);
  $("#bSalvar").onclick = () => salvarNaGaleria(tipo, i);
  $("#bIAed").onclick = () => abrirIA(tipo);
  if (tipo === "carrossel") {
    $("#bAnt").onclick = () => { S.ed.slide = (s - 1 + total) % total; desenharEditor(); };
    $("#bProx").onclick = () => { S.ed.slide = (s + 1) % total; desenharEditor(); };
    deslizar($("#previa"), () => $("#bProx").click(), () => $("#bAnt").click());
  }
  ligarCampos(item, s);
  if ($("#bImgIA")) {
    $("#bImgIA").onclick = () => gerarImagemCapa(i);
    $("#bImgGal").onclick = () => escolherArquivo("image/*", async (f) => { item.imagem = await guardarImagem(f); salvarDados(); desenharEditor(); });
    if ($("#bImgRem")) $("#bImgRem").onclick = () => { item.imagem = ""; salvarDados(); desenharEditor(); };
  }
  if ($("#bSlAdd")) {
    $("#bSlAdd").onclick = () => { item.slides.splice(s, 0, ["Novo ponto", "Escreva o texto deste slide."]); S.ed.slide = s + 1; salvarDados(); desenharEditor(); };
    $("#bSlDel").onclick = () => { if (item.slides.length <= 1) return toast("O carrossel precisa de pelo menos 1 slide."); item.slides.splice(s - 1, 1); salvarDados(); desenharEditor(); };
    $("#bSlEsq").onclick = () => moverSlide(item, s, -1);
    $("#bSlDir").onclick = () => moverSlide(item, s, 1);
  }
  atualizarPrevia();
}

function moverSlide(item, s, d) {
  const a = s - 1, b = a + d;
  if (b < 0 || b >= item.slides.length) return;
  [item.slides[a], item.slides[b]] = [item.slides[b], item.slides[a]];
  S.ed.slide = b + 1; salvarDados(); desenharEditor();
}

function deslizar(el, prox, ant) {
  let x0 = null;
  el.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
  el.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) (dx < 0 ? prox : ant)();
  });
}

function campoTxt(id, rot, val, linhas) {
  return `<label class="campo"><span>${esc(rot)}</span><textarea id="c_${id}" rows="${linhas}">${esc(val)}</textarea></label>`;
}

function ligarCampos(item, s) {
  const mapa = {
    frase: (v) => (item.frase = v), capa: (v) => (item.capa = v), prompt_imagem: (v) => (item.prompt_imagem = v),
    final: (v) => (item.final = v), legenda: (v) => (item.legenda = v),
    slideTit: (v) => (item.slides[s - 1][0] = v), slideTxt: (v) => (item.slides[s - 1][1] = v),
  };
  for (const [id, fn] of Object.entries(mapa)) {
    const el = $("#c_" + id);
    if (!el) continue;
    el.addEventListener("input", () => { fn(el.value); salvarDados(); if (id !== "legenda" && id !== "prompt_imagem") agendarPrevia(); });
  }
}

let previaTimer = null;
function agendarPrevia() { clearTimeout(previaTimer); previaTimer = setTimeout(atualizarPrevia, 160); }
async function atualizarPrevia() {
  if (!S.ed) return;
  const alvo = $("#previa canvas");
  if (!alvo) return;
  const c = await desenhar(S.ed.tipo, S.ed.i, S.ed.slide);
  alvo.width = c.width; alvo.height = c.height;
  alvo.getContext("2d").drawImage(c, 0, 0);
}

function duplicar(tipo, i) {
  const lista = tipo === "frase" ? S.dados.frases : S.dados.carrosseis;
  const novo = JSON.parse(JSON.stringify(lista[i]));
  novo.uid = uidNovo(); delete novo.postado; delete novo.postado_em;
  lista.splice(i + 1, 0, novo); salvarDados();
  S.ed = { tipo, i: i + 1, slide: 0 }; desenharEditor(); toast("Duplicado.");
}

function excluir(tipo, i) {
  if (!confirm("Excluir este post?")) return;
  (tipo === "frase" ? S.dados.frases : S.dados.carrosseis).splice(i, 1);
  salvarDados(); history.back(); toast("Excluído.");
}

function escolherArquivo(accept, fn, multiplo = false) {
  const inp = $("#arquivo");
  inp.value = ""; inp.accept = accept; inp.multiple = multiplo;
  inp.onchange = () => { if (inp.files.length) fn(multiplo ? [...inp.files] : inp.files[0]); };
  inp.click();
}

// ================================================================= tela Hoje
function hojeStr(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function slotsAtivos() { return S.cfg.horarios.filter((h) => h.ativo && /^\d{2}:\d{2}$/.test(h.hora)).sort((a, b) => a.hora.localeCompare(b.hora)); }

// Escolhe, na ordem da lista, os próximos posts não postados para cada horário de hoje (e guarda a escolha).
function agendaDoDia(data) {
  const ag = ler(CHAVE.agenda, {});
  for (const k of Object.keys(ag)) if (k < hojeStr(new Date(Date.now() - 7 * 864e5))) delete ag[k];
  const dia = ag[data] || {};
  const porUid = new Map([...S.dados.frases.map((x, i) => [x.uid, ["frase", i]]), ...S.dados.carrosseis.map((x, i) => [x.uid, ["carrossel", i]])]);
  const usados = new Set();
  for (const [d, m] of Object.entries(ag)) if (d !== data) for (const u of Object.values(m)) {
    const r = porUid.get(u); if (r && !itemDe(...r).postado) usados.add(u);
  }
  const out = [];
  slotsAtivos().forEach((h) => {
    const chave = h.hora + "|" + h.tipo;
    let u = dia[chave];
    if (!u || !porUid.has(u)) {
      const lista = h.tipo === "frase" ? S.dados.frases : S.dados.carrosseis;
      const livre = lista.find((x) => !x.postado && !usados.has(x.uid) && !Object.values(dia).includes(x.uid));
      u = livre ? livre.uid : null;
      if (u) dia[chave] = u; else delete dia[chave];
    }
    if (u) usados.add(u);
    out.push({ ...h, uid: u, ref: u ? porUid.get(u) : null });
  });
  ag[data] = dia; gravar(CHAVE.agenda, ag);
  return out;
}

function telaHoje() {
  const agora = new Date(), hhmm = agora.toTimeString().slice(0, 5);
  const itens = agendaDoDia(hojeStr(agora));
  const proxIdx = itens.findIndex((x) => x.hora > hhmm && x.ref && !itemDe(...x.ref).postado);
  const feitos = itens.filter((x) => x.ref && itemDe(...x.ref).postado).length;
  $("#tela").innerHTML = `
    <h2>Hoje · ${agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" })}</h2>
    <p class="suave">${feitos} de ${itens.length} postados. No horário, toque em 📤 Postar: a legenda é copiada e o Instagram abre com as imagens.</p>
    <div class="lista">${itens.map((x, k) => {
      if (!x.ref) return `<div class="card"><div class="topo-card"><span class="selo hora">${x.hora}</span><span class="selo">${x.tipo}</span></div>
        <div class="sub">Sem ${x.tipo === "frase" ? "frases" : "carrosséis"} livres. Gere mais com ✨ IA.</div></div>`;
      const it = itemDe(...x.ref), tit = x.tipo === "frase" ? it.frase.replace(/\s*\/\s*/g, " ") : it.capa;
      const passou = x.hora <= hhmm && !it.postado;
      const rot = passou ? " · pendente" : k === proxIdx ? " · próximo" : "";
      return `<div class="card"><div class="topo-card"><span class="selo hora">${x.hora}${rot}</span>
          ${it.postado ? `<span class="selo ok">✅ postado</span>` : `<span class="selo">${x.tipo}</span>`}</div>
        <div class="tit" style="margin-top:6px">${esc(tit)}</div>
        <div class="linha-bot" style="margin-bottom:0"><button class="bot ${it.postado ? "" : "acento"} cheio" data-postar="${k}">📤 Postar</button>
          <button class="bot" data-abrir="${k}">Abrir</button><button class="bot" data-trocar="${k}">↻</button></div></div>`;
    }).join("") || `<div class="vazio">Nenhum horário ativo. Configure em Ajustes.</div>`}</div>
    <h2>🔔 Lembretes no celular</h2>
    <p class="suave">Toque em cada horário para criar um evento diário na Agenda do Google e receber a notificação na hora de postar.
      Na tela da Agenda, confira a notificação (“No horário do evento”) e toque em Salvar.</p>
    <div class="lista">${slotsAtivos().map((h, k) => `<a class="bot" style="justify-content:space-between" href="${linkAgenda(h)}" target="_blank" rel="noopener">
      <span>⏰ ${h.hora} · Postar ${h.tipo}</span><span>Adicionar ›</span></a>`).join("")}</div>
    <button class="bot" id="bIcs" style="width:100%;margin-top:10px">📅 Outra agenda (Samsung etc.): baixar arquivo .ics</button>`;
  $("#tela").querySelectorAll("[data-postar]").forEach((b) => (b.onclick = () => postar(...itens[+b.dataset.postar].ref)));
  $("#tela").querySelectorAll("[data-abrir]").forEach((b) => (b.onclick = () => abrirEditor(...itens[+b.dataset.abrir].ref)));
  $("#tela").querySelectorAll("[data-trocar]").forEach((b) => (b.onclick = () => trocarSlot(itens[+b.dataset.trocar])));
  $("#bIcs").onclick = baixarIcs;
}

function linkAgenda(h) {
  const hoje = hojeStr().replace(/-/g, ""), [hh, mm] = h.hora.split(":").map(Number);
  const fim = new Date(2000, 0, 1, hh, mm + 10);
  const p = (n) => String(n).padStart(2, "0");
  const dt = (H, M) => `${hoje}T${p(H)}${p(M)}00`;
  const app = location.href.split("#")[0].split("?")[0];
  const q = new URLSearchParams({
    action: "TEMPLATE", text: `📤 Postar ${h.tipo} no Instagram`,
    dates: `${dt(hh, mm)}/${dt(fim.getHours(), fim.getMinutes())}`, ctz: "America/Sao_Paulo",
    recur: "RRULE:FREQ=DAILY", details: `Hora de postar! Abra o Estúdio de Frases > Hoje e toque em Postar:\n${app}`,
  });
  return "https://calendar.google.com/calendar/render?" + q.toString();
}

function trocarSlot(x) {
  const ag = ler(CHAVE.agenda, {}), d = hojeStr(), dia = ag[d] || {};
  const lista = x.tipo === "frase" ? S.dados.frases : S.dados.carrosseis;
  const ocupados = new Set(Object.values(dia));
  const pos = lista.findIndex((y) => y.uid === x.uid);
  const prox = [...lista.slice(pos + 1), ...lista.slice(0, pos)].find((y) => !y.postado && !ocupados.has(y.uid));
  if (!prox) return toast("Não há outro post livre desse tipo.");
  dia[x.hora + "|" + x.tipo] = prox.uid; ag[d] = dia; gravar(CHAVE.agenda, ag); telaHoje();
}

function baixarIcs() {
  const h = slotsAtivos();
  if (!h.length) return toast("Nenhum horário ativo.");
  const d = hojeStr().replace(/-/g, ""), stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const ev = h.map((x, k) => [
    "BEGIN:VEVENT", `UID:estudio-frases-${k}-${x.hora.replace(":", "")}@lukbrdev.github.io`, `DTSTAMP:${stamp}`,
    `DTSTART:${d}T${x.hora.replace(":", "")}00`, "DURATION:PT10M", "RRULE:FREQ=DAILY",
    `SUMMARY:📤 Postar ${x.tipo} no Instagram`, "DESCRIPTION:Abra o Estúdio de Frases > Hoje e toque em Postar.",
    `URL:${location.href.split("#")[0].split("?")[0]}`, "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT0M",
    `DESCRIPTION:Hora de postar ${x.tipo}`, "END:VALARM", "END:VEVENT"].join("\r\n"));
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LukBrDev//Estudio de Frases//PT", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n");
  baixar([new File([ics], "lembretes-postagem.ics", { type: "text/calendar" })]);
  toast("Abra o arquivo baixado e escolha a Agenda do Google para importar.");
}

// ================================================================ tela Estilo
function telaEstilo() {
  const e = S.estilo, F = Object.keys(Motor.FONTES);
  const sel = (k, ops) => `<select data-k="${k}">${ops.map((o) => `<option ${String(e[k]) === String(o) ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  const cor = (k, rot) => `<label class="cor"><input type="color" data-k="${k}" value="${esc(e[k])}"><span>${rot}</span></label>`;
  const faixa = (k, rot, min, max) => `<label class="campo"><span>${rot}</span><div class="faixa"><input type="range" data-k="${k}" min="${min}" max="${max}" value="${e[k]}"><output>${e[k]}</output></div></label>`;
  const chave = (k, rot) => `<label class="chave"><span>${rot}</span><input type="checkbox" data-k="${k}" ${e[k] ? "checked" : ""}></label>`;
  const logoAtual = !e.logo ? "Nenhum" : e.logo === "marca-dagua.png" ? "Marca d'água (símbolo)" : e.logo === "marca-dagua-com-nome.png" ? "Marca d'água com nome" : "Imagem da galeria";
  $("#tela").innerHTML = `
    <div class="previa previa-estilo"><canvas id="cvEstilo"></canvas></div>
    <p class="suave" style="text-align:center">O estilo vale para todos os posts.</p>
    <h2>Tema</h2>
    <div class="grade2">${sel("_tema", ["Escolha um tema…", ...Object.keys(Motor.TEMAS)])}<button class="bot" id="bTema">Aplicar</button></div>
    <h2>Formato</h2>${sel("formato", Object.keys(Motor.FORMATOS))}
    <h2>Cores</h2>
    <div class="grade2">${cor("cor_fundo", "Fundo")}${cor("cor_texto", "Texto")}${cor("cor_aspas", "Aspas")}${cor("cor_destaque", "Destaque")}${cor("cor_secundario", "Texto 2")}${cor("cor_rodape", "Rodapé")}</div>
    <h2>Fontes</h2>
    <label class="campo"><span>Frase e títulos</span>${sel("fonte_texto", F)}</label>
    <label class="campo"><span>Aspas</span>${sel("fonte_aspas", F)}</label>
    <label class="campo"><span>Capa do carrossel</span>${sel("fonte_titulo", F)}</label>
    <label class="campo"><span>Texto corrido</span>${sel("fonte_corpo", F)}</label>
    <h2>Texto e aspas</h2>
    ${faixa("tamanho_max", "Tamanho máximo do texto", 36, 160)}${faixa("tamanho_aspas", "Tamanho das aspas", 40, 300)}
    ${faixa("margem", "Margem lateral", 50, 260)}${faixa("entrelinha", "Espaço entre linhas (%)", 90, 180)}
    <label class="campo"><span>Alinhamento</span>${sel("alinhamento", ["esquerda", "centro", "direita"])}</label>
    <label class="campo"><span>Tipo de aspas</span>${sel("tipo_aspas", Object.keys(Motor.ASPAS))}</label>
    ${chave("mostrar_aspas", "Mostrar aspas")}${chave("caixa_alta", "Texto em CAIXA ALTA")}
    <h2>Imagem de fundo</h2>
    <div class="linha-bot"><button class="bot" id="bFundo">📷 Escolher da galeria</button>${e.imagem_fundo ? `<button class="bot perigo" id="bFundoRem">✕ Remover</button>` : ""}</div>
    ${faixa("escurecer_fundo", "Escurecer a imagem (%)", 0, 95)}
    <h2>Logo / marca d'água</h2>
    <p class="suave">Atual: ${esc(logoAtual)}</p>
    <div class="linha-bot"><button class="bot" data-logo="marca-dagua.png">Símbolo</button><button class="bot" data-logo="marca-dagua-com-nome.png">Com nome</button>
      <button class="bot" id="bLogoGal">📷 Da galeria</button><button class="bot" data-logo="">Nenhum</button></div>
    <label class="campo"><span>Posição</span>${sel("posicao_logo", Motor.POSICOES_LOGO)}</label>
    ${faixa("tamanho_logo", "Tamanho do logo (px)", 40, 700)}${faixa("opacidade_logo", "Opacidade (%)", 5, 100)}
    <label class="campo"><span>Cor do logo</span>${sel("cor_logo", Motor.CORES_LOGO)}</label>
    ${chave("mostrar_arroba", "Mostrar @ no rodapé")}`;
  const t = $("#tela");
  t.querySelectorAll("[data-k]").forEach((el) => {
    if (el.dataset.k === "_tema") return;
    const ev = el.type === "range" || el.type === "color" ? "input" : "change";
    el.addEventListener(ev, () => {
      const k = el.dataset.k;
      let v = el.type === "checkbox" ? el.checked : el.value;
      if (el.type === "range") { v = +v; el.nextElementSibling.value = v; }
      if (el.type === "color") v = v.toUpperCase();
      S.estilo[k] = v; salvarEstilo(); agendarPreviaEstilo();
    });
  });
  $("#bTema").onclick = () => {
    const nome = t.querySelector('[data-k="_tema"]').value;
    if (!Motor.TEMAS[nome]) return toast("Escolha um tema.");
    const base = {};
    for (const [k, v] of Object.entries(Motor.PADRAO)) if (!Motor.CHAVES_PAGINA.includes(k) && !k.includes("logo")) base[k] = v;
    Object.assign(S.estilo, base, Motor.TEMAS[nome]); salvarEstilo(); telaEstilo(); toast(`Tema “${nome}” aplicado.`);
  };
  $("#bFundo").onclick = () => escolherArquivo("image/*", async (f) => { S.estilo.imagem_fundo = await guardarImagem(f); salvarEstilo(); telaEstilo(); });
  if ($("#bFundoRem")) $("#bFundoRem").onclick = () => { S.estilo.imagem_fundo = ""; salvarEstilo(); telaEstilo(); };
  t.querySelectorAll("[data-logo]").forEach((b) => (b.onclick = () => { S.estilo.logo = b.dataset.logo; salvarEstilo(); telaEstilo(); }));
  $("#bLogoGal").onclick = () => escolherArquivo("image/png,image/*", async (f) => { S.estilo.logo = await guardarImagem(f); salvarEstilo(); telaEstilo(); });
  atualizarPreviaEstilo();
}
let pEstTimer = null;
function agendarPreviaEstilo() { clearTimeout(pEstTimer); pEstTimer = setTimeout(atualizarPreviaEstilo, 120); }
async function atualizarPreviaEstilo() {
  const cv = $("#cvEstilo"); if (!cv) return;
  const ref = S.dados.frases.length ? ["frase", Math.max(0, S.dados.frases.findIndex((x) => !x.postado))] : S.dados.carrosseis.length ? ["carrossel", 0] : null;
  if (!ref) return;
  const c = await desenhar(...ref, ref[0] === "carrossel" ? 1 : 0);
  cv.width = c.width; cv.height = c.height; cv.getContext("2d").drawImage(c, 0, 0);
}

// =============================================================== tela Ajustes
function telaAjustes() {
  const c = S.cfg;
  $("#tela").innerHTML = `
    <h2>Página</h2>
    <label class="campo"><span>Seu @ do Instagram (vai no rodapé dos posts)</span><input type="text" id="aArroba" value="${esc(S.estilo.arroba)}" autocapitalize="off" autocomplete="off"></label>
    <label class="campo"><span>Hashtags (entram no fim de cada legenda)</span><textarea id="aTags" rows="3">${esc(c.hashtags)}</textarea></label>
    <h2>Horários de postagem</h2>
    <p class="suave">Aparecem na aba Hoje, cada um com o tipo de post.</p>
    ${c.horarios.map((h, k) => `<div class="grade2" style="grid-template-columns:auto 1fr 1fr;align-items:center;margin:6px 0">
      <input type="checkbox" data-h="${k}" data-c="ativo" ${h.ativo ? "checked" : ""} style="width:22px;height:22px;accent-color:var(--acento)">
      <input type="time" data-h="${k}" data-c="hora" value="${esc(h.hora)}">
      <select data-h="${k}" data-c="tipo"><option value="frase" ${h.tipo === "frase" ? "selected" : ""}>Frase</option><option value="carrossel" ${h.tipo === "carrossel" ? "selected" : ""}>Carrossel</option></select></div>`).join("")}
    <h2>Inteligência artificial</h2>
    <label class="campo"><span>Chave grátis do Google Gemini</span><input type="password" id="aKey" value="${esc(c.gemini_key)}" autocomplete="off"></label>
    <div class="linha-bot"><a class="bot" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">🔑 Pegar chave grátis</a><button class="bot" id="aTestar">Testar</button></div>
    <p class="suave" id="aTesteRes"></p>
    <label class="campo"><span>Modelo</span><input type="text" id="aModelo" value="${esc(c.modelo)}"></label>
    <label class="campo"><span>Sobre a página (a IA usa para acertar o tom)</span><textarea id="aNicho" rows="3">${esc(c.nicho)}</textarea></label>
    <label class="campo"><span>Estilo das imagens das capas (em inglês)</span><textarea id="aEstImg" rows="2">${esc(c.estilo_imagem)}</textarea></label>
    <h2>Backup e programa do PC</h2>
    <div class="linha-bot"><button class="bot" id="aExp">⬇ Exportar backup</button><button class="bot" id="aImp">⬆ Importar backup</button></div>
    <button class="bot" id="aPC" style="width:100%">🖥 Importar do programa do PC</button>
    <p class="suave">Escolha os arquivos frases.csv, carrosseis.json e estado.json da pasta “conteudo” do programa do PC.</p>
    <h2>Instalar</h2>
    <p class="suave">No Chrome: menu ⋮ > “Adicionar à tela inicial” (ou “Instalar app”). Depois ele abre como um app.</p>
    <button class="bot perigo" id="aReset" style="width:100%;margin-top:18px">Apagar tudo e voltar ao conteúdo inicial</button>
    <div class="rodape-app"><a href="https://lukbrdev.github.io/" target="_blank" rel="noopener">Feito por LukBrDev</a></div>`;
  const on = (id, fn) => $("#" + id).addEventListener("input", fn);
  on("aArroba", (ev) => { S.estilo.arroba = ev.target.value.trim(); salvarEstilo(); atualizarChip(); });
  on("aTags", (ev) => { c.hashtags = ev.target.value.trim(); salvarCfg(); });
  on("aKey", (ev) => { c.gemini_key = ev.target.value.trim(); salvarCfg(); });
  on("aModelo", (ev) => { c.modelo = ev.target.value.trim(); salvarCfg(); });
  on("aNicho", (ev) => { c.nicho = ev.target.value.trim(); salvarCfg(); });
  on("aEstImg", (ev) => { c.estilo_imagem = ev.target.value.trim(); salvarCfg(); });
  $("#tela").querySelectorAll("[data-h]").forEach((el) => el.addEventListener("change", () => {
    const h = c.horarios[+el.dataset.h];
    h[el.dataset.c] = el.type === "checkbox" ? el.checked : el.value; salvarCfg();
  }));
  $("#aTestar").onclick = async () => {
    const r = $("#aTesteRes"); r.textContent = "Testando…"; r.className = "suave";
    try { const m = await testarIA(); r.textContent = `✅ Funcionando (modelo ${m}).`; r.className = "ok-txt"; }
    catch (e) { r.textContent = "❌ " + e.message; r.className = "erro-txt"; }
  };
  $("#aExp").onclick = exportarBackup;
  $("#aImp").onclick = () => escolherArquivo("application/json,.json", importarBackup);
  $("#aPC").onclick = () => escolherArquivo(".csv,.json,text/csv,application/json", importarDoPC, true);
  $("#aReset").onclick = async () => {
    if (!confirm("Apagar todos os posts, estilo e ajustes deste celular?")) return;
    for (const k of Object.values(CHAVE)) localStorage.removeItem(k);
    try { for (const k of await idbChaves()) await idbDel(k); } catch { /* ok */ }
    location.reload();
  };
}

// ========================================================== backup / importar
async function exportarBackup() {
  const imgs = {};
  try {
    for (const k of await idbChaves()) {
      const b = await idbGet(k);
      imgs[k] = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
    }
  } catch { /* sem imagens */ }
  const cfg = { ...S.cfg, gemini_key: "" };
  const json = JSON.stringify({ app: "estudio-de-frases", versao: 1, dados: S.dados, estilo: S.estilo, cfg, imagens: imgs });
  baixar([new File([json], `backup-estudio-${hojeStr()}.json`, { type: "application/json" })]);
  toast("Backup baixado (a chave da IA não vai junto).");
}

async function importarBackup(f) {
  try {
    const b = JSON.parse(await f.text());
    if (b.app !== "estudio-de-frases") throw new Error("arquivo não é um backup do Estúdio");
    for (const [k, url] of Object.entries(b.imagens || {})) await idbPut(k, await (await fetch(url)).blob());
    S.dados = b.dados; S.estilo = Object.assign({}, Motor.PADRAO, b.estilo);
    S.cfg = Object.assign({}, CFG_PADRAO, b.cfg, { gemini_key: S.cfg.gemini_key });
    salvarDados(); salvarEstilo(); salvarCfg(); atualizarChip(); toast("Backup importado."); irPara("posts");
  } catch (e) { toast("Não consegui importar: " + e.message); }
}

function lerCSV(txt) { // CSV com ; e aspas (formato do programa do PC)
  const linhas = []; let campo = "", linha = [], q = false;
  txt = txt.replace(/^﻿/, "");
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else q = false; } else campo += ch; }
    else if (ch === '"') q = true;
    else if (ch === ";") { linha.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && txt[i + 1] === "\n") i++; linha.push(campo); linhas.push(linha); linha = []; campo = ""; }
    else campo += ch;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  const [cab, ...resto] = linhas.filter((l) => l.some((c) => c.trim()));
  return resto.map((l) => Object.fromEntries(cab.map((c, k) => [c.trim(), l[k] ?? ""])));
}

async function importarDoPC(arquivos) {
  const msgs = [];
  for (const f of arquivos) {
    const txt = await f.text(), n = f.name.toLowerCase();
    try {
      if (n.endsWith(".csv")) {
        const fr = lerCSV(txt).filter((r) => r.frase).map((r) => {
          let estilo = {}; try { estilo = r.estilo ? JSON.parse(r.estilo) : {}; } catch { estilo = {}; }
          return { frase: r.frase, legenda: r.legenda || "", estilo, uid: r.uid || uidNovo(), postado: ["sim", "1", "true"].includes((r.postado || "").toLowerCase()) };
        });
        S.dados.frases = fr; msgs.push(`${fr.length} frases`);
      } else if (n.includes("carross")) {
        const ca = JSON.parse(txt).map((c) => ({ ...c, imagem: "", estilo: c.estilo || {}, uid: c.uid || uidNovo() }));
        S.dados.carrosseis = ca; msgs.push(`${ca.length} carrosséis`);
      } else if (n.includes("estado")) {
        const d = JSON.parse(txt);
        const est = d.estilo || {};
        if (est.imagem_fundo && !String(est.imagem_fundo).startsWith("idb:")) est.imagem_fundo = "";
        if (est.logo && !IMAGENS_DO_APP.includes(est.logo)) est.logo = "marca-dagua.png";
        S.estilo = Object.assign({}, Motor.PADRAO, est);
        if (d.hashtags) S.cfg.hashtags = d.hashtags;
        msgs.push("estilo");
      }
    } catch (e) { msgs.push(`erro em ${f.name}`); }
  }
  salvarDados(); salvarEstilo(); salvarCfg(); atualizarChip();
  toast(msgs.length ? "Importado: " + msgs.join(", ") + ". As imagens das capas não vêm do PC." : "Nenhum arquivo reconhecido.");
  irPara("posts");
}

// ==================================================================== IA
class ErroIA extends Error {}
async function gemini(prompt, jsonSaida = true) {
  const chave = (S.cfg.gemini_key || "").trim();
  if (!chave) throw new ErroIA("Coloque sua chave grátis do Gemini em Ajustes.");
  const corpo = { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 1 } };
  if (jsonSaida) corpo.generationConfig.responseMimeType = "application/json";
  const modelos = [...new Set([S.cfg._modelo_ok, S.cfg.modelo, ...MODELOS_RESERVA].filter(Boolean))];
  let ultimo = "";
  for (const m of modelos) {
    for (let t = 0; t < 2; t++) {
      let r;
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
          { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": chave }, body: JSON.stringify(corpo) });
      } catch { throw new ErroIA("Sem conexão com a IA. Verifique a internet."); }
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        S.cfg._modelo_ok = m; salvarCfg();
        const partes = j?.candidates?.[0]?.content?.parts || [];
        const txt = partes.filter((p) => !p.thought).map((p) => p.text || "").join("");
        if (!txt) throw new ErroIA("A IA não devolveu texto. Tente outro tema.");
        return txt;
      }
      const msg = j?.error?.message || `erro ${r.status}`;
      ultimo = `${r.status}: ${msg}`;
      if (r.status === 401 || r.status === 403 || (r.status === 400 && /api key/i.test(msg))) throw new ErroIA("Chave da IA inválida. Confira em Ajustes. (" + msg + ")");
      if (r.status >= 500 && t === 0) { await new Promise((ok) => setTimeout(ok, 2500)); continue; }
      break;
    }
  }
  throw new ErroIA("Nenhum modelo do Gemini respondeu. Último erro: " + ultimo);
}

function extrairJSON(txt) {
  let t = txt.trim().replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try { return JSON.parse(t); } catch { /* tenta recortar */ }
  const i = Math.min(...["{", "["].map((c) => t.indexOf(c)).filter((x) => x >= 0)), f = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (i >= 0 && f > i) { try { return JSON.parse(t.slice(i, f + 1)); } catch { /* falhou */ } }
  throw new ErroIA("A IA respondeu num formato inesperado. Tente de novo.");
}

async function testarIA() {
  const j = extrairJSON(await gemini('Responda só com este JSON: {"ok": true}'));
  if (!j.ok) throw new ErroIA("resposta inesperada");
  return S.cfg._modelo_ok;
}

const REGRAS = `Regras obrigatórias:
- Português do Brasil, linguagem simples e humana, sem clichês de coach.
- Conteúdo 100% original. Não cite frases de pessoas famosas, não use personagens de filmes/desenhos/marcas e não fale de pessoas reais.
- Nada de promessas de dinheiro fácil, cura ou conselhos médicos.
- Não use hashtags nem emojis nos textos.`;
function evitar(lista) {
  return lista.length ? `\nJá existem estes posts na página, NÃO repita temas nem ideias parecidas:\n${lista.slice(-40).map((x) => "- " + x).join("\n")}\n` : "";
}

async function iaCarrosseis(qtd, slides, tema, tom) {
  const temaTxt = tema.trim() ? `Tema pedido: "${tema}". Se for mais de um carrossel, faça ângulos diferentes desse tema.` : "Escolha você temas que viralizam (geram salvamentos e compartilhamentos).";
  const prompt = `Você é roteirista de uma página brasileira de Instagram com milhões de seguidores.
Sobre a página: ${S.cfg.nicho}

Crie ${qtd} carrossel(éis) para o feed. Tom: ${tom}.
${temaTxt}
${evitar(S.dados.carrosseis.map((c) => c.capa))}
Cada carrossel tem:
- "capa": título chamativo em CAIXA ALTA, até 60 caracteres, terminando com ponto. Use ganchos como listas ("7 SINAIS DE…"), curiosidade ou provocação.
- "slides": exatamente ${slides} itens, cada um [título curto até 45 caracteres, texto de 1 a 2 frases até 140 caracteres]. Se a capa prometer um número, a quantidade de slides deve bater.
- "final": pergunta curta que puxe comentários.
- "legenda": uma parábola ou mini-história ORIGINAL de 4 a 7 frases ligada ao tema, uma linha de reflexão e uma chamada para salvar/compartilhar. Use \\n\\n entre parágrafos.
- "prompt_imagem": descrição EM INGLÊS de uma cena simbólica e marcante para a capa (pessoa de costas, metáfora visual, sem rostos famosos, sem texto na imagem). Só a cena, sem estilo.
- "id": slug curto em minúsculas com hífens.

${REGRAS}

Responda APENAS com JSON válido: {"carrosseis": [{"id": "...", "capa": "...", "slides": [["...", "..."]], "final": "...", "legenda": "...", "prompt_imagem": "..."}]}`;
  const d = extrairJSON(await gemini(prompt));
  const itens = Array.isArray(d) ? d : d.carrosseis;
  const out = (itens || []).map((c) => ({
    id: String(c.id || "carrossel"), capa: String(c.capa || "").toUpperCase(), imagem: "",
    prompt_imagem: `${String(c.prompt_imagem || "").trim()}, ${S.cfg.estilo_imagem}`.replace(/^, /, ""),
    slides: (c.slides || []).filter((s) => Array.isArray(s) && s.length >= 2).map((s) => [String(s[0]), String(s[1])]).slice(0, 8),
    final: String(c.final || ""), legenda: String(c.legenda || "").replace(/\\n/g, "\n"), estilo: {}, uid: uidNovo(),
  })).filter((c) => c.slides.length);
  if (!out.length) throw new ErroIA("A IA não devolveu carrosséis completos. Tente de novo.");
  return out;
}

async function iaFrases(qtd, tema, tom) {
  const prompt = `Você escreve frases curtas para uma página brasileira de Instagram de muito sucesso.
Sobre a página: ${S.cfg.nicho}

Crie ${qtd} frases ORIGINAIS. Tom: ${tom}. ${tema.trim() ? `Tema: "${tema}".` : "Temas variados que geram identificação."}
${evitar(S.dados.frases.map((f) => f.frase))}
Cada item tem:
- "frase": de 8 a 25 palavras, forte, que dê vontade de repostar. Quebre em 2 a 4 linhas usando " / " (espaço, barra, espaço), com no máximo 22 caracteres por linha.
  Exemplo: "Pense o que quiser / sobre mim. / A opinião é sua, / a realidade é minha."
- "legenda": 1 a 2 frases complementando a ideia + uma chamada (marque alguém, salve, comente).

${REGRAS}

Responda APENAS com JSON válido: {"frases": [{"frase": "...", "legenda": "..."}]}`;
  const d = extrairJSON(await gemini(prompt));
  const out = ((Array.isArray(d) ? d : d.frases) || []).filter((f) => f && String(f.frase || "").trim())
    .map((f) => ({ frase: String(f.frase).trim(), legenda: String(f.legenda || "").trim(), estilo: {}, uid: uidNovo() }));
  if (!out.length) throw new ErroIA("A IA não devolveu frases. Tente de novo.");
  return out;
}

let ultimaImg = 0;
async function iaImagem(prompt) {
  const espera = 16000 - (Date.now() - ultimaImg);
  if (espera > 0) await new Promise((ok) => setTimeout(ok, espera));
  const [W, H] = Motor.tamanho(S.estilo);
  const p = new URLSearchParams({ width: W, height: Math.max(W, Math.floor(H * 0.78)), nologo: "true", model: "flux", seed: Math.floor(Math.random() * 1e7) });
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 900))}?${p}`;
  let erro = "";
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch(url);
      if (r.ok) {
        const blob = await r.blob();
        if (!blob.type.startsWith("image/")) throw new Error("resposta não é imagem");
        ultimaImg = Date.now();
        return await guardarImagem(blob);
      }
      erro = `erro ${r.status}`;
    } catch (e) { erro = e.message; }
    await new Promise((ok) => setTimeout(ok, 16000 * (t + 1)));
  }
  throw new ErroIA("Não consegui gerar a imagem (" + erro + "). Tente de novo ou escolha da galeria.");
}

async function gerarImagemCapa(i) {
  const c = S.dados.carrosseis[i];
  const prompt = (c.prompt_imagem || "").trim();
  if (!prompt) return toast("Escreva a cena da imagem no campo abaixo da capa.");
  if (S.ocupado) return toast("Aguarde: a IA ainda está trabalhando.");
  S.ocupado = true; toast("Gerando a imagem da capa… (10 a 30 segundos)", null, null, 0);
  try { c.imagem = await iaImagem(prompt); salvarDados(); toast("Imagem gerada. Não gostou? Toque de novo."); if (S.ed) desenharEditor(); }
  catch (e) { toast(e.message); }
  finally { S.ocupado = false; }
}

function abrirIA(tipo) {
  const f = $("#folhaIA");
  f.hidden = false; document.body.style.overflow = "hidden"; history.pushState({ ia: true }, "");
  f.innerHTML = `
    <div class="folha-topo"><button class="icone" id="iVoltar">‹</button><div class="t">✨ Gerar com IA</div></div>
    <div class="folha-corpo">
      ${S.cfg.gemini_key ? "" : `<p class="erro-txt">Coloque sua chave grátis do Gemini em Ajustes primeiro.</p>`}
      <div class="seg"><button data-t="carrossel" class="${tipo === "carrossel" ? "ativo" : ""}">Carrosséis</button><button data-t="frase" class="${tipo === "frase" ? "ativo" : ""}">Frases</button></div>
      <label class="campo"><span>Tema (deixe vazio para a IA escolher)</span><input type="text" id="iTema" placeholder="ansiedade, disciplina, fé, recomeço…"></label>
      <label class="campo"><span>Tom</span><select id="iTom">${TONS.map((t) => `<option>${t}</option>`).join("")}</select></label>
      <div class="grade2"><label class="campo"><span>Quantidade</span><input type="number" id="iQtd" min="1" max="30" value="${tipo === "frase" ? 10 : 1}"></label>
        <label class="campo" id="iSlWrap"><span>Slides por carrossel</span><input type="number" id="iSl" min="4" max="8" value="7"></label></div>
      <label class="chave" id="iImgWrap"><span>Gerar a imagem da capa (grátis, ~20 s cada)</span><input type="checkbox" id="iImg" checked></label>
      <p class="suave" id="iStatus"></p><div class="progresso" id="iProg" hidden><i></i></div>
      <button class="bot acento" id="iGerar" style="width:100%;margin-top:8px">✨ Gerar</button>
    </div>`;
  let t = tipo;
  const ajustar = () => {
    f.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("ativo", b.dataset.t === t));
    $("#iSlWrap").hidden = t === "frase"; $("#iImgWrap").hidden = t === "frase";
    $("#iQtd").max = t === "frase" ? 30 : 5;
  };
  f.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => { t = b.dataset.t; $("#iQtd").value = t === "frase" ? 10 : 1; ajustar(); }));
  ajustar();
  $("#iVoltar").onclick = () => history.back();
  $("#iGerar").onclick = async () => {
    if (S.ocupado) return;
    const st = $("#iStatus"), pr = $("#iProg"), bt = $("#iGerar");
    const qtd = Math.max(1, Math.min(t === "frase" ? 30 : 5, +$("#iQtd").value || 1));
    const sl = Math.max(4, Math.min(8, +$("#iSl").value || 7));
    S.ocupado = true; bt.disabled = true; pr.hidden = false; st.className = "suave";
    try {
      if (t === "frase") {
        st.textContent = `Escrevendo ${qtd} frases…`;
        const novas = await iaFrases(qtd, $("#iTema").value, $("#iTom").value);
        S.dados.frases.push(...novas); salvarDados();
        st.textContent = `✅ ${novas.length} frases novas no fim da lista.`;
      } else {
        st.textContent = `Escrevendo ${qtd} carrossel(éis)… (20 a 40 segundos)`;
        const novos = await iaCarrosseis(qtd, sl, $("#iTema").value, $("#iTom").value);
        S.dados.carrosseis.push(...novos); salvarDados();
        const avisos = [];
        if ($("#iImg").checked) for (const [k, c] of novos.entries()) {
          st.textContent = `Gerando imagem da capa ${k + 1} de ${novos.length}…`;
          try { c.imagem = await iaImagem(c.prompt_imagem); salvarDados(); } catch (e) { avisos.push(`Capa ${k + 1}: ${e.message}`); }
        }
        st.textContent = `✅ ${novos.length} carrossel(éis) criado(s).` + (avisos.length ? " ⚠ " + avisos.join(" ") : "");
      }
      S.sub = t; st.className = "ok-txt";
    } catch (e) { st.textContent = "❌ " + e.message; st.className = "erro-txt"; }
    finally { S.ocupado = false; bt.disabled = false; pr.hidden = true; }
  };
}
function fecharIA() { $("#folhaIA").hidden = true; document.body.style.overflow = S.ed ? "hidden" : ""; if (!S.ed) irPara(S.aba); }

iniciar();
