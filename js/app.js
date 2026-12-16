  /* ---------- 6. Modo: tempo real ---------- */
  function desenhaTempo(g, fs, agora) {
    const bw = (g.pw / CANAIS.length) * 0.62;

    agora.forEach(function (v, i) {
      const x = fs.px(i) - bw / 2;
      const yBase = fs.py(Math.max(BASE[i], ESC.min));
      const yTopo = fs.py(Math.max(v, ESC.min));
      const enviesado = v < BASE[i] - limiarDb() / 2;
      ctx.fillStyle = enviesado ? g.corAlerta : g.corLinha;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, yTopo, bw, Math.max(1, yBase - yTopo));
      ctx.globalAlpha = 1;
    });

    ctx.beginPath();
    BASE.forEach(function (v, i) {
      const y = fs.py(v);
      if (i === 0) { ctx.moveTo(fs.px(i), y); } else { ctx.lineTo(fs.px(i), y); }
    });
    ctx.strokeStyle = g.corBase;
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    const j = agora.indexOf(Math.max.apply(null, agora));
    ctx.fillStyle = g.corTexto;
    ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(Math.round(agora[j]) + " dBm", fs.px(j), fs.py(agora[j]) - 6);
  }

  /* ---------- 7. Modo: manter pico ---------- */
  function desenhaPico(g, fs, agora) {
    const bw = (g.pw / CANAIS.length) * 0.62;

    agora.forEach(function (v, i) {
      const x = fs.px(i) - bw / 2;
      const yBase = fs.py(Math.max(BASE[i], ESC.min));
      const yTopo = fs.py(Math.max(v, ESC.min));
      ctx.fillStyle = g.corLinha;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(x, yTopo, bw, Math.max(1, yBase - yTopo));
      ctx.globalAlpha = 1;
    });

    ctx.beginPath();
    estado.pico.forEach(function (v, i) {
      const y = fs.py(v);
      if (i === 0) { ctx.moveTo(fs.px(i), y); } else { ctx.lineTo(fs.px(i), y); }
    });
    ctx.strokeStyle = g.corLinha;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.stroke();

    ctx.beginPath();
    BASE.forEach(function (v, i) {
      const y = fs.py(v);
      if (i === 0) { ctx.moveTo(fs.px(i), y); } else { ctx.lineTo(fs.px(i), y); }
    });
    ctx.strokeStyle = g.corBase;
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    const j = estado.pico.indexOf(Math.max.apply(null, estado.pico));
    ctx.fillStyle = g.corLinha;
    ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("pico " + Math.round(estado.pico[j]) + " dBm", fs.px(j), fs.py(estado.pico[j]) - 6);
  }

  /* ---------- 8. Modo: cascata ---------- */
  function desenhaCascata(g, fs) {
    const alturaLinha = Math.max(3, g.ph / LINHAS_CASCATA);

    estado.cascata.forEach(function (linha, k) {
      const y = ESC.topo + g.ph - (estado.cascata.length - k) * alturaLinha;
      linha.forEach(function (v, i) {
        const t = pct(v);
        const r = Math.round(255 * Math.min(1, t * 1.9));
        const gg = Math.round(255 * Math.min(1, Math.max(0, t * 1.6 - 0.35)));
        const b = Math.round(255 * Math.max(0, 1 - t * 2.1));
        ctx.fillStyle = "rgb(" + r + "," + gg + "," + b + ")";
        ctx.fillRect(fs.px(i) - g.pw / CANAIS.length / 2, y - alturaLinha + 1,
                     g.pw / CANAIS.length + 0.5, alturaLinha - 1);
      });
    });

    ctx.fillStyle = g.corTexto;
    ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("mais recente ↓", ESC.esq + 4, ESC.topo + 2);
    ctx.fillText("mais antigo ↑", ESC.esq + 4, ESC.topo + g.ph - 16);
  }

  /* ---------- 9. Modo: ondas circulares ---------- */
  /* Treze arcos rodeiam o roteador, um por canal, com a espessura no nível
     daquele canal. Cada leitura dispara um pulso radial. Os pontos são as
     assinaturas detectadas, no raio correspondente ao dB medido. */

  /* paleta do espectro: 13 matizes do ciano ao magenta */
  function corCanal(i, n) {
    var h = 190 + (i / (n - 1)) * 130;          // 190° (ciano) -> 320° (magenta)
    return "hsl(" + h.toFixed(1) + ", 92%, 62%)";
  }

  var PALETA = CANAIS.map(function (_, i) { return corCanal(i, CANAIS.length); });

  /* dB ideal: o ponto de operação saudável do enlace. */
  var DB_IDEAL = -55;
  var DB_PISO = -72;                            // abaixo disto, é ruído
