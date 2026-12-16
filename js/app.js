/* ==========================================================================
   Monitor de Movimento por WiFi — lógica do painel
   ------------------------------------------------------------------------
   Os dados são SIMULADOS. Nenhum rádio é lido a partir da página.
   O modelo: três redes em 2,4 GHz (canais 1, 6 e 11), uma linha de base
   calibrada com a sala vazia, e uma "porta" que abre de vez em quando e
   derruba o nível recebido nos canais em volta do canal 6.
   ========================================================================== */

(function () {
  "use strict";

  /* ---------- 1. Constantes do modelo ---------- */
  const CANAIS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  const RUIDO = -95;

  const FONTES = [
    { c: 1,  p: -58, w: 1.1, rotulo: "vizinho-01" },
    { c: 6,  p: -46, w: 1.3, rotulo: "nosso-AP"   },
    { c: 11, p: -67, w: 1.2, rotulo: "vizinho-02" }
  ];

  const BASE = CANAIS.map(function (c) {
    let v = RUIDO;
    FONTES.forEach(function (f) {
      v = Math.max(v, f.p - 9 * Math.pow((c - f.c) / f.w, 2));
    });
    return v;
  });

  const LINHAS_CASCATA = 46;
  const MAX_EVENTOS = 12;
  const INTERVALO_MS = 900;

  /* ---------- 2. Estado ---------- */
  const estado = {
    sensibilidade: 0.8,
    pausado: false,
    porta: 0,            // 0 = fechada, 1 = aberta
    passos: 0,
    eventoAberto: null,
    ultimoNasc: -10,
    modo: "ondas",
    vel: 1,               // multiplicador de velocidade: <1 acelera o ciclo
    pertoAntes: false,    // para o ping disparar na transição
    intervalo: INTERVALO_MS,
    timer: null,
    pico: BASE.map(function () { return -100; }),
    cascata: [],
    ondas: [],
    pontos: []           // assinaturas detectadas: {canal, db, ang, dist, vida, perto}
  };

  /* ---------- 3. Elementos ---------- */
  const el = function (id) { return document.getElementById(id); };

  const canvas = el("grafico");
  const ctx = canvas.getContext("2d");

  /* ---------- 3b. Sonar: bipe de proximidade com Web Audio ---------- */
  /* O áudio só nasce depois de um clique do usuário — os navegadores
     bloqueiam som até haver interação. Por isso o botão. */
  var audio = { ctx: null, ligado: false };

  function acordaAudio() {
    if (!audio.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { return false; }
      audio.ctx = new AC();
    }
    if (audio.ctx.state === "suspended") { audio.ctx.resume(); }
    return true;
  }

  /* Um ping de sonar: senoide curta que cai de tom, com envelope suave
     para não estalar. A segunda camada dá a sensação de eco. */
  function ping(proximidade) {
    if (!audio.ligado || !acordaAudio()) { return; }
    var c = audio.ctx;
    var t0 = c.currentTime;
    /* quanto mais perto, mais agudo o ping */
    var freq = 880 + (1 - Math.min(1, Math.max(0, proximidade))) * 520;

    [0, 0.14].forEach(function (atraso, camada) {
      var osc = c.createOscillator();
      var ganho = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * (camada ? 1.5 : 1), t0 + atraso);
      osc.frequency.exponentialRampToValueAtTime(
        freq * (camada ? 0.9 : 0.6), t0 + atraso + 0.28
      );
      ganho.gain.setValueAtTime(0.0001, t0 + atraso);
      ganho.gain.exponentialRampToValueAtTime(camada ? 0.06 : 0.16, t0 + atraso + 0.02);
      ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + atraso + 0.32);
      osc.connect(ganho);
      ganho.connect(c.destination);
      osc.start(t0 + atraso);
      osc.stop(t0 + atraso + 0.36);
    });
  }

  function alternaSom() {
    if (!audio.ligado) {
      if (!acordaAudio()) {
        el("som-estado").textContent = "áudio indisponível neste navegador";
        return;
      }
      audio.ligado = true;
      el("btn-som").setAttribute("aria-pressed", "true");
      el("btn-som").textContent = "Desativar som do sonar";
      el("som-estado").textContent = "sonar ativo";
      ping(0.5);
    } else {
      audio.ligado = false;
      el("btn-som").setAttribute("aria-pressed", "false");
      el("btn-som").textContent = "Ativar som do sonar";
      el("som-estado").textContent = "silencioso";
    }
  }

  /* ---------- 4. Leitura simulada ---------- */
  function leituraAtual() {
    return BASE.map(function (v, i) {
      let val = v;
      if (estado.porta > 0.35) {
        const f = FONTES[1];
        const dist = Math.abs(CANAIS[i] - f.c);
        val -= 11 * Math.max(0, 1 - dist / 3.2) * estado.porta;
      }
      val += (Math.random() - 0.5) * 2.4;   // ruído de medição
      return val;
    });
  }

  function limiarDb() { return -10 * estado.sensibilidade; }

  function mediaDelta(agora) {
    let soma = 0, n = 0;
    for (let i = 0; i < CANAIS.length; i++) {
      const d = agora[i] - BASE[i];
      if (d < 0) { soma += d; n++; }
    }
    return n ? soma / n : 0;
  }

  /* ---------- 5. Geometria comum ---------- */
  const ESC = { esq: 50, dir: 12, topo: 16, baixo: 48, min: -100, max: -25 };

  function moldura(w, h) {
    const css = getComputedStyle(document.documentElement);
    const tok = function (nome, reserva) {
      const v = css.getPropertyValue(nome).trim();
      return v || reserva;
    };
    return {
      w: w, h: h,
      esq: ESC.esq, topo: ESC.topo,
      pw: w - ESC.esq - ESC.dir,
      ph: h - ESC.topo - ESC.baixo,
      corLinha: tok("--chart-1", "#35c9ff"),
      corBase: tok("--chart-2", "#ffb02e"),
      corTexto: tok("--muted", "#7fb0cc"),
      corGrade: tok("--border", "#0f3a55"),
      corAlerta: tok("--bad", "#ff5f2e")
    };
  }

  function escalaEixos(g, w, h) {
    return {
      px: function (i) {
        return ESC.esq + ((i + 0.5) / CANAIS.length) * (w - ESC.esq - ESC.dir);
      },
      py: function (v) {
        return ESC.topo + ((ESC.max - v) / (ESC.max - ESC.min)) * (h - ESC.topo - ESC.baixo);
      }
    };
  }

  function pct(v) {
    return Math.min(1, Math.max(0, (v - ESC.min) / (ESC.max - ESC.min)));
  }
