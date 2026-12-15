/* Estúdio de Frases — motor de desenho (porta do motor.py do programa do PC). */
"use strict";

const Motor = (() => {
  const FONTES = {
    "Poppins Bold": "Poppins-Bold.ttf",
    "Poppins Medium": "Poppins-Medium.ttf",
    "Poppins Regular": "Poppins-Regular.ttf",
    "Anton Regular": "Anton-Regular.ttf",
    "Archivo Black Regular": "ArchivoBlack-Regular.ttf",
    "Crimson Text Bold": "CrimsonText-Bold.ttf",
    "Crimson Text Regular": "CrimsonText-Regular.ttf",
    "Fira Sans Black": "FiraSans-Black.ttf",
    "Fira Sans Regular": "FiraSans-Regular.ttf",
    "Cardo Bold": "Cardo-Bold.ttf",
    "Comic Relief Bold": "ComicRelief-Bold.ttf",
  };

  const FORMATOS = {
    "Feed 4:5 (1080x1350)": [1080, 1350],
    "Quadrado 1:1 (1080x1080)": [1080, 1080],
    "Story/Reels 9:16 (1080x1920)": [1080, 1920],
  };

  const ASPAS = {
    "“ ”  (curvas)": ["“", "”"],
    "« »  (angulares)": ["«", "»"],
    "\" \"  (retas)": ['"', '"'],
    "„ “  (baixa/alta)": ["„", "“"],
  };

  const POSICOES_LOGO = ["topo-direita", "topo-centro", "topo-esquerda", "rodapé-direita",
    "rodapé-esquerda", "centro (marca d'água)", "nenhum"];
  const CORES_LOGO = ["original", "branco", "preto"];

  const PADRAO = {
    formato: "Feed 4:5 (1080x1350)",
    cor_fundo: "#000000", cor_texto: "#FFFFFF", cor_aspas: "#F2C94C", cor_destaque: "#F2C94C",
    cor_secundario: "#D9D9D9", cor_rodape: "#9A9A9A",
    fonte_texto: "Poppins Bold", fonte_titulo: "Anton Regular", fonte_corpo: "Poppins Regular",
    fonte_aspas: "Poppins Bold",
    tamanho_max: 84, tamanho_aspas: 100, alinhamento: "esquerda", mostrar_aspas: true,
    tipo_aspas: "“ ”  (curvas)", caixa_alta: false, margem: 120, entrelinha: 120,
    imagem_fundo: "", escurecer_fundo: 55,
    arroba: "@silencioeresultado", mostrar_arroba: true,
    logo: "marca-dagua.png", posicao_logo: "topo-direita", tamanho_logo: 90, opacidade_logo: 60,
    cor_logo: "original",
  };

  const TEMAS = {
    "Clássico preto e dourado": {},
    "Minimalista branco": { cor_fundo: "#FFFFFF", cor_texto: "#111111", cor_aspas: "#111111", cor_destaque: "#111111", cor_secundario: "#444444", cor_rodape: "#888888", fonte_texto: "Poppins Medium", fonte_aspas: "Poppins Bold", cor_logo: "preto" },
    "Noite azul": { cor_fundo: "#0B1A33", cor_texto: "#FFFFFF", cor_aspas: "#5AC8FA", cor_destaque: "#5AC8FA", cor_secundario: "#C9D6EA", cor_rodape: "#7F93B5", fonte_texto: "Fira Sans Black", fonte_aspas: "Fira Sans Black" },
    "Bege elegante": { cor_fundo: "#F5EFE6", cor_texto: "#2B2B2B", cor_aspas: "#B5651D", cor_destaque: "#B5651D", cor_secundario: "#4A4A4A", cor_rodape: "#8A7A6A", fonte_texto: "Crimson Text Bold", fonte_aspas: "Crimson Text Bold", fonte_corpo: "Crimson Text Regular", alinhamento: "centro", tamanho_aspas: 150, cor_logo: "preto" },
    "Verde esperança": { cor_fundo: "#0F2A1F", cor_texto: "#F1F7F3", cor_aspas: "#7BD389", cor_destaque: "#7BD389", cor_secundario: "#CFE3D6", cor_rodape: "#7E9C8A" },
    "Impacto vermelho": { cor_fundo: "#111111", cor_texto: "#FFFFFF", cor_aspas: "#E63946", cor_destaque: "#E63946", cor_secundario: "#DDDDDD", cor_rodape: "#999999", fonte_texto: "Archivo Black Regular", fonte_aspas: "Archivo Black Regular", caixa_alta: true, alinhamento: "centro" },
  };
  const CHAVES_PAGINA = ["arroba", "logo", "mostrar_arroba"];

  // ------------------------------------------------------------- fontes
  const carregadas = new Set();
  function nomeFonte(n) { return FONTES[n] ? n : "Poppins Bold"; }
  async function carregarFonte(n) {
    n = nomeFonte(n);
    if (carregadas.has(n)) return;
    const f = new FontFace(n, `url(fontes/${FONTES[n]})`);
    await f.load();
    document.fonts.add(f);
    carregadas.add(n);
  }
  function fontesDoEstilo(e) {
    return [e.fonte_texto, e.fonte_titulo, e.fonte_corpo, e.fonte_aspas].map(nomeFonte);
  }
  async function prepararFontes(e) { await Promise.all(fontesDoEstilo(e).map(carregarFonte)); }
  const css = (n, t) => `${Math.round(t)}px "${nomeFonte(n)}"`;

  // ------------------------------------------------------------ imagens
  // Imagens já carregadas (ImageBitmap/HTMLImageElement) por nome. O app preenche isso.
  const imagens = new Map();

  function mesclar(...es) { return Object.assign({}, PADRAO, ...es.filter(Boolean)); }
  function tamanho(e) { return FORMATOS[e.formato] || [1080, 1350]; }
  function arroba(e) {
    const a = String(e.arroba || "").trim();
    return !a || a.startsWith("@") ? a : "@" + a;
  }
  const caixa = (t, e) => (e.caixa_alta ? t.toUpperCase() : t);

  function quebrar(ctx, texto, maxW) {
    const linhas = [];
    for (const parte of texto.split("/")) {
      let cur = "";
      for (const w of parte.trim().split(/\s+/).filter(Boolean)) {
        const t = (cur + " " + w).trim();
        if (ctx.measureText(t).width <= maxW || !cur) cur = t;
        else { linhas.push(cur); cur = w; }
      }
      if (cur) linhas.push(cur);
    }
    return linhas;
  }

  // Maior fonte em que o texto cabe; primeiro tenta manter cada trecho " / " numa linha.
  function ajustar(ctx, texto, fonte, maxW, maxH, inicio, minimo, esp = 1.2) {
    inicio = Math.round(inicio); minimo = Math.round(minimo);
    const partes = texto.split("/").filter((p) => p.trim()).length;
    if (partes > 1) {
      for (let t = inicio; t >= Math.max(minimo, Math.floor(inicio * 0.7)); t -= 2) {
        ctx.font = css(fonte, t);
        const ls = quebrar(ctx, texto, maxW), lh = Math.floor(t * esp);
        if (ls.length === partes && ls.length * lh <= maxH) return { t, linhas: ls, lh };
      }
      texto = texto.split("/").map((p) => p.trim()).join(" ");
    }
    for (let t = inicio; t >= minimo; t -= 2) {
      ctx.font = css(fonte, t);
      const ls = quebrar(ctx, texto, maxW), lh = Math.floor(t * esp);
      if (ls.length * lh <= maxH && ls.every((l) => ctx.measureText(l).width <= maxW)) return { t, linhas: ls, lh };
    }
    ctx.font = css(fonte, minimo);
    return { t: minimo, linhas: quebrar(ctx, texto, maxW), lh: Math.floor(minimo * esp) };
  }

  // Escreve com o topo do texto (ascendente) em y, como o anchor "a" do Pillow.
  function texto(ctx, t, x, y, fonte, tam, cor, alin = "esquerda") {
    ctx.font = css(fonte, tam);
    ctx.fillStyle = cor;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = { esquerda: "left", centro: "center", direita: "right" }[alin] || "left";
    const asc = ctx.measureText("Hg").fontBoundingBoxAscent || tam * 0.93;
    ctx.fillText(t, x, y + asc);
  }

  function novaTela(W, H) {
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    return c;
  }

  function cobrir(ctx, img, x, y, w, h) { // como ImageOps.fit: corta centralizado
    const iw = img.width, ih = img.height, esc = Math.max(w / iw, h / ih);
    const sw = w / esc, sh = h / esc;
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  }

  function fundo(ctx, e, imagem = null, soTopo = false) {
    const [W, H] = tamanho(e);
    ctx.fillStyle = e.cor_fundo;
    ctx.fillRect(0, 0, W, H);
    const nome = imagem !== null ? imagem : e.imagem_fundo;
    const img = nome && imagens.get(nome);
    if (!img) return;
    const esc = Number(e.escurecer_fundo || 0) / 100;
    if (soTopo) {
      const alt = Math.floor(H * 0.78);
      cobrir(ctx, img, 0, 0, W, alt);
      if (esc > 0) { ctx.globalAlpha = esc * 0.6; ctx.fillStyle = e.cor_fundo; ctx.fillRect(0, 0, W, alt); ctx.globalAlpha = 1; }
      const g = ctx.createLinearGradient(0, alt * (150 / 255), 0, alt);
      g.addColorStop(0, hexA(e.cor_fundo, 0));
      g.addColorStop(1, hexA(e.cor_fundo, 1));
      ctx.fillStyle = g;
      ctx.fillRect(0, alt * (150 / 255) - 1, W, alt - alt * (150 / 255) + 2);
    } else {
      cobrir(ctx, img, 0, 0, W, H);
      if (esc > 0) { ctx.globalAlpha = esc; ctx.fillStyle = e.cor_fundo; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    }
  }

  function hexA(hex, a) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  // ---------------------------------------------------------------- logo
  function logoPronto(e, lado, opacidade = null) {
    const img = e.logo && imagens.get(e.logo);
    if (!img) return null;
    const esc = Math.min(lado / img.width, lado / img.height, 1e9);
    const w = Math.max(1, Math.round(img.width * esc)), h = Math.max(1, Math.round(img.height * esc));
    const c = novaTela(w, h), x = c.getContext("2d");
    x.imageSmoothingQuality = "high";
    x.drawImage(img, 0, 0, w, h);
    if (e.cor_logo === "branco" || e.cor_logo === "preto") {
      x.globalCompositeOperation = "source-in";
      x.fillStyle = e.cor_logo === "branco" ? "#FFFFFF" : "#000000";
      x.fillRect(0, 0, w, h);
    }
    const op = opacidade === null ? Number(e.opacidade_logo ?? 100) : opacidade;
    return { canvas: c, w, h, alpha: Math.max(0, Math.min(100, op)) / 100 };
  }

  function colar(ctx, lg, x, y) {
    ctx.globalAlpha = lg.alpha;
    ctx.drawImage(lg.canvas, Math.round(x), Math.round(y));
    ctx.globalAlpha = 1;
  }

  function desenharLogo(ctx, e, x, y, lado, opacidade = null) { // centro horizontal x, topo y
    const lg = logoPronto(e, lado, opacidade);
    if (!lg) return false;
    colar(ctx, lg, x - lg.w / 2, y);
    return true;
  }

  function logoCanto(ctx, e) {
    const [W, H] = tamanho(e);
    const pos = e.posicao_logo || "topo-direita";
    if (pos === "nenhum") return;
    const lg = logoPronto(e, Number(e.tamanho_logo || 110));
    if (!lg) return;
    const m = 50;
    const xs = { esquerda: m, centro: (W - lg.w) / 2, direita: W - m - lg.w };
    let x, y;
    if (pos.startsWith("topo-")) { x = xs[pos.slice(5)] ?? xs.direita; y = m; }
    else if (pos.startsWith("rodapé-")) { x = xs[pos.slice(7)] ?? xs.direita; y = H - m - lg.h; }
    else if (pos.startsWith("centro")) { x = (W - lg.w) / 2; y = (H - lg.h) / 2; }
    else return;
    colar(ctx, lg, x, y);
  }

  function rodape(ctx, e, extra = "") {
    const [W, H] = tamanho(e);
    if (!e.mostrar_arroba && !extra) return;
    const t = ((e.mostrar_arroba ? arroba(e) : "") + (extra ? "   " + extra : "")).trim();
    ctx.font = css(e.fonte_corpo, 26);
    ctx.fillStyle = e.cor_rodape;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(t, W / 2, H - 70);
  }

  function xAlin(e, W) {
    const m = Number(e.margem);
    return { esquerda: m, centro: W / 2, direita: W - m }[e.alinhamento] ?? m;
  }

  // ---------------------------------------------------------------- frase
  function frase(txt, e) {
    const [W, H] = tamanho(e);
    const c = novaTela(W, H), ctx = c.getContext("2d");
    fundo(ctx, e);
    const m = Number(e.margem);
    const boxW = W - 2 * m, boxH = Math.floor(H * 0.5);
    const esp = Number(e.entrelinha) / 100;
    const r = ajustar(ctx, caixa(txt, e), e.fonte_texto, boxW, boxH, Number(e.tamanho_max), 28, esp);
    const total = r.linhas.length * r.lh;
    const topo = Math.floor((H - total) / 2);
    const x = xAlin(e, W);
    r.linhas.forEach((l, i) => texto(ctx, l, x, topo + i * r.lh, e.fonte_texto, r.t, e.cor_texto, e.alinhamento));

    if (e.mostrar_aspas) {
      const [abre, fecha] = ASPAS[e.tipo_aspas] || ["“", "”"];
      ctx.font = css(e.fonte_texto, r.t);
      const maxw = Math.max(0, ...r.linhas.map((l) => ctx.measureText(l).width));
      ctx.font = css(e.fonte_aspas, Number(e.tamanho_aspas));
      ctx.fillStyle = e.cor_aspas;
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      // abertura: base do desenho 25px acima do texto
      let mt = ctx.measureText(abre);
      let gw = mt.actualBoundingBoxRight + mt.actualBoundingBoxLeft;
      let xa = e.alinhamento === "esquerda" ? m : e.alinhamento === "centro" ? W / 2 - gw / 2 : W - m - maxw;
      ctx.fillText(abre, xa + mt.actualBoundingBoxLeft, topo - 25 - mt.actualBoundingBoxDescent);
      // fechamento: topo do desenho 25px abaixo do texto, alinhado ao fim do bloco
      mt = ctx.measureText(fecha);
      gw = mt.actualBoundingBoxRight + mt.actualBoundingBoxLeft;
      const xd = e.alinhamento === "esquerda" ? m + maxw : e.alinhamento === "centro" ? W / 2 + gw / 2 : W - m;
      ctx.fillText(fecha, xd - mt.actualBoundingBoxRight, topo + total + 25 + mt.actualBoundingBoxAscent);
    }
    logoCanto(ctx, e);
    rodape(ctx, e);
    return c;
  }

  // ----------------------------------------------------------- carrossel
  function capa(car, e) {
    const [W, H] = tamanho(e);
    const c = novaTela(W, H), ctx = c.getContext("2d");
    fundo(ctx, e, car.imagem || "", true);
    const r = ajustar(ctx, String(car.capa || "").toUpperCase(), e.fonte_titulo, W - 160, Math.floor(H * 0.25), 118, 50, 1.16);
    const topo = H - 140 - r.linhas.length * r.lh;
    const y = topo - 60;
    ctx.strokeStyle = e.cor_texto; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(150, y); ctx.lineTo(W / 2 - 60, y); ctx.moveTo(W / 2 + 60, y); ctx.lineTo(W - 150, y); ctx.stroke();
    if (!desenharLogo(ctx, e, W / 2, y - 40, 80, 100)) {
      ctx.fillStyle = e.cor_destaque; ctx.beginPath(); ctx.arc(W / 2, y, 10, 0, Math.PI * 2); ctx.fill();
    }
    r.linhas.forEach((l, i) => texto(ctx, l, W / 2, topo + i * r.lh, e.fonte_titulo, r.t, e.cor_texto, "centro"));
    ctx.font = css(e.fonte_texto, 30); ctx.fillStyle = e.cor_texto; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("ARRASTE PARA O LADO >>>", W / 2, H - 75);
    return c;
  }

  function slide(titulo, txt, num, total, e) {
    const [W, H] = tamanho(e);
    const c = novaTela(W, H), ctx = c.getContext("2d");
    fundo(ctx, e);
    const logoDir = e.posicao_logo === "topo-direita" && e.logo && imagens.get(e.logo);
    ctx.font = css(e.fonte_corpo, 28); ctx.fillStyle = e.cor_rodape; ctx.textBaseline = "top";
    ctx.textAlign = logoDir ? "left" : "right";
    ctx.fillText(`${String(num).padStart(2, "0")}/${String(total).padStart(2, "0")}`, logoDir ? 70 : W - 70, 70);
    const m = Math.max(80, Number(e.margem) - 10);
    const esp = Number(e.entrelinha) / 100;
    const rt = ajustar(ctx, caixa(titulo, e), e.fonte_texto, W - 2 * m, Math.floor(H * 0.28), Math.min(78, Number(e.tamanho_max)), 40, Math.max(1.05, esp - 0.05));
    const rb = ajustar(ctx, txt, e.fonte_corpo, W - 2 * m, Math.floor(H * 0.28), 50, 28, esp + 0.15);
    const bloco = rt.linhas.length * rt.lh + 60 + rb.linhas.length * rb.lh;
    let y = Math.floor((H - bloco) / 2);
    const x = { esquerda: m, centro: W / 2, direita: W - m }[e.alinhamento] ?? m;
    const bx = { esquerda: m, centro: W / 2 - 45, direita: W - m - 90 }[e.alinhamento] ?? m;
    ctx.fillStyle = e.cor_destaque; ctx.fillRect(bx, y - 50, 90, 8);
    for (const l of rt.linhas) { texto(ctx, l, x, y, e.fonte_texto, rt.t, e.cor_texto, e.alinhamento); y += rt.lh; }
    y += 60;
    for (const l of rb.linhas) { texto(ctx, l, x, y, e.fonte_corpo, rb.t, e.cor_secundario, e.alinhamento); y += rb.lh; }
    logoCanto(ctx, e);
    rodape(ctx, e, num < total ? ">>>" : "");
    return c;
  }

  function final(car, total, e) {
    const [W, H] = tamanho(e);
    const c = novaTela(W, H), ctx = c.getContext("2d");
    fundo(ctx, e);
    const r = ajustar(ctx, caixa(car.final || "", e), e.fonte_texto, W - 220, Math.floor(H * 0.3), 72, 36, 1.2);
    let y = Math.floor((H - r.linhas.length * r.lh) / 2) - 80;
    for (const l of r.linhas) { texto(ctx, l, W / 2, y, e.fonte_texto, r.t, e.cor_texto, "centro"); y += r.lh; }
    y += 70;
    texto(ctx, "SALVE  •  COMPARTILHE  •  COMENTE", W / 2, y, e.fonte_texto, 30, e.cor_destaque, "centro");
    if (e.mostrar_arroba) texto(ctx, `Siga ${arroba(e)} para mais`, W / 2, y + 90, e.fonte_corpo, 34, e.cor_rodape, "centro");
    desenharLogo(ctx, e, W / 2, 120, 120, 100);
    return c;
  }

  const totalSlides = (car) => (car.slides || []).length + 2;

  function carrosselSlide(car, i, e) {
    const total = totalSlides(car);
    if (i <= 0) return capa(car, e);
    if (i >= total - 1) return final(car, total, e);
    const [t, x] = car.slides[i - 1];
    return slide(t, x, i + 1, total, e);
  }

  return {
    FONTES, FORMATOS, ASPAS, POSICOES_LOGO, CORES_LOGO, PADRAO, TEMAS, CHAVES_PAGINA, imagens,
    mesclar, tamanho, arroba, prepararFontes, carregarFonte, frase, carrosselSlide, totalSlides,
  };
})();
