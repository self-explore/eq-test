// ============================================================
//  情商打分 · 逻辑层
//  封面 → 答题(40题) → 分析动画 → 结果页
//  计分：每题选项 v(1~4) 求和 → 百分制；维度按各题 d 独立统计
//  演示：URL 带 ?demo=xx 锁定总分（小红书素材截图用）
// ============================================================

const $ = id => document.getElementById(id);

let answers = [];       // 每题选中的 opt 索引
let cur = 0;
let lastResult = null;

// 隐藏演示参数：?demo=95 锁分（1~100）
const DEMO_SCORE = (() => {
  const v = parseFloat(new URLSearchParams(location.search).get('demo'));
  return !isNaN(v) && v >= 1 && v <= 100 ? Math.round(v) : null;
})();
// 演示锁定维度：?demo=95&dim=empathy 时把该维度设为最高
const DEMO_DIM = (() => {
  const d = (new URLSearchParams(location.search).get('dim') || '').toLowerCase();
  return DIMS.find(x => x.key === d) ? d : null;
})();

// ---------------- 页面切换 ----------------
function show(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  $(id).classList.add('active');
  const sc = $(id).querySelector('.result-scroll');
  if (sc) sc.scrollTop = 0;
  window.scrollTo(0, 0);
}

// ---------------- 答题 ----------------
function startQuiz() {
  answers = new Array(QUESTIONS.length).fill(null);
  cur = 0;
  show('page-quiz');
  renderQuestion(0);
}

function renderQuestion(i) {
  cur = i;
  const q = QUESTIONS[i], total = QUESTIONS.length;
  const dim = DIMS.find(d => d.key === q.dim);
  $('q-num').textContent = `第 ${i + 1} 题`;
  $('q-total').textContent = `${total} 题`;
  $('q-bar').style.width = (i / total * 100) + '%';
  $('q-tag').textContent = dim ? dim.icon + ' ' + dim.label : '情景题';
  $('q-tag').style.color = dim ? dim.color : '';
  $('q-text').textContent = q.text;
  $('q-opts').innerHTML = q.opts.map((o, idx) => `
    <button class="opt" onclick="pick(${idx})">
      <span class="opt-key">${'ABCD'[idx]}</span>
      <span class="opt-t">${o.t}</span>
    </button>`).join('');
}

function pick(idx) {
  answers[cur] = idx;
  if (cur < QUESTIONS.length - 1) { renderQuestion(cur + 1); window.scrollTo(0, 0); }
  else startAnalyze();
}

function goBack() {
  if (cur > 0) renderQuestion(cur - 1);
  else show('page-cover');
}

// ---------------- 计分 ----------------
function compute() {
  let totalV = 0;
  const dimV = {}, dimN = {};
  DIMS.forEach(d => { dimV[d.key] = 0; dimN[d.key] = 0; });

  QUESTIONS.forEach((q, i) => {
    const o = q.opts[answers[i]];
    const v = o ? o.v : 2;                       // 未答按中间分
    totalV += v;
    const dk = o ? o.d : q.dim;
    dimV[dk] = (dimV[dk] || 0) + v;
    dimN[dk] = (dimN[dk] || 0) + 1;
  });

  // 映射到百分制：40题×4=160 满分 → 99；最低 → 20，覆盖 20~99 共 80 个分值（精确到个位）
  let score = Math.round(20 + (totalV - QUESTIONS.length) / (QUESTIONS.length * 3) * 79);
  score = Math.max(20, Math.min(99, score));
  if (DEMO_SCORE !== null) score = DEMO_SCORE;

  // 各维度百分比
  const radar = DIMS.map(d => {
    const n = dimN[d.key] || 1;
    return { key: d.key, label: d.label, icon: d.icon, color: d.color, pct: Math.round(dimV[d.key] / (n * 4) * 100) };
  });

  if (DEMO_DIM) {
    // 演示：把指定维度顶到最高(99)，其余压到 92 以下，保证人设稳定命中
    radar.forEach(r => { if (r.key !== DEMO_DIM) r.pct = Math.min(r.pct, 88); });
    const target = radar.find(r => r.key === DEMO_DIM);
    if (target) target.pct = 99;
  }

  const sorted = radar.slice().sort((a, b) => b.pct - a.pct);
  const topKey = sorted[0].key, lowKey = sorted[sorted.length - 1].key;

  const band = BANDS.find(b => score >= b.min) || BANDS[BANDS.length - 1];
  const sub = SUB_TITLES.find(s => score >= s.min) || SUB_TITLES[SUB_TITLES.length - 1];
  return { score, band, sub, radar, topKey, lowKey, sorted };
}

// ---------------- 雷达图 ----------------
function drawRadar(canvasId, radar) {
  const canvas = $(canvasId);
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1, size = 280;
  canvas.width = size * dpr; canvas.height = size * dpr;
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
  const cx = size / 2, cy = size / 2, R = size / 2 - 46, n = radar.length;
  ctx.clearRect(0, 0, size, size);

  for (let ring = 1; ring <= 4; ring++) {
    const rr = R * ring / 4; ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const ang = -Math.PI / 2 + (i % n) * (2 * Math.PI / n);
      const x = cx + rr * Math.cos(ang), y = cy + rr * Math.sin(ang);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,123,172,0.18)'; ctx.lineWidth = 1; ctx.stroke();
  }
  for (let i = 0; i < n; i++) {
    const ang = -Math.PI / 2 + i * (2 * Math.PI / n);
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + R * Math.cos(ang), cy + R * Math.sin(ang));
    ctx.strokeStyle = 'rgba(255,123,172,0.16)'; ctx.stroke();
  }
  ctx.beginPath();
  radar.forEach((d, i) => {
    const v = Math.max(0.12, d.pct / 100);
    const ang = -Math.PI / 2 + i * (2 * Math.PI / n);
    const x = cx + R * v * Math.cos(ang), y = cy + R * v * Math.sin(ang);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,123,172,0.28)'; ctx.fill();
  ctx.strokeStyle = '#ff6b9d'; ctx.lineWidth = 2.5; ctx.stroke();
  radar.forEach((d, i) => {
    const v = Math.max(0.12, d.pct / 100);
    const ang = -Math.PI / 2 + i * (2 * Math.PI / n);
    const x = cx + R * v * Math.cos(ang), y = cy + R * v * Math.sin(ang);
    ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fillStyle = '#ff6b9d'; ctx.fill();
  });
  ctx.font = '12px "Noto Sans SC", sans-serif'; ctx.fillStyle = '#7a6070';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  radar.forEach((d, i) => {
    const ang = -Math.PI / 2 + i * (2 * Math.PI / n);
    ctx.fillText(d.icon + ' ' + d.label, cx + (R + 34) * Math.cos(ang), cy + (R + 26) * Math.sin(ang));
  });
}

// ---------------- 结果页 ----------------
function renderResult(r) {
  const t = TYPES[r.topKey], lowDim = DIMS.find(d => d.key === r.lowKey);
  const topDim = DIMS.find(d => d.key === r.topKey);

  // 共鸣句：按分数段抽
  const grp = r.score >= 80 ? 'high' : r.score >= 60 ? 'mid' : 'low';
  const barnum = BARNUM[grp];

  $('result-scroll').innerHTML = `
    <div class="r-hero fade">
      <div class="hero-spark s1">✦</div><div class="hero-spark s2">✧</div><div class="hero-spark s3">✦</div>
      <div class="hero-badge">你的情商答卷</div>
      <div class="hero-score">${r.score}<small>分</small></div>
      <div class="hero-sub">${r.sub.emoji} ${r.sub.name}</div>
      <div class="hero-band">${r.band.emoji} ${r.band.label} <span>· ${r.band.tag}</span></div>
      <p class="hero-quote">${r.sub.note}</p>
      <div class="gauge-wrap">
        <div class="gauge-track"><div class="gauge-fill" id="gauge-fill"></div></div>
        <div class="gauge-marks"><span>20 · 真实到发光</span><span>99 · 人间清醒</span></div>
      </div>
    </div>

    <div class="sec fade" style="animation-delay:.06s">
      <div class="sec-title">${r.band.emoji} 这段位怎么说</div>
      <div class="card band-card"><p>${r.band.desc}</p></div>
    </div>

    <div class="sec fade" style="animation-delay:.1s">
      <div class="sec-title">🎭 你的情商人设</div>
      <div class="card type-card">
        <div class="type-head">
          <div class="type-emoji">${t.emoji}</div>
          <div><div class="type-name">${t.name}</div><div class="type-tag">${t.tag}</div></div>
        </div>
        <p class="type-desc">${t.desc}</p>
        <div class="chip-line"><span class="chip-lab">关键词</span>${t.traits.map(x => `<span class="chip">${x}</span>`).join('')}</div>
        <div class="chip-line"><span class="chip-lab">主场</span>${t.scenes.map(x => `<span class="chip soft">${x}</span>`).join('')}</div>
        <div class="duo-col">
          <div class="duo-box good"><div class="duo-t">✦ 你的拿手好戏</div>${t.strengths.map(x => `<div class="duo-li">${x}</div>`).join('')}</div>
          <div class="duo-box warn"><div class="duo-t">✧ 可以再练练</div>${t.growth.map(x => `<div class="duo-li">${x}</div>`).join('')}</div>
        </div>
      </div>
    </div>

    <div class="sec fade" style="animation-delay:.14s">
      <div class="sec-title">🌈 六维情商光谱</div>
      <div class="sec-sub">你每一项的表现，甜度不同</div>
      <div class="card radar-card">
        <canvas id="radar-canvas"></canvas>
        <div class="radar-list">
          ${r.radar.map(d => `
            <div class="radar-row">
              <span class="rr-icon">${d.icon}</span>
              <span class="rr-name">${d.label}</span>
              <div class="rr-track"><div class="rr-fill" style="width:${d.pct}%;background:${d.color}"></div></div>
              <span class="rr-pct">${d.pct}</span>
            </div>`).join('')}
        </div>
      </div>
    </div>

    <div class="sec fade" style="animation-delay:.18s">
      <div class="sec-title">✨ 你的高光时刻</div>
      <div class="sec-sub">${topDim.icon} ${topDim.label} 是你的闪光点</div>
      <div class="card list-card">
        ${HIGHLIGHT[r.topKey].map((x, i) => `<div class="hi-li"><span class="hi-emoji">${['🌟','💫','⭐'][i]}</span>${x}</div>`).join('')}
      </div>
    </div>

    <div class="sec fade" style="animation-delay:.22s">
      <div class="sec-title">🙈 偶尔的翻车现场</div>
      <div class="sec-sub">${lowDim.icon} ${lowDim.label} 还有成长空间，别慌，谁还没点小坑</div>
      <div class="card list-card pit-card">
        ${PITFALL[r.lowKey].map(x => `<div class="pit-li">${x}</div>`).join('')}
      </div>
    </div>

    <div class="sec fade" style="animation-delay:.26s">
      <div class="sec-title">💡 送你一个小妙招</div>
      <div class="card tip-card">
        <div class="tip-bubble">${TIP[r.lowKey]}</div>
      </div>
    </div>

    <div class="sec fade" style="animation-delay:.3s">
      <div class="sec-title">💌 悄悄说给你听</div>
      <div class="card barnum-card">
        ${barnum.map(x => `<div class="bn-li">${x}</div>`).join('')}
      </div>
    </div>

    <div class="r-foot fade" style="animation-delay:.34s">
      <div class="foot-line">你是 <strong>${r.sub.emoji} ${r.sub.name}</strong> · ${r.score} 分<br>大段位 <strong>${r.band.emoji} ${r.band.label}</strong> · 主打 <strong>${t.emoji} ${t.name}</strong></div>
      <div class="foot-btns">
        <button class="btn-again" id="btn-again">再测一次</button>
        <button class="btn-share" id="btn-share">分享结果</button>
      </div>
      <p class="disclaimer">本测试为娱乐性自我观察，结果不作为任何专业、心理或医学结论。你的作答仅在本机浏览器完成，不会上传。</p>
    </div>
  `;

  show('page-result');
  requestAnimationFrame(() => setTimeout(() => {
    const g = $('gauge-fill'); if (g) g.style.width = r.score + '%';
    drawRadar('radar-canvas', r.radar);
  }, 160));

  $('btn-again').addEventListener('click', reset);
  $('btn-share').addEventListener('click', () => {
    const txt = `我测出情商 ${r.score} 分，是「${r.band.label}」！来测测你是什么段位～`;
    if (navigator.share) navigator.share({ title: '情商打分', text: txt, url: location.href }).catch(() => {});
    else { alert('截图发给朋友，一起测测吧！'); }
  });
}

// ---------------- 分析动画 ----------------
const LOAD_STEPS = ['正在读取你的作答…', '正在计算六维情商值…', '正在匹配你的段位…', '正在生成专属人设…', '马上就好，别急…'];
let analyzing = false;

function startAnalyze() {
  if (analyzing) return;
  analyzing = true;
  show('page-loading');
  const r = compute();
  lastResult = r;

  const fill = $('load-fill'), stepEl = $('load-step'), pctEl = $('load-pct');
  const totalMs = 2600, per = totalMs / LOAD_STEPS.length;
  LOAD_STEPS.forEach((txt, i) => setTimeout(() => {
    stepEl.textContent = txt;
    fill.style.width = ((i + 1) / LOAD_STEPS.length * 100) + '%';
    pctEl.textContent = Math.round((i + 1) / LOAD_STEPS.length * 100) + '%';
  }, i * per));
  setTimeout(() => { renderResult(r); analyzing = false; }, totalMs + 380);
}

function reset() {
  answers = []; cur = 0; lastResult = null;
  $('load-fill').style.width = '0';
  $('load-pct').textContent = '0%';
  show('page-cover');
}

document.addEventListener('DOMContentLoaded', () => {
  $('btn-start').addEventListener('click', startQuiz);
  $('btn-back').addEventListener('click', goBack);
  show('page-cover');
});
