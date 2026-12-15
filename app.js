// ==================== STATE & STORAGE ====================
    const state = {
      activeTab: 'scan',
      lang: 'bilingual', // 'bilingual' | 'en' | 'hi'
      explainMode: 'full', // 'quick' | 'full'
      angleMode: 'DEG',
      dark: false,
      history: [],
      graphRange: 10,
      graphCenter: { x: 0, y: 0 },
      tracePoint: null,
      geminiKey: '',
      currentImageDataUrl: null,
      pdfDoc: null,
      pdfPageNum: 1,
      detectedCandidates: []
    };

    try {
      const savedHist = localStorage.getItem('mathmate_history');
      if (savedHist) state.history = JSON.parse(savedHist);
      const savedDark = localStorage.getItem('mathmate_dark');
      if (savedDark === 'true') state.dark = true;
      const savedLang = localStorage.getItem('mathmate_lang');
      if (savedLang && ['bilingual', 'en', 'hi'].includes(savedLang)) state.lang = savedLang;
      const savedExp = localStorage.getItem('mathmate_explain_mode');
      if (savedExp && ['quick', 'full', 'teach'].includes(savedExp)) state.explainMode = savedExp;
      // V16 security: never persist API credentials in browser storage.
      const sk = localStorage.getItem('mathmate_gemini_key'); if (sk) state.geminiKey = sk;
    } catch (e) {}

    if (typeof pdfjsLib !== 'undefined') {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    function saveHistory() {
      try {
        localStorage.setItem('mathmate_history', JSON.stringify(state.history.slice(0, 200)));
      } catch (e) {}
    }

    function addHistory(expr, result) {
      if (!expr || result === undefined || result === null || Number.isNaN(result)) return;
      const entry = { expr, result: String(result), time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
      if (state.history.length > 0 && state.history[0].expr === entry.expr && state.history[0].result === entry.result) return;
      state.history.unshift(entry);
      state.history = state.history.slice(0, 200);
      saveHistory();
    }

    function showToast(msg) {
      const toast = document.getElementById('toast');
      toast.textContent = msg;
      toast.classList.remove('hidden');
      clearTimeout(toast._timer);
      toast._timer = setTimeout(() => toast.classList.add('hidden'), 2000);
    }

    // ==================== LANGUAGE HELPER ====================
    function t(en, hi) {
      if (state.lang === 'en') return en;
      if (state.lang === 'hi') return hi;
      return `${en} (${hi})`;
    }

    const langSelect = document.getElementById('langSelect');
    langSelect.value = state.lang;

    function updateLangUI() {
      document.documentElement.lang = state.lang === 'hi' ? 'hi' : 'en';
      const badgeMap = { bilingual: 'EN + हिं', en: 'English', hi: 'हिन्दी' };
      document.getElementById('scanSolBadge').textContent = badgeMap[state.lang];
      document.getElementById('scanTitle').textContent = t('Camera, Screenshot & PDF Solver', 'कैमरा, स्क्रीनशॉट और PDF सॉल्वर');
      document.getElementById('scanSub').textContent =
        state.lang === 'en'
          ? 'Click a photo, upload screenshot or PDF to solve step-by-step'
          : state.lang === 'hi'
          ? 'फोटो खींचें या स्क्रीनशॉट / PDF अपलोड करके स्टेप-बाय-स्टेप हल पाएं'
          : 'Photo click karein ya screenshot / PDF upload karein';
      document.getElementById('scanSolTitle').textContent = t('Step-by-Step Solution', 'स्टेप-बाय-स्टेप हल');
      solveScannedQuestion(false);
      if (algMode === 'linear') solveLinear();
      if (algMode === 'quadratic') solveQuadratic();
      if (algMode === 'system') solveSystem();
    }

    langSelect.addEventListener('change', (e) => {
      state.lang = e.target.value;
      try { localStorage.setItem('mathmate_lang', state.lang); } catch (err) {}
      updateLangUI();
    });

    function syncExplainModeUI() {
      document.querySelectorAll('.exp-mode-btn').forEach((btn) => {
        const active = btn.dataset.expMode === state.explainMode;
        btn.classList.toggle('bg-indigo-600', active);
        btn.classList.toggle('text-white', active);
        btn.classList.toggle('text-[var(--text-muted)]', !active);
      });
    }

    document.querySelectorAll('.exp-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.explainMode = btn.dataset.expMode;
        try { localStorage.setItem('mathmate_explain_mode', state.explainMode); } catch (err) {}
        syncExplainModeUI();
        solveScannedQuestion(false);
      });
    });
    syncExplainModeUI();

    // ==================== THEME & ANGLE TOGGLES ====================
    function applyTheme() {
      const root = document.documentElement;
      const sun = document.getElementById('themeIconSun');
      const moon = document.getElementById('themeIconMoon');
      if (state.dark) {
        root.classList.add('dark');
        sun.classList.remove('hidden');
        moon.classList.add('hidden');
      } else {
        root.classList.remove('dark');
        sun.classList.add('hidden');
        moon.classList.remove('hidden');
      }
      try { localStorage.setItem('mathmate_dark', String(state.dark)); } catch (e) {}
      if (state.activeTab === 'graph') drawGraph();
    }

    document.getElementById('themeToggleBtn').addEventListener('click', () => {
      state.dark = !state.dark;
      applyTheme();
    });

    document.getElementById('angleToggleBtn').addEventListener('click', (e) => {
      state.angleMode = state.angleMode === 'DEG' ? 'RAD' : 'DEG';
      e.target.textContent = state.angleMode;
      evaluateCalc(false);
      if (state.activeTab === 'graph') drawGraph();
    });

    // ==================== TAB NAVIGATION ====================
    const tabs = ['scan', 'calc', 'algebra', 'graph', 'tools', 'practice'];
    function switchTab(tabName) {
      state.activeTab = tabName;
      tabs.forEach((tName) => {
        const sec = document.getElementById('tab-' + tName);
        if (tName === tabName) sec.classList.remove('hidden');
        else sec.classList.add('hidden');
      });
      document.querySelectorAll('.nav-tab').forEach((btn) => {
        const isTarget = btn.dataset.tab === tabName;
        btn.classList.toggle('text-indigo-600', isTarget);
        btn.classList.toggle('dark:text-indigo-400', isTarget);
        btn.classList.toggle('font-semibold', isTarget);
        btn.classList.toggle('text-[var(--text-muted)]', !isTarget);
        btn.classList.toggle('font-medium', !isTarget);
      });
      if (tabName === 'graph') {
        requestAnimationFrame(drawGraph);
      }
    }

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Premium home dashboard shortcuts
    document.querySelectorAll('[data-home-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.homeTarget;
        switchTab(target);
        if (target === 'scan') {
          const zone = document.getElementById('scanDropZone');
          if (zone) zone.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });
    const homeStartScanBtn = document.getElementById('homeStartScanBtn');
    if (homeStartScanBtn) homeStartScanBtn.addEventListener('click', () => {
      const zone = document.getElementById('scanDropZone');
      if (zone) zone.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const camera = document.getElementById('cameraInput');
      if (camera && window.matchMedia('(max-width: 640px)').matches) {
        // Keep the action explicit; the user chooses camera or another input.
        document.querySelector('label[for="cameraInput"]')?.focus();
      }
    });

    // ==================== SAFE MATH PARSER & EVALUATOR ====================
    function factorial(n) {
      if (n < 0 || !Number.isInteger(n) || n > 170) throw new Error('Factorial needs integer 0..170');
      let res = 1;
      for (let i = 2; i <= n; i++) res *= i;
      return res;
    }

    function formatNum(num) {
      if (typeof num !== 'number' || !Number.isFinite(num)) return String(num);
      const rounded = Math.abs(num) < 1e-12 ? 0 : Number(num.toPrecision(10));
      return String(rounded);
    }

    function escapeHtml(str) {
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function makeFracHtml(num, den) {
      return `<span class="math-frac"><span class="num">${num}</span><span class="frac-slash">/</span><span class="den">${den}</span></span>`;
    }

    function normalizeMathSymbols(str) {
      return String(str || '')
        .replace(/\b(?:square\s+root\s+of|under\s+root|sqrt|root)\s*\(([^)]+)\)/gi, '√($1)')
        .replace(/\b(?:square\s+root\s+of|under\s+root|sqrt|root)\s+(\d+(?:\.\d+)?|[a-zA-Z])\b/gi, '√$1')
        .replace(/\bpi\b/gi, 'π')
        .replace(/\btheta\b/gi, 'θ')
        .replace(/\balpha\b/gi, 'α')
        .replace(/\bbeta\b/gi, 'β')
        .replace(/\binfinity\b/gi, '∞')
        .replace(/<=/g, '≤')
        .replace(/>=/g, '≥')
        .replace(/!=/g, '≠')
        .replace(/\+-/g, '±');
    }

    function renderSqrtHtml(text) {
      return text
        .replace(/√\(([^)]+)\)/g, '<span class="math-sqrt"><span class="rad">√</span><span class="over">$1</span></span>')
        .replace(/√(\d+(?:\.\d+)?|[a-zA-Z])/g, '<span class="math-sqrt"><span class="rad">√</span><span class="over">$1</span></span>');
    }

    function formatMathHtml(str) {
      let html = escapeHtml(normalizeMathSymbols(str));
      // 1) Parenthesized fractions like (√3 + 1) / 2 or (a + b)/(c + d)
      html = html.replace(/\(([^()]+)\)\s*\/\s*\(([^()]+)\)/g, (_, n, d) => makeFracHtml(renderSqrtHtml(n.trim()), renderSqrtHtml(d.trim())));
      html = html.replace(/\(([^()]+)\)\s*\/\s*(√\([^)]+\)|[√a-zA-Z0-9.²³]+)/g, (_, n, d) => makeFracHtml(renderSqrtHtml(n.trim()), renderSqrtHtml(d.trim())));
      html = html.replace(/(√\([^)]+\)|[√a-zA-Z0-9.²³]+)\s*\/\s*\(([^()]+)\)/g, (_, n, d) => makeFracHtml(renderSqrtHtml(n.trim()), renderSqrtHtml(d.trim())));
      // 2) Simple fractions like 4/6, √3/2, 21/2, x/2 (avoiding URLs)
      html = html.replace(/(^|[\s=(,:+\-×÷])(-?(?:√\([^)]+\)|√\d+|[a-zA-Z0-9.²³]+))\s*\/\s*(√\([^)]+\)|√\d+|[a-zA-Z0-9.²³]+)(?=[\s).,;:!?।]|$)/g, (_, pre, n, d) => `${pre}${makeFracHtml(renderSqrtHtml(n), renderSqrtHtml(d))}`);
      // 3) Superscript powers like ^4, ^n, ^(n-1)
      html = html.replace(/\^\(([^()]+)\)/g, '<sup>$1</sup>').replace(/\^([a-zA-Z0-9]+)/g, '<sup>$1</sup>');
      // 4) Remaining standalone square roots
      html = renderSqrtHtml(html);
      return html;
    }

    function compileExpression(rawExpr, allowX = false) {
      let expr = (rawExpr || '').trim();
      if (!expr) throw new Error('Empty expression');
      // Strip thousand-separator commas like 1,000 or 12,50,000 (keep function arg commas like gcd(12, 18))
      expr = expr.replace(/(\d),(?=\d{2,3}(?:,|\b))/g, '$1');
      // Normalize uppercase math functions & constants (SIN(30) -> sin(30), PI -> pi)
      expr = expr.replace(/\b(SIN|COS|TAN|SEC|CSC|COSEC|COT|ASIN|ACOS|ATAN|SQRT|CBRT|LOG|LN|ABS|FACT|GCD|LCM|PI)\b/gi, (m) => m.toLowerCase());
      expr = expr
        .replace(/°/g, '')
        .replace(/²/g, '^2')
        .replace(/³/g, '^3')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/−/g, '-')
        .replace(/π/g, 'pi')
        .replace(/√\(/g, 'sqrt(')
        .replace(/√(\d+(?:\.\d+)?|[a-zA-Z]+)/g, 'sqrt($1)')
        .replace(/\b(sin|cos|tan|sec|csc|cosec|cot)\^(\d+)\(([^()]+)\)/gi, '($1($3))^$2')
        .replace(/\b(sin|cos|tan|sec|csc|cosec|cot)\^(\d+)\s*(\d+(?:\.\d+)?)\b/gi, '($1($3))^$2')
        .replace(/\b(sin|cos|tan|sec|csc|cosec|cot|log|ln|sqrt|cbrt)\s+(\d+(?:\.\d+)?)\b/gi, '$1($2)')
        .replace(/\b(sin|cos|tan|sec|csc|cosec|cot)(\d+(?:\.\d+)?)\b/gi, '$1($2)');

      // Handle factorial n! -> fact(n)
      expr = expr.replace(/(\d+(?:\.\d+)?|\([^()]+\))!/g, 'fact($1)');
      // Handle percentage ONLY when % is NOT followed by another operand (so 10%3 stays modulo = 1!)
      expr = expr.replace(/(\d+(?:\.\d+)?)%(?!\s*[\d(a-zA-Z.])/g, '($1/100)');
      // Implicit multiplication
      expr = expr
        .replace(/(\d)(x|pi|e|sin|cos|tan|sec|csc|cosec|cot|sqrt|cbrt|log|ln|abs)\b/gi, '$1*$2')
        .replace(/(\d)\(/g, '$1*(')
        .replace(/\)(x|\d|pi|e|sin|cos|tan|sec|csc|cosec|cot|sqrt|cbrt|log|ln|abs)/gi, ')*$1')
        .replace(/\)\(/g, ')*(');

      if (allowX) {
        expr = expr.replace(/\b(x)\b/gi, 'x');
      }

      // Convert ^ to Math.pow() safely so -2^-2 evaluates cleanly as -(2^-2) = -0.25 without JS SyntaxError
      while (/\^/.test(expr)) {
        const next = expr.replace(/(\([^()]+\)|[a-zA-Z_][a-zA-Z0-9_]*\([^()]*\)|[a-zA-Z0-9_.]+)\s*\^\s*(-?\([^()]+\)|-?[a-zA-Z_][a-zA-Z0-9_]*\([^()]*\)|-?[a-zA-Z0-9_.]+)/, 'Math.pow($1,$2)');
        if (next === expr) {
          expr = expr.replace(/\^/g, '**');
          break;
        }
        expr = next;
      }

      const stripped = expr
        .replace(/Math\.pow/g, '')
        .replace(/\b(sin|cos|tan|sec|csc|cosec|cot|asin|acos|atan|sqrt|cbrt|log|ln|abs|fact|gcd|lcm|pi|e)\b/gi, '')
        .replace(allowX ? /\bx\b/g : /$^/, '')
        .replace(/[0-9+\-*/()%.,\s*]/g, '');
      if (stripped.length > 0) {
        throw new Error('Unsupported symbol: ' + stripped[0]);
      }

      const toRad = (v) => (state.angleMode === 'DEG' ? (v * Math.PI) / 180 : v);
      const fromRad = (v) => (state.angleMode === 'DEG' ? (v * 180) / Math.PI : v);

      const scope = {
        sin: (v) => { const r = Math.sin(toRad(v)); return Math.abs(r) < 1e-14 ? 0 : r; },
        cos: (v) => { const r = Math.cos(toRad(v)); return Math.abs(r) < 1e-14 ? 0 : r; },
        tan: (v) => {
          const rad = toRad(v);
          if (Math.abs(Math.cos(rad)) < 1e-12) throw new Error('Undefined (tan asymptote)');
          const r = Math.tan(rad);
          return Math.abs(r) < 1e-14 ? 0 : r;
        },
        sec: (v) => {
          const c = Math.cos(toRad(v));
          if (Math.abs(c) < 1e-12) throw new Error('Undefined (sec asymptote)');
          return 1 / c;
        },
        csc: (v) => {
          const sn = Math.sin(toRad(v));
          if (Math.abs(sn) < 1e-12) throw new Error('Undefined (cosec asymptote)');
          return 1 / sn;
        },
        cosec: (v) => {
          const sn = Math.sin(toRad(v));
          if (Math.abs(sn) < 1e-12) throw new Error('Undefined (cosec asymptote)');
          return 1 / sn;
        },
        cot: (v) => {
          const rad = toRad(v);
          if (Math.abs(Math.sin(rad)) < 1e-12) throw new Error('Undefined (cot asymptote)');
          const r = Math.cos(rad) / Math.sin(rad);
          return Math.abs(r) < 1e-14 ? 0 : r;
        },
        asin: (v) => fromRad(Math.asin(v)),
        acos: (v) => fromRad(Math.acos(v)),
        atan: (v) => fromRad(Math.atan(v)),
        cbrt: (v) => Math.cbrt(v),
        sqrt: (v) => {
          if (v < 0) throw new Error('Square root of negative number');
          return Math.sqrt(v);
        },
        log: (v) => { if (v <= 0) throw new Error('Logarithm undefined for <= 0'); return Math.log10(v); },
        ln: (v) => { if (v <= 0) throw new Error('Logarithm undefined for <= 0'); return Math.log(v); },
        abs: (v) => Math.abs(v),
        fact: factorial,
        gcd: (a, b) => gcd(Math.round(a), Math.round(b)),
        lcm: (a, b) => Math.abs(Math.round(a) * Math.round(b)) / gcd(Math.round(a), Math.round(b)),
        pi: Math.PI,
        e: Math.E
      };

      const argNames = allowX ? ['x', ...Object.keys(scope)] : Object.keys(scope);
      const argVals = Object.values(scope);
      const fn = new Function(...argNames, '"use strict"; return (' + expr + ');');
      return {
        normalized: expr,
        eval: (xVal = 0) => (allowX ? fn(xVal, ...argVals) : fn(...argVals))
      };
    }

    // ==================== SCAN: CAMERA / SCREENSHOT / PDF + OCR + SOLVER ====================
    const scanPreviewWrap = document.getElementById('scanPreviewWrap');
    const scanPreviewImg = document.getElementById('scanPreviewImg');
    const pdfPreviewCanvas = document.getElementById('pdfPreviewCanvas');
    const pdfControls = document.getElementById('pdfControls');
    const ocrProgressWrap = document.getElementById('ocrProgressWrap');
    const ocrStatusText = document.getElementById('ocrStatusText');
    const ocrPctText = document.getElementById('ocrPctText');
    const ocrProgressBar = document.getElementById('ocrProgressBar');
    const scanQuestionInput = document.getElementById('scanQuestionInput');
    const scanCandidatesWrap = document.getElementById('scanCandidatesWrap');
    const scanCandidatesList = document.getElementById('scanCandidatesList');
    const geminiKeyInput = document.getElementById('geminiKeyInput');
    const aiKeyStatusBadge = document.getElementById('aiKeyStatusBadge');

    function refreshAiKeyBadge() {
      if (state.geminiKey) {
        aiKeyStatusBadge.textContent = 'Ready';
        aiKeyStatusBadge.className = 'text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold';
        geminiKeyInput.value = state.geminiKey;
      } else {
        aiKeyStatusBadge.textContent = 'Not set';
        aiKeyStatusBadge.className = 'text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800';
      }
    }
    refreshAiKeyBadge();

    document.getElementById('saveGeminiKeyBtn').addEventListener('click', () => {
      const k = geminiKeyInput.value.trim();
      state.geminiKey = k;
      try { if (k) localStorage.setItem('mathmate_gemini_key', k); else localStorage.removeItem('mathmate_gemini_key'); } catch (e) {}
      refreshAiKeyBadge();
      showToast(k ? 'AI Vision Key saved on this device' : 'AI Vision Key cleared');
    });

    function devanagariToAsciiDigits(str) {
      const dev = '०१२३४५६७८९';
      return String(str || '').replace(/[०-९]/g, (ch) => String(dev.indexOf(ch)));
    }

    function extractMathCandidates(text) {
      let cleaned = devanagariToAsciiDigits(text || '')
        .replace(/[−–—]/g, '-')
        .replace(/[×✕]/g, '*')
        .replace(/[÷]/g, '/')
        .replace(/²/g, '^2')
        .replace(/³/g, '^3');
      // Split inline numbered questions like "1. ... 11. ..." onto separate lines
      cleaned = cleaned.replace(/[•◦●]\s*(\d{1,2}[.)])/g, '\n$1');
      const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const ignoreRe = /\b(page\s*\d+|marks|time\s*:|date\s*:|roll\s*no|name\s*:|section|instructions|copyright|www\.|http|कुल\s*प्रश्न|विद्यार्थी|अभ्यास\s*ही\s*सफलता|मिश्रित\s*अभ्यास|निर्देश)\b/i;
      const mathRe = /(=|[+\-*/^]|sqrt|√|sin|cos|tan|sec|csc|cot|log|d\/dx|integrate|∫|\d+\s*%|HCF|LCM|महत्तम|लघुत्तम|अनुपात|लाभ|हानि|बेलन|शंकु|गोला|आयत|वर्ग|वृत्त|त्रिभुज|गुणनखंड|विस्तार|मूल|औसत|माध्य)/i;
      const candidates = [];
      lines.forEach((line) => {
        if (line.length < 3 || line.length > 180 || ignoreRe.test(line)) return;
        if (/[0-9]/.test(line) && mathRe.test(line)) {
          const cleanLine = line.replace(/^(?:[•◦●]\s*)?(?:Q\.?\s*\d+|\(\d+\)|\d{1,2}[.)])\s*/i, '').trim();
          if (cleanLine.length >= 3 && !ignoreRe.test(cleanLine)) candidates.push(cleanLine);
        }
      });
      return [...new Set(candidates)].slice(0, 30);
    }

    function renderCandidates(list) {
      state.detectedCandidates = list || [];
      const solveAllBtn = document.getElementById('solveAllCandidatesBtn');
      if (!list || list.length === 0) {
        scanCandidatesWrap.classList.add('hidden');
        return;
      }
      scanCandidatesWrap.classList.remove('hidden');
      if (solveAllBtn) {
        solveAllBtn.textContent = `⚡ Solve All (${list.length})`;
        solveAllBtn.classList.toggle('hidden', list.length < 2);
      }
      scanCandidatesList.innerHTML = list
        .map((c) => `<button type="button" data-cand="${escapeHtml(c)}" class="scan-cand text-[11px] font-mono-math px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">${escapeHtml(c)}</button>`)
        .join('');
      document.querySelectorAll('.scan-cand').forEach((btn) => {
        btn.addEventListener('click', () => {
          scanQuestionInput.value = btn.dataset.cand;
          solveScannedQuestion(true);
        });
      });
    }

    async function preprocessImageForOcr(dataUrl) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            const targetMinW = 1400;
            const scale = img.width < targetMinW ? Math.min(2.5, targetMinW / img.width) : (img.width > 2400 ? 2400 / img.width : 1);
            const iw = Math.round(img.width * scale);
            const ih = Math.round(img.height * scale);
            const pad = 24;

            const work = document.createElement('canvas');
            work.width = iw;
            work.height = ih;
            const wctx = work.getContext('2d');
            wctx.drawImage(img, 0, 0, iw, ih);
            const imgData = wctx.getImageData(0, 0, iw, ih);
            const d = imgData.data;

            const lum = new Uint8Array(iw * ih);
            const integral = new Int32Array((iw + 1) * (ih + 1));
            const stride = iw + 1;
            for (let y = 0; y < ih; y++) {
              let rowSum = 0;
              for (let x = 0; x < iw; x++) {
                const p = y * iw + x;
                const i = p * 4;
                const l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
                lum[p] = l;
                rowSum += l;
                integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
              }
            }

            // Local adaptive thresholding (31x31 window) removes shadows & faint paper watermarks
            const r = 15;
            for (let y = 0; y < ih; y++) {
              const y1 = Math.max(0, y - r);
              const y2 = Math.min(ih - 1, y + r);
              for (let x = 0; x < iw; x++) {
                const x1 = Math.max(0, x - r);
                const x2 = Math.min(iw - 1, x + r);
                const area = (x2 - x1 + 1) * (y2 - y1 + 1);
                const sum = integral[(y2 + 1) * stride + (x2 + 1)]
                          - integral[y1 * stride + (x2 + 1)]
                          - integral[(y2 + 1) * stride + x1]
                          + integral[y1 * stride + x1];
                const localMean = sum / area;
                const p = y * iw + x;
                const i = p * 4;
                const isInk = lum[p] < localMean * 0.87 && lum[p] < 205;
                const v = isInk ? 0 : 255;
                d[i] = d[i + 1] = d[i + 2] = v;
                d[i + 3] = 255;
              }
            }
            wctx.putImageData(imgData, 0, 0);

            // Add 24px crisp white border so edge characters are never clipped by Tesseract
            const c = document.createElement('canvas');
            c.width = iw + pad * 2;
            c.height = ih + pad * 2;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(work, pad, pad);

            resolve({ dataUrl: c.toDataURL('image/png'), canvas: c, lum, width: iw, height: ih });
          } catch (e) {
            resolve({ dataUrl, canvas: null });
          }
        };
        img.onerror = () => resolve({ dataUrl, canvas: null });
        img.src = dataUrl;
      });
    }

    function splitTwoColumnsIfNeeded(prep) {
      if (!prep || !prep.canvas || !prep.lum || prep.width < 900 || prep.height < 900) {
        return [prep.dataUrl];
      }
      const { width: w, height: h, lum, canvas } = prep;
      // Only split tall full-page worksheets with a strict continuous vertical blank gutter
      const xStart = Math.floor(w * 0.45), xEnd = Math.floor(w * 0.55);
      const yStart = Math.floor(h * 0.10), yEnd = Math.floor(h * 0.90);
      let bestX = -1, minDark = Infinity;
      for (let x = xStart; x <= xEnd; x++) {
        let dark = 0;
        for (let y = yStart; y < yEnd; y += 2) {
          if (lum[y * w + x] < 160) dark++;
        }
        if (dark < minDark) { minDark = dark; bestX = x; }
      }
      const maxDarkAllowed = ((yEnd - yStart) / 2) * 0.002;
      if (bestX > 0 && minDark <= maxDarkAllowed) {
        const makeSlice = (sx, sw) => {
          const sc = document.createElement('canvas');
          sc.width = sw + 48; sc.height = canvas.height;
          const sctx = sc.getContext('2d');
          sctx.fillStyle = '#ffffff';
          sctx.fillRect(0, 0, sc.width, sc.height);
          sctx.drawImage(canvas, sx, 0, sw, canvas.height, 24, 0, sw, canvas.height);
          return sc.toDataURL('image/png');
        };
        return [makeSlice(0, bestX + 24), makeSlice(bestX + 24, canvas.width - (bestX + 24))];
      }
      return [prep.dataUrl];
    }

    function cleanMixedOcrText(txt) {
      return devanagariToAsciiDigits(txt || '')
        .replace(/[“”„]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/\(\s*\|\s*\)/g, '(r)')
        .replace(/[ 	]+\|[ 	]+/g, ' ')
        .replace(/[—–]/g, '-')
        .replace(/([a-zA-Z])\s*2\s*([+\-=])/g, '$1^2 $2')
        .replace(/Sin/g, 'sin').replace(/Cos/g, 'cos').replace(/Tan/g, 'tan')
        .replace(/[ 	]{2,}/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }

    async function runOcrOnSource(source, opts = {}) {
      if (typeof Tesseract === 'undefined') {
        showToast('OCR library loading or offline — type question manually');
        return;
      }
      const isCropped = !!opts.isCropped;
      const ocrLang = state.lang === 'en' ? 'eng' : state.lang === 'hi' ? 'hin' : 'hin+eng';
      ocrProgressWrap.classList.remove('hidden');
      ocrStatusText.textContent = state.lang === 'en' ? 'Scanning English text...' : 'हिन्दी + English स्कैन हो रहा है...';
      ocrPctText.textContent = '0%';
      ocrProgressBar.style.width = '5%';
      try {
        let slices = [source];
        if (typeof source === 'string' && source.startsWith('data:image')) {
          const prep = await preprocessImageForOcr(source);
          slices = isCropped ? [prep.dataUrl] : splitTwoColumnsIfNeeded(prep);
        }
        let combinedText = '';
        for (let idx = 0; idx < slices.length; idx++) {
          const tessOpts = {
            preserve_interword_spaces: '1',
            logger: (m) => {
              if (m.status === 'recognizing text' && typeof m.progress === 'number') {
                const overall = Math.round(((idx + m.progress) / slices.length) * 100);
                ocrPctText.textContent = overall + '%';
                ocrProgressBar.style.width = overall + '%';
              }
            }
          };
          if (isCropped) tessOpts.tessedit_pageseg_mode = '6';
          const res = await Tesseract.recognize(slices[idx], ocrLang, tessOpts);
          combinedText += '\n' + ((res && res.data && res.data.text) ? res.data.text : '');
        }
        const rawText = cleanMixedOcrText(combinedText);
        const flatText = rawText.replace(/\n+/g, ' ').replace(/[ 	]{2,}/g, ' ').trim();
        const wordCount = flatText ? flatText.split(/\s+/).length : 0;
        const candidates = extractMathCandidates(rawText);

        // For cropped single questions or word problems, preserve the full exact scanned text!
        if (isCropped && flatText) {
          scanQuestionInput.value = flatText;
          renderCandidates(candidates.length > 1 ? candidates : []);
          solveScannedQuestion(false);
        } else if (candidates.length > 1 || (candidates.length === 1 && wordCount <= 8)) {
          scanQuestionInput.value = candidates[0];
          renderCandidates(candidates);
          solveScannedQuestion(true);
        } else if (flatText) {
          scanQuestionInput.value = flatText;
          renderCandidates([]);
          solveScannedQuestion(false);
        } else {
          showToast(t('No text detected — tap ✨ AI Vision Solve for photo!', 'टेक्स्ट नहीं मिला — फोटो के लिए ✨ AI Vision Solve दबाएं'));
        }
      } catch (err) {
        showToast(t('OCR failed — tap ✨ AI Vision Solve for photo', 'OCR असफल — फोटो से हल के लिए ✨ AI Vision Solve दबाएं'));
      } finally {
        setTimeout(() => ocrProgressWrap.classList.add('hidden'), 600);
      }
    }

    function handleImageFile(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        state.currentImageDataUrl = ev.target.result;
        state.pdfDoc = null;
        scanPreviewWrap.classList.remove('hidden');
        scanPreviewImg.src = state.currentImageDataUrl;
        scanPreviewImg.classList.remove('hidden');
        pdfPreviewCanvas.classList.add('hidden');
        pdfControls.classList.add('hidden');
        openCropModal(state.currentImageDataUrl);
      };
      reader.readAsDataURL(file);
    }

    document.getElementById('cameraInput').addEventListener('change', (e) => handleImageFile(e.target.files[0]));
    document.getElementById('imageInput').addEventListener('change', (e) => handleImageFile(e.target.files[0]));

    // Paste screenshot from clipboard
    window.addEventListener('paste', (e) => {
      if (state.activeTab !== 'scan') return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          handleImageFile(item.getAsFile());
          break;
        }
      }
    });

    // PDF Upload & Rendering
    async function renderPdfPage(num) {
      if (!state.pdfDoc) return;
      state.pdfPageNum = num;
      const page = await state.pdfDoc.getPage(num);
      const viewport = page.getViewport({ scale: 1.5 });
      pdfPreviewCanvas.width = viewport.width;
      pdfPreviewCanvas.height = viewport.height;
      const ctx = pdfPreviewCanvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport }).promise;

      state.currentImageDataUrl = pdfPreviewCanvas.toDataURL('image/png');
      document.getElementById('pdfPageLabel').textContent = `Page ${num} / ${state.pdfDoc.numPages}`;

      // Try text layer first (fast!), fallback to OCR
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((it) => it.str).join(' ');
      const candidates = extractMathCandidates(textContent.items.map((it) => it.str).join('\n'));
      if (candidates.length > 0) {
        scanQuestionInput.value = candidates[0];
        renderCandidates(candidates);
        solveScannedQuestion(true);
      } else if (pageText.trim().length > 5) {
        scanQuestionInput.value = pageText.trim().slice(0, 140);
        renderCandidates([]);
      } else {
        runOcrOnSource(state.currentImageDataUrl);
      }
    }

    document.getElementById('pdfInput').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (typeof pdfjsLib === 'undefined') {
        showToast('PDF viewer unavailable');
        return;
      }
      try {
        const buf = await file.arrayBuffer();
        state.pdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
        scanPreviewWrap.classList.remove('hidden');
        scanPreviewImg.classList.add('hidden');
        pdfPreviewCanvas.classList.remove('hidden');
        pdfControls.classList.remove('hidden');
        await renderPdfPage(1);
        if (state.pdfDoc.numPages > 1) {
          await scanAndSolveAllPdfPages();
        }
      } catch (err) {
        showToast('Could not read PDF');
      }
    });

    document.getElementById('pdfPrevBtn').addEventListener('click', () => {
      if (state.pdfDoc && state.pdfPageNum > 1) renderPdfPage(state.pdfPageNum - 1);
    });
    document.getElementById('pdfNextBtn').addEventListener('click', () => {
      if (state.pdfDoc && state.pdfPageNum < state.pdfDoc.numPages) renderPdfPage(state.pdfPageNum + 1);
    });

    async function scanAndSolveAllPdfPages() {
      if (!state.pdfDoc) return;
      const total = state.pdfDoc.numPages;
      ocrProgressWrap.classList.remove('hidden');
      let allQuestions = [];
      for (let p = 1; p <= total; p++) {
        const pct = Math.round((p / total) * 100);
        ocrStatusText.textContent = t(`Scanning PDF Page ${p} / ${total} for maths questions...`, `PDF पेज ${p} / ${total} में गणित के सवाल खोजे जा रहे हैं...`);
        ocrPctText.textContent = pct + '%';
        ocrProgressBar.style.width = pct + '%';

        const page = await state.pdfDoc.getPage(p);
        const textContent = await page.getTextContent();
        const rawLines = textContent.items.map((it) => it.str).join('\n');
        let found = extractMathCandidates(rawLines);

        // If scanned/image-only PDF page, run OCR on rendered page
        if (found.length === 0 && typeof Tesseract !== 'undefined') {
          const vp = page.getViewport({ scale: 1.6 });
          const tmpCanvas = document.createElement('canvas');
          tmpCanvas.width = vp.width;
          tmpCanvas.height = vp.height;
          await page.render({ canvasContext: tmpCanvas.getContext('2d'), viewport: vp }).promise;
          try {
            const pdfOcrLang = state.lang === 'en' ? 'eng' : state.lang === 'hi' ? 'hin' : 'hin+eng';
            const prep = await preprocessImageForOcr(tmpCanvas.toDataURL('image/png'));
            const slices = splitTwoColumnsIfNeeded(prep);
            let txt = '';
            for (const sl of slices) {
              const ocrRes = await Tesseract.recognize(sl, pdfOcrLang);
              txt += '\n' + ((ocrRes && ocrRes.data && ocrRes.data.text) || '');
            }
            found = extractMathCandidates(cleanMixedOcrText(txt));
          } catch (e) {}
        }
        allQuestions = allQuestions.concat(found);
      }
      ocrProgressWrap.classList.add('hidden');
      allQuestions = [...new Set(allQuestions)].slice(0, 30);

      if (allQuestions.length > 0) {
        scanQuestionInput.value = allQuestions[0];
        renderCandidates(allQuestions);
        solveAllBatch(allQuestions);
      } else {
        showToast(t('No maths equations found automatically — try AI Vision', 'सवाल अपने आप नहीं मिले — AI Vision आज़माएं'));
      }
    }

    document.getElementById('pdfScanAllPagesBtn').addEventListener('click', scanAndSolveAllPdfPages);

    // Sample Demo Image Generator
    document.getElementById('scanDemoBtn').addEventListener('click', () => {
      const c = document.createElement('canvas');
      c.width = 560;
      c.height = 180;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 28px monospace';
      ctx.fillText('Q1. 2x + 5 = 19', 36, 72);
      ctx.fillText('Q2. x^2 - 5x + 6 = 0', 36, 130);
      state.currentImageDataUrl = c.toDataURL('image/png');
      state.pdfDoc = null;
      scanPreviewWrap.classList.remove('hidden');
      scanPreviewImg.src = state.currentImageDataUrl;
      scanPreviewImg.classList.remove('hidden');
      pdfPreviewCanvas.classList.add('hidden');
      pdfControls.classList.add('hidden');
      renderCandidates(['2x + 5 = 19', 'x^2 - 5x + 6 = 0']);
      scanQuestionInput.value = '2x + 5 = 19';
      solveScannedQuestion(true);
    });

    document.getElementById('scanClearBtn').addEventListener('click', () => {
      scanQuestionInput.value = '';
      state.currentImageDataUrl = null;
      state.pdfDoc = null;
      scanPreviewWrap.classList.add('hidden');
      scanCandidatesWrap.classList.add('hidden');
      document.getElementById('scanAnswerBox').textContent = '';
      document.getElementById('scanStepsList').innerHTML = '';
    });

    // Built-in Bilingual Step-by-Step Math Solver for Scanned & Typed Text
    function detectVariable(str) {
      const cleaned = str.replace(/\b(sin|cos|tan|sec|csc|cosec|cot|asin|acos|atan|sqrt|log|ln|abs|pi)\b/gi, '');
      const m = cleaned.match(/[a-zA-Z]/);
      return m ? m[0].toLowerCase() : 'x';
    }

    function parsePolySide(side, varName) {
      const v = varName || 'x';
      let norm = side
        .replace(/\s+/g, '')
        .toLowerCase()
        .replace(/([+-]?\d*(?:\.\d+)?)\(([^()]+)\)/g, (_, m, inner) => {
          const factor = (m === '' || m === '+') ? 1 : (m === '-' ? -1 : Number(m));
          if (Number.isNaN(factor)) return `${m}(${inner})`;
          return inner.replace(/-/g, '+-').split('+').filter(Boolean).map((t) => {
            const tm = t.match(/^([+-]?\d*(?:\.\d+)?)(.*)$/);
            if (!tm) return t;
            const c = (tm[1] === '' || tm[1] === '+') ? 1 : (tm[1] === '-' ? -1 : Number(tm[1]));
            const prod = factor * c;
            return (prod >= 0 ? '+' : '') + prod + tm[2];
          }).join('');
        })
        .replace(/\*\*2/g, '^2')
        .replace(/\*/g, '')
        .replace(/-/g, '+-');
      const terms = norm.split('+').filter(Boolean);
      let a = 0, b = 0, c = 0;
      const quadRe = new RegExp(`^([+-]?\\d*(?:\\.\\d+)?)${v}\\^2$`);
      const linRe = new RegExp(`^([+-]?\\d*(?:\\.\\d+)?)${v}$`);
      for (const term of terms) {
        if (quadRe.test(term)) {
          const coef = term.replace(new RegExp(`${v}\\^2$`), '');
          a += (coef === '' || coef === '+') ? 1 : (coef === '-' ? -1 : Number(coef));
        } else if (linRe.test(term)) {
          const coef = term.replace(new RegExp(`${v}$`), '');
          b += (coef === '' || coef === '+') ? 1 : (coef === '-' ? -1 : Number(coef));
        } else if (!Number.isNaN(Number(term))) {
          c += Number(term);
        } else {
          return null;
        }
      }
      return { a, b, c };
    }

    function solveTrigEquation(lhs, rhs) {
      const m = lhs.replace(/\s+/g, '').match(/^([+-]?\d*(?:\.\d+)?)\*?(sin|cos|tan)\(([a-zA-Zθ])\)$/i);
      if (!m) return null;
      const coefStr = m[1];
      const coef = (coefStr === '' || coefStr === '+') ? 1 : (coefStr === '-' ? -1 : Number(coefStr));
      const fn = m[2].toLowerCase();
      const v = m[3];
      let targetVal;
      try {
        targetVal = compileExpression(rhs, false).eval() / coef;
      } catch (e) {
        return null;
      }
      if (!Number.isFinite(targetVal)) return null;
      if ((fn === 'sin' || fn === 'cos') && (targetVal < -1 || targetVal > 1)) {
        return {
          ansText: t('No real solution', 'कोई वास्तविक हल नहीं'),
          steps: [t(`${fn}(${v}) = ${formatNum(targetVal)} is outside [-1, 1]`, `${fn}(${v}) का मान [-1, 1] के बाहर है`)]
        };
      }
      const rad = fn === 'sin' ? Math.asin(targetVal) : fn === 'cos' ? Math.acos(targetVal) : Math.atan(targetVal);
      const ans = state.angleMode === 'DEG' ? (rad * 180) / Math.PI : rad;
      const unit = state.angleMode === 'DEG' ? '°' : ' rad';
      const steps = [
        t(`Given: ${lhs} = ${rhs}`, `दिया है: ${lhs} = ${rhs}`),
        t(`Isolate trig function: ${fn}(${v}) = ${formatNum(targetVal)}`, `${fn}(${v}) = ${formatNum(targetVal)}`),
        t(`Apply inverse ${fn}⁻¹(${formatNum(targetVal)}) in ${state.angleMode} mode`, `${state.angleMode} मोड में प्रतिलोम ${fn}⁻¹(${formatNum(targetVal)}) निकालें`),
        t(`${v} = ${formatNum(ans)}${unit}`, `${v} = ${formatNum(ans)}${unit}`)
      ];
      return { ansText: `${v} = ${formatNum(ans)}${unit}`, steps };
    }

    function solveEquationText(norm) {
      const parts = norm.split('=');
      if (parts.length !== 2) return null;
      const lhs = parts[0].trim();
      const rhs = parts[1].trim();

      const trigRes = solveTrigEquation(lhs, rhs);
      if (trigRes) return trigRes;

      const v = detectVariable(norm);
      const L = parsePolySide(lhs, v);
      const R = parsePolySide(rhs, v);
      if (!L || !R) return null;

      const a = L.a - R.a;
      const b = L.b - R.b;
      const c = L.c - R.c;

      // Quadratic: a != 0
      if (Math.abs(a) > 1e-12) {
        const D = b * b - 4 * a * c;
        const isFull = state.explainMode === 'full' || state.explainMode === 'teach';
        const steps = [
          t(`Standard form: ${formatNum(a)}${v}² ${b >= 0 ? '+ ' + formatNum(b) : '- ' + formatNum(Math.abs(b))}${v} ${c >= 0 ? '+ ' + formatNum(c) : '- ' + formatNum(Math.abs(c))} = 0`, `मानक रूप: ${formatNum(a)}${v}² ${b >= 0 ? '+ ' + formatNum(b) : '- ' + formatNum(Math.abs(b))}${v} ${c >= 0 ? '+ ' + formatNum(c) : '- ' + formatNum(Math.abs(c))} = 0`)
        ];
        if (isFull) {
          steps.push(t(`Compare with a${v}² + b${v} + c = 0 → a = ${formatNum(a)}, b = ${formatNum(b)}, c = ${formatNum(c)}`, `a${v}² + b${v} + c = 0 से तुलना करने पर: a = ${formatNum(a)}, b = ${formatNum(b)}, c = ${formatNum(c)}`));
        }
        steps.push(t(`Discriminant Δ = b² - 4ac = (${formatNum(b)})² - 4(${formatNum(a)})(${formatNum(c)}) = ${formatNum(b * b)} - (${formatNum(4 * a * c)}) = ${formatNum(D)}`, `विविक्तकर Δ = b² - 4ac = ${formatNum(b * b)} - (${formatNum(4 * a * c)}) = ${formatNum(D)}`));
        let ansText = '';
        if (D > 0) {
          const sqrtD = Math.sqrt(D);
          const x1 = (-b + sqrtD) / (2 * a);
          const x2 = (-b - sqrtD) / (2 * a);
          if (isFull) {
            steps.push(t(`Since Δ > 0, there are 2 distinct real roots. Quadratic formula: ${v} = (-b ± √Δ) / 2a`, `चूँकि Δ > 0 है, इसलिए 2 अलग वास्तविक मूल होंगे। श्रीधराचार्य सूत्र: ${v} = (-b ± √Δ) / 2a`));
            steps.push(t(`Substitute values: ${v} = (${formatNum(-b)} ± √${formatNum(D)}) / ${formatNum(2 * a)} = (${formatNum(-b)} ± ${formatNum(sqrtD)}) / ${formatNum(2 * a)}`, `मान रखने पर: ${v} = (${formatNum(-b)} ± ${formatNum(sqrtD)}) / ${formatNum(2 * a)}`));
            steps.push(t(`First root (+): ${v}₁ = (${formatNum(-b + sqrtD)}) / ${formatNum(2 * a)} = ${formatNum(x1)}`, `पहला मूल (+): ${v}₁ = ${formatNum(x1)}`));
            steps.push(t(`Second root (-): ${v}₂ = (${formatNum(-b - sqrtD)}) / ${formatNum(2 * a)} = ${formatNum(x2)}`, `दूसरा मूल (-): ${v}₂ = ${formatNum(x2)}`));
          } else {
            steps.push(t(`Apply formula: ${v} = (-b ± √Δ) / 2a → ${v}₁ = ${formatNum(x1)}, ${v}₂ = ${formatNum(x2)}`, `सूत्र लगाएं: ${v}₁ = ${formatNum(x1)}, ${v}₂ = ${formatNum(x2)}`));
          }
          ansText = `${v}₁ = ${formatNum(x1)}, ${v}₂ = ${formatNum(x2)}`;
        } else if (D === 0) {
          const x = -b / (2 * a);
          steps.push(t(`Δ = 0 → Repeated root: ${v} = -b / 2a = ${formatNum(-b)} / ${formatNum(2 * a)} = ${formatNum(x)}`, `Δ = 0 → समान मूल: ${v} = ${formatNum(x)}`));
          ansText = `${v} = ${formatNum(x)}`;
        } else {
          const rp = formatNum(-b / (2 * a));
          const ip = formatNum(Math.sqrt(-D) / Math.abs(2 * a));
          steps.push(t(`Δ < 0 → Complex roots: ${rp} ± ${ip}i`, `Δ < 0 → काल्पनिक मूल: ${rp} ± ${ip}i`));
          ansText = `${v} = ${rp} ± ${ip}i`;
        }
        return { ansText, steps };
      }

      // Linear: a == 0
      const isFull = state.explainMode === 'full' || state.explainMode === 'teach';
      const steps = [
        t(`Given equation: ${lhs} = ${rhs}`, `दिया गया समीकरण: ${lhs} = ${rhs}`)
      ];
      if (isFull) {
        steps.push(t(`Simplify both sides: Left = ${formatNum(L.b)}${v} ${L.c >= 0 ? '+ ' + formatNum(L.c) : '- ' + formatNum(Math.abs(L.c))}, Right = ${formatNum(R.b)}${v} ${R.c >= 0 ? '+ ' + formatNum(R.c) : '- ' + formatNum(Math.abs(R.c))}`, `दोनों पक्ष सरल करें: बायां = ${formatNum(L.b)}${v} ${L.c >= 0 ? '+ ' + formatNum(L.c) : '- ' + formatNum(Math.abs(L.c))}, दायां = ${formatNum(R.b)}${v} ${R.c >= 0 ? '+ ' + formatNum(R.c) : '- ' + formatNum(Math.abs(R.c))}`));
      }
      steps.push(t(`Move ${v} terms to LHS & constants to RHS: (${formatNum(L.b)} - ${formatNum(R.b)})${v} = ${formatNum(R.c)} - (${formatNum(L.c)}) → ${formatNum(b)}${v} = ${formatNum(-c)}`, `${v} वाले पद बाईं ओर और संख्याएं दाईं ओर ले जाएं: ${formatNum(b)}${v} = ${formatNum(-c)}`));
      if (Math.abs(b) < 1e-12) {
        const msg = Math.abs(c) < 1e-12 ? t('Infinite solutions', 'अनंत हल') : t('No solution', 'कोई हल नहीं');
        steps.push(msg);
        return { ansText: msg, steps };
      }
      const xVal = -c / b;
      steps.push(t(`Divide both sides by ${formatNum(b)}: ${v} = ${formatNum(-c)} / ${formatNum(b)} = ${formatNum(xVal)}`, `दोनों पक्षों को ${formatNum(b)} से भाग दें: ${v} = ${formatNum(xVal)}`));
      if (isFull) {
        const checkL = formatNum(L.b * xVal + L.c);
        const checkR = formatNum(R.b * xVal + R.c);
        steps.push(t(`Verify (जांच): Put ${v} = ${formatNum(xVal)} → LHS = ${checkL}, RHS = ${checkR} (Equal ✓)`, `जांच: ${v} = ${formatNum(xVal)} रखने पर बायां पक्ष = ${checkL}, दायां पक्ष = ${checkR} ✓`));
      }
      if (state.explainMode === 'teach') {
        steps.unshift(t(`👨‍🏫 Teacher: Our goal is to get "${v}" alone on one side by doing the exact same operation on both sides.`, `👨‍🏫 टीचर: हमारा लक्ष्य "${v}" को अकेला करना है—इसके लिए दोनों पक्षों में बराबर बदलाव करते हैं।`));
        steps.push(t(`💡 Common Mistake: When moving a number across "=", always flip its sign (+ becomes −, × becomes ÷).`, `💡 ध्यान रखें: "=" के दूसरी तरफ ले जाने पर चिह्न हमेशा उलट जाता है (+ का −, × का ÷)।`));
      }
      return { ansText: `${v} = ${formatNum(xVal)}`, steps };
    }

    function showShapeDiagram(shape, p1, p2) {
      const diagBox = document.getElementById('scanDiagramBox');
      if (!diagBox) return;
      let svg = '';
      if (shape === 'square') {
        svg = `<svg viewBox="0 0 180 120" class="w-44 h-28" aria-label="Square diagram"><rect x="45" y="18" width="76" height="76" fill="rgba(79,70,229,0.12)" stroke="#4f46e5" stroke-width="2.5"/><text x="83" y="110" font-size="11" font-weight="bold" text-anchor="middle" fill="currentColor">a = ${formatNum(p1)}</text><text x="130" y="60" font-size="11" font-weight="bold" fill="currentColor">a = ${formatNum(p1)}</text></svg>`;
      } else if (shape === 'rectangle') {
        svg = `<svg viewBox="0 0 200 120" class="w-48 h-28" aria-label="Rectangle diagram"><rect x="30" y="22" width="120" height="66" fill="rgba(79,70,229,0.12)" stroke="#4f46e5" stroke-width="2.5"/><text x="90" y="106" font-size="11" font-weight="bold" text-anchor="middle" fill="currentColor">l = ${formatNum(p1)}</text><text x="158" y="58" font-size="11" font-weight="bold" fill="currentColor">b = ${formatNum(p2)}</text></svg>`;
      } else if (shape === 'circle') {
        svg = `<svg viewBox="0 0 160 120" class="w-40 h-28" aria-label="Circle diagram"><circle cx="80" cy="60" r="42" fill="rgba(79,70,229,0.12)" stroke="#4f46e5" stroke-width="2.5"/><circle cx="80" cy="60" r="3" fill="#e11d48"/><line x1="80" y1="60" x2="122" y2="60" stroke="#e11d48" stroke-width="2"/><text x="100" y="54" font-size="11" font-weight="bold" text-anchor="middle" fill="currentColor">r = ${formatNum(p1)}</text></svg>`;
      } else if (shape === 'triangle') {
        svg = `<svg viewBox="0 0 180 120" class="w-44 h-28" aria-label="Triangle diagram"><polygon points="90,18 30,96 150,96" fill="rgba(79,70,229,0.12)" stroke="#4f46e5" stroke-width="2.5"/><text x="90" y="38" font-size="10" font-weight="bold" text-anchor="middle" fill="currentColor">${formatNum(180 - p1 - p2)}°</text><text x="48" y="90" font-size="10" font-weight="bold" fill="currentColor">${formatNum(p1)}°</text><text x="115" y="90" font-size="10" font-weight="bold" fill="currentColor">${formatNum(p2)}°</text></svg>`;
      } else if (shape === 'cylinder') {
        svg = `<svg viewBox="0 0 170 130" class="w-44 h-32" aria-label="Cylinder diagram"><ellipse cx="75" cy="24" rx="38" ry="11" fill="rgba(79,70,229,0.18)" stroke="#4f46e5" stroke-width="2.2"/><path d="M37 24 L37 96 A38 11 0 0 0 113 96 L113 24" fill="rgba(79,70,229,0.10)" stroke="#4f46e5" stroke-width="2.2"/><line x1="75" y1="24" x2="113" y2="24" stroke="#e11d48" stroke-width="2"/><text x="94" y="18" font-size="10" font-weight="bold" text-anchor="middle" fill="currentColor">r=${formatNum(p1)}</text><text x="122" y="64" font-size="11" font-weight="bold" fill="currentColor">h=${formatNum(p2)}</text></svg>`;
      }
      if (svg) {
        diagBox.innerHTML = svg;
        diagBox.classList.remove('hidden');
      }
    }

    function solveScannedQuestion(record = false) {
      const raw = scanQuestionInput.value.trim();
      const ansBox = document.getElementById('scanAnswerBox');
      const stepsList = document.getElementById('scanStepsList');
      const diagBox = document.getElementById('scanDiagramBox');
      if (diagBox) { diagBox.innerHTML = ''; diagBox.classList.add('hidden'); }

      if (!raw) {
        ansBox.textContent = '';
        stepsList.innerHTML = `<li class="list-none text-[var(--text-muted)]">${escapeHtml(t('Upload a photo/PDF or type a math question above.', 'ऊपर फोटो/PDF अपलोड करें या सवाल लिखें।'))}</li>`;
        return;
      }

      const asciiRaw = devanagariToAsciiDigits(raw);
      const norm = normalizeSpokenMath(asciiRaw)
        .replace(/[−–—]/g, '-')
        .replace(/[×✕]/g, '*')
        .replace(/[÷]/g, '/')
        .replace(/²/g, '^2')
        .replace(/=\s*$/, '')
        .replace(/\s+/g, ' ')
        .trim();

      // 0. Arithmetic Progression (AP) Solver: "a=5 d=3 n=23 an=?" or "AP: 2, 5, 8, 11"
      const isApKeyVal = /\b(?:a|d|n|an|sn)\s*=\s*[-\d.?]+/i.test(norm) && (/\bd\s*=/.test(norm.toLowerCase()) || /\ban\s*=/.test(norm.toLowerCase()) || /\bsn\s*=/.test(norm.toLowerCase()));
      const isApSeq = /^ap\s*[:\-]/i.test(norm);
      if (isApKeyVal || isApSeq) {
        const isTeach = state.explainMode === 'teach';
        const isFull = state.explainMode === 'full' || isTeach;
        let aVal = null, dVal = null, nVal = null, anVal = null, snVal = null;
        if (isApSeq) {
          const nums = norm.replace(/^ap\s*[:\-]/i, '').split(/[\s,;]+/).map(Number).filter((x) => !Number.isNaN(x));
          if (nums.length >= 3) {
            aVal = nums[0];
            dVal = nums[1] - nums[0];
            nVal = nums.length;
          }
        } else {
          const getParam = (k) => {
            const m = norm.match(new RegExp(`\\b${k}\\s*=\\s*([-+]?\\d+(?:\\.\\d+)?)`, 'i'));
            return m ? parseFloat(m[1]) : null;
          };
          aVal = getParam('a');
          dVal = getParam('d');
          nVal = getParam('n');
          anVal = getParam('an');
          snVal = getParam('sn');
        }

        const steps = [];
        if (isTeach) {
          steps.push(t('👨‍🏫 Teacher Note: In an Arithmetic Progression (AP), every next term increases or decreases by a fixed number called Common Difference (d).', '👨‍🏫 टीचर नोट: समांतर श्रेणी (AP) में हर अगला पद एक निश्चित संख्या से बढ़ता या घटता है, जिसे सार्व अंतर (d) कहते हैं।'));
        }

        // Case 1: Find an & Sn given a, d, n
        if (aVal !== null && dVal !== null && nVal !== null) {
          const an = aVal + (nVal - 1) * dVal;
          const sn = (nVal / 2) * (2 * aVal + (nVal - 1) * dVal);
          if (isFull) {
            steps.push(t(`Given: First term (a) = ${formatNum(aVal)}, Common difference (d) = ${formatNum(dVal)}, Number of terms (n) = ${formatNum(nVal)}`, `दिया है: पहला पद (a) = ${formatNum(aVal)}, सार्व अंतर (d) = ${formatNum(dVal)}, पदों की संख्या (n) = ${formatNum(nVal)}`));
          }
          steps.push(t(`Formula for nth term: aₙ = a + (n - 1) × d`, `nवें पद का सूत्र: aₙ = a + (n - 1) × d`));
          steps.push(t(`Substitute values: a_${formatNum(nVal)} = ${formatNum(aVal)} + (${formatNum(nVal)} - 1) × ${formatNum(dVal)} = ${formatNum(aVal)} + ${formatNum(nVal - 1)} × ${formatNum(dVal)}`, `मान रखने पर: a_${formatNum(nVal)} = ${formatNum(aVal)} + (${formatNum(nVal - 1)}) × ${formatNum(dVal)}`));
          steps.push(t(`Calculate: a_${formatNum(nVal)} = ${formatNum(aVal)} + (${formatNum((nVal - 1) * dVal)}) = ${formatNum(an)}`, `गणना करने पर: a_${formatNum(nVal)} = ${formatNum(aVal)} + (${formatNum((nVal - 1) * dVal)}) = ${formatNum(an)}`));
          steps.push(t(`Sum of ${formatNum(nVal)} terms: Sₙ = (n / 2) × [2a + (n - 1)d] = ${formatNum(sn)}`, `${formatNum(nVal)} पदों का योग: Sₙ = (n / 2) × [2a + (n - 1)d] = ${formatNum(sn)}`));
          if (isTeach) {
            steps.push(t(`💡 Tip: Remember why we use (n - 1) and not n: to reach the nth term from the 1st term, you only take (n - 1) jumps of size d!`, `💡 ट्रिक: (n - 1) इसलिए लेते हैं क्योंकि पहले पद से nवें पद तक पहुँचने के लिए केवल (n - 1) बार d जोड़ना पड़ता है!`));
          }
          const ans = `aₙ = ${formatNum(an)}, Sₙ = ${formatNum(sn)}`;
          ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${ans}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, ans);
          return;
        }

        // Case 2: Find n given a, d, an
        if (aVal !== null && dVal !== null && anVal !== null && Math.abs(dVal) > 1e-12) {
          const nRes = (anVal - aVal) / dVal + 1;
          steps.push(t(`Formula: aₙ = a + (n - 1)d → ${formatNum(anVal)} = ${formatNum(aVal)} + (n - 1)(${formatNum(dVal)})`, `सूत्र: aₙ = a + (n - 1)d → ${formatNum(anVal)} = ${formatNum(aVal)} + (n - 1)(${formatNum(dVal)})`));
          steps.push(t(`(n - 1) = (${formatNum(anVal)} - ${formatNum(aVal)}) / ${formatNum(dVal)} = ${formatNum((anVal - aVal) / dVal)}`, `(n - 1) = ${formatNum((anVal - aVal) / dVal)}`));
          steps.push(t(`n = ${formatNum(nRes)}`, `n = ${formatNum(nRes)}`));
          ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: n = ${formatNum(nRes)}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, `n = ${formatNum(nRes)}`);
          return;
        }
      }

      // 0B. Offline Simple & Compound Interest Solver (e.g. "A = 20000 R = 5% per anum T = 3y P = ?" or "P=10000 R=8% T=3 CI=?")
      const hasR = /\bR\s*=\s*[+-]?\d/i.test(norm);
      const hasT = /\bT\s*=\s*[+-]?\d/i.test(norm);
      const hasAorP = /\b(?:A|P)\s*=\s*[+-]?\d/i.test(norm);
      if (hasR && hasT && hasAorP) {
        const isTeach = state.explainMode === 'teach';
        const isFull = state.explainMode === 'full' || isTeach;
        const getVal = (k) => {
          const m = norm.match(new RegExp(`\\b${k}\\s*=\\s*([-+]?\\d+(?:\\.\\d+)?)`, 'i'));
          return m ? parseFloat(m[1]) : null;
        };
        const A = getVal('A'), P = getVal('P'), R = getVal('R'), T = getVal('T');
        const isSIOnly = /\bSI\b/i.test(norm) && !/\bCI\b/i.test(norm);

        if (A !== null && R !== null && T !== null && P === null) {
          const factor = Math.pow(1 + R / 100, T);
          const pCI = A / factor;
          const ci = A - pCI;
          const pSI = A / (1 + (R * T) / 100);
          const steps = [];
          if (isTeach) {
            steps.push(t('👨‍🏫 Teacher: When final Amount (A), Rate (R), and Time (T) are given, we work backwards from A = P(1 + R/100)^T to find Principal (P).', '👨‍🏫 टीचर: जब मिश्रधन (A), दर (R), और समय (T) दिया हो, तो मूलधन (P) निकालने के लिए A = P(1 + R/100)^T सूत्र का उपयोग करते हैं।'));
          }
          if (isFull) {
            steps.push(t(`Given: Amount (A) = ${formatNum(A)}, Rate (R) = ${formatNum(R)}% p.a., Time (T) = ${formatNum(T)} years`, `दिया है: मिश्रधन (A) = ${formatNum(A)}, दर (R) = ${formatNum(R)}%, समय (T) = ${formatNum(T)} वर्ष`));
          }
          steps.push(t(`Compound Interest formula: A = P × (1 + R/100)^T`, `चक्रवृद्धि ब्याज सूत्र: A = P × (1 + R/100)^T`));
          steps.push(t(`Substitute: ${formatNum(A)} = P × (1 + ${formatNum(R)}/100)^${formatNum(T)} = P × ${formatNum(Number(factor.toFixed(6)))}`, `मान रखने पर: ${formatNum(A)} = P × ${formatNum(Number(factor.toFixed(6)))}`));
          steps.push(t(`Principal (P) = ${formatNum(A)} / ${formatNum(Number(factor.toFixed(6)))} = ${formatNum(Number(pCI.toFixed(2)))} (CI = ${formatNum(Number(ci.toFixed(2)))})`, `मूलधन (P) = ${formatNum(Number(pCI.toFixed(2)))} (चक्रवृद्धि ब्याज = ${formatNum(Number(ci.toFixed(2)))})`));
          steps.push(t(`Note (if Simple Interest): P = ${formatNum(A)} / (1 + ${formatNum(R)}×${formatNum(T)}/100) = ${formatNum(Number(pSI.toFixed(2)))}`, `नोट (यदि साधारण ब्याज हो): P = ${formatNum(Number(pSI.toFixed(2)))}`));
          const ans = `P = ${formatNum(Number(pCI.toFixed(2)))} (CI)`;
          ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${ans}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, ans);
          return;
        }

        if (P !== null && R !== null && T !== null) {
          const factor = Math.pow(1 + R / 100, T);
          const aCI = P * factor;
          const ci = aCI - P;
          const si = (P * R * T) / 100;
          const steps = [
            t(`Given: P = ${formatNum(P)}, R = ${formatNum(R)}%, T = ${formatNum(T)} years`, `दिया है: P = ${formatNum(P)}, R = ${formatNum(R)}%, T = ${formatNum(T)} वर्ष`),
            t(`Compound Amount A = P(1 + R/100)^T = ${formatNum(P)} × ${formatNum(Number(factor.toFixed(6)))} = ${formatNum(Number(aCI.toFixed(2)))}`, `चक्रवृद्धि मिश्रधन A = ${formatNum(Number(aCI.toFixed(2)))}`),
            t(`Compound Interest (CI) = A - P = ${formatNum(Number(ci.toFixed(2)))}`, `चक्रवृद्धि ब्याज (CI) = ${formatNum(Number(ci.toFixed(2)))}`),
            t(`Simple Interest (SI) = (P × R × T)/100 = ${formatNum(Number(si.toFixed(2)))} (Amount = ${formatNum(Number((P + si).toFixed(2)))})`, `साधारण ब्याज (SI) = ${formatNum(Number(si.toFixed(2)))}`)
          ];
          const ans = isSIOnly ? `SI = ${formatNum(Number(si.toFixed(2)))}` : `CI = ${formatNum(Number(ci.toFixed(2)))}, A = ${formatNum(Number(aCI.toFixed(2)))}`;
          ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${ans}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, ans);
          return;
        }
      }

      // 0C. Offline Hindi & English Worksheet Word-Problem Solvers (HCF/LCM, Ratio+Sum, Reverse %, Profit->SP, Substitution, Triangle Angle, Mensuration, Expansion)
      const wNorm = norm.replace(/(\d),(?=\d{2,3}(?:,|\b))/g, '$1');

      // W1: HCF / GCD ("36 और 48 का महत्तम समापवर्तक (HCF)") & LCM ("12, 18 और 30 का लघुत्तम समापवर्त्य (LCM)")
      if (/\b(hcf|gcd|lcm)\b|महत्तम\s*समापवर्तक|लघुत्तम\s*समापवर्त्य/i.test(wNorm)) {
        const nums = (wNorm.match(/\d+/g) || []).map((n) => parseInt(n, 10)).filter((n) => n > 0);
        if (nums.length >= 2) {
          const isLcm = /\blcm\b|लघुत्तम/i.test(wNorm);
          const lcm2 = (a, b) => (a * b) / gcd(a, b);
          const res = isLcm ? nums.reduce((a, b) => lcm2(a, b)) : nums.reduce((a, b) => gcd(a, b));
          const title = isLcm ? t('LCM', 'लघुत्तम समापवर्त्य (LCM)') : t('HCF', 'महत्तम समापवर्तक (HCF)');
          const steps = [
            t(`Given numbers: ${nums.join(', ')}`, `दी गई संख्याएँ: ${nums.join(', ')}`),
            t(`Calculate ${title} of (${nums.join(', ')}) = ${res}`, `(${nums.join(', ')}) का ${title} = ${res}`)
          ];
          ansBox.innerHTML = formatMathHtml(`${title}: ${res}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, `${title} = ${res}`);
          return;
        }
      }

      // W2: Hindi Percentage ("640 का 15% कितना होगा?") & Reverse Percentage ("किसी संख्या में 20% की वृद्धि करने पर 360 प्राप्त होता है")
      const hiPctM = wNorm.match(/(\d+(?:\.\d+)?)\s*का\s*(\d+(?:\.\d+)?)\s*%/i);
      if (hiPctM) {
        const total = parseFloat(hiPctM[1]), p = parseFloat(hiPctM[2]);
        const res = (p / 100) * total;
        const steps = [
          t(`Given: ${p}% of ${total}`, `दिया है: ${total} का ${p}%`),
          t(`= (${p} / 100) × ${total} = ${formatNum(res)}`, `= (${p} / 100) × ${total} = ${formatNum(res)}`)
        ];
        ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${formatNum(res)}`);
        stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
        if (record) addHistory(raw, formatNum(res));
        return;
      }

      const revPctM = wNorm.match(/(\d+(?:\.\d+)?)\s*%.*?(?:वृद्धि|increase|बढ़ाने).*?(\d+(?:\.\d+)?)/i) || wNorm.match(/(\d+(?:\.\d+)?)\s*%.*?(?:कमी|decrease|घटाने).*?(\d+(?:\.\d+)?)/i);
      if (revPctM && /संख्या|number/i.test(wNorm)) {
        const p = parseFloat(revPctM[1]), finalVal = parseFloat(revPctM[2]);
        const isDec = /कमी|decrease|घटाने/i.test(wNorm);
        const factor = isDec ? (1 - p / 100) : (1 + p / 100);
        if (factor > 0) {
          const orig = finalVal / factor;
          const steps = [
            t(`Let original number = x`, `माना मूल संख्या = x`),
            t(`${isDec ? 'After decrease' : 'After increase'} of ${p}%: x × ${formatNum(factor)} = ${formatNum(finalVal)}`, `${p}% ${isDec ? 'कमी' : 'वृद्धि'} के बाद: x × ${formatNum(factor)} = ${formatNum(finalVal)}`),
            t(`x = ${formatNum(finalVal)} / ${formatNum(factor)} = ${formatNum(orig)}`, `x = ${formatNum(orig)}`)
          ];
          ansBox.innerHTML = formatMathHtml(`${t('Original Number', 'मूल संख्या')}: ${formatNum(orig)}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, formatNum(orig));
          return;
        }
      }

      // W3: Ratio + Sum ("दो संख्याओं का अनुपात 3 : 5 है और उनका योग 64 है")
      const ratioSumM = wNorm.match(/(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?).*?(?:योग|sum).*?(\d+(?:\.\d+)?)/i);
      if (ratioSumM) {
        const r1 = parseFloat(ratioSumM[1]), r2 = parseFloat(ratioSumM[2]), tot = parseFloat(ratioSumM[3]);
        const unit = tot / (r1 + r2);
        const n1 = r1 * unit, n2 = r2 * unit;
        const steps = [
          t(`Ratio = ${r1} : ${r2}, Sum = ${tot}`, `अनुपात = ${r1} : ${r2}, योग = ${tot}`),
          t(`Sum of parts = ${r1} + ${r2} = ${r1 + r2} ⇒ 1 part = ${tot}/${r1 + r2} = ${formatNum(unit)}`, `कुल भाग = ${r1 + r2} ⇒ 1 भाग = ${formatNum(unit)}`),
          t(`Numbers = ${formatNum(n1)} and ${formatNum(n2)}`, `संख्याएँ = ${formatNum(n1)} और ${formatNum(n2)}`)
        ];
        ansBox.innerHTML = formatMathHtml(`${t('Numbers', 'संख्याएँ')}: ${formatNum(n1)}, ${formatNum(n2)}`);
        stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
        if (record) addHistory(raw, `${formatNum(n1)}, ${formatNum(n2)}`);
        return;
      }

      // W4: Hindi Profit/Loss CP -> SP ("क्रय मूल्य ₹800 ... 15% लाभ ... विक्रय मूल्य")
      const hiPlM = wNorm.match(/(?:क्रय\s*मूल्य|cp).*?(\d+(?:\.\d+)?).*?(\d+(?:\.\d+)?)\s*%\s*(लाभ|हानि|profit|loss)/i);
      if (hiPlM) {
        const cp = parseFloat(hiPlM[1]), pct = parseFloat(hiPlM[2]), isLoss = /हानि|loss/i.test(hiPlM[3]);
        const delta = (cp * pct) / 100;
        const sp = isLoss ? cp - delta : cp + delta;
        const steps = [
          t(`Cost Price (CP) = ₹${formatNum(cp)}, ${isLoss ? 'Loss' : 'Profit'} = ${pct}%`, `क्रय मूल्य (CP) = ₹${formatNum(cp)}, ${isLoss ? 'हानि' : 'लाभ'} = ${pct}%`),
          t(`${isLoss ? 'Loss' : 'Profit'} amount = ${pct}% of ${formatNum(cp)} = ₹${formatNum(delta)}`, `राशि = ₹${formatNum(delta)}`),
          t(`Selling Price (SP) = ₹${formatNum(sp)}`, `विक्रय मूल्य (SP) = ₹${formatNum(sp)}`)
        ];
        ansBox.innerHTML = formatMathHtml(`${t('Selling Price (SP)', 'विक्रय मूल्य (SP)')}: ₹${formatNum(sp)}`);
        stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
        if (record) addHistory(raw, `SP = ₹${formatNum(sp)}`);
        return;
      }

      // W5: 2-Variable Substitution ("2x + 3y = 19 तथा x = 5, तो y ज्ञात कीजिए")
      const subM = wNorm.match(/([0-9a-zA-Z+\-*/^.\s]+=[0-9a-zA-Z+\-*/^.\s]+).*?\b([a-zA-Z])\s*=\s*([-+]?\d+(?:\.\d+)?)/i);
      if (subM && /तथा|and|if|यदि/i.test(wNorm)) {
        const eqStr = subM[1].trim(), knownVar = subM[2].toLowerCase(), knownVal = subM[3];
        const substitutedEq = eqStr.replace(new RegExp(`(\\d)\\s*${knownVar}\\b`, 'gi'), `$1*${knownVal}`).replace(new RegExp(`\\b${knownVar}\\b`, 'gi'), knownVal);
        // Evaluate arithmetic expressions inside substitutedEq before solving
        const partsSub = substitutedEq.split('=');
        if (partsSub.length === 2) {
          const otherVar = detectVariable(substitutedEq);
          const cleanSub = partsSub.map((side) => {
            const mulEval = side.replace(/(\d+(?:\.\d+)?)\s*\*\s*(\d+(?:\.\d+)?)/g, (_, a, b) => String(Number(a) * Number(b)));
            if (!new RegExp(`\\b${otherVar}\\b`, 'i').test(mulEval)) {
              try { return String(compileExpression(mulEval, false).eval()); } catch (e) { return mulEval; }
            }
            return mulEval;
          }).join(' = ');
          const eqRes = solveEquationText(cleanSub);
          if (eqRes) {
            eqRes.steps.unshift(t(`Substitute ${knownVar} = ${knownVal} into ${eqStr} → ${cleanSub}`, `${eqStr} में ${knownVar} = ${knownVal} रखने पर → ${cleanSub}`));
            ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${eqRes.ansText}`);
            stepsList.innerHTML = eqRes.steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
            if (record) addHistory(raw, eqRes.ansText);
            return;
          }
        }
      }

      // W6: Algebraic Expansion "(a + 5)(a - 5)" or "(x + 3)(x + 4)"
      const expM = wNorm.match(/\(([a-zA-Z])\s*([+-]\s*\d+(?:\.\d+)?)\)\s*\(\s*\1\s*([+-]\s*\d+(?:\.\d+)?)\)/);
      if (expM) {
        const vr = expM[1], p = parseFloat(expM[2].replace(/\s+/g, '')), q = parseFloat(expM[3].replace(/\s+/g, ''));
        const b = p + q, c = p * q;
        const expanded = `${vr}²${b === 0 ? '' : (b > 0 ? ' + ' + formatNum(b) + vr : ' - ' + formatNum(Math.abs(b)) + vr)}${c === 0 ? '' : (c > 0 ? ' + ' + formatNum(c) : ' - ' + formatNum(Math.abs(c)))}`;
        const steps = [
          t(`Identity: (x + a)(x + b) = x² + (a + b)x + ab`, `सर्वसमिका: (x + a)(x + b) = x² + (a + b)x + ab`),
          t(`Here a = ${formatNum(p)}, b = ${formatNum(q)}`, `यहाँ a = ${formatNum(p)}, b = ${formatNum(q)}`),
          t(`Expanded form = ${expanded}`, `विस्तारित रूप = ${expanded}`)
        ];
        ansBox.innerHTML = formatMathHtml(`${t('Expanded Form', 'विस्तारित रूप')}: ${expanded}`);
        stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
        if (record) addHistory(raw, expanded);
        return;
      }

      // W7: Triangle 3rd Angle ("त्रिभुज के दो कोण 55° और 65° हैं")
      if (/त्रिभुज|triangle/i.test(wNorm) && /कोण|angle/i.test(wNorm)) {
        const angs = (wNorm.match(/\d+(?:\.\d+)?/g) || []).map(Number);
        if (angs.length >= 2) {
          const third = 180 - (angs[0] + angs[1]);
          const steps = [
            t(`Angle sum property of triangle: ∠A + ∠B + ∠C = 180°`, `त्रिभुज के तीनों कोणों का योग = 180°`),
            t(`Third angle = 180° - (${angs[0]}° + ${angs[1]}°) = ${formatNum(third)}°`, `तीसरा कोण = 180° - (${angs[0]}° + ${angs[1]}°) = ${formatNum(third)}°`)
          ];
          showShapeDiagram('triangle', angs[0], angs[1]);
          ansBox.innerHTML = formatMathHtml(`${t('Third Angle', 'तीसरा कोण')}: ${formatNum(third)}°`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, `${formatNum(third)}°`);
          return;
        }
      }

      // W8: Mensuration Word Problems (Square, Rectangle, Circle, Cylinder)
      if (/वर्ग|square/i.test(wNorm) && /भुजा|side/i.test(wNorm) && !/अंतर|root/i.test(wNorm)) {
        const sideM = wNorm.match(/\d+(?:\.\d+)?/);
        if (sideM) {
          const a = parseFloat(sideM[0]);
          const perim = 4 * a, area = a * a;
          const steps = [
            t(`Square side (a) = ${formatNum(a)}`, `वर्ग की भुजा (a) = ${formatNum(a)}`),
            t(`Perimeter = 4 × a = ${formatNum(perim)}`, `परिमाप = 4 × a = ${formatNum(perim)}`),
            t(`Area = a² = ${formatNum(area)}`, `क्षेत्रफल = a² = ${formatNum(area)}`)
          ];
          showShapeDiagram('square', a, a);
          ansBox.innerHTML = formatMathHtml(`Perimeter = ${formatNum(perim)}, Area = ${formatNum(area)}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, `P=${formatNum(perim)}, A=${formatNum(area)}`);
          return;
        }
      }
      if (/(?:^|\s)आयत(?:\s|ों|$)|\brectangle\b/i.test(wNorm)) {
        const nums = (wNorm.match(/\d+(?:\.\d+)?/g) || []).map(Number);
        if (nums.length >= 2) {
          const l = nums[0], b = nums[1], area = l * b, perim = 2 * (l + b);
          const steps = [
            t(`Length (l) = ${l}, Breadth (b) = ${b}`, `लंबाई (l) = ${l}, चौड़ाई (b) = ${b}`),
            t(`Area = l × b = ${formatNum(area)}`, `क्षेत्रफल = l × b = ${formatNum(area)}`),
            t(`Perimeter = 2(l + b) = ${formatNum(perim)}`, `परिमाप = 2(l + b) = ${formatNum(perim)}`)
          ];
          showShapeDiagram('rectangle', l, b);
          ansBox.innerHTML = formatMathHtml(`Area = ${formatNum(area)}, Perimeter = ${formatNum(perim)}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, `A=${formatNum(area)}, P=${formatNum(perim)}`);
          return;
        }
      }
      if (/वृत्त|circle/i.test(wNorm) && /त्रिज्या|radius/i.test(wNorm)) {
        const rM = wNorm.match(/\d+(?:\.\d+)?/);
        if (rM) {
          const r = parseFloat(rM[0]);
          const piVal = /22\s*\/\s*7/.test(wNorm) ? (22 / 7) : Math.PI;
          const circ = 2 * piVal * r, area = piVal * r * r;
          const steps = [
            t(`Radius (r) = ${r}`, `त्रिज्या (r) = ${r}`),
            t(`Circumference = 2πr = ${formatNum(Number(circ.toFixed(2)))}`, `परिधि = 2πr = ${formatNum(Number(circ.toFixed(2)))}`),
            t(`Area = πr² = ${formatNum(Number(area.toFixed(2)))}`, `क्षेत्रफल = πr² = ${formatNum(Number(area.toFixed(2)))}`)
          ];
          showShapeDiagram('circle', r, r);
          ansBox.innerHTML = formatMathHtml(`Circumference = ${formatNum(Number(circ.toFixed(2)))}, Area = ${formatNum(Number(area.toFixed(2)))}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, `C=${formatNum(Number(circ.toFixed(2)))}`);
          return;
        }
      }
      if (/बेलन|cylinder/i.test(wNorm)) {
        const nums = (wNorm.match(/\d+(?:\.\d+)?/g) || []).map(Number);
        if (nums.length >= 2) {
          const r = nums[0], h = nums[1];
          const piVal = /22\s*\/\s*7/.test(wNorm) ? (22 / 7) : Math.PI;
          const vol = piVal * r * r * h;
          const steps = [
            t(`Cylinder: Radius (r) = ${r}, Height (h) = ${h}`, `बेलन: त्रिज्या (r) = ${r}, ऊँचाई (h) = ${h}`),
            t(`Volume = πr²h = ${formatNum(Number(vol.toFixed(2)))}`, `आयतन = πr²h = ${formatNum(Number(vol.toFixed(2)))}`)
          ];
          showShapeDiagram('cylinder', r, h);
          ansBox.innerHTML = formatMathHtml(`${t('Volume', 'आयतन')}: ${formatNum(Number(vol.toFixed(2)))}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, `Vol = ${formatNum(Number(vol.toFixed(2)))}`);
          return;
        }
      }

      // W9: Strip common Hindi/English instruction phrases so pure expressions/equations inside sentences still solve!
      const strippedInstr = wNorm
        .replace(/^(?:यदि|if)\s+/i, '')
        .replace(/[,।.]?\s*(?:का\s*मान\s*(?:सरलतम\s*रूप\s*में\s*)?(?:ज्ञात\s*कीजिए|लिखिए)|को\s*हल\s*कीजिए|का\s*गुणनखंड\s*कीजिए|के\s*सभी\s*मूल\s*ज्ञात\s*कीजिए|का\s*विस्तार\s*कीजिए|ज्ञात\s*कीजिए|तो\s*[a-zA-Z]\s*का\s*मान\s*ज्ञात\s*कीजिए).*$/i, '')
        .trim();

      // W10: Fraction addition/subtraction exact form ("3/4 + 5/8")
      const fracExprM = strippedInstr.match(/^(-?\d+)\s*\/\s*(\d+)\s*([+-])\s*(-?\d+)\s*\/\s*(\d+)$/);
      if (fracExprM) {
        const n1 = parseInt(fracExprM[1], 10), d1 = parseInt(fracExprM[2], 10);
        const op = fracExprM[3], n2 = parseInt(fracExprM[4], 10), d2 = parseInt(fracExprM[5], 10);
        if (d1 !== 0 && d2 !== 0) {
          const num = op === '+' ? (n1 * d2 + n2 * d1) : (n1 * d2 - n2 * d1);
          const den = d1 * d2;
          const g = gcd(num, den);
          const sn = num / g, sd = den / g;
          const steps = [
            t(`Given: ${n1}/${d1} ${op} ${n2}/${d2}`, `दिया है: ${n1}/${d1} ${op} ${n2}/${d2}`),
            t(`Common denominator: (${n1 * d2} ${op} ${n2 * d1}) / ${den} = ${num}/${den}`, `हर समान करने पर: ${num}/${den}`),
            t(`Simplified form = ${sn}/${sd} (Decimal: ${formatNum(sn / sd)})`, `सरलतम रूप = ${sn}/${sd} (${formatNum(sn / sd)})`)
          ];
          ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${sn}/${sd} (${formatNum(sn / sd)})`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, `${sn}/${sd}`);
          return;
        }
      }

      // Use strippedInstr for equation / polynomial / arithmetic checks below if it differs
      const evalTarget = strippedInstr || wNorm;

      // 1. Check Percentage ("15% of 240")
      const pctMatch = norm.match(/^(-?\d+(?:\.\d+)?)\s*%\s*(?:of|ka|का)\s*(-?\d+(?:\.\d+)?)$/i);
      if (pctMatch) {
        const p = parseFloat(pctMatch[1]);
        const total = parseFloat(pctMatch[2]);
        const res = (p / 100) * total;
        const steps = [
          t(`Given: ${p}% of ${total}`, `दिया है: ${total} का ${p}%`),
          t(`Convert percentage to fraction: (${p} / 100) × ${total}`, `प्रतिशत को भिन्न में बदलें: (${p} / 100) × ${total}`),
          t(`Multiply: ${formatNum(p / 100)} × ${total} = ${formatNum(res)}`, `गुणा करें: ${formatNum(p / 100)} × ${total} = ${formatNum(res)}`)
        ];
        ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${formatNum(res)}`);
        stepsList.innerHTML = steps.map((s) => `<li>${formatMathHtml(s)}</li>`).join('');
        if (record) addHistory(raw, formatNum(res));
        return;
      }

      // 2. Check Equation (=)
      if (evalTarget.includes('=')) {
        const eqRes = solveEquationText(evalTarget);
        if (eqRes) {
          ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${eqRes.ansText}`);
          stepsList.innerHTML = eqRes.steps.map((s) => `<li>${formatMathHtml(s)}</li>`).join('');
          if (record) addHistory(raw, eqRes.ansText);
          return;
        }
      }

      // 3. Arithmetic / Scientific Expression
      try {
        const compiled = compileExpression(evalTarget, false);
        const val = compiled.eval();
        if (typeof val === 'number' && Number.isFinite(val)) {
          const formatted = formatNum(val);
          const trigExactTable = {
            sin: { 0: '0', 30: '1/2', 45: '1/√2', 60: '√3/2', 90: '1' },
            cos: { 0: '1', 30: '√3/2', 45: '1/√2', 60: '1/2', 90: '0' },
            tan: { 0: '0', 30: '1/√3', 45: '1', 60: '√3', 90: '∞' },
            cosec: { 30: '2', 45: '√2', 60: '2/√3', 90: '1' },
            csc: { 30: '2', 45: '√2', 60: '2/√3', 90: '1' },
            sec: { 0: '1', 30: '2/√3', 45: '√2', 60: '2' },
            cot: { 30: '√3', 45: '1', 60: '1/√3', 90: '0' }
          };
          const isTeach = state.explainMode === 'teach';
          const isFull = state.explainMode === 'full' || isTeach;
          const cleanDisplay = raw.replace(/=\s*$/, '').trim();
          const steps = [];
          if (isTeach) {
            steps.push(t('👨‍🏫 Teacher: First, replace each trigonometric ratio using the standard 0°–90° table, then simplify step-by-step.', '👨‍🏫 टीचर: सबसे पहले त्रिकोणमिति सारणी (0°–90°) से हर पद का मान रखें, फिर BODMAS से हल करें।'));
          }
          steps.push(t(`Given Expression: ${cleanDisplay}`, `दिया गया व्यंजक: ${cleanDisplay}`));

          const trigMatches = [...norm.matchAll(/\b(sin|cos|tan|cosec|csc|sec|cot)\s*\(?(\d+)\)?°?/gi)];
          if (trigMatches.length > 0 && state.angleMode === 'DEG') {
            const exactParts = [];
            let substituted = cleanDisplay;
            const decParts = [];
            trigMatches.forEach((m) => {
              const fn = m[1].toLowerCase(), ang = m[2];
              if (trigExactTable[fn] && trigExactTable[fn][ang] !== undefined) {
                const exactVal = trigExactTable[fn][ang];
                exactParts.push(`${fn} ${ang}° = ${exactVal}`);
                const reItem = new RegExp(`\\b${fn}\\s*\\(?${ang}\\)?°?`, 'i');
                substituted = substituted.replace(reItem, exactVal.includes('/') ? `(${exactVal})` : exactVal);
                try {
                  const dv = compileExpression(`${fn}(${ang})`, false).eval();
                  if (Number.isFinite(dv)) decParts.push(`${exactVal} ≈ ${formatNum(Number(dv.toFixed(4)))}`);
                } catch (e) {}
              }
            });
            if (exactParts.length > 0) {
              steps.push(t(`From Trigonometry Table: ${exactParts.join(', ')}`, `त्रिकोणमिति सारणी से मान: ${exactParts.join(', ')}`));
              if (isFull) {
                steps.push(t(`Substitute values: ${substituted}`, `समीकरण में मान रखने पर: ${substituted}`));
                if (decParts.length > 0) {
                  steps.push(t(`Decimal values: ${decParts.join(', ')}`, `दशमलव मान: ${decParts.join(', ')}`));
                }
              }
            }
          } else if (isFull) {
            // Show term-by-term breakdown for multi-term arithmetic expressions
            const topTerms = norm.split(/\s*([+-])\s*/).filter(Boolean);
            if (topTerms.length >= 3) {
              const evalTerms = topTerms.map((tk) => {
                if (tk === '+' || tk === '-') return tk;
                try {
                  const v = compileExpression(tk, false).eval();
                  return Number.isFinite(v) ? formatNum(Number(v.toFixed(4))) : tk;
                } catch (e) { return tk; }
              });
              steps.push(t(`Evaluate each part: ${evalTerms.join(' ')}`, `प्रत्येक भाग को हल करने पर: ${evalTerms.join(' ')}`));
            }
          }
          steps.push(t(`Final Answer (${state.angleMode} mode) = ${formatted}`, `अंतिम उत्तर (${state.angleMode} मोड) = ${formatted}`));
          ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${formatted}`);
          stepsList.innerHTML = steps.map((s) => `<li>${formatMathHtml(s)}</li>`).join('');
          if (record) addHistory(norm, formatted);
          return;
        }
      } catch (e) {}

      // 3B. Class 1-12 Offline Engine: Polynomial Factorization, Calculus (d/dx, ∫), nCr/nPr, Inequalities, 2x2 System
      // A) 2x2 System separated by comma or semicolon: "2x + 3y = 13, x - y = -1"
      if (norm.includes('=') && (norm.includes(',') || norm.includes(';'))) {
        const eqs = norm.split(/[;,]/).map((q) => q.trim()).filter(Boolean);
        if (eqs.length === 2 && eqs[0].includes('=') && eqs[1].includes('=')) {
          const parse2V = (eq) => {
            const [L, R] = eq.split('=');
            const side = (st) => {
              let cX = 0, cY = 0, cC = 0;
              const terms = st.replace(/\s+/g, '').toLowerCase().replace(/-/g, '+-').split('+').filter(Boolean);
              for (const tm of terms) {
                if (/x$/.test(tm)) { const k = tm.slice(0, -1); cX += (k === '' || k === '+') ? 1 : (k === '-' ? -1 : Number(k)); }
                else if (/y$/.test(tm)) { const k = tm.slice(0, -1); cY += (k === '' || k === '+') ? 1 : (k === '-' ? -1 : Number(k)); }
                else if (!Number.isNaN(Number(tm))) cC += Number(tm);
                else return null;
              }
              return { x: cX, y: cY, c: cC };
            };
            const ls = side(L), rs = side(R);
            if (!ls || !rs) return null;
            return { a: ls.x - rs.x, b: ls.y - rs.y, c: rs.c - ls.c };
          };
          const e1 = parse2V(eqs[0]), e2 = parse2V(eqs[1]);
          if (e1 && e2) {
            const det = e1.a * e2.b - e2.a * e1.b;
            const detX = e1.c * e2.b - e2.c * e1.b;
            const detY = e1.a * e2.c - e2.a * e1.c;
            if (Math.abs(det) > 1e-12) {
              const xVal = detX / det, yVal = detY / det;
              const steps = [
                t(`System: (${eqs[0]}) and (${eqs[1]})`, `समीकरण: (${eqs[0]}) और (${eqs[1]})`),
                t(`Determinant D = (${e1.a})(${e2.b}) - (${e2.a})(${e1.b}) = ${formatNum(det)}`, `सारणिक D = ${formatNum(det)}`),
                t(`Dx = ${formatNum(detX)}, Dy = ${formatNum(detY)}`, `Dx = ${formatNum(detX)}, Dy = ${formatNum(detY)}`),
                t(`x = Dx/D = ${formatNum(xVal)}, y = Dy/D = ${formatNum(yVal)}`, `x = ${formatNum(xVal)}, y = ${formatNum(yVal)}`)
              ];
              const ans = `x = ${formatNum(xVal)}, y = ${formatNum(yVal)}`;
              ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${ans}`);
              stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
              if (record) addHistory(raw, ans);
              return;
            }
          }
        }
      }

      // B) Linear Inequality: <, >, <=, >=, ≤, ≥
      const ineqMatch = norm.match(/^(.+?)(<=|>=|≤|≥|<|>)(.+)$/);
      if (ineqMatch) {
        const lhs = ineqMatch[1].trim(), op = ineqMatch[2], rhs = ineqMatch[3].trim();
        const v = detectVariable(norm);
        const L = parsePolySide(lhs, v), R = parsePolySide(rhs, v);
        if (L && R && Math.abs(L.a - R.a) < 1e-12) {
          const b = L.b - R.b, c = R.c - L.c;
          if (Math.abs(b) > 1e-12) {
            const flipMap = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '≤': '≥', '≥': '≤' };
            const finalOp = b < 0 ? (flipMap[op] || op) : op;
            const val = c / b;
            const steps = [
              t(`Inequality: ${lhs} ${op} ${rhs}`, `असमिका: ${lhs} ${op} ${rhs}`),
              t(`Simplify: ${formatNum(b)}${v} ${op} ${formatNum(c)}`, `सरल करें: ${formatNum(b)}${v} ${op} ${formatNum(c)}`),
              b < 0 ? t(`Divide by negative (${formatNum(b)}) → inequality sign flips to ${finalOp}`, `ऋणात्मक संख्या (${formatNum(b)}) से भाग देने पर चिह्न बदलकर ${finalOp} हो जाता है`) : t(`Divide by ${formatNum(b)}`, `${formatNum(b)} से भाग दें`),
              `${v} ${finalOp} ${formatNum(val)}`
            ];
            ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${v} ${finalOp} ${formatNum(val)}`);
            stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
            if (record) addHistory(raw, `${v} ${finalOp} ${formatNum(val)}`);
            return;
          }
        }
      }

      // C) Permutations & Combinations: 5C2 or 5P2
      const combMatch = norm.match(/^(\d+)\s*([CPcp])\s*(\d+)$/);
      if (combMatch) {
        const n = parseInt(combMatch[1], 10), type = combMatch[2].toUpperCase(), r = parseInt(combMatch[3], 10);
        if (n >= r && r >= 0 && n <= 170) {
          const res = type === 'C' ? factorial(n) / (factorial(r) * factorial(n - r)) : factorial(n) / factorial(n - r);
          const formula = type === 'C' ? `nCr = n! / (r!(n-r)!)` : `nPr = n! / (n-r)!`;
          const steps = [
            t(`Formula: ${formula}`, `सूत्र: ${formula}`),
            t(`Substitute n = ${n}, r = ${r}`, `n = ${n}, r = ${r} रखने पर`),
            `${n}${type}${r} = ${formatNum(res)}`
          ];
          ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${formatNum(res)}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, formatNum(res));
          return;
        }
      }

      // D) Class 11-12 Symbolic Derivative: d/dx(...) or diff(...) or derivative of ...
      const diffMatch = norm.match(/^(?:d\/dx|diff|derivative\s+of)\s*(.+)$/i);
      if (diffMatch) {
        const body = diffMatch[1].trim().replace(/^\((.*)\)$/, '$1').trim();
        const v = detectVariable(body);
        const terms = body.replace(/\s+/g, '').replace(/-/g, '+-').split('+').filter(Boolean);
        const derivTerms = [];
        const stepLines = [t(`Differentiate term-by-term with respect to ${v} (Power Rule: d/d${v}[${v}ⁿ] = n·${v}ⁿ⁻¹)`, `${v} के सापेक्ष अवकलन करें (Power Rule: d/d${v}[${v}ⁿ] = n·${v}ⁿ⁻¹)`)];
        let ok = terms.length > 0;
        for (const tm of terms) {
          if (/^([+-]?\d*(?:\.\d+)?)\*?sin\(([a-zA-Z])\)$/i.test(tm)) {
            const m = tm.match(/^([+-]?\d*(?:\.\d+)?)\*?sin\(([a-zA-Z])\)$/i);
            const k = (m[1] === '' || m[1] === '+') ? 1 : (m[1] === '-' ? -1 : Number(m[1]));
            derivTerms.push(`${k === 1 ? '' : k === -1 ? '-' : k}cos(${m[2]})`);
            stepLines.push(`d/d${v}[${tm}] = ${k === 1 ? '' : k === -1 ? '-' : k}cos(${m[2]})`);
          } else if (/^([+-]?\d*(?:\.\d+)?)\*?cos\(([a-zA-Z])\)$/i.test(tm)) {
            const m = tm.match(/^([+-]?\d*(?:\.\d+)?)\*?cos\(([a-zA-Z])\)$/i);
            const k = (m[1] === '' || m[1] === '+') ? 1 : (m[1] === '-' ? -1 : Number(m[1]));
            derivTerms.push(`${-k === 1 ? '' : -k === -1 ? '-' : -k}sin(${m[2]})`);
            stepLines.push(`d/d${v}[${tm}] = ${-k === 1 ? '' : -k === -1 ? '-' : -k}sin(${m[2]})`);
          } else {
            const pm = tm.match(new RegExp(`^([+-]?\\d*(?:\\.\\d+)?)\\*?${v}(?:\\^([+-]?\\d+))?$`, 'i'));
            if (pm) {
              const k = (pm[1] === '' || pm[1] === '+') ? 1 : (pm[1] === '-' ? -1 : Number(pm[1]));
              const p = pm[2] ? parseInt(pm[2], 10) : 1;
              const nk = k * p, np = p - 1;
              let out = np === 0 ? `${formatNum(nk)}` : np === 1 ? `${formatNum(nk)}${v}` : `${formatNum(nk)}${v}^${np}`;
              derivTerms.push(out);
              stepLines.push(`d/d${v}[${tm}] = ${out}`);
            } else if (!Number.isNaN(Number(tm))) {
              stepLines.push(`d/d${v}[${tm}] = 0`);
            } else { ok = false; }
          }
        }
        if (ok) {
          const finalDeriv = derivTerms.length ? derivTerms.join(' + ').replace(/\+\s*-/g, '- ') : '0';
          ansBox.innerHTML = formatMathHtml(`${t('Derivative', 'अवकलज')}: ${finalDeriv}`);
          stepsList.innerHTML = stepLines.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, finalDeriv);
          return;
        }
      }

      // E) Class 12 Symbolic Indefinite Integral: integrate(...) or ∫(...)dx
      const intMatch = norm.match(/^(?:∫|integrate|integral\s+of)\s*(.+?)(?:\s*d[a-zA-Z])?$/i);
      if (intMatch) {
        const body = intMatch[1].trim().replace(/^\((.*)\)$/, '$1').trim();
        const v = detectVariable(body);
        const terms = body.replace(/\s+/g, '').replace(/-/g, '+-').split('+').filter(Boolean);
        const intTerms = [];
        const stepLines = [t(`Integrate term-by-term (Power Rule: ∫${v}ⁿ d${v} = ${v}ⁿ⁺¹ / (n+1))`, `समाकलन करें (Power Rule: ∫${v}ⁿ d${v} = ${v}ⁿ⁺¹ / (n+1))`)];
        let ok = terms.length > 0;
        for (const tm of terms) {
          const pm = tm.match(new RegExp(`^([+-]?\\d*(?:\\.\\d+)?)\\*?${v}(?:\\^(\\d+))?$`, 'i'));
          if (pm) {
            const k = (pm[1] === '' || pm[1] === '+') ? 1 : (pm[1] === '-' ? -1 : Number(pm[1]));
            const p = pm[2] ? parseInt(pm[2], 10) : 1;
            const np = p + 1;
            const coef = k / np;
            const coefStr = Number.isInteger(coef) ? (coef === 1 ? '' : coef === -1 ? '-' : formatNum(coef)) : `(${formatNum(k)}/${np})`;
            const out = `${coefStr}${v}^${np}`;
            intTerms.push(out);
            stepLines.push(`∫(${tm})d${v} = ${out}`);
          } else if (!Number.isNaN(Number(tm))) {
            const k = Number(tm);
            const out = `${formatNum(k)}${v}`;
            intTerms.push(out);
            stepLines.push(`∫(${tm})d${v} = ${out}`);
          } else { ok = false; }
        }
        if (ok) {
          const finalInt = (intTerms.length ? intTerms.join(' + ').replace(/\+\s*-/g, '- ') : '0') + ' + C';
          ansBox.innerHTML = formatMathHtml(`${t('Integral', 'समाकलन')}: ${finalInt}`);
          stepsList.innerHTML = stepLines.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, finalInt);
          return;
        }
      }

      // F) Polynomial Factorization & Roots WITHOUT '=' (e.g. x² + 7x + 10 or 2x² - 5x - 3)
      if (!evalTarget.includes('=')) {
        const v = detectVariable(evalTarget);
        const poly = parsePolySide(evalTarget, v);
        if (poly && Math.abs(poly.a) > 1e-12) {
          const { a, b, c } = poly;
          const D = b * b - 4 * a * c;
          const steps = [
            t(`Quadratic polynomial: ${formatNum(a)}${v}² ${b >= 0 ? '+ ' + formatNum(b) : '- ' + formatNum(Math.abs(b))}${v} ${c >= 0 ? '+ ' + formatNum(c) : '- ' + formatNum(Math.abs(c))}`, `द्विघात बहुपद: ${formatNum(a)}${v}² ${b >= 0 ? '+ ' + formatNum(b) : '- ' + formatNum(Math.abs(b))}${v} ${c >= 0 ? '+ ' + formatNum(c) : '- ' + formatNum(Math.abs(c))}`),
            t(`Compare with a${v}² + b${v} + c → a = ${formatNum(a)}, b = ${formatNum(b)}, c = ${formatNum(c)}`, `a = ${formatNum(a)}, b = ${formatNum(b)}, c = ${formatNum(c)}`),
            t(`Discriminant Δ = b² - 4ac = ${formatNum(D)}`, `विविक्तकर Δ = b² - 4ac = ${formatNum(D)}`)
          ];
          let ansText = '';
          if (D >= 0) {
            const r1 = (-b + Math.sqrt(D)) / (2 * a);
            const r2 = (-b - Math.sqrt(D)) / (2 * a);
            const f1 = r1 === 0 ? v : `(${v} ${r1 > 0 ? '- ' + formatNum(r1) : '+ ' + formatNum(Math.abs(r1))})`;
            const f2 = r2 === 0 ? v : `(${v} ${r2 > 0 ? '- ' + formatNum(r2) : '+ ' + formatNum(Math.abs(r2))})`;
            const lead = a === 1 ? '' : formatNum(a);
            const factored = `${lead}${f1}${f2}`;
            steps.push(t(`Zeroes (Roots): ${v} = ${formatNum(r1)}, ${formatNum(r2)}`, `शून्यक (मूल): ${v} = ${formatNum(r1)}, ${formatNum(r2)}`));
            steps.push(t(`Factorized form: ${factored}`, `गुणनखंड रूप: ${factored}`));
            ansText = `${factored}  (${v} = ${formatNum(r1)}, ${formatNum(r2)})`;
          } else {
            const rp = formatNum(-b / (2 * a)), ip = formatNum(Math.sqrt(-D) / Math.abs(2 * a));
            steps.push(t(`Δ < 0 → Cannot factorize over real numbers; complex roots: ${rp} ± ${ip}i`, `Δ < 0 → वास्तविक गुणनखंड संभव नहीं; काल्पनिक मूल: ${rp} ± ${ip}i`));
            ansText = `${v} = ${rp} ± ${ip}i`;
          }
          ansBox.innerHTML = formatMathHtml(`${t('Factorized / Roots', 'गुणनखंड / मूल')}: ${ansText}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, ansText);
          return;
        }
      }

      // G) Offline Limits: lim x->a (expr)
      const limMatch = norm.match(/^lim\s*([a-zA-Z])\s*(?:->|→)\s*([-+]?\d+(?:\.\d+)?)\s+(.+)$/i);
      if (limMatch) {
        const v = limMatch[1], aStr = limMatch[2], exprStr = limMatch[3].trim();
        const aVal = parseFloat(aStr);
        try {
          const fn = compileExpression(exprStr.replace(new RegExp(`\\b${v}\\b`, 'gi'), 'x'), true);
          const leftVal = fn.eval(aVal - 1e-6);
          const rightVal = fn.eval(aVal + 1e-6);
          if (Number.isFinite(leftVal) && Number.isFinite(rightVal) && Math.abs(leftVal - rightVal) < 1e-2) {
            const limRes = formatNum(Number(((leftVal + rightVal) / 2).toFixed(4)));
            const steps = [
              t(`Limit expression: lim (${v} → ${aStr}) ${exprStr}`, `सीमा: lim (${v} → ${aStr}) ${exprStr}`),
              t(`Evaluate Left-Hand Limit (${v} → ${aStr}⁻) ≈ ${formatNum(Number(leftVal.toFixed(5)))}`, `बायां सीमा मान ≈ ${formatNum(Number(leftVal.toFixed(5)))}`),
              t(`Evaluate Right-Hand Limit (${v} → ${aStr}⁺) ≈ ${formatNum(Number(rightVal.toFixed(5)))}`, `दायां सीमा मान ≈ ${formatNum(Number(rightVal.toFixed(5)))}`),
              t(`Since LHL = RHL, Limit = ${limRes}`, `चूँकि LHL = RHL, सीमा = ${limRes}`)
            ];
            ansBox.innerHTML = formatMathHtml(`${t('Limit', 'सीमा')}: ${limRes}`);
            stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
            if (record) addHistory(raw, limRes);
            return;
          }
        } catch (e) {}
      }

      // H) Offline Definite Integral: integrate(x^2, 0, 3) or ∫[0,3](x^2)dx
      const defIntMatch = norm.match(/^(?:integrate|∫)\s*(?:\[([^\]]+)\])?\s*\(?([^,)]+)(?:,\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?))?\)?(?:\s*d[a-zA-Z])?$/i);
      if (defIntMatch && (defIntMatch[1] || (defIntMatch[3] !== undefined && defIntMatch[4] !== undefined))) {
        const bounds = defIntMatch[1] ? defIntMatch[1].split(',').map((n) => parseFloat(n.trim())) : [parseFloat(defIntMatch[3]), parseFloat(defIntMatch[4])];
        const body = defIntMatch[2].trim();
        if (bounds.length === 2 && !Number.isNaN(bounds[0]) && !Number.isNaN(bounds[1])) {
          const [lo, hi] = bounds;
          try {
            const fn = compileExpression(body, true);
            // Simpson's rule numerical integration (accurate for smooth Class 12 integrals!)
            const N = 200;
            const h = (hi - lo) / N;
            let sum = fn.eval(lo) + fn.eval(hi);
            for (let i = 1; i < N; i++) {
              sum += (i % 2 === 0 ? 2 : 4) * fn.eval(lo + i * h);
            }
            const val = (h / 3) * sum;
            if (Number.isFinite(val)) {
              const resStr = formatNum(Number(val.toFixed(4)));
              const steps = [
                t(`Definite Integral from ${lo} to ${hi}: ∫[${lo}, ${hi}] (${body}) dx`, `निश्चित समाकलन ${lo} से ${hi}: ∫[${lo}, ${hi}] (${body}) dx`),
                t(`Compute F(${hi}) − F(${lo}) = ${resStr}`, `F(${hi}) − F(${lo}) की गणना = ${resStr}`)
              ];
              ansBox.innerHTML = formatMathHtml(`${t('Definite Integral', 'निश्चित समाकलन')}: ${resStr}`);
              stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
              if (record) addHistory(raw, resStr);
              return;
            }
          } catch (e) {}
        }
      }

      // I) Natural-Language Word Problems (Offline): Profit & Loss, Train/Speed, Average
      const plWords = norm.match(/(?:cp|cost\s*price|bought\s*(?:for|at)?)\s*[=:]?\s*(\d+(?:\.\d+)?).*?(?:sp|selling\s*price|sold\s*(?:for|at)?)\s*[=:]?\s*(\d+(?:\.\d+)?)/i);
      if (plWords) {
        const cp = parseFloat(plWords[1]), sp = parseFloat(plWords[2]);
        const diff = sp - cp, pct = (Math.abs(diff) / cp) * 100;
        const kind = diff >= 0 ? t('Profit', 'लाभ') : t('Loss', 'हानि');
        const steps = [
          t(`Cost Price (CP) = ${formatNum(cp)}, Selling Price (SP) = ${formatNum(sp)}`, `क्रय मूल्य (CP) = ${formatNum(cp)}, विक्रय मूल्य (SP) = ${formatNum(sp)}`),
          t(`${kind} = |SP - CP| = ${formatNum(Math.abs(diff))}`, `${kind} = ${formatNum(Math.abs(diff))}`),
          t(`${kind} % = (${formatNum(Math.abs(diff))} / ${formatNum(cp)}) × 100 = ${formatNum(Number(pct.toFixed(2)))}%`, `${kind} % = ${formatNum(Number(pct.toFixed(2)))}%`)
        ];
        const ans = `${kind} = ${formatNum(Math.abs(diff))} (${formatNum(Number(pct.toFixed(2)))}%)`;
        ansBox.innerHTML = formatMathHtml(`${t('Answer', 'उत्तर')}: ${ans}`);
        stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
        if (record) addHistory(raw, ans);
        return;
      }

      const trainMatch = norm.match(/(\d+(?:\.\d+)?)\s*(?:m|meter|meters|km).*?(?:crosses|in|time)\s*(\d+(?:\.\d+)?)\s*(?:sec|s|second|seconds|hr|hrs|hour)/i);
      if (trainMatch && /train|speed|pole|distance/i.test(norm)) {
        const dist = parseFloat(trainMatch[1]), tm = parseFloat(trainMatch[2]);
        if (tm > 0) {
          const isKm = /\bkm\b/i.test(norm) && /\bhr|hour/i.test(norm);
          const speed = dist / tm;
          const speedKmh = isKm ? speed : (speed * 18) / 5;
          const speedMs = isKm ? (speed * 5) / 18 : speed;
          const steps = [
            t(`Given: Distance = ${formatNum(dist)}, Time = ${formatNum(tm)}`, `दिया है: दूरी = ${formatNum(dist)}, समय = ${formatNum(tm)}`),
            t(`Formula: Speed = Distance / Time = ${formatNum(dist)} / ${formatNum(tm)}`, `सूत्र: चाल = दूरी / समय = ${formatNum(dist)} / ${formatNum(tm)}`),
            t(`Speed = ${formatNum(Number(speedMs.toFixed(2)))} m/s = ${formatNum(Number(speedKmh.toFixed(2)))} km/h`, `चाल = ${formatNum(Number(speedMs.toFixed(2)))} m/s = ${formatNum(Number(speedKmh.toFixed(2)))} km/h`)
          ];
          const ans = `${formatNum(Number(speedKmh.toFixed(2)))} km/h (${formatNum(Number(speedMs.toFixed(2)))} m/s)`;
          ansBox.innerHTML = formatMathHtml(`${t('Speed', 'चाल')}: ${ans}`);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, ans);
          return;
        }
      }

      const statsWords = norm.match(/^(?:average|avg|mean|median|mode|variance|sd|std\s*dev|standard\s*deviation|stats|statistics)\s*(?:of)?\s*[:\-]?\s*([\d.,\s-]+)$/i);
      if (statsWords) {
        const nums = statsWords[1].split(/[,\s]+/).map(Number).filter((x) => !Number.isNaN(x));
        if (nums.length > 0) {
          const sorted = [...nums].sort((a, b) => a - b);
          const n = sorted.length;
          const sum = sorted.reduce((a, b) => a + b, 0);
          const mean = sum / n;
          const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
          const freq = {}; let maxF = 0;
          sorted.forEach((v) => { freq[v] = (freq[v] || 0) + 1; if (freq[v] > maxF) maxF = freq[v]; });
          const modes = Object.keys(freq).filter((k) => freq[k] === maxF);
          const modeStr = maxF === 1 ? t('No unique mode', 'कोई विशिष्ट बहुलक नहीं') : modes.join(', ');
          const variance = sorted.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
          const sd = Math.sqrt(variance);
          const steps = [
            t(`Sorted data (N = ${n}): ${sorted.join(', ')}`, `आरोही क्रम में डेटा (N = ${n}): ${sorted.join(', ')}`),
            t(`Mean (माध्य) = ${formatNum(sum)} / ${n} = ${formatNum(Number(mean.toFixed(4)))}`, `माध्य (Mean) = ${formatNum(sum)} / ${n} = ${formatNum(Number(mean.toFixed(4)))}`),
            t(`Median (माध्यिका) = ${formatNum(median)}`, `माध्यिका (Median) = ${formatNum(median)}`),
            t(`Mode (बहुलक) = ${modeStr}`, `बहुलक (Mode) = ${modeStr}`),
            t(`Variance (σ²) = ${formatNum(Number(variance.toFixed(4)))}, Std Dev (σ) = ${formatNum(Number(sd.toFixed(4)))}`, `प्रसरण (σ²) = ${formatNum(Number(variance.toFixed(4)))}, मानक विचलन (σ) = ${formatNum(Number(sd.toFixed(4)))}`)
          ];
          const lower = norm.toLowerCase();
          let primary = `Mean = ${formatNum(Number(mean.toFixed(3)))}, Median = ${formatNum(median)}`;
          if (lower.startsWith('median')) primary = `${t('Median', 'माध्यिका')}: ${formatNum(median)}`;
          else if (lower.startsWith('mode')) primary = `${t('Mode', 'बहुलक')}: ${modeStr}`;
          else if (lower.startsWith('variance')) primary = `${t('Variance (σ²)', 'प्रसरण (σ²)')}: ${formatNum(Number(variance.toFixed(4)))}`;
          else if (lower.startsWith('sd') || lower.startsWith('std')) primary = `${t('Std Dev (σ)', 'मानक विचलन (σ)')}: ${formatNum(Number(sd.toFixed(4)))}`;
          else if (lower.startsWith('average') || lower.startsWith('avg') || lower.startsWith('mean')) primary = `${t('Mean / Average', 'माध्य / औसत')}: ${formatNum(Number(mean.toFixed(3)))}`;
          ansBox.innerHTML = formatMathHtml(primary);
          stepsList.innerHTML = steps.map((st) => `<li>${formatMathHtml(st)}</li>`).join('');
          if (record) addHistory(raw, primary);
          return;
        }
      }

      // 4. Fallback message if complex word problem
      const gUrl = 'https://www.google.com/search?q=' + encodeURIComponent(raw + ' math solution');
      ansBox.textContent = t('Complex / Word Problem Detected', 'जटिल / शब्द समस्या');
      stepsList.innerHTML = `
        <li>${escapeHtml(t('Simplify the text into an equation (e.g. 2x + 5 = 15) above, OR tap "🧠 Offline AI (LiteRT)" / "✨ AI Vision Solve".', 'ऊपर सवाल को समीकरण के रूप में लिखें, या "🧠 Offline AI (LiteRT)" / "✨ AI Vision Solve" दबाएं।'))}</li>
        <li><a href="${gUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 font-bold text-sky-600 dark:text-sky-400 underline">🔍 ${escapeHtml(t('Search this question directly on Google →', 'इस सवाल को सीधे Google पर खोजें →'))}</a></li>
      `;
    }

    // Optional AI Vision Solve via Gemini Public CORS API
    async function solveWithAiVision() {
      const typedKey = geminiKeyInput.value.trim();
      if (!state.geminiKey && typedKey) {
        state.geminiKey = typedKey;
        try { localStorage.setItem('mathmate_gemini_key', typedKey); } catch (e) {}
        refreshAiKeyBadge();
      }
      if (!state.geminiKey) {
        const det = document.getElementById('aiKeyDetails');
        if (det) {
          det.open = true;
          det.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        geminiKeyInput.focus();
        showToast(t('Paste your free Gemini API Key below & tap Save', 'नीचे अपनी Gemini API Key पेस्ट करके Save दबाएं'));
        return;
      }
      const questionText = scanQuestionInput.value.trim();
      if (!state.currentImageDataUrl && !questionText) {
        showToast('Upload a photo/PDF or type a question');
        return;
      }

      const ansBox = document.getElementById('scanAnswerBox');
      const stepsList = document.getElementById('scanStepsList');
      setActiveSolveBtn('scanAiSolveBtn', t('⏳ Solving with AI Vision...', '⏳ AI Vision हल कर रहा है...'));
      ansBox.textContent = t('Solving with AI Vision...', 'AI Vision से हल हो रहा है...');
      stepsList.innerHTML = `<li class="list-none text-[var(--text-muted)]">${escapeHtml(t('Analyzing image and generating step-by-step explanation...', 'इमेज का विश्लेषण और स्टेप-बाय-स्टेप हल तैयार हो रहा है...'))}</li>`;

      const expPrompt = state.explainMode === 'teach'
        ? 'Act like a warm, patient school teacher teaching a student personally: 1) Explain the core concept in simple everyday words, 2) Explain WHY each step is done, 3) Show every intermediate step clearly, 4) Warn about 1 common mistake and share a quick memory trick.'
        : state.explainMode === 'full'
        ? 'Give a FULL detailed textbook explanation: 1) Concept/Formula used, 2) Every intermediate calculation step with reasoning, 3) Quick check/exam tip.'
        : 'Give concise numbered steps.';
      const langPrompt =
        state.lang === 'hi'
          ? 'Explain every step clearly in Hindi (हिन्दी देवनागरी).'
          : state.lang === 'en'
          ? 'Explain every step clearly in English.'
          : 'Explain every step in Bilingual format (English + simple Hindi/Hinglish together).';

      const parts = [
        {
          text: `You are a helpful math tutor. Solve the math problem shown in the image or text below step by step. ${expPrompt} ${langPrompt} IMPORTANT: Do NOT use LaTeX, dollar signs ($), backslashes (\\frac, \\sqrt, \\times), or markdown asterisks (**). Always use proper math symbols (√ like √3, π, θ, °, ×, ÷, ±, ≤, ≥, ≠, ², ³) — NEVER write words like "root" or "sqrt" instead of √. Return plain text with "Answer: ..." on the first line followed by numbered steps.`
        }
      ];
      if (state.currentImageDataUrl) {
        parts.push({ text: 'Read the question directly from the attached image carefully (do not rely on noisy OCR text if it differs from the image).' });
      } else if (questionText) {
        parts.push({ text: `Question text: ${questionText}` });
      }
      if (state.currentImageDataUrl) {
        const match = state.currentImageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (match) {
          parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
        }
      }

      let modelsToTry = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];
      // Use cached model list (24h TTL) to avoid redundant /models requests on every solve
      let cachedModels = null;
      try {
        const rawCache = localStorage.getItem('mathmate_models_cache');
        if (rawCache) {
          const parsed = JSON.parse(rawCache);
          if (parsed && parsed.ts && (Date.now() - parsed.ts < 86400000) && Array.isArray(parsed.models) && parsed.models.length > 0) {
            cachedModels = parsed.models;
          }
        }
      } catch (e) {}

      if (cachedModels) {
        modelsToTry = [...new Set([...cachedModels, ...modelsToTry])];
      } else {
        try {
          let listResp;
          try {
            listResp = await fetch('https://generativelanguage.googleapis.com/v1beta/models', { headers: { 'x-goog-api-key': state.geminiKey } });
          } catch (hdrErr) {
            listResp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(state.geminiKey)}`);
          }
          if (listResp.ok) {
            const listJson = await listResp.json();
            const verScore = (id) => {
              const m = id.match(/(\d+)(?:\.(\d+))?/);
              return m ? (parseInt(m[1], 10) * 100 + parseInt(m[2] || '0', 10)) : 0;
            };
            const available = (listJson.models || [])
              .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
              .map((m) => m.name.replace(/^models\//, ''))
              .filter((id) => /flash|hydrogen|lite/i.test(id) && !/tts|image|audio|embedding|robotics/i.test(id));
            if (available.length > 0) {
              available.sort((a, b) => verScore(b) - verScore(a));
              modelsToTry = [...new Set([...available, ...modelsToTry])];
              try { localStorage.setItem('mathmate_models_cache', JSON.stringify({ ts: Date.now(), models: available.slice(0, 6) })); } catch (e) {}
            }
          }
        } catch (e) {}
      }

      let lastError = null;
      let data = null;
      for (const modelId of modelsToTry.slice(0, 6)) {
        try {
          let resp;
          try {
            resp = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': state.geminiKey },
                body: JSON.stringify({ contents: [{ parts }] })
              }
            );
          } catch (hdrErr) {
            resp = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(state.geminiKey)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ contents: [{ parts }] })
              }
            );
          }
          const json = await resp.json();
          if (resp.ok) {
            data = json;
            break;
          }
          const errMsg = (json && json.error && json.error.message) || 'API error';
          lastError = new Error(errMsg);
          if (resp.status === 401 || resp.status === 403) break;
        } catch (err) {
          lastError = err;
          // Continue trying next model on transient network error
        }
      }

      if (!data) {
        // Auto-fallback to built-in offline solver if question is solvable offline!
        if (questionText) {
          const prevAns = ansBox.textContent;
          solveScannedQuestion(true);
          if (ansBox.textContent && !/Complex|जटिल|Error/i.test(ansBox.textContent)) {
            const note = document.createElement('li');
            note.className = 'list-none text-[11px] text-emerald-700 dark:text-emerald-400 pt-1';
            note.textContent = t('⚡ Solved offline (AI network unavailable from this file link).', '⚡ ऑफलाइन हल किया गया (इस फ़ाइल लिंक से AI नेटवर्क ब्लॉक था)।');
            stepsList.appendChild(note);
            return;
          }
        }
        setActiveSolveBtn('scanAiSolveBtn');
        ansBox.textContent = t('AI Network Blocked / Unavailable', 'AI नेटवर्क उपलब्ध नहीं है');
        const rawErrMsg = (lastError && lastError.message) || 'Failed to fetch';
        const isNativeOrDns = (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) || /Unable to resolve host|UnknownHostException|Failed to connect|timeout|Network/i.test(rawErrMsg);
        const errTip = isNativeOrDns
          ? t('Tip: Network/DNS could not reach Gemini API. Check your Mobile Data / Wi-Fi, or turn OFF Private DNS in phone Settings and retry. For equations, use "Solve Step-by-Step" or "Offline AI".', 'सुझाव: नेटवर्क/DNS Gemini API तक नहीं पहुँच पा रहा। अपना Mobile Data / Wi-Fi जांचें या फोन Settings में Private DNS बंद करके फिर कोशिश करें। समीकरण के लिए "Solve Step-by-Step" या "Offline AI" दबाएं।')
          : t('Tip: On Android, opening HTML via content:// blocks internet APIs. Use the blue "Solve Step-by-Step" button for equations, or open via Chrome/local server.', 'सुझाव: Android में content:// से खोलने पर इंटरनेट API ब्लॉक हो सकती है। समीकरण के लिए नीला "Solve Step-by-Step" बटन दबाएं।');
        stepsList.innerHTML = `<li class="list-none text-rose-500">${escapeHtml(rawErrMsg)}</li><li class="list-none text-[var(--text-muted)]">${escapeHtml(errTip)}</li>`;
        return;
      }

      function cleanMathOutput(txt) {
        return (txt || '')
          .replace(/\$\$([^$]+)\$\$/g, '$1')
          .replace(/\$([^$]+)\$/g, '$1')
          .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1/$2')
          .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
          .replace(/\\times/g, '×')
          .replace(/\\div/g, '÷')
          .replace(/\\pm/g, '±')
          .replace(/\\leq/g, '≤')
          .replace(/\\geq/g, '≥')
          .replace(/\\neq/g, '≠')
          .replace(/\\pi/g, 'π')
          .replace(/\\cdot/g, '·')
          .replace(/\\[a-zA-Z]+/g, '')
          .replace(/\*\*([^*]+)\*\*/g, '$1')
          .replace(/\*/g, '×')
          .replace(/\^2\b/g, '²')
          .replace(/\^3\b/g, '³')
          .replace(/[{}]/g, '')
          .replace(/^\d+\.\s*/, '')
          .trim();
      }
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const lines = reply.split(/\r?\n/).map((l) => cleanMathOutput(l)).filter(Boolean);
      ansBox.innerHTML = formatMathHtml(lines[0] || t('AI Solution', 'AI हल'));
      stepsList.innerHTML = lines
        .slice(1)
        .map((l) => `<li>${formatMathHtml(l)}</li>`)
        .join('');
      addHistory(questionText || 'Photo/PDF Question', ansBox.textContent);
      setActiveSolveBtn('scanAiSolveBtn');
    }

    function solveAllBatch(questions) {
      const ansBox = document.getElementById('scanAnswerBox');
      const stepsList = document.getElementById('scanStepsList');
      if (!questions || questions.length === 0) return;

      const origVal = scanQuestionInput.value;
      const results = [];
      for (let i = 0; i < questions.length; i++) {
        scanQuestionInput.value = questions[i];
        solveScannedQuestion(false);
        const aHtml = ansBox.innerHTML;
        const stepItems = Array.from(stepsList.querySelectorAll('li')).map((li) => li.innerHTML);
        results.push({ q: questions[i], ansHtml: aHtml, stepsHtml: stepItems });
      }
      scanQuestionInput.value = origVal;

      ansBox.innerHTML = formatMathHtml(t(`Batch Worksheet: ${results.length} Questions Solved`, `बैच वर्कशीट: ${results.length} सवाल हल किए गए`));
      stepsList.innerHTML = results.map((r, idx) => `
        <li class="list-none p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1">
          <div class="font-bold text-indigo-700 dark:text-indigo-300">Q${idx + 1}. ${formatMathHtml(r.q)}</div>
          <div class="font-bold text-emerald-700 dark:text-emerald-400">${r.ansHtml}</div>
          <ol class="list-decimal list-inside space-y-0.5 text-[11px] text-[var(--text-main)] pl-1">
            ${r.stepsHtml.map((st) => `<li>${st}</li>`).join('')}
          </ol>
        </li>
      `).join('');
      showToast(t(`Solved all ${results.length} questions!`, `सभी ${results.length} सवाल हल हो गए!`));
    }

    document.getElementById('solveAllCandidatesBtn').addEventListener('click', () => {
      if (state.detectedCandidates && state.detectedCandidates.length > 0) {
        solveAllBatch(state.detectedCandidates);
      }
    });

    document.getElementById('scanSolveBtn').addEventListener('click', () => {
      setActiveSolveBtn('scanSolveBtn');
      solveScannedQuestion(true);
      if (window.innerWidth < 1024) {
        const sc = document.getElementById('scanSolutionCard');
        if (sc) sc.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    document.getElementById('scanAiSolveBtn').addEventListener('click', solveWithAiVision);

    // ==================== v24 BUTTON FEEDBACK & OFFLINE ON-DEVICE AI (LiteRT-LM) ====================
    function setActiveSolveBtn(activeId, busyText = '') {
      const ids = ['scanSolveBtn', 'scanOfflineAiBtn', 'scanAiSolveBtn'];
      ids.forEach((id) => {
        const btn = document.getElementById(id);
        if (!btn) return;
        if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
        btn.classList.remove('solve-btn-selected', 'solve-btn-dim', 'solve-btn-busy');
        btn.disabled = false;
        if (id === activeId) {
          btn.classList.add('solve-btn-selected');
          if (busyText) {
            btn.classList.add('solve-btn-busy');
            btn.disabled = true;
            btn.innerHTML = busyText;
          } else {
            btn.innerHTML = '✓ ' + btn.dataset.origHtml;
          }
        } else {
          btn.classList.add('solve-btn-dim');
          btn.innerHTML = btn.dataset.origHtml;
        }
      });
    }

    let edgeModPromise = null;
    function getEdgeMod() {
      if (window.__MathMateEdgeAI) return Promise.resolve(window.__MathMateEdgeAI);
      if (!edgeModPromise) edgeModPromise = import('./edge-ai.mjs');
      return edgeModPromise;
    }

    function updateEdgeBadge(text, active = false) {
      const badge = document.getElementById('edgeAiStatusBadge');
      if (!badge) return;
      badge.textContent = text;
      badge.className = active
        ? 'text-[10px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300 font-semibold'
        : 'text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800';
    }

    function refreshSavedOpfsBtn() {
      const quickBtn = document.getElementById('edgeQuickLoadBtn');
      const clearBtn = document.getElementById('edgeClearSavedBtn');
      if (!quickBtn) return;
      let meta = null;
      try {
        const raw = localStorage.getItem('mathmate_opfs_model_meta');
        if (raw) meta = JSON.parse(raw);
      } catch (e) {}
      if (meta && meta.name) {
        quickBtn.classList.remove('hidden');
        quickBtn.textContent = t(`⚡ Quick Load Saved (${meta.name.slice(0, 18)})`, `⚡ सेव्ड मॉडल लोड करें (${meta.name.slice(0, 18)})`);
        if (clearBtn) clearBtn.classList.remove('hidden');
      } else {
        quickBtn.classList.add('hidden');
        if (clearBtn) clearBtn.classList.add('hidden');
      }
    }

    function initEdgeHint() {
      const hint = document.getElementById('edgeAiHintText');
      if (!hint) return;
      refreshSavedOpfsBtn();
      let hasSaved = false;
      try { hasSaved = Boolean(localStorage.getItem('mathmate_opfs_model_meta')); } catch (e) {}
      if (!('gpu' in navigator)) {
        updateEdgeBadge('WebGPU Off');
        hint.textContent = t(
          'WebGPU not detected on this browser. Use latest Chrome/Edge, or use "Solve Step-by-Step" offline.',
          'इस ब्राउज़र में WebGPU उपलब्ध नहीं है। लेटेस्ट Chrome/Edge उपयोग करें या "Solve Step-by-Step" चलाएं।'
        );
      } else if (hasSaved) {
        updateEdgeBadge('Saved Offline');
        hint.textContent = t(
          'Saved model found in browser storage! Tap "Quick Load Saved" — no file picking or internet needed.',
          'ब्राउज़र में सेव्ड मॉडल मिला! बिना इंटरनेट या फाइल चुने सीधे "Quick Load" दबाएं।'
        );
      } else {
        updateEdgeBadge('WebGPU Ready');
        hint.textContent = t(
          'WebGPU ready! Pick a local .litertlm model once — it will auto-save for 1-tap quick load.',
          'WebGPU तैयार है! 1 बार .litertlm फाइल चुनें — अगली बार के लिए अपने-आप सेव हो जाएगी।'
        );
      }
    }
    initEdgeHint();

    const edgeFileInput = document.getElementById('edgeModelFileInput');
    if (edgeFileInput) {
      edgeFileInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        updateEdgeBadge('Loading...');
        showToast(t('Loading local model into WebGPU...', 'लोकल मॉडल लोड हो रहा है...'));
        try {
          const mod = await getEdgeMod();
          await mod.loadEdgeModel(file, file.name);
          updateEdgeBadge('Ready: ' + file.name.slice(0, 18), true);
          showToast(t('Offline AI Ready! Saving for 1-tap reload...', 'ऑफलाइन AI तैयार! अगली बार के लिए सेव हो रहा है...'));
          mod.saveModelToOpfs(file).then((ok) => {
            if (ok) {
              refreshSavedOpfsBtn();
              showToast(t('Model saved for 1-tap offline load!', 'मॉडल 1-टैप ऑफलाइन लोड के लिए सेव हो गया!'));
            }
          });
        } catch (err) {
          updateEdgeBadge('Load Failed');
          showToast(err.message || 'Model load failed');
        }
      });
    }

    const edgeQuickLoadBtn = document.getElementById('edgeQuickLoadBtn');
    if (edgeQuickLoadBtn) {
      edgeQuickLoadBtn.addEventListener('click', async () => {
        updateEdgeBadge('Loading...');
        showToast(t('Loading saved offline model...', 'सेव्ड ऑफलाइन मॉडल लोड हो रहा है...'));
        try {
          const mod = await getEdgeMod();
          const savedFile = await mod.getSavedOpfsFile();
          if (!savedFile) {
            await mod.clearSavedOpfsModel();
            refreshSavedOpfsBtn();
            updateEdgeBadge('WebGPU Ready');
            showToast(t('Saved model missing — please pick .litertlm file again.', 'सेव्ड मॉडल नहीं मिला — कृपया .litertlm फाइल दोबारा चुनें।'));
            return;
          }
          const meta = mod.getSavedModelMeta();
          const label = (meta && meta.name) || 'Saved Model';
          await mod.loadEdgeModel(savedFile, label);
          updateEdgeBadge('Ready: ' + label.slice(0, 18), true);
          showToast(t('Offline AI Ready!', 'ऑफलाइन AI तैयार है!'));
        } catch (err) {
          updateEdgeBadge('Load Failed');
          showToast(err.message || 'Quick load failed');
        }
      });
    }

    const edgeClearSavedBtn = document.getElementById('edgeClearSavedBtn');
    if (edgeClearSavedBtn) {
      edgeClearSavedBtn.addEventListener('click', async () => {
        try {
          const mod = await getEdgeMod();
          await mod.clearSavedOpfsModel();
          refreshSavedOpfsBtn();
          showToast(t('Saved model removed from browser storage.', 'सेव्ड मॉडल ब्राउज़र स्टोरेज से हटा दिया गया।'));
        } catch (e) {}
      });
    }

    const edgeLoadHfBtn = document.getElementById('edgeLoadHfBtn');
    if (edgeLoadHfBtn) {
      edgeLoadHfBtn.addEventListener('click', async () => {
        updateEdgeBadge('Downloading...');
        showToast(t('Loading Gemma 4 E2B via LiteRT-LM...', 'Gemma 4 E2B लोड हो रहा है...'));
        try {
          const mod = await getEdgeMod();
          await mod.loadEdgeModel('hf://litert-community/gemma-4-E2B-it-litert-lm', 'Gemma 4 E2B');
          updateEdgeBadge('Ready: Gemma 4 E2B', true);
          showToast(t('Offline AI Ready!', 'ऑफलाइन AI तैयार है!'));
        } catch (err) {
          updateEdgeBadge('Load Failed');
          showToast(err.message || 'Failed to load model');
        }
      });
    }

    const edgeUnloadBtn = document.getElementById('edgeUnloadBtn');
    if (edgeUnloadBtn) {
      edgeUnloadBtn.addEventListener('click', async () => {
        try {
          const mod = await getEdgeMod();
          await mod.unloadEdgeModel();
          updateEdgeBadge(('gpu' in navigator) ? 'WebGPU Ready' : 'WebGPU Off');
          showToast(t('Offline AI memory freed.', 'ऑफलाइन AI मेमोरी खाली कर दी गई।'));
        } catch (err) {}
      });
    }

    async function solveWithOfflineEdgeAi() {
      const questionText = scanQuestionInput.value.trim();
      if (!questionText) {
        showToast(t('Type or scan a math question first', 'पहले कोई गणित का सवाल लिखें या स्कैन करें'));
        return;
      }
      const mod = await getEdgeMod();
      const st = mod.getEdgeStatus();
      if (st.generating) {
        showToast(t('Already solving, please wait...', 'हल हो रहा है, कृपया प्रतीक्षा करें...'));
        return;
      }
      if (!st.loaded) {
        const det = document.getElementById('offlineAiDetails');
        if (det) {
          det.open = true;
          det.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        showToast(t('Load a .litertlm model below first (1-time)', 'पहले नीचे .litertlm मॉडल लोड करें'));
        return;
      }
      setActiveSolveBtn('scanOfflineAiBtn', t('⏳ Offline AI Solving...', '⏳ ऑफलाइन AI हल कर रहा है...'));
      const ansBox = document.getElementById('scanAnswerBox');
      const stepsList = document.getElementById('scanStepsList');
      ansBox.textContent = t('Thinking offline...', 'ऑफलाइन हल हो रहा है...');
      stepsList.innerHTML = `<li class="list-none text-[var(--text-muted)]">${escapeHtml(t('Generating step-by-step solution on your phone...', 'आपके फोन पर स्टेप-बाय-स्टेप हल तैयार हो रहा है...'))}</li>`;
      const langNote = state.lang === 'hi'
        ? 'Explain in Hindi (Devanagari).'
        : state.lang === 'en'
        ? 'Explain in English.'
        : 'Explain in simple English + Hindi.';
      const prompt = `Solve step by step. ${langNote} Question: ${questionText}`;
      try {
        const full = await mod.solveWithEdgeStream(prompt, (partial) => {
          const lines = partial.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          ansBox.textContent = lines[0] || t('Solving...', 'हल हो रहा है...');
          stepsList.innerHTML = lines.slice(1).map((l) => `<li>${escapeHtml(l.replace(/^\d+\.\s*/, ''))}</li>`).join('');
        });
        if (full && full.trim()) {
          const finalLines = full.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          ansBox.innerHTML = formatMathHtml(finalLines[0] || t('Offline AI Solution', 'ऑफलाइन AI हल'));
          stepsList.innerHTML = finalLines.slice(1).map((l) => `<li>${formatMathHtml(l.replace(/^\d+\.\s*/, ''))}</li>`).join('');
          addHistory(questionText, ansBox.textContent);
        }
      } catch (err) {
        ansBox.textContent = t('Offline AI Error', 'ऑफलाइन AI त्रुटि');
        stepsList.innerHTML = `<li class="list-none text-rose-500">${escapeHtml(err.message || 'Inference error')}</li>`;
      } finally {
        setActiveSolveBtn('scanOfflineAiBtn');
      }
    }

    const offlineAiBtn = document.getElementById('scanOfflineAiBtn');
    if (offlineAiBtn) {
      offlineAiBtn.addEventListener('click', solveWithOfflineEdgeAi);
    }


    // ==================== CALCULATOR LOGIC ====================
    const calcInput = document.getElementById('calcInput');
    const calcResult = document.getElementById('calcResult');
    const calcError = document.getElementById('calcError');
    const calcStepsList = document.getElementById('calcStepsList');

    function evaluateCalc(recordHistory = false) {
      const raw = calcInput.value.trim();
      calcError.classList.add('hidden');
      if (!raw) {
        calcResult.textContent = '0';
        calcStepsList.innerHTML = '<div class="text-[var(--text-muted)]">Enter an expression to see steps.</div>';
        return;
      }
      if (raw.includes('=')) {
        const normEq = raw.replace(/[−–—]/g, '-').replace(/²/g, '^2').trim();
        const eqRes = solveEquationText(normEq);
        if (eqRes) {
          calcResult.textContent = eqRes.ansText;
          calcStepsList.innerHTML = eqRes.steps.map((st, idx) => `<div>${idx + 1}. ${escapeHtml(st)}</div>`).join('');
          if (recordHistory) addHistory(raw, eqRes.ansText);
          return;
        }
      }
      try {
        const compiled = compileExpression(raw, false);
        const val = compiled.eval();
        if (typeof val !== 'number' || !Number.isFinite(val)) {
          throw new Error('Undefined or infinite result');
        }
        const formatted = formatNum(val);
        calcResult.textContent = formatted;
        calcStepsList.innerHTML = `
          <div>1. Input: <span class="text-indigo-600 dark:text-indigo-400">${escapeHtml(raw)}</span></div>
          <div>2. Mode: ${state.angleMode} | Parsed: <span class="text-[var(--text-muted)]">${escapeHtml(compiled.normalized)}</span></div>
          <div>3. Result: <span class="font-bold text-emerald-600 dark:text-emerald-400">${formatted}</span></div>
        `;
        if (recordHistory) addHistory(raw, formatted);
      } catch (err) {
        calcResult.textContent = '—';
        calcError.textContent = err.message || 'Invalid expression';
        calcError.classList.remove('hidden');
        calcStepsList.innerHTML = `<div class="text-rose-500">Check syntax: ${escapeHtml(err.message || 'Invalid expression')}</div>`;
      }
    }

    calcInput.addEventListener('input', () => evaluateCalc(false));
    calcInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        evaluateCalc(true);
      }
    });

    document.querySelectorAll('.calc-key').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.key;
        const start = calcInput.selectionStart ?? calcInput.value.length;
        const end = calcInput.selectionEnd ?? calcInput.value.length;
        const val = calcInput.value;
        calcInput.value = val.slice(0, start) + k + val.slice(end);
        const newPos = start + k.length;
        calcInput.setSelectionRange(newPos, newPos);
        evaluateCalc(false);
      });
    });

    document.querySelectorAll('.calc-action').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.action;
        if (act === 'ac') {
          calcInput.value = '';
          evaluateCalc(false);
        } else if (act === 'back') {
          calcInput.value = calcInput.value.slice(0, -1);
          evaluateCalc(false);
        } else if (act === 'eval') {
          evaluateCalc(true);
        }
      });
    });

    document.getElementById('calcClearBtn').addEventListener('click', () => {
      calcInput.value = '';
      evaluateCalc(false);
    });

    document.getElementById('calcCopyBtn').addEventListener('click', () => {
      const text = calcResult.textContent;
      if (!text || text === '—') return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast('Result copied: ' + text)).catch(() => fallbackCopy(text));
      } else {
        fallbackCopy(text);
      }
    });

    function fallbackCopy(text) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        showToast('Result copied: ' + text);
      } catch (e) {}
      document.body.removeChild(ta);
    }

    document.querySelectorAll('.calc-sample').forEach((btn) => {
      btn.addEventListener('click', () => {
        calcInput.value = btn.dataset.calcSample;
        evaluateCalc(true);
      });
    });

    // ==================== ALGEBRA SOLVER ====================
    let algMode = 'linear';
    document.querySelectorAll('.alg-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        algMode = btn.dataset.algMode;
        document.querySelectorAll('.alg-mode-btn').forEach((b) => {
          const active = b.dataset.algMode === algMode;
          b.classList.toggle('bg-[var(--bg-card)]', active);
          b.classList.toggle('shadow-sm', active);
          b.classList.toggle('text-indigo-600', active);
          b.classList.toggle('dark:text-indigo-400', active);
          b.classList.toggle('text-[var(--text-muted)]', !active);
        });
        ['linear', 'quadratic', 'system'].forEach((m) => {
          document.getElementById('alg-' + m).classList.toggle('hidden', m !== algMode);
        });
        if (algMode === 'linear') solveLinear();
        if (algMode === 'quadratic') solveQuadratic();
        if (algMode === 'system') solveSystem();
      });
    });

    function renderAlgOutput(badge, answer, steps) {
      document.getElementById('algBadge').textContent = badge;
      document.getElementById('algAnswer').innerHTML = formatMathHtml(answer);
      const list = document.getElementById('algSteps');
      list.innerHTML = steps.map((s) => `<li>${formatMathHtml(s)}</li>`).join('');
    }

    function solveLinear() {
      const a = parseFloat(document.getElementById('linA').value);
      const b = parseFloat(document.getElementById('linB').value);
      const c = parseFloat(document.getElementById('linC').value);
      if ([a, b, c].some(Number.isNaN)) {
        renderAlgOutput('Input needed', 'Enter valid numbers', [t('Fill in coefficients a, b, and c.', 'a, b, और c के मान भरें।')]);
        return;
      }
      if (a === 0) {
        if (b === c) {
          renderAlgOutput('Identity', t('Infinite solutions', 'अनंत हल'), [`${b} = ${c}`]);
        } else {
          renderAlgOutput('No Solution', t('No solution', 'कोई हल नहीं'), [`0·x + ${b} = ${c}`]);
        }
        return;
      }
      const rhs = c - b;
      const x = rhs / a;
      const steps = [
        t(`Start with: ${a}x ${b >= 0 ? '+ ' + b : '- ' + Math.abs(b)} = ${c}`, `दिया है: ${a}x ${b >= 0 ? '+ ' + b : '- ' + Math.abs(b)} = ${c}`),
        t(`Subtract ${b} from both sides: ${a}x = ${formatNum(rhs)}`, `दोनों पक्षों से ${b} घटाने पर: ${a}x = ${formatNum(rhs)}`),
        t(`Divide by ${a}: x = ${formatNum(rhs)} / ${a} = ${formatNum(x)}`, `${a} से भाग देने पर: x = ${formatNum(x)}`)
      ];
      renderAlgOutput(t('Solved', 'हल'), `x = ${formatNum(x)}`, steps);
      addHistory(`${a}x + (${b}) = ${c}`, `x = ${formatNum(x)}`);
    }

    function solveQuadratic() {
      const a = parseFloat(document.getElementById('quadA').value);
      const b = parseFloat(document.getElementById('quadB').value);
      const c = parseFloat(document.getElementById('quadC').value);
      if ([a, b, c].some(Number.isNaN)) {
        renderAlgOutput('Input needed', 'Enter valid numbers', [t('Fill in coefficients a, b, and c.', 'a, b, और c के मान भरें।')]);
        return;
      }
      if (a === 0) {
        renderAlgOutput('Not Quadratic', 'a cannot be 0', [t('Use Linear tab when a = 0.', 'a = 0 के लिए Linear टैब चुनें।')]);
        return;
      }
      const D = b * b - 4 * a * c;
      const vx = -b / (2 * a);
      const vy = a * vx * vx + b * vx + c;
      const steps = [
        t(`Equation: ${a}x² ${b >= 0 ? '+ ' + b : '- ' + Math.abs(b)}x ${c >= 0 ? '+ ' + c : '- ' + Math.abs(c)} = 0`, `समीकरण: ${a}x² ${b >= 0 ? '+ ' + b : '- ' + Math.abs(b)}x ${c >= 0 ? '+ ' + c : '- ' + Math.abs(c)} = 0`),
        t(`Discriminant Δ = b² - 4ac = ${formatNum(D)}`, `विविक्तकर Δ = b² - 4ac = ${formatNum(D)}`),
        t(`Vertex at (${formatNum(vx)}, ${formatNum(vy)})`, `शीर्ष बिंदु: (${formatNum(vx)}, ${formatNum(vy)})`)
      ];

      if (D > 0) {
        const sqrtD = Math.sqrt(D);
        const x1 = (-b + sqrtD) / (2 * a);
        const x2 = (-b - sqrtD) / (2 * a);
        steps.push(t(`Two real roots: x₁ = ${formatNum(x1)}, x₂ = ${formatNum(x2)}`, `दो वास्तविक मूल: x₁ = ${formatNum(x1)}, x₂ = ${formatNum(x2)}`));
        renderAlgOutput(t('2 Real Roots', '2 वास्तविक मूल'), `x₁ = ${formatNum(x1)}, x₂ = ${formatNum(x2)}`, steps);
        addHistory(`${a}x² + ${b}x + ${c} = 0`, `x = ${formatNum(x1)}, ${formatNum(x2)}`);
      } else if (D === 0) {
        const x = -b / (2 * a);
        steps.push(t(`One repeated root: x = ${formatNum(x)}`, `एक समान मूल: x = ${formatNum(x)}`));
        renderAlgOutput(t('1 Real Root', '1 वास्तविक मूल'), `x = ${formatNum(x)}`, steps);
        addHistory(`${a}x² + ${b}x + ${c} = 0`, `x = ${formatNum(x)}`);
      } else {
        const realPart = formatNum(-b / (2 * a));
        const imagPart = formatNum(Math.sqrt(-D) / Math.abs(2 * a));
        steps.push(t(`Complex roots: (${realPart} ± ${imagPart}i)`, `काल्पनिक मूल: (${realPart} ± ${imagPart}i)`));
        renderAlgOutput(t('Complex Roots', 'काल्पनिक मूल'), `x = ${realPart} ± ${imagPart}i`, steps);
        addHistory(`${a}x² + ${b}x + ${c} = 0`, `${realPart} ± ${imagPart}i`);
      }
    }

    function solveSystem() {
      const a1 = parseFloat(document.getElementById('sysA1').value);
      const b1 = parseFloat(document.getElementById('sysB1').value);
      const c1 = parseFloat(document.getElementById('sysC1').value);
      const a2 = parseFloat(document.getElementById('sysA2').value);
      const b2 = parseFloat(document.getElementById('sysB2').value);
      const c2 = parseFloat(document.getElementById('sysC2').value);
      if ([a1, b1, c1, a2, b2, c2].some(Number.isNaN)) {
        renderAlgOutput('Input needed', 'Enter valid numbers', [t('Fill in all 6 coefficients.', 'सभी 6 गुणांक भरें।')]);
        return;
      }
      const det = a1 * b2 - a2 * b1;
      const detX = c1 * b2 - c2 * b1;
      const detY = a1 * c2 - a2 * c1;
      const steps = [
        `Eq 1: ${a1}x + ${b1}y = ${c1}`,
        `Eq 2: ${a2}x + ${b2}y = ${c2}`,
        t(`Determinant D = a₁b₂ - a₂b₁ = ${formatNum(det)}`, `सारणिक D = ${formatNum(det)}`)
      ];
      if (det === 0) {
        if (detX === 0 && detY === 0) {
          steps.push(t('Dependent lines (infinite solutions).', 'अनंत हल।'));
          renderAlgOutput('Infinite', t('Infinite solutions', 'अनंत हल'), steps);
        } else {
          steps.push(t('Parallel lines (no solution).', 'कोई हल नहीं।'));
          renderAlgOutput('Parallel', t('No solution', 'कोई हल नहीं'), steps);
        }
        return;
      }
      const x = detX / det;
      const y = detY / det;
      steps.push(`Dx = ${formatNum(detX)}, Dy = ${formatNum(detY)}`);
      steps.push(t(`x = Dx / D = ${formatNum(x)}, y = Dy / D = ${formatNum(y)}`, `x = ${formatNum(x)}, y = ${formatNum(y)}`));
      renderAlgOutput(t('Unique Solution', 'अद्वितीय हल'), `x = ${formatNum(x)}, y = ${formatNum(y)}`, steps);
      addHistory(`System (${a1}x+${b1}y=${c1})`, `(${formatNum(x)}, ${formatNum(y)})`);
    }

    document.getElementById('solveLinearBtn').addEventListener('click', solveLinear);
    document.getElementById('solveQuadBtn').addEventListener('click', solveQuadratic);
    document.getElementById('solveSysBtn').addEventListener('click', solveSystem);

    // ==================== GRAPH PLOTTER ====================
    const graphCanvas = document.getElementById('graphCanvas');
    const graphExprInput = document.getElementById('graphExpr');
    const graphError = document.getElementById('graphError');
    const graphReadout = document.getElementById('graphReadout');
    let compiledGraphFn = null;

    function drawGraph() {
      const rect = graphCanvas.parentElement.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(260, rect.width);
      const h = Math.max(220, rect.height);
      graphCanvas.width = w * dpr;
      graphCanvas.height = h * dpr;
      const ctx = graphCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = state.dark ? '#0f172a' : '#f8fafc';
      ctx.fillRect(0, 0, w, h);

      const xRange = state.graphRange;
      const yRange = (xRange * h) / w;
      const xMin = state.graphCenter.x - xRange;
      const xMax = state.graphCenter.x + xRange;
      const yMin = state.graphCenter.y - yRange;
      const yMax = state.graphCenter.y + yRange;

      document.getElementById('graphRangeLabel').textContent = `x: [${formatNum(xMin)}, ${formatNum(xMax)}]`;

      const toPxX = (x) => ((x - xMin) / (xMax - xMin)) * w;
      const toPxY = (y) => h - ((y - yMin) / (yMax - yMin)) * h;

      const step = xRange <= 4 ? 0.5 : xRange <= 12 ? 1 : xRange <= 30 ? 2 : 5;
      ctx.strokeStyle = state.dark ? '#1e293b' : '#e2e8f0';
      ctx.lineWidth = 1;
      for (let gx = Math.ceil(xMin / step) * step; gx <= xMax; gx += step) {
        const px = toPxX(gx);
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
        ctx.stroke();
      }
      for (let gy = Math.ceil(yMin / step) * step; gy <= yMax; gy += step) {
        const py = toPxY(gy);
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
        ctx.stroke();
      }

      ctx.strokeStyle = state.dark ? '#475569' : '#94a3b8';
      ctx.lineWidth = 1.5;
      if (yMin <= 0 && yMax >= 0) {
        const ay = toPxY(0);
        ctx.beginPath();
        ctx.moveTo(0, ay);
        ctx.lineTo(w, ay);
        ctx.stroke();
      }
      if (xMin <= 0 && xMax >= 0) {
        const ax = toPxX(0);
        ctx.beginPath();
        ctx.moveTo(ax, 0);
        ctx.lineTo(ax, h);
        ctx.stroke();
      }

      graphError.classList.add('hidden');
      try {
        compiledGraphFn = compileExpression(graphExprInput.value, true);
      } catch (err) {
        compiledGraphFn = null;
        graphError.textContent = err.message || 'Invalid function';
        graphError.classList.remove('hidden');
        return;
      }

      ctx.strokeStyle = '#4f46e5';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      let started = false;
      let prevPy = null;
      const samples = Math.min(600, Math.floor(w * 2));
      for (let i = 0; i <= samples; i++) {
        const x = xMin + (i / samples) * (xMax - xMin);
        let y;
        try {
          y = compiledGraphFn.eval(x);
        } catch (e) {
          started = false;
          continue;
        }
        if (typeof y !== 'number' || !Number.isFinite(y)) {
          started = false;
          continue;
        }
        const px = toPxX(x);
        const py = toPxY(y);
        if (prevPy !== null && Math.abs(py - prevPy) > h * 0.9) {
          started = false;
        }
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
        prevPy = py;
      }
      ctx.stroke();

      // Smart Roots (x-intercepts) & Turning Points / Vertex Detection
      const roots = [];
      const extrema = [];
      const nScan = 240;
      let prevX = xMin, prevY = null, prevSlope = null;
      for (let i = 0; i <= nScan; i++) {
        const cx = xMin + (i / nScan) * (xMax - xMin);
        let cy;
        try { cy = compiledGraphFn.eval(cx); } catch (e) { cy = NaN; }
        if (Number.isFinite(cy) && Number.isFinite(prevY)) {
          // Root check (sign change or near zero)
          if ((prevY < 0 && cy > 0) || (prevY > 0 && cy < 0) || Math.abs(cy) < 1e-6) {
            let lo = prevX, hi = cx, flo = prevY;
            for (let b = 0; b < 14; b++) {
              const mid = (lo + hi) / 2;
              let fmid;
              try { fmid = compiledGraphFn.eval(mid); } catch (e) { break; }
              if (!Number.isFinite(fmid)) break;
              if ((flo <= 0 && fmid <= 0) || (flo >= 0 && fmid >= 0)) { lo = mid; flo = fmid; }
              else { hi = mid; }
            }
            const rx = (lo + hi) / 2;
            if (Math.abs(compiledGraphFn.eval(rx)) < 0.5 && !roots.some((r) => Math.abs(r - rx) < (xMax - xMin) * 0.03)) {
              roots.push(rx);
            }
          }
          const slope = cy - prevY;
          if (prevSlope !== null && ((prevSlope < 0 && slope > 0) || (prevSlope > 0 && slope < 0))) {
            const ex = prevX;
            const ey = prevY;
            if (Math.abs(ey) < (yMax - yMin) * 2 && !extrema.some((pt) => Math.abs(pt.x - ex) < (xMax - xMin) * 0.04)) {
              extrema.push({ x: ex, y: ey });
            }
          }
          prevSlope = slope;
        } else {
          prevSlope = null;
        }
        prevX = cx;
        prevY = cy;
      }

      // Draw Roots (Red dots on x-axis)
      ctx.font = 'bold 10px monospace';
      roots.slice(0, 5).forEach((rx) => {
        const px = toPxX(rx), py = toPxY(0);
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(`(${formatNum(Number(rx.toFixed(2)))}, 0)`, px + 6, py - 6);
      });

      // Draw Vertex / Turning Points (Amber dots)
      extrema.slice(0, 4).forEach((pt) => {
        const px = toPxX(pt.x), py = toPxY(pt.y);
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(`(${formatNum(Number(pt.x.toFixed(2)))}, ${formatNum(Number(pt.y.toFixed(2)))})`, px + 6, py + 12);
      });

      const featLbl = document.getElementById('graphFeaturesLabel');
      if (featLbl) {
        const rTxt = roots.length ? roots.slice(0, 4).map((r) => formatNum(Number(r.toFixed(2)))).join(', ') : 'None in view';
        const vTxt = extrema.length ? extrema.slice(0, 2).map((p) => `(${formatNum(Number(p.x.toFixed(2)))}, ${formatNum(Number(p.y.toFixed(2)))})`).join(', ') : 'None';
        featLbl.textContent = `Roots (x-int): ${rTxt}  |  Vertex/Extrema: ${vTxt}`;
      }

      if (state.tracePoint) {
        const { x, y } = state.tracePoint;
        if (Number.isFinite(y)) {
          const px = toPxX(x);
          const py = toPxY(y);
          ctx.fillStyle = '#e11d48';
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function handleGraphPointer(clientX) {
      if (!compiledGraphFn) return;
      const rect = graphCanvas.getBoundingClientRect();
      const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const xRange = state.graphRange;
      const xMin = state.graphCenter.x - xRange;
      const xMax = state.graphCenter.x + xRange;
      const x = xMin + (relX / rect.width) * (xMax - xMin);
      try {
        const y = compiledGraphFn.eval(x);
        state.tracePoint = { x, y };
        graphReadout.textContent = `x = ${formatNum(Number(x.toFixed(2)))}, y = ${Number.isFinite(y) ? formatNum(Number(y.toFixed(3))) : 'undef'}`;
        drawGraph();
      } catch (e) {}
    }

    graphCanvas.addEventListener('pointerdown', (e) => handleGraphPointer(e.clientX));
    graphCanvas.addEventListener('pointermove', (e) => {
      if (e.buttons > 0) handleGraphPointer(e.clientX);
    });

    function equationToPlotExpr(raw) {
      let expr = normalizeSpokenMath(raw || '')
        .replace(/°/g, '')
        .replace(/²/g, '^2')
        .replace(/³/g, '^3')
        .replace(/[−–—]/g, '-')
        .replace(/[×✕]/g, '*')
        .replace(/[÷]/g, '/')
        .trim();
      if (!expr) return 'x^2 - 4';
      if (expr.includes('=')) {
        const parts = expr.split('=');
        const lhs = parts[0].trim();
        const rhs = (parts[1] || '0').trim();
        expr = (rhs === '0') ? lhs : `(${lhs}) - (${rhs})`;
      }
      // Replace any single-letter variable like z, y, t with x for y = f(x) plotting
      const v = detectVariable(expr);
      if (v && v !== 'x') {
        expr = expr.replace(new RegExp(`\\b${v}\\b`, 'gi'), 'x');
      }
      return expr;
    }

    function openInGraph(exprStr) {
      graphExprInput.value = exprStr;
      state.tracePoint = null;
      state.graphRange = 10;
      state.graphCenter = { x: 0, y: 0 };
      switchTab('graph');
    }

    document.getElementById('scanPlotGraphBtn').addEventListener('click', () => {
      const expr = equationToPlotExpr(scanQuestionInput.value);
      openInGraph(expr);
    });

    document.getElementById('algPlotGraphBtn').addEventListener('click', () => {
      if (algMode === 'linear') {
        const a = parseFloat(document.getElementById('linA').value) || 0;
        const b = parseFloat(document.getElementById('linB').value) || 0;
        const c = parseFloat(document.getElementById('linC').value) || 0;
        openInGraph(`${a}*x + (${b - c})`);
      } else if (algMode === 'quadratic') {
        const a = parseFloat(document.getElementById('quadA').value) || 0;
        const b = parseFloat(document.getElementById('quadB').value) || 0;
        const c = parseFloat(document.getElementById('quadC').value) || 0;
        openInGraph(`${a}*x^2 + (${b})*x + (${c})`);
      } else {
        showToast(t('Graph plots single-variable y = f(x) equations', 'ग्राफ एक वेरिएबल y = f(x) समीकरण के लिए है'));
      }
    });

    document.getElementById('graphPlotBtn').addEventListener('click', () => {
      state.tracePoint = null;
      drawGraph();
    });
    document.getElementById('graphZoomIn').addEventListener('click', () => {
      state.graphRange = Math.max(2, state.graphRange / 1.5);
      drawGraph();
    });
    document.getElementById('graphZoomOut').addEventListener('click', () => {
      state.graphRange = Math.min(100, state.graphRange * 1.5);
      drawGraph();
    });
    document.getElementById('graphReset').addEventListener('click', () => {
      state.graphRange = 10;
      state.graphCenter = { x: 0, y: 0 };
      state.tracePoint = null;
      graphReadout.textContent = 'Tap graph to trace (x, y)';
      drawGraph();
    });

    document.querySelectorAll('.graph-sample').forEach((btn) => {
      btn.addEventListener('click', () => {
        graphExprInput.value = btn.dataset.graphSample;
        state.tracePoint = null;
        drawGraph();
      });
    });

    window.addEventListener('resize', () => {
      if (state.activeTab === 'graph') drawGraph();
    });

    // ==================== GEOMETRY & TOOLS ====================
    const geoShapeSelect = document.getElementById('geoShape');
    const geoInputs = document.getElementById('geoInputs');
    const geoOutput = document.getElementById('geoOutput');

    const shapeConfigs = {
      circle: { fields: [{ id: 'r', label: 'Radius (r)', val: 7 }] },
      rectangle: { fields: [{ id: 'l', label: 'Length (l)', val: 12 }, { id: 'w', label: 'Width (w)', val: 5 }] },
      triangle: { fields: [{ id: 'b', label: 'Base (b)', val: 10 }, { id: 'h', label: 'Height (h)', val: 6 }] },
      cylinder: { fields: [{ id: 'r', label: 'Radius (r)', val: 4 }, { id: 'h', label: 'Height (h)', val: 10 }] },
      sphere: { fields: [{ id: 'r', label: 'Radius (r)', val: 5 }] }
    };

    function renderGeoFields() {
      const cfg = shapeConfigs[geoShapeSelect.value];
      geoInputs.innerHTML = cfg.fields.map((f) => `
        <div>
          <label class="block text-[11px] font-medium text-[var(--text-muted)] mb-1">${f.label}</label>
          <input id="geo_${f.id}" type="number" step="any" min="0" value="${f.val}" class="geo-field w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono-math text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </div>
      `).join('');
      document.querySelectorAll('.geo-field').forEach((inp) => inp.addEventListener('input', computeGeo));
      computeGeo();
    }

    function computeGeo() {
      const shape = geoShapeSelect.value;
      const getV = (id) => parseFloat(document.getElementById('geo_' + id)?.value || '0');
      let lines = [];
      if (shape === 'circle') {
        const r = Math.max(0, getV('r'));
        lines = [
          `Area (πr²): <strong>${formatNum(Math.PI * r * r)}</strong>`,
          `Circumference (2πr): <strong>${formatNum(2 * Math.PI * r)}</strong>`
        ];
      } else if (shape === 'rectangle') {
        const l = Math.max(0, getV('l'));
        const w = Math.max(0, getV('w'));
        lines = [
          `Area (l × w): <strong>${formatNum(l * w)}</strong>`,
          `Perimeter 2(l + w): <strong>${formatNum(2 * (l + w))}</strong>`
        ];
      } else if (shape === 'triangle') {
        const b = Math.max(0, getV('b'));
        const h = Math.max(0, getV('h'));
        lines = [
          `Area (½ × b × h): <strong>${formatNum(0.5 * b * h)}</strong>`
        ];
      } else if (shape === 'cylinder') {
        const r = Math.max(0, getV('r'));
        const h = Math.max(0, getV('h'));
        lines = [
          `Volume (πr²h): <strong>${formatNum(Math.PI * r * r * h)}</strong>`,
          `Surface Area (2πr(r+h)): <strong>${formatNum(2 * Math.PI * r * (r + h))}</strong>`
        ];
      } else if (shape === 'sphere') {
        const r = Math.max(0, getV('r'));
        lines = [
          `Volume (⁴⁄₃πr³): <strong>${formatNum((4 / 3) * Math.PI * r * r * r)}</strong>`,
          `Surface Area (4πr²): <strong>${formatNum(4 * Math.PI * r * r)}</strong>`
        ];
      }
      geoOutput.innerHTML = lines.map((l) => `<div class="text-xs font-mono-math">${l}</div>`).join('');
    }

    geoShapeSelect.addEventListener('change', renderGeoFields);

    function updatePct() {
      const p = parseFloat(document.getElementById('pctVal').value);
      const tVal = parseFloat(document.getElementById('pctTotal').value);
      const out = document.getElementById('pctOutput');
      if (Number.isNaN(p) || Number.isNaN(tVal)) {
        out.textContent = 'Enter valid numbers';
        return;
      }
      out.textContent = `${p}% of ${tVal} = ${formatNum((p / 100) * tVal)}`;
    }
    document.getElementById('pctVal').addEventListener('input', updatePct);
    document.getElementById('pctTotal').addEventListener('input', updatePct);

    function gcd(a, b) {
      a = Math.abs(a);
      b = Math.abs(b);
      while (b) {
        const tmp = b;
        b = a % b;
        a = tmp;
      }
      return a || 1;
    }

    function updateFrac() {
      const n = parseInt(document.getElementById('fracNum').value, 10);
      const d = parseInt(document.getElementById('fracDen').value, 10);
      const out = document.getElementById('fracOutput');
      if (Number.isNaN(n) || Number.isNaN(d)) {
        out.textContent = 'Enter whole numbers';
        return;
      }
      if (d === 0) {
        out.textContent = 'Denominator cannot be 0';
        return;
      }
      const g = gcd(n, d);
      const sn = (d < 0 ? -n : n) / g;
      const sd = Math.abs(d) / g;
      out.textContent = `${n}/${d} = ${sn}/${sd} (GCD: ${g}, Decimal: ${formatNum(n / d)})`;
    }
    document.getElementById('fracNum').addEventListener('input', updateFrac);
    document.getElementById('fracDen').addEventListener('input', updateFrac);

    // ==================== HISTORY MODAL ====================
    const historyModal = document.getElementById('historyModal');
    const historyList = document.getElementById('historyList');

    function renderHistory() {
      if (state.history.length === 0) {
        historyList.innerHTML = '<div class="text-center text-xs text-[var(--text-muted)] py-8">No calculations yet.</div>';
        return;
      }
      historyList.innerHTML = state.history.map((item, idx) => `
        <button type="button" data-hist-idx="${idx}" class="hist-item w-full text-left p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="font-mono-math text-xs text-[var(--text-muted)] truncate">${escapeHtml(item.expr)}</div>
            <div class="font-mono-math text-sm font-bold text-indigo-600 dark:text-indigo-400 truncate">= ${escapeHtml(item.result)}</div>
          </div>
          <span class="text-[10px] text-[var(--text-muted)] shrink-0">${escapeHtml(item.time)}</span>
        </button>
      `).join('');

      document.querySelectorAll('.hist-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = state.history[Number(btn.dataset.histIdx)];
          if (item) {
            calcInput.value = item.expr;
            evaluateCalc(false);
            switchTab('calc');
            historyModal.classList.add('hidden');
          }
        });
      });
    }

    document.getElementById('historyOpenBtn').addEventListener('click', () => {
      renderHistory();
      historyModal.classList.remove('hidden');
    });
    document.getElementById('historyCloseBtn').addEventListener('click', () => {
      historyModal.classList.add('hidden');
    });
    document.getElementById('historyClearBtn').addEventListener('click', () => {
      state.history = [];
      saveHistory();
      renderHistory();
    });
    historyModal.addEventListener('click', (e) => {
      if (e.target === historyModal) historyModal.classList.add('hidden');
    });

    // ==================== INSTALL HELP MODAL ====================
    const installModal = document.getElementById('installModal');
    document.getElementById('installHelpBtn').addEventListener('click', () => {
      installModal.classList.remove('hidden');
    });
    document.getElementById('installCloseBtn').addEventListener('click', () => {
      installModal.classList.add('hidden');
    });
    installModal.addEventListener('click', (e) => {
      if (e.target === installModal) installModal.classList.add('hidden');
    });

    // ==================== VOICE COMMAND & READ ALOUD ====================
    function normalizeSpokenMath(spoken) {
      let txt = (spoken || '').trim();
      const replacements = [
        [/\b(is equal to|equals to|equal to|equals|barabar|बराबर)\b/gi, '='],
        [/\b(plus|added to|jama|जोड़|धन)\b/gi, '+'],
        [/\b(minus|subtract|ghata|घटा|ऋण)\b/gi, '-'],
        [/\b(multiplied by|multiply by|into|times|guna|गुणा)\b/gi, '*'],
        [/\b(divided by|divide by|over|bhag|भाग|बटा)\b/gi, '/'],
        [/\b(percent of|percentage of|pratishat|प्रतिशत)\b/gi, '% of'],
        [/\b(percent)\b/gi, '%'],
        [/\b(squared|square|varg|वर्ग)\b/gi, '^2'],
        [/\b(cubed|cube|ghan|घन)\b/gi, '^3'],
        [/\b(square root of|under root|root of|root|vargmul|वर्गमूल)\s*(\d+(?:\.\d+)?|[a-zA-Z])/gi, 'sqrt($2)'],
        [/\b(sine|sign)\s*(\d+(?:\.\d+)?|[a-zA-Z])/gi, 'sin($2)'],
        [/\b(cosine|cos)\s*(\d+(?:\.\d+)?|[a-zA-Z])/gi, 'cos($2)'],
        [/\b(tangent|tan)\s*(\d+(?:\.\d+)?|[a-zA-Z])/gi, 'tan($2)'],
        [/\b(degree|degrees|डिग्री)\b/gi, '°']
      ];
      for (const [re, rep] of replacements) {
        txt = txt.replace(re, rep);
      }
      if (/^[0-9a-zA-Z\s+\-*/^=.()%°]+$/.test(txt) && txt.length < 60) {
        txt = txt.replace(/\s+/g, ' ').trim();
      }
      return txt;
    }

    const voiceInputBtn = document.getElementById('voiceInputBtn');
    const voiceBtnLabel = document.getElementById('voiceBtnLabel');
    let activeRecognition = null;

    voiceInputBtn.addEventListener('click', () => {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        scanQuestionInput.focus();
        showToast(t('Use your phone keyboard 🎙️ mic here', 'यहाँ अपने कीबोर्ड का 🎙️ माइक इस्तेमाल करें'));
        return;
      }
      if (activeRecognition) {
        try { activeRecognition.stop(); } catch (e) {}
        activeRecognition = null;
        voiceBtnLabel.textContent = 'Speak';
        voiceInputBtn.classList.remove('animate-pulse');
        return;
      }
      const rec = new SpeechRec();
      activeRecognition = rec;
      rec.lang = state.lang === 'en' ? 'en-IN' : 'hi-IN';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      voiceBtnLabel.textContent = t('Listening...', 'सुन रहा हूँ...');
      voiceInputBtn.classList.add('animate-pulse');

      let latestTranscript = '';
      rec.onresult = (event) => {
        let full = '';
        let isFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          full += event.results[i][0].transcript;
          if (event.results[i].isFinal) isFinal = true;
        }
        latestTranscript = full.trim();
        if (latestTranscript) {
          const parsed = normalizeSpokenMath(latestTranscript);
          scanQuestionInput.value = parsed;
          if (isFinal) {
            solveScannedQuestion(true);
          }
        }
      };
      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          scanQuestionInput.focus();
          showToast(t('Browser mic blocked — tap your keyboard 🎙️ mic', 'ब्राउज़र माइक ब्लॉक है — कीबोर्ड का 🎙️ माइक दबाएं'));
        } else if (event.error === 'no-speech') {
          showToast(t('No speech heard — try again', 'आवाज़ नहीं सुनाई दी — फिर कोशिश करें'));
        } else {
          showToast(t('Mic error: ', 'माइक त्रुटि: ') + (event.error || 'error'));
        }
      };
      rec.onend = () => {
        activeRecognition = null;
        voiceBtnLabel.textContent = 'Speak';
        voiceInputBtn.classList.remove('animate-pulse');
        if (latestTranscript) {
          scanQuestionInput.value = normalizeSpokenMath(latestTranscript);
          solveScannedQuestion(true);
        }
      };
      try {
        rec.start();
      } catch (e) {
        activeRecognition = null;
        voiceBtnLabel.textContent = 'Speak';
        voiceInputBtn.classList.remove('animate-pulse');
        scanQuestionInput.focus();
        showToast(t('Use keyboard 🎙️ mic', 'कीबोर्ड का 🎙️ माइक इस्तेमाल करें'));
      }
    });

    // Play / Stop Read Aloud
    const speakSolBtn = document.getElementById('speakSolBtn');
    let isSpeaking = false;

    function resetSpeakBtn() {
      isSpeaking = false;
      speakSolBtn.textContent = '🔊 Listen';
      speakSolBtn.classList.remove('bg-rose-600', 'text-white');
      speakSolBtn.classList.add('bg-slate-100', 'dark:bg-slate-800', 'text-slate-700', 'dark:text-slate-200');
    }

    speakSolBtn.addEventListener('click', () => {
      if (!('speechSynthesis' in window)) {
        showToast('Read aloud not supported in this browser');
        return;
      }
      if (isSpeaking || window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        resetSpeakBtn();
        showToast(t('Stopped reading', 'पढ़ना रोक दिया गया'));
        return;
      }
      const ans = document.getElementById('scanAnswerBox').innerText || '';
      const steps = Array.from(document.querySelectorAll('#scanStepsList li')).map((li) => li.innerText).join('. ');
      const fullText = `${ans}. ${steps}`.trim();
      if (!fullText) return;

      const utter = new SpeechSynthesisUtterance(fullText);
      utter.lang = state.lang === 'hi' ? 'hi-IN' : 'en-IN';
      utter.onend = resetSpeakBtn;
      utter.onerror = resetSpeakBtn;

      isSpeaking = true;
      speakSolBtn.textContent = '⏹️ Stop';
      speakSolBtn.classList.remove('bg-slate-100', 'dark:bg-slate-800', 'text-slate-700', 'dark:text-slate-200');
      speakSolBtn.classList.add('bg-rose-600', 'text-white');
      window.speechSynthesis.speak(utter);
    });

    // Copy full editable solution
    function buildPdfFromJpegCanvases(canvases) {
      const encoder = new TextEncoder();
      const chunks = [];
      let offset = 0;
      const pushStr = (s) => {
        const b = encoder.encode(s);
        chunks.push(b);
        offset += b.length;
      };
      const pushBytes = (b) => {
        chunks.push(b);
        offset += b.length;
      };

      const objs = [];
      const addObj = (bodyFn) => {
        const id = objs.length + 1;
        objs.push({ id, bodyFn });
        return id;
      };

      const catalogId = addObj(() => '');
      const pagesId = addObj(() => '');
      const pageIds = [];

      canvases.forEach((cvs) => {
        const dataUrl = cvs.toDataURL('image/jpeg', 0.92);
        const b64 = dataUrl.split(',')[1];
        const bin = atob(b64);
        const jpgBytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) jpgBytes[i] = bin.charCodeAt(i);

        const imgId = addObj(() => ({
          header: `<< /Type /XObject /Subtype /Image /Width ${cvs.width} /Height ${cvs.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpgBytes.length} >>\nstream\n`,
          stream: jpgBytes,
          footer: `\nendstream`
        }));

        const contentStr = `q\n595 0 0 842 0 0 cm\n/Im1 Do\nQ\n`;
        const contentId = addObj(() => `<< /Length ${contentStr.length} >>\nstream\n${contentStr}endstream`);

        const pageId = addObj(() =>
          `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im1 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`
        );
        pageIds.push(pageId);
      });

      objs[catalogId - 1].bodyFn = () => `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
      objs[pagesId - 1].bodyFn = () => `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

      pushStr('%PDF-1.4\n');
      const offsets = [0];
      for (let i = 0; i < objs.length; i++) {
        offsets.push(offset);
        pushStr(`${objs[i].id} 0 obj\n`);
        const body = objs[i].bodyFn();
        if (typeof body === 'string') {
          pushStr(body + '\n');
        } else {
          pushStr(body.header);
          pushBytes(body.stream);
          pushStr(body.footer + '\n');
        }
        pushStr('endobj\n');
      }
      const xrefPos = offset;
      pushStr(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`);
      for (let i = 1; i < offsets.length; i++) {
        pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
      }
      pushStr(`trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);
      return new Blob(chunks, { type: 'application/pdf' });
    }

    function renderSolutionToCanvases(question, answer, steps) {
      const W = 1190, H = 1684;
      const pad = 72;
      const maxW = W - pad * 2;
      const pages = [];

      const newPage = (isFirst) => {
        const cvs = document.createElement('canvas');
        cvs.width = W;
        cvs.height = H;
        const ctx = cvs.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#4f46e5';
        ctx.fillRect(0, 0, W, 14);
        ctx.fillStyle = '#64748b';
        ctx.font = '600 22px Inter, Arial, sans-serif';
        ctx.fillText('MathMate — Step-by-Step Solution', pad, 62);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pad, 82);
        ctx.lineTo(W - pad, 82);
        ctx.stroke();
        pages.push({ cvs, ctx });
        return isFirst ? 124 : 120;
      };

      const wrapText = (ctx, text, maxWidth) => {
        const words = String(text || '').split(/\s+/);
        const lines = [];
        let cur = '';
        for (const w of words) {
          const test = cur ? cur + ' ' + w : w;
          if (ctx.measureText(test).width > maxWidth && cur) {
            lines.push(cur);
            cur = w;
          } else {
            cur = test;
          }
        }
        if (cur) lines.push(cur);
        return lines.length ? lines : [''];
      };

      let y = newPage(true);
      const drawBlock = (text, font, color, lineH, gapAfter = 14) => {
        let curPage = pages[pages.length - 1];
        curPage.ctx.font = font;
        const lines = wrapText(curPage.ctx, text, maxW);
        for (const line of lines) {
          if (y + lineH > H - 70) {
            y = newPage(false);
            curPage = pages[pages.length - 1];
            curPage.ctx.font = font;
          }
          curPage.ctx.fillStyle = color;
          curPage.ctx.fillText(line, pad, y);
          y += lineH;
        }
        y += gapAfter;
      };

      if (question) {
        drawBlock('Question: ' + question, '600 26px Inter, Noto Sans Devanagari, sans-serif', '#334155', 36, 18);
      }
      if (answer) {
        drawBlock(answer, '700 32px Inter, Noto Sans Devanagari, sans-serif', '#3730a3', 42, 22);
      }
      steps.forEach((st, idx) => {
        drawBlock(`${idx + 1}. ${st}`, '400 24px Inter, Noto Sans Devanagari, sans-serif', '#0f172a', 34, 12);
      });

      return pages.map((p) => p.cvs);
    }

    let pendingPdfBlob = null;
    let pendingPdfFile = null;
    const pdfPreviewModal = document.getElementById('pdfPreviewModal');
    const pdfPreviewPages = document.getElementById('pdfPreviewPages');
    const pdfPreviewTitle = document.getElementById('pdfPreviewTitle');
    const pdfPreviewSubtitle = document.getElementById('pdfPreviewSubtitle');
    const pdfDownloadBtn = document.getElementById('pdfDownloadBtn');
    const pdfShareBtn = document.getElementById('pdfShareBtn');
    const pdfPreviewCloseBtn = document.getElementById('pdfPreviewCloseBtn');

    function closePdfPreview() {
      if (pdfPreviewModal) pdfPreviewModal.classList.add('hidden');
      if (pdfPreviewPages) pdfPreviewPages.innerHTML = '';
      pendingPdfBlob = null;
      pendingPdfFile = null;
    }

    if (pdfPreviewCloseBtn) pdfPreviewCloseBtn.addEventListener('click', closePdfPreview);
    if (pdfPreviewModal) {
      pdfPreviewModal.addEventListener('click', (e) => {
        if (e.target === pdfPreviewModal) closePdfPreview();
      });
    }

    if (pdfDownloadBtn) {
      pdfDownloadBtn.addEventListener('click', () => {
        if (!pendingPdfBlob) return;
        const url = URL.createObjectURL(pendingPdfBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'MathMate-Solution.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast(t('PDF downloaded!', 'PDF डाउनलोड हो गया!'));
      });
    }

    if (pdfShareBtn) {
      pdfShareBtn.addEventListener('click', async () => {
        if (!pendingPdfFile) return;
        try {
          await navigator.share({
            files: [pendingPdfFile],
            title: 'MathMate Solution'
          });
        } catch (err) {
          if (err && err.name !== 'AbortError') {
            showToast(t('Share failed, use Download PDF', 'Share नहीं हो सका, Download PDF दबाएं'));
          }
        }
      });
    }

    document.getElementById('printSolBtn').addEventListener('click', () => {
      const q = (document.getElementById('scanQuestionInput')?.value || '').trim();
      const ans = (document.getElementById('scanAnswerBox')?.innerText || '').trim();
      const steps = Array.from(document.querySelectorAll('#scanStepsList li'))
        .map((li) => li.innerText.trim())
        .filter(Boolean);

      if (!ans && steps.length === 0) {
        showToast(t('Solve a question first to export PDF', 'PDF बनाने के लिए पहले कोई सवाल हल करें'));
        return;
      }

      try {
        const canvases = renderSolutionToCanvases(q, ans, steps);
        pendingPdfBlob = buildPdfFromJpegCanvases(canvases);
        pendingPdfFile = new File([pendingPdfBlob], 'MathMate-Solution.pdf', { type: 'application/pdf' });

        if (pdfPreviewModal && pdfPreviewPages) {
          pdfPreviewPages.innerHTML = '';
          canvases.forEach((cvs, idx) => {
            const wrap = document.createElement('div');
            wrap.className = 'space-y-1.5';
            const badge = document.createElement('div');
            badge.className = 'text-[11px] font-semibold text-slate-500 dark:text-slate-400 text-center';
            badge.textContent = t(`Page ${idx + 1} of ${canvases.length}`, `पेज ${idx + 1} / ${canvases.length}`);
            cvs.className = 'w-full h-auto rounded-xl border border-slate-200 dark:border-slate-700 shadow-md bg-white block';
            wrap.appendChild(badge);
            wrap.appendChild(cvs);
            pdfPreviewPages.appendChild(wrap);
          });

          if (pdfPreviewTitle) pdfPreviewTitle.textContent = t('📄 PDF Preview', '📄 PDF प्रीव्यू');
          if (pdfPreviewSubtitle) pdfPreviewSubtitle.textContent = t('Check before downloading • MathMate-Solution.pdf', 'डाउनलोड करने से पहले जांच लें • MathMate-Solution.pdf');
          if (pdfDownloadBtn) pdfDownloadBtn.textContent = t('⬇️ Download PDF', '⬇️ PDF डाउनलोड करें');
          if (pdfShareBtn) pdfShareBtn.textContent = t('📤 Share', '📤 शेयर करें');

          const canShare = !!(navigator.canShare && navigator.canShare({ files: [pendingPdfFile] }));
          if (pdfShareBtn && pdfDownloadBtn) {
            if (canShare) {
              pdfShareBtn.classList.remove('hidden');
              pdfDownloadBtn.classList.remove('col-span-2');
            } else {
              pdfShareBtn.classList.add('hidden');
              pdfDownloadBtn.classList.add('col-span-2');
            }
          }

          pdfPreviewModal.classList.remove('hidden');
        }
      } catch (err) {
        try { window.print(); } catch (e) {}
      }
    });

    document.getElementById('copySolBtn').addEventListener('click', () => {
      const ans = document.getElementById('scanAnswerBox').innerText.trim();
      const steps = Array.from(document.querySelectorAll('#scanStepsList li'))
        .map((li, idx) => `${idx + 1}. ${li.innerText.trim()}`)
        .join('\n');
      const full = [ans, steps].filter(Boolean).join('\n');
      if (!full) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(full).then(() => showToast(t('Solution copied!', 'हल कॉपी हो गया!'))).catch(() => fallbackCopy(full));
      } else {
        fallbackCopy(full);
      }
    });

        // ==================== FULLSCREEN & MATH INPUT TOOL ====================
    document.getElementById('fullscreenBtn').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => showToast('Fullscreen blocked by browser'));
        }
      } else {
        if (document.exitFullscreen) document.exitFullscreen();
      }
    });

    document.getElementById('toggleMathToolBtn').addEventListener('click', () => {
      const body = document.getElementById('mathInputBody');
      const arrow = document.getElementById('mathToolArrow');
      const btn = document.getElementById('toggleMathToolBtn');
      const isHidden = body.classList.toggle('hidden');
      if (arrow) arrow.textContent = isHidden ? '▸' : '▾';
      if (btn) btn.setAttribute('aria-expanded', String(!isHidden));
    });

    document.getElementById('toggleMathTableBtn').addEventListener('click', () => {
      document.getElementById('mathRefTableWrap').classList.toggle('hidden');
    });

    document.querySelectorAll('.math-ins').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ins = btn.dataset.ins;
        const start = scanQuestionInput.selectionStart ?? scanQuestionInput.value.length;
        const end = scanQuestionInput.selectionEnd ?? scanQuestionInput.value.length;
        const val = scanQuestionInput.value;
        scanQuestionInput.value = val.slice(0, start) + ins + val.slice(end);
        const pos = ins === '()/()' ? start + 1 : start + ins.length;
        scanQuestionInput.focus();
        scanQuestionInput.setSelectionRange(pos, pos);
      });
    });

    // ==================== EXAM TOOLS, QUIZ & BOOKMARKS ====================
    function updateSICI() {
      const P = parseFloat(document.getElementById('siP').value) || 0;
      const R = parseFloat(document.getElementById('siR').value) || 0;
      const T = parseFloat(document.getElementById('siT').value) || 0;
      const si = (P * R * T) / 100;
      const ciTotal = P * Math.pow(1 + R / 100, T);
      const ci = ciTotal - P;
      document.getElementById('siOutput').innerHTML = `
        <div>Simple Interest (SI): <strong>${formatNum(si)}</strong> | Total: <strong>${formatNum(P + si)}</strong></div>
        <div>Compound Interest (CI): <strong>${formatNum(ci)}</strong> | Total: <strong>${formatNum(ciTotal)}</strong></div>
      `;
    }
    ['siP', 'siR', 'siT'].forEach((id) => document.getElementById(id).addEventListener('input', updateSICI));

    function updatePL() {
      const cp = parseFloat(document.getElementById('plCp').value);
      const sp = parseFloat(document.getElementById('plSp').value);
      const out = document.getElementById('plOutput');
      if (Number.isNaN(cp) || Number.isNaN(sp) || cp <= 0) {
        out.textContent = 'Enter valid CP (> 0) and SP';
        return;
      }
      const diff = sp - cp;
      const pct = (Math.abs(diff) / cp) * 100;
      out.textContent = diff >= 0
        ? `Profit = ${formatNum(diff)} (+${formatNum(pct)}%)`
        : `Loss = ${formatNum(Math.abs(diff))} (-${formatNum(pct)}%)`;
    }
    ['plCp', 'plSp'].forEach((id) => document.getElementById(id).addEventListener('input', updatePL));

    function updateMatrix() {
      const a = parseFloat(document.getElementById('matA').value) || 0;
      const b = parseFloat(document.getElementById('matB').value) || 0;
      const c = parseFloat(document.getElementById('matC').value) || 0;
      const d = parseFloat(document.getElementById('matD').value) || 0;
      const det = a * d - b * c;
      const out = document.getElementById('matOutput');
      if (Math.abs(det) < 1e-12) {
        out.innerHTML = `<div>Determinant |A| = <strong>0</strong> (Singular — no inverse)</div>`;
      } else {
        out.innerHTML = `
          <div>Determinant |A| = (${a})(${d}) − (${b})(${c}) = <strong>${formatNum(det)}</strong></div>
          <div>Inverse A⁻¹ = (1/${formatNum(det)}) × [ ${formatNum(d)}, ${formatNum(-b)} ; ${formatNum(-c)}, ${formatNum(a)} ]</div>
          <div>= [ ${formatNum(d / det)}, ${formatNum(-b / det)} ; ${formatNum(-c / det)}, ${formatNum(a / det)} ]</div>
        `;
      }
    }
    ['matA', 'matB', 'matC', 'matD'].forEach((id) => document.getElementById(id).addEventListener('input', updateMatrix));

    // Quiz Engine
    let quizState = { score: 0, streak: 0, expected: '', solveStr: '' };
    function generateQuiz() {
      const topic = document.getElementById('quizTopic').value;
      const fb = document.getElementById('quizFeedback');
      fb.classList.add('hidden');
      document.getElementById('quizAnswerInput').value = '';
      const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

      let qText = '', exp = '', solveStr = '';
      if (topic === 'linear') {
        const x = rand(2, 12), a = rand(2, 7), b = rand(1, 15);
        const c = a * x + b;
        qText = `Solve for x: ${a}x + ${b} = ${c}`;
        exp = String(x);
        solveStr = `${a}x + ${b} = ${c}`;
      } else if (topic === 'quadratic') {
        const r1 = rand(1, 7), r2 = rand(1, 7);
        const b = -(r1 + r2), c = r1 * r2;
        qText = `Find one root of: x² ${b >= 0 ? '+ ' + b : '- ' + Math.abs(b)}x + ${c} = 0`;
        exp = `${r1},${r2}`;
        solveStr = `x^2 ${b >= 0 ? '+' + b : b}x + ${c} = 0`;
      } else if (topic === 'ap') {
        const a = rand(2, 10), d = rand(2, 6), n = rand(5, 15);
        const an = a + (n - 1) * d;
        qText = `AP: a = ${a}, d = ${d}, n = ${n}. Find aₙ`;
        exp = String(an);
        solveStr = `a=${a} d=${d} n=${n} an=?`;
      } else if (topic === 'pct') {
        const p = [10, 15, 20, 25, 30, 50][rand(0, 5)], tot = rand(2, 20) * 20;
        qText = `What is ${p}% of ${tot}?`;
        exp = String((p / 100) * tot);
        solveStr = `${p}% of ${tot}`;
      } else if (topic === 'trig') {
        const items = [
          ['sin 30° + cos 60°', '1', 'sin 30° + cos 60°'],
          ['tan 45° + sec 60°', '3', 'tan 45° + sec 60°'],
          ['sin²(30°) + cos²(30°)', '1', 'sin²(30°) + cos²(30°)'],
          ['2 × sin 30° × cos 60°', '0.5', '2 * sin 30° * cos 60°']
        ];
        const pick = items[rand(0, items.length - 1)];
        qText = `Evaluate: ${pick[0]}`; exp = pick[1]; solveStr = pick[2];
      } else if (topic === 'pl') {
        const cp = rand(2, 10) * 100, pct = [10, 15, 20, 25][rand(0, 3)];
        const sp = cp + (cp * pct) / 100;
        qText = `CP = ${cp}, SP = ${sp}. Find Profit %`;
        exp = String(pct); solveStr = `CP=${cp} SP=${sp}`;
      } else if (topic === 'tsd') {
        const sp = [40, 50, 60, 80][rand(0, 3)], tm = rand(2, 5);
        qText = `Speed = ${sp} km/h, Time = ${tm} hrs. Find Distance (km)`;
        exp = String(sp * tm); solveStr = `${sp} * ${tm}`;
      } else if (topic === 'stats') {
        const a = rand(4, 10), d = rand(2, 5);
        const arr = [a, a + d, a + 2 * d, a + 3 * d, a + 4 * d];
        qText = `Find Mean of: ${arr.join(', ')}`;
        exp = String(a + 2 * d); solveStr = `average of ${arr.join(', ')}`;
      } else if (topic === 'det') {
        const a = rand(2, 6), b = rand(1, 5), c = rand(1, 4), d = rand(2, 6);
        qText = `Find Determinant |[${a}, ${b}; ${c}, ${d}]|`;
        exp = String(a * d - b * c); solveStr = `${a}*${d} - ${b}*${c}`;
      } else {
        const k = rand(2, 6), p = rand(2, 5);
        qText = `Find d/dx (${k}x^${p})`;
        exp = `${k * p}x^${p - 1}`;
        solveStr = `d/dx(${k}x^${p})`;
      }
      quizState.expected = exp;
      quizState.solveStr = solveStr;
      document.getElementById('quizQuestionText').textContent = qText;
    }

    document.getElementById('quizNewBtn').addEventListener('click', generateQuiz);
    document.getElementById('quizTopic').addEventListener('change', generateQuiz);
    document.getElementById('quizCheckBtn').addEventListener('click', () => {
      const userAns = document.getElementById('quizAnswerInput').value.trim().replace(/\s+/g, '').toLowerCase();
      const fb = document.getElementById('quizFeedback');
      fb.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-rose-50', 'text-rose-700');
      const validList = quizState.expected.toLowerCase().split(',');
      if (validList.includes(userAns)) {
        quizState.score += 10;
        quizState.streak += 1;
        fb.classList.add('bg-emerald-50', 'text-emerald-700');
        fb.textContent = t('Correct! +10 points 🎉', 'सही उत्तर! +10 अंक 🎉');
      } else {
        quizState.streak = 0;
        fb.classList.add('bg-rose-50', 'text-rose-700');
        fb.innerHTML = `${escapeHtml(t('Incorrect. Expected: ', 'गलत। सही उत्तर: '))} <strong>${escapeHtml(quizState.expected)}</strong> — <button type="button" id="quizSeeStepsBtn" class="underline font-bold">See Steps</button>`;
        const seeBtn = document.getElementById('quizSeeStepsBtn');
        if (seeBtn) {
          seeBtn.addEventListener('click', () => {
            scanQuestionInput.value = quizState.solveStr;
            solveScannedQuestion(false);
            switchTab('scan');
          });
        }
      }
      document.getElementById('quizScore').textContent = quizState.score;
      document.getElementById('quizStreak').textContent = quizState.streak;
    });

    // Bookmarks
    let bookmarks = [];
    try {
      const savedBm = localStorage.getItem('mathmate_bookmarks');
      if (savedBm) bookmarks = JSON.parse(savedBm);
    } catch (e) {}

    function renderBookmarks() {
      const list = document.getElementById('bookmarksList');
      if (!bookmarks.length) {
        list.innerHTML = `<div class="text-[var(--text-muted)] text-center py-4">${escapeHtml(t('No saved questions yet. Tap ⭐ Save on any solution!', 'अभी कोई सवाल सेव नहीं है। किसी भी हल पर ⭐ Save दबाएं!'))}</div>`;
        return;
      }
      list.innerHTML = bookmarks.map((b, i) => `
        <button type="button" data-bm-idx="${i}" class="bm-item w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="font-mono-math font-semibold truncate">${escapeHtml(b.q)}</div>
            <div class="font-mono-math text-indigo-600 dark:text-indigo-400 truncate">${escapeHtml(b.a)}</div>
          </div>
          <span class="text-[10px] text-[var(--text-muted)] shrink-0">Open →</span>
        </button>
      `).join('');
      document.querySelectorAll('.bm-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = bookmarks[Number(btn.dataset.bmIdx)];
          if (item) {
            scanQuestionInput.value = item.q;
            solveScannedQuestion(false);
            switchTab('scan');
          }
        });
      });
    }

    document.getElementById('saveBookmarkBtn').addEventListener('click', () => {
      const q = scanQuestionInput.value.trim();
      const a = document.getElementById('scanAnswerBox').innerText.trim();
      if (!q || !a) return;
      bookmarks.unshift({ q, a });
      bookmarks = bookmarks.slice(0, 25);
      try { localStorage.setItem('mathmate_bookmarks', JSON.stringify(bookmarks)); } catch (e) {}
      renderBookmarks();
      showToast(t('Saved to Practice Bookmarks ⭐', 'रिवीजन लिस्ट में सेव हो गया ⭐'));
    });

    document.getElementById('clearBookmarksBtn').addEventListener('click', () => {
      bookmarks = [];
      try { localStorage.setItem('mathmate_bookmarks', '[]'); } catch (e) {}
      renderBookmarks();
    });

    // Register Service Worker on HTTPS (GitHub Pages) for offline PWA
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
    }

    // Offline Exam Word-Problem Templates
    const examTplSelect = document.getElementById('examTplSelect');
    const examTplOutput = document.getElementById('examTplOutput');

    function updateExamTemplates() {
      const mode = examTplSelect.value;
      ['tsd', 'work', 'ratio', 'avg'].forEach((k) => {
        document.getElementById('tpl-' + k).classList.toggle('hidden', k !== mode);
      });

      let lines = [];
      if (mode === 'tsd') {
        const find = document.getElementById('tsdFind').value;
        const lbl1 = document.getElementById('tsdLbl1');
        const lbl2 = document.getElementById('tsdLbl2');
        const v1 = parseFloat(document.getElementById('tsdIn1').value) || 0;
        const v2 = parseFloat(document.getElementById('tsdIn2').value) || 0;
        if (find === 'dist') {
          lbl1.textContent = 'Speed (km/h)'; lbl2.textContent = 'Time (hrs)';
          const d = v1 * v2;
          lines = [
            `Formula: Distance = Speed × Time`,
            `Distance = ${formatNum(v1)} × ${formatNum(v2)} = <strong>${formatNum(d)} km</strong> (${formatNum(d * 1000)} m)`,
            `Speed in m/s = ${formatNum(v1)} × 5/18 = ${formatNum(Number(((v1 * 5) / 18).toFixed(2)))} m/s`
          ];
        } else if (find === 'speed') {
          lbl1.textContent = 'Distance (km)'; lbl2.textContent = 'Time (hrs)';
          const sp = v2 > 0 ? v1 / v2 : 0;
          lines = [
            `Formula: Speed = Distance / Time`,
            `Speed = ${formatNum(v1)} / ${formatNum(v2)} = <strong>${formatNum(Number(sp.toFixed(2)))} km/h</strong>`,
            `In m/s = ${formatNum(Number(((sp * 5) / 18).toFixed(2)))} m/s`
          ];
        } else {
          lbl1.textContent = 'Distance (km)'; lbl2.textContent = 'Speed (km/h)';
          const tm = v2 > 0 ? v1 / v2 : 0;
          lines = [
            `Formula: Time = Distance / Speed`,
            `Time = ${formatNum(v1)} / ${formatNum(v2)} = <strong>${formatNum(Number(tm.toFixed(2)))} hrs</strong> (${formatNum(Number((tm * 60).toFixed(1)))} mins)`
          ];
        }
      } else if (mode === 'work') {
        const a = parseFloat(document.getElementById('workA').value) || 0;
        const b = parseFloat(document.getElementById('workB').value) || 0;
        if (a > 0 && b > 0) {
          const together = (a * b) / (a + b);
          lines = [
            `1 day work: A = 1/${formatNum(a)}, B = 1/${formatNum(b)}`,
            `Together (A + B) = (A × B) / (A + B) = (${formatNum(a)} × ${formatNum(b)}) / (${formatNum(a)} + ${formatNum(b)})`,
            `Time together = <strong>${formatNum(Number(together.toFixed(2)))} days</strong>`
          ];
        } else {
          lines = ['Enter positive days for A and B.'];
        }
      } else if (mode === 'ratio') {
        const tot = parseFloat(document.getElementById('ratioTotal').value) || 0;
        const parts = document.getElementById('ratioParts').value.split(':').map((x) => parseFloat(x.trim())).filter((x) => !Number.isNaN(x) && x > 0);
        const sumParts = parts.reduce((acc, x) => acc + x, 0);
        if (sumParts > 0) {
          const unit = tot / sumParts;
          lines = [
            `Sum of ratio parts = ${parts.join(' + ')} = ${formatNum(sumParts)}`,
            `1 part = ${formatNum(tot)} / ${formatNum(sumParts)} = ${formatNum(Number(unit.toFixed(2)))}`,
            `Shares: <strong>${parts.map((p) => formatNum(Number((p * unit).toFixed(2)))).join(' , ')}</strong>`
          ];
        } else {
          lines = ['Enter valid ratio like 2:3 or 2:3:5'];
        }
      } else if (mode === 'avg') {
        const nums = document.getElementById('avgList').value.split(/[,\s]+/).map(Number).filter((x) => !Number.isNaN(x));
        if (nums.length > 0) {
          const sum = nums.reduce((acc, x) => acc + x, 0);
          const avg = sum / nums.length;
          lines = [
            `Count (N) = ${nums.length}, Sum = ${formatNum(sum)}`,
            `Formula: Average = Sum / Count = ${formatNum(sum)} / ${nums.length}`,
            `Average = <strong>${formatNum(Number(avg.toFixed(3)))}</strong>`
          ];
        } else {
          lines = ['Enter comma-separated numbers'];
        }
      }
      examTplOutput.innerHTML = lines.map((l) => `<div>${l}</div>`).join('');
    }

    examTplSelect.addEventListener('change', updateExamTemplates);
    ['tsdFind', 'tsdIn1', 'tsdIn2', 'workA', 'workB', 'ratioTotal', 'ratioParts', 'avgList'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateExamTemplates);
      document.getElementById(id).addEventListener('change', updateExamTemplates);
    });
    updateExamTemplates();

    // Coordinate Geometry (Distance, Midpoint, Slope, Line Equation)
    function updateCoordGeo() {
      const x1 = parseFloat(document.getElementById('cgX1').value) || 0;
      const y1 = parseFloat(document.getElementById('cgY1').value) || 0;
      const x2 = parseFloat(document.getElementById('cgX2').value) || 0;
      const y2 = parseFloat(document.getElementById('cgY2').value) || 0;
      const dx = x2 - x1, dy = y2 - y1;
      const distSq = dx * dx + dy * dy;
      const dist = Math.sqrt(distSq);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      let slopeLine = '';
      if (Math.abs(dx) < 1e-12) {
        slopeLine = `Slope (m): <strong>Undefined</strong> | Line: <strong>x = ${formatNum(x1)}</strong>`;
      } else {
        const m = dy / dx;
        const c = y1 - m * x1;
        slopeLine = `Slope (m): <strong>${formatNum(Number(m.toFixed(3)))}</strong> | Line: <strong>y = ${formatNum(Number(m.toFixed(2)))}x ${c >= 0 ? '+ ' + formatNum(Number(c.toFixed(2))) : '- ' + formatNum(Number(Math.abs(c).toFixed(2)))}</strong>`;
      }
      document.getElementById('cgOutput').innerHTML = `
        <div>Distance (AB): <strong>√${formatNum(distSq)} = ${formatNum(Number(dist.toFixed(3)))}</strong></div>
        <div>Midpoint (M): <strong>(${formatNum(mx)}, ${formatNum(my)})</strong></div>
        <div>${slopeLine}</div>
      `;
    }
    ['cgX1', 'cgY1', 'cgX2', 'cgY2'].forEach((id) => document.getElementById(id).addEventListener('input', updateCoordGeo));

    // Class 12: 3D Vector Dot & Cross Product
    function updateVectors() {
      const ax = parseFloat(document.getElementById('vecAx').value) || 0;
      const ay = parseFloat(document.getElementById('vecAy').value) || 0;
      const az = parseFloat(document.getElementById('vecAz').value) || 0;
      const bx = parseFloat(document.getElementById('vecBx').value) || 0;
      const by = parseFloat(document.getElementById('vecBy').value) || 0;
      const bz = parseFloat(document.getElementById('vecBz').value) || 0;

      const magA = Math.sqrt(ax * ax + ay * ay + az * az);
      const magB = Math.sqrt(bx * bx + by * by + bz * bz);
      const dot = ax * bx + ay * by + az * bz;
      const cx = ay * bz - az * by;
      const cy = az * bx - ax * bz;
      const cz = ax * by - ay * bx;
      const magCross = Math.sqrt(cx * cx + cy * cy + cz * cz);
      const angleDeg = (magA > 0 && magB > 0)
        ? (Math.acos(Math.max(-1, Math.min(1, dot / (magA * magB)))) * 180) / Math.PI
        : 0;

      document.getElementById('vecOutput').innerHTML = `
        <div>|A| = ${formatNum(Number(magA.toFixed(3)))}, |B| = ${formatNum(Number(magB.toFixed(3)))}</div>
        <div>Dot Product (A · B) = <strong>${formatNum(dot)}</strong> (Angle θ = ${formatNum(Number(angleDeg.toFixed(2)))}°)</div>
        <div>Cross Product (A × B) = <strong>${formatNum(cx)}i ${cy >= 0 ? '+ ' + formatNum(cy) : '- ' + formatNum(Math.abs(cy))}j ${cz >= 0 ? '+ ' + formatNum(cz) : '- ' + formatNum(Math.abs(cz))}k</strong></div>
        <div>|A × B| (Parallelogram Area) = <strong>${formatNum(Number(magCross.toFixed(3)))}</strong></div>
      `;
    }
    ['vecAx', 'vecAy', 'vecAz', 'vecBx', 'vecBy', 'vecBz'].forEach((id) => document.getElementById(id).addEventListener('input', updateVectors));

    updateCoordGeo();
    updateVectors();
    // Statistics Calculator (Mean, Median, Mode, Variance, Std Dev)
    function updateStats() {
      const nums = document.getElementById('statsInput').value
        .split(/[,\s]+/)
        .map(Number)
        .filter((x) => !Number.isNaN(x));
      const out = document.getElementById('statsOutput');
      if (nums.length === 0) {
        out.innerHTML = '<div>Enter numbers separated by commas or spaces.</div>';
        return;
      }
      const sorted = [...nums].sort((a, b) => a - b);
      const n = sorted.length;
      const sum = sorted.reduce((a, b) => a + b, 0);
      const mean = sum / n;
      const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;

      const freq = {};
      let maxF = 0;
      sorted.forEach((v) => {
        freq[v] = (freq[v] || 0) + 1;
        if (freq[v] > maxF) maxF = freq[v];
      });
      const modes = Object.keys(freq).filter((k) => freq[k] === maxF);
      const modeStr = maxF === 1 ? 'No unique mode' : modes.join(', ') + ` (freq: ${maxF})`;

      const sqDiffs = sorted.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0);
      const popVar = sqDiffs / n;
      const popSd = Math.sqrt(popVar);
      const sampVar = n > 1 ? sqDiffs / (n - 1) : 0;
      const sampSd = Math.sqrt(sampVar);

      out.innerHTML = `
        <div>Count (N) = <strong>${n}</strong> | Range = <strong>${formatNum(sorted[n - 1] - sorted[0])}</strong> | Sum = <strong>${formatNum(sum)}</strong></div>
        <div>Mean (x̄) = <strong>${formatNum(Number(mean.toFixed(4)))}</strong> | Median = <strong>${formatNum(median)}</strong></div>
        <div>Mode = <strong>${modeStr}</strong></div>
        <div>Variance (σ²) = <strong>${formatNum(Number(popVar.toFixed(4)))}</strong> | Std Dev (σ) = <strong>${formatNum(Number(popSd.toFixed(4)))}</strong></div>
        ${n > 1 ? `<div class="text-[11px] text-[var(--text-muted)]">Sample: s² = ${formatNum(Number(sampVar.toFixed(4)))}, s = ${formatNum(Number(sampSd.toFixed(4)))}</div>` : ''}
      `;
    }
    document.getElementById('statsInput').addEventListener('input', updateStats);

    // Export Saved Bookmarks & History as .txt Revision Notes
    function downloadRevisionNotes() {
      const lines = [
        'MathMate — Revision Notes & Solved History',
        'Exported: ' + new Date().toLocaleString(),
        '==========================================',
        ''
      ];
      lines.push('--- SAVED BOOKMARKS (' + bookmarks.length + ') ---');
      if (bookmarks.length === 0) {
        lines.push('(No saved bookmarks)');
      } else {
        bookmarks.forEach((b, i) => {
          lines.push(`${i + 1}. Q: ${b.q}`);
          lines.push(`   ${b.a}`);
        });
      }
      lines.push('');
      lines.push('--- RECENT CALCULATION HISTORY (' + state.history.length + ') ---');
      if (state.history.length === 0) {
        lines.push('(No history yet)');
      } else {
        state.history.forEach((h, i) => {
          lines.push(`${i + 1}. ${h.expr}  =>  ${h.result}  (${h.time})`);
        });
      }
      const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'MathMate-Revision-Notes.txt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(t('Revision notes downloaded!', 'रिवीजन नोट्स डाउनलोड हो गए!'));
    }

    document.getElementById('exportNotesBtn').addEventListener('click', downloadRevisionNotes);
    document.getElementById('historyExportBtn').addEventListener('click', downloadRevisionNotes);

    document.getElementById('backupJsonBtn').addEventListener('click', () => {
      const payload = { version: 13, exportedAt: new Date().toISOString(), history: state.history, bookmarks };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'MathMate-Backup.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(t('Backup downloaded!', 'बैकअप डाउनलोड हो गया!'));
    });

    document.getElementById('restoreJsonInput').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target.result);
          if (Array.isArray(data.history)) { state.history = data.history.slice(0, 200); saveHistory(); }
          if (Array.isArray(data.bookmarks)) {
            bookmarks = data.bookmarks.slice(0, 100);
            try { localStorage.setItem('mathmate_bookmarks', JSON.stringify(bookmarks)); } catch (err) {}
            renderBookmarks();
          }
          renderHistory();
          showToast(t('Backup restored!', 'डेटा रीस्टोर हो गया!'));
        } catch (err) {
          showToast(t('Invalid backup file', 'गलत बैकअप फ़ाइल'));
        }
      };
      reader.readAsText(f);
    });

    updateStats();
    // 3x3 Matrix Determinant & 3-Variable (x, y, z) Cramer's Rule Solver
    function det3(m) {
      return (
        m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
        m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
        m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
      );
    }

    function updateMatrix3() {
      const g = (r, c) => parseFloat(document.getElementById(`m3_${r}${c}`).value) || 0;
      const A = [
        [g(0, 0), g(0, 1), g(0, 2)],
        [g(1, 0), g(1, 1), g(1, 2)],
        [g(2, 0), g(2, 1), g(2, 2)]
      ];
      const dVec = [g(0, 3), g(1, 3), g(2, 3)];
      const D = det3(A);
      const Dx = det3([[dVec[0], A[0][1], A[0][2]], [dVec[1], A[1][1], A[1][2]], [dVec[2], A[2][1], A[2][2]]]);
      const Dy = det3([[A[0][0], dVec[0], A[0][2]], [A[1][0], dVec[1], A[1][2]], [A[2][0], dVec[2], A[2][2]]]);
      const Dz = det3([[A[0][0], A[0][1], dVec[0]], [A[1][0], A[1][1], dVec[1]], [A[2][0], A[2][1], dVec[2]]]);

      const out = document.getElementById('mat3Output');
      if (Math.abs(D) < 1e-12) {
        out.innerHTML = `
          <div>Determinant Δ = <strong>0</strong></div>
          <div>Δₓ = ${formatNum(Dx)}, Δᵧ = ${formatNum(Dy)}, Δ_z = ${formatNum(Dz)}</div>
          <div>${(Dx === 0 && Dy === 0 && Dz === 0) ? 'Infinite solutions (Dependent)' : 'No unique solution'}</div>
        `;
      } else {
        const x = Dx / D, y = Dy / D, z = Dz / D;
        out.innerHTML = `
          <div>Determinant Δ = <strong>${formatNum(D)}</strong></div>
          <div>Δₓ = ${formatNum(Dx)}, Δᵧ = ${formatNum(Dy)}, Δ_z = ${formatNum(Dz)}</div>
          <div>Solution: <strong>x = ${formatNum(Number(x.toFixed(3)))}, y = ${formatNum(Number(y.toFixed(3)))}, z = ${formatNum(Number(z.toFixed(3)))}</strong></div>
        `;
      }
    }
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        document.getElementById(`m3_${r}${c}`).addEventListener('input', updateMatrix3);
      }
    }
    updateMatrix3();
    // Geometry Tab Sub-Filter Pills
    document.querySelectorAll('.tool-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.toolFilter;
        document.querySelectorAll('.tool-filter-btn').forEach((b) => {
          const active = b.dataset.toolFilter === cat;
          b.classList.toggle('bg-indigo-600', active);
          b.classList.toggle('text-white', active);
          b.classList.toggle('bg-white', !active);
          b.classList.toggle('dark:bg-slate-800', !active);
          b.classList.toggle('text-[var(--text-muted)]', !active);
        });
        document.querySelectorAll('.tool-card').forEach((card) => {
          const show = cat === 'all' || card.dataset.toolCat === cat;
          card.classList.toggle('hidden', !show);
        });
      });
    });

    // Unit & Number System Converter
    function updateUnitConv() {
      const cat = document.getElementById('unitCatSelect').value;
      const v = parseFloat(document.getElementById('unitInputVal').value);
      const out = document.getElementById('unitOutput');
      if (Number.isNaN(v)) { out.innerHTML = '<div>Enter a valid number</div>'; return; }
      if (cat === 'speed') {
        out.innerHTML = `<div>${formatNum(v)} km/h = <strong>${formatNum(Number(((v * 5) / 18).toFixed(3)))} m/s</strong></div><div>${formatNum(v)} m/s = <strong>${formatNum(Number(((v * 18) / 5).toFixed(3)))} km/h</strong></div>`;
      } else if (cat === 'length') {
        out.innerHTML = `<div>${formatNum(v)} km = <strong>${formatNum(v * 1000)} m</strong> = <strong>${formatNum(v * 100000)} cm</strong></div><div>${formatNum(v)} m = <strong>${formatNum(v * 100)} cm</strong> = <strong>${formatNum(v / 1000)} km</strong></div>`;
      } else if (cat === 'temp') {
        const cToF = (v * 9) / 5 + 32;
        const fToC = ((v - 32) * 5) / 9;
        out.innerHTML = `<div>${formatNum(v)} °C = <strong>${formatNum(Number(cToF.toFixed(2)))} °F</strong> (${formatNum(Number((v + 273.15).toFixed(2)))} K)</div><div>${formatNum(v)} °F = <strong>${formatNum(Number(fToC.toFixed(2)))} °C</strong></div>`;
      } else {
        const n = Math.trunc(Math.abs(v));
        out.innerHTML = `<div>Decimal: <strong>${n}</strong> → Binary: <strong>${n.toString(2)}</strong></div><div>Octal: <strong>${n.toString(8)}</strong> | Hex: <strong>${n.toString(16).toUpperCase()}</strong></div>`;
      }
    }
    document.getElementById('unitCatSelect').addEventListener('change', updateUnitConv);
    document.getElementById('unitInputVal').addEventListener('input', updateUnitConv);
    updateUnitConv();

    updateSICI();
    updatePL();
    updateMatrix();
    generateQuiz();
    renderBookmarks();

    // ==================== TOUCH IMAGE CROPPER ====================
    const cropModal = document.getElementById('cropModal');
    const cropCanvas = document.getElementById('cropCanvas');
    let cropImgObj = null;
    let cropRect = null; // { x, y, w, h } in canvas CSS/internal coords
    let cropDragStart = null;

    let cropDragMode = null; // 'new' | 'move' | 'tl' | 'tr' | 'bl' | 'br'
    let cropOrigRect = null;

    function normCropRect(r) {
      if (!r) return null;
      const rx = r.w >= 0 ? r.x : r.x + r.w;
      const ry = r.h >= 0 ? r.y : r.y + r.h;
      return { x: rx, y: ry, w: Math.abs(r.w), h: Math.abs(r.h) };
    }

    function drawCropCanvas() {
      if (!cropImgObj || !cropCanvas) return;
      const ctx = cropCanvas.getContext('2d');
      const w = cropCanvas.width, h = cropCanvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(cropImgObj, 0, 0, w, h);

      const nr = normCropRect(cropRect);
      if (nr && nr.w > 8 && nr.h > 8) {
        const { x: rx, y: ry, w: rw, h: rh } = nr;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
        ctx.fillRect(0, 0, w, ry);
        ctx.fillRect(0, ry + rh, w, h - (ry + rh));
        ctx.fillRect(0, ry, rx, rh);
        ctx.fillRect(rx + rw, ry, w - (rx + rw), rh);

        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(rx, ry, rw, rh);

        ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rx + rw / 3, ry); ctx.lineTo(rx + rw / 3, ry + rh);
        ctx.moveTo(rx + (2 * rw) / 3, ry); ctx.lineTo(rx + (2 * rw) / 3, ry + rh);
        ctx.moveTo(rx, ry + rh / 3); ctx.lineTo(rx + rw, ry + rh / 3);
        ctx.moveTo(rx, ry + (2 * rh) / 3); ctx.lineTo(rx + rw, ry + (2 * rh) / 3);
        ctx.stroke();

        const corners = [
          [rx, ry], [rx + rw, ry],
          [rx, ry + rh], [rx + rw, ry + rh]
        ];
        corners.forEach(([cx, cy]) => {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(cx, cy, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2;
          ctx.stroke();
        });
      }
    }

    function openCropModal(dataUrl) {
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        cropImgObj = img;
        const maxW = Math.min(460, window.innerWidth - 48);
        const maxH = Math.min(420, window.innerHeight * 0.52);
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        cropCanvas.width = Math.max(200, Math.round(img.width * scale));
        cropCanvas.height = Math.max(140, Math.round(img.height * scale));
        cropRect = {
          x: Math.round(cropCanvas.width * 0.08),
          y: Math.round(cropCanvas.height * 0.22),
          w: Math.round(cropCanvas.width * 0.84),
          h: Math.round(cropCanvas.height * 0.56)
        };
        cropModal.classList.remove('hidden');
        drawCropCanvas();
      };
      img.src = dataUrl;
    }

    function getCropPointerPos(e) {
      const rect = cropCanvas.getBoundingClientRect();
      const sx = cropCanvas.width / rect.width;
      const sy = cropCanvas.height / rect.height;
      return {
        x: Math.max(0, Math.min(cropCanvas.width, (e.clientX - rect.left) * sx)),
        y: Math.max(0, Math.min(cropCanvas.height, (e.clientY - rect.top) * sy))
      };
    }

    cropCanvas.addEventListener('pointerdown', (e) => {
      cropCanvas.setPointerCapture(e.pointerId);
      const pos = getCropPointerPos(e);
      cropDragStart = pos;
      const nr = normCropRect(cropRect);
      const hitR = 24;
      cropDragMode = 'new';
      if (nr && nr.w > 20 && nr.h > 20) {
        const dist = (ax, ay) => Math.hypot(pos.x - ax, pos.y - ay);
        if (dist(nr.x, nr.y) <= hitR) cropDragMode = 'tl';
        else if (dist(nr.x + nr.w, nr.y) <= hitR) cropDragMode = 'tr';
        else if (dist(nr.x, nr.y + nr.h) <= hitR) cropDragMode = 'bl';
        else if (dist(nr.x + nr.w, nr.y + nr.h) <= hitR) cropDragMode = 'br';
        else if (pos.x >= nr.x && pos.x <= nr.x + nr.w && pos.y >= nr.y && pos.y <= nr.y + nr.h) {
          cropDragMode = 'move';
        }
        cropOrigRect = { ...nr };
      }
      if (cropDragMode === 'new') {
        cropRect = { x: pos.x, y: pos.y, w: 0, h: 0 };
      }
      drawCropCanvas();
    });
    cropCanvas.addEventListener('pointermove', (e) => {
      if (!cropDragStart || !cropDragMode) return;
      const pos = getCropPointerPos(e);
      const cw = cropCanvas.width, ch = cropCanvas.height;
      const minS = 24;
      if (cropDragMode === 'new') {
        cropRect = { x: cropDragStart.x, y: cropDragStart.y, w: pos.x - cropDragStart.x, h: pos.y - cropDragStart.y };
      } else if (cropDragMode === 'move' && cropOrigRect) {
        const dx = pos.x - cropDragStart.x;
        const dy = pos.y - cropDragStart.y;
        cropRect = {
          x: Math.max(0, Math.min(cw - cropOrigRect.w, cropOrigRect.x + dx)),
          y: Math.max(0, Math.min(ch - cropOrigRect.h, cropOrigRect.y + dy)),
          w: cropOrigRect.w,
          h: cropOrigRect.h
        };
      } else if (cropOrigRect) {
        let { x, y, w, h } = cropOrigRect;
        const r = x + w, b = y + h;
        if (cropDragMode === 'tl') {
          const nx = Math.min(pos.x, r - minS);
          const ny = Math.min(pos.y, b - minS);
          cropRect = { x: nx, y: ny, w: r - nx, h: b - ny };
        } else if (cropDragMode === 'tr') {
          const nw = Math.max(minS, pos.x - x);
          const ny = Math.min(pos.y, b - minS);
          cropRect = { x, y: ny, w: nw, h: b - ny };
        } else if (cropDragMode === 'bl') {
          const nx = Math.min(pos.x, r - minS);
          const nh = Math.max(minS, pos.y - y);
          cropRect = { x: nx, y, w: r - nx, h: nh };
        } else if (cropDragMode === 'br') {
          cropRect = { x, y, w: Math.max(minS, pos.x - x), h: Math.max(minS, pos.y - y) };
        }
      }
      drawCropCanvas();
    });
    cropCanvas.addEventListener('pointerup', () => { cropDragStart = null; cropDragMode = null; cropOrigRect = null; });
    cropCanvas.addEventListener('pointercancel', () => { cropDragStart = null; cropDragMode = null; cropOrigRect = null; });

    document.getElementById('saveCroppedBtn').addEventListener('click', () => {
      if (!state.currentImageDataUrl) {
        showToast(t('No photo to save', 'सेव करने के लिए कोई फोटो नहीं है'));
        return;
      }
      const a = document.createElement('a');
      a.href = state.currentImageDataUrl;
      a.download = 'MathMate-Question.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(t('Cropped photo saved!', 'क्रॉप की गई फोटो सेव हो गई!'));
    });

    document.getElementById('openLensBtn').addEventListener('click', () => {
      window.open('https://lens.google.com/', '_blank', 'noopener,noreferrer');
    });

    document.getElementById('openCropBtn').addEventListener('click', () => {
      if (state.currentImageDataUrl) openCropModal(state.currentImageDataUrl);
    });

    document.getElementById('cropCancelBtn').addEventListener('click', () => {
      cropModal.classList.add('hidden');
    });

    document.getElementById('cropSkipBtn').addEventListener('click', () => {
      cropModal.classList.add('hidden');
      if (state.currentImageDataUrl) runOcrOnSource(state.currentImageDataUrl);
    });

    document.getElementById('cropApplyBtn').addEventListener('click', () => {
      if (!cropImgObj || !cropRect) {
        cropModal.classList.add('hidden');
        return;
      }
      const rx = cropRect.w >= 0 ? cropRect.x : cropRect.x + cropRect.w;
      const ry = cropRect.h >= 0 ? cropRect.y : cropRect.y + cropRect.h;
      const rw = Math.abs(cropRect.w);
      const rh = Math.abs(cropRect.h);
      if (rw < 10 || rh < 10) {
        showToast(t('Drag a box around the question first', 'सवाल के चारों ओर बॉक्स खींचें'));
        return;
      }
      // Crop at full original image resolution!
      const scaleX = cropImgObj.width / cropCanvas.width;
      const scaleY = cropImgObj.height / cropCanvas.height;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = Math.max(20, Math.round(rw * scaleX));
      outCanvas.height = Math.max(20, Math.round(rh * scaleY));
      outCanvas.getContext('2d').drawImage(
        cropImgObj,
        rx * scaleX, ry * scaleY, rw * scaleX, rh * scaleY,
        0, 0, outCanvas.width, outCanvas.height
      );
      const croppedUrl = outCanvas.toDataURL('image/png');
      state.currentImageDataUrl = croppedUrl;
      scanPreviewImg.src = croppedUrl;
      scanPreviewImg.classList.remove('hidden');
      pdfPreviewCanvas.classList.add('hidden');
      cropModal.classList.add('hidden');
      runOcrOnSource(croppedUrl, { isCropped: true });
    });

    document.getElementById('googleSearchBtn').addEventListener('click', () => {
      const q = scanQuestionInput.value.trim();
      if (!q) {
        showToast(t('Enter or scan a question first', 'पहले कोई सवाल लिखें या स्कैन करें'));
        return;
      }
      window.open('https://www.google.com/search?q=' + encodeURIComponent(q + ' step by step solution'), '_blank', 'noopener,noreferrer');
    });

    // ==================== INIT ====================
    applyTheme();
    evaluateCalc(false);
    updateLangUI();
    renderGeoFields();
    updatePct();
    updateFrac();


    // ==================== HERO SHORTCUT BUTTONS ====================
    const heroFormulasBtn = document.getElementById('heroOpenFormulasBtn');
    if (heroFormulasBtn) {
      heroFormulasBtn.addEventListener('click', () => {
        switchTab('tools');
        const fl = document.getElementById('formulaLibraryBody');
        if (fl) fl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
    const heroQuizBtn = document.getElementById('heroOpenQuizBtn');
    if (heroQuizBtn) heroQuizBtn.addEventListener('click', () => switchTab('practice'));
    const heroGraphBtn = document.getElementById('heroOpenGraphBtn');
    if (heroGraphBtn) heroGraphBtn.addEventListener('click', () => switchTab('graph'));

    // ==================== NCERT CLASS 6-10 CHAPTER-WISE BILINGUAL FORMULAS ====================
    const class6to10Formulas = {
      '6': [
        { topic: 'Ch 1: Knowing Our Numbers (अपनी संख्याओं की जानकारी)', items: [
          '1 Thousand = 1,000 | 1 Lakh = 1,00,000 | 1 Crore = 1,00,00,000',
          '1 Million = 10 Lakhs (10⁶) | 1 Billion = 100 Crores (10⁹)',
          '1 km = 1000 m | 1 m = 100 cm | 1 cm = 10 mm',
          '1 kg = 1000 g | 1 Litre = 1000 ml',
          'Roman Numerals: I=1, V=5, X=10, L=50, C=100, D=500, M=1000'
        ]},
        { topic: 'Ch 2: Whole Numbers (पूर्ण संख्याएँ)', items: [
          'Successor (परवर्ती) = n + 1 | Predecessor (पूर्ववर्ती) = n - 1',
          'Commutative (क्रमविनिमेय): a + b = b + a,  a × b = b × a',
          'Associative (साहचर्य): (a + b) + c = a + (b + c),  (a × b) × c = a × (b × c)',
          'Distributive (वितरण नियम): a × (b + c) = a × b + a × c',
          'Additive Identity (योज्य तत्समक) = 0 | Multiplicative Identity = 1'
        ]},
        { topic: 'Ch 3: Playing with Numbers (संख्याओं के साथ खेलना)', items: [
          'Divisibility by 2: Last digit 0, 2, 4, 6, 8 | By 5: Last digit 0 or 5 | By 10: Last digit 0',
          'Divisibility by 3: Sum of digits divisible by 3 | By 9: Sum of digits divisible by 9',
          'Divisibility by 4: Last 2 digits divisible by 4 | By 8: Last 3 digits divisible by 8',
          'Divisibility by 6: Divisible by both 2 and 3',
          'Divisibility by 11: |(Sum of odd-place digits) - (Sum of even-place digits)| = 0 or multiple of 11',
          'Dividend = Divisor × Quotient + Remainder (भाज्य = भाजक × भागफल + शेषफल)',
          'LCM × HCF = Product of 2 Numbers (ल.स. × म.स. = दोनों संख्याओं का गुणनफल)'
        ]},
        { topic: 'Ch 4–5: Basic Geometrical Ideas & Shapes (ज्यामितीय अवधारणाएँ)', items: [
          'Right Angle (समकोण) = 90° | Straight Angle (ऋजु कोण) = 180° | Complete Angle = 360°',
          'Acute Angle (न्यून कोण) < 90° | Obtuse Angle (अधिक कोण): 90° < θ < 180° | Reflex > 180°',
          'Triangle Angle Sum (त्रिभुज के कोणों का योग) = 180° | Quadrilateral Sum = 360°',
          'Circle Diameter (व्यास d) = 2 × r | Radius (त्रिज्या r) = d / 2'
        ]},
        { topic: 'Ch 6–8: Integers, Fractions & Decimals (पूर्णांक, भिन्न व दशमलव)', items: [
          'Fraction (भिन्न) = Numerator / Denominator (अंश / हर)',
          'Proper Fraction: Num < Den | Improper: Num ≥ Den | Mixed = Whole + Proper',
          'Equivalent Fractions: Multiply/Divide Num & Den by same non-zero number',
          'Absolute Value |−a| = a'
        ]},
        { topic: 'Ch 10: Mensuration (क्षेत्रमिति)', items: [
          'Square Perimeter (वर्ग का परिमाप) = 4 × side | Area (क्षेत्रफल) = side × side = a²',
          'Rectangle Perimeter (आयत का परिमाप) = 2 × (l + b) | Area = l × b',
          'Equilateral Triangle Perimeter (समबाहु त्रिभुज परिमाप) = 3 × side',
          'Regular Pentagon Perimeter = 5 × side | Regular Hexagon = 6 × side'
        ]},
        { topic: 'Ch 11–12: Algebra & Ratio-Proportion (बीजगणित व अनुपात)', items: [
          'Ratio (अनुपात) of a to b = a : b = a / b (same units)',
          'Proportion (समानुपात): a : b :: c : d ⇒ a × d = b × c',
          'Unitary Method (ऐकिक नियम): Value of n items = n × (Total / Given items)'
        ]}
      ],
      '7': [
        { topic: 'Ch 1: Integers (पूर्णांक)', items: [
          '(+a) × (+b) = +(ab) | (-a) × (-b) = +(ab) | (+a) × (-b) = -(ab)',
          '(-a) ÷ (-b) = +(a/b) | (+a) ÷ (-b) = -(a/b)',
          'a ÷ 1 = a | 0 ÷ a = 0 (a ≠ 0) | a ÷ 0 = Undefined (अपरिभाषित)'
        ]},
        { topic: 'Ch 2 & 8: Fractions, Decimals & Rational Numbers (भिन्न व परिमेय संख्याएँ)', items: [
          '(a/b) × (c/d) = (a × c) / (b × d)',
          '(a/b) ÷ (c/d) = (a/b) × (d/c) (Reciprocal / व्युत्क्रम से गुणा)',
          'Additive Inverse (योज्य प्रतिलोम) of a/b = -a/b',
          'Multiplicative Inverse (गुणात्मक प्रतिलोम) of a/b = b/a'
        ]},
        { topic: 'Ch 3: Data Handling (आँकड़ों का प्रबंधन)', items: [
          'Arithmetic Mean (माध्य) = Sum of all observations / Total observations',
          'Range (परिसर) = Highest observation - Lowest observation',
          'Median (माध्यिका): Middle value after sorting in ascending order',
          'Mode (बहुलक): Value occurring most frequently',
          'Probability P(E) = Favourable outcomes / Total outcomes'
        ]},
        { topic: 'Ch 4: Simple Equations (सरल समीकरण)', items: [
          'ax + b = c ⇒ x = (c - b) / a',
          'Transposition Rule: + becomes −, − becomes +, × becomes ÷, ÷ becomes ×'
        ]},
        { topic: 'Ch 5–6: Lines, Angles & Triangles (रेखाएँ, कोण व त्रिभुज)', items: [
          'Complementary Angles (पूरक कोण): ∠A + ∠B = 90°',
          'Supplementary Angles (संपूरक कोण): ∠A + ∠B = 180°',
          'Linear Pair (रैखिक युग्म) = 180° | Vertically Opposite Angles (शीर्षाभिमुख कोण) are equal',
          'Parallel Lines: Alternate Interior Angles = Equal | Corresponding Angles = Equal',
          'Co-interior Angles Sum = 180°',
          'Exterior Angle of Triangle = Sum of 2 opposite interior angles',
          'Triangle Inequality: Sum of any 2 sides > 3rd side',
          'Pythagoras Property (पाइथागोरस प्रमेय): H² = P² + B²'
        ]},
        { topic: 'Ch 7: Comparing Quantities (राशियों की तुलना)', items: [
          'Percentage (प्रतिशत) = (Fraction) × 100 | % Increase = (Increase / Original) × 100',
          'Profit (लाभ) = SP - CP | Loss (हानि) = CP - SP',
          'Profit % = (Profit / CP) × 100 | Loss % = (Loss / CP) × 100',
          'SP = CP × (100 + Profit%)/100 | SP = CP × (100 - Loss%)/100',
          'Simple Interest (साधारण ब्याज SI) = (P × R × T) / 100 | Amount A = P + SI'
        ]},
        { topic: 'Ch 9: Perimeter & Area (परिमाप और क्षेत्रफल)', items: [
          'Parallelogram Area (समांतर चतुर्भुज का क्षेत्रफल) = Base × Height (b × h)',
          'Triangle Area (त्रिभुज का क्षेत्रफल) = (1/2) × b × h',
          'Circle Circumference (परिधि) = 2πr = πd | Area = πr² (π ≈ 22/7 or 3.14)',
          '1 m² = 10,000 cm² | 1 Hectare = 10,000 m²'
        ]},
        { topic: 'Ch 11: Exponents & Powers (घातांक और घात)', items: [
          'a^m × a^n = a^(m+n) | a^m ÷ a^n = a^(m-n)',
          '(a^m)^n = a^(mn) | a^m × b^m = (a × b)^m | a^m ÷ b^m = (a/b)^m',
          'a^0 = 1 (a ≠ 0) | (-1)^even = +1 | (-1)^odd = -1',
          'Standard Form: k × 10^n where 1 ≤ k < 10'
        ]}
      ],
      '8': [
        { topic: 'Ch 1: Rational Numbers (परिमेय संख्याएँ)', items: [
          'Closure, Commutative & Associative hold for + and × (not for − and ÷)',
          'Distributive: a(b + c) = ab + ac,  a(b - c) = ab - ac',
          'Rational number between a & b = (a + b) / 2'
        ]},
        { topic: 'Ch 2: Linear Equations in One Variable (एक चर वाले रैखिक समीकरण)', items: [
          'ax + b = cx + d ⇒ x = (d - b) / (a - c)',
          'Cross-multiplication: (ax + b)/(cx + d) = p/q ⇒ q(ax + b) = p(cx + d)'
        ]},
        { topic: 'Ch 3: Understanding Quadrilaterals (चतुर्भुजों को समझना)', items: [
          'Sum of interior angles of n-sided polygon = (n - 2) × 180°',
          'Each interior angle of regular n-gon = ((n - 2) × 180°) / n',
          'Sum of all exterior angles of any polygon = 360°',
          'Each exterior angle of regular n-gon = 360° / n',
          'Number of diagonals in n-gon = n(n - 3) / 2'
        ]},
        { topic: 'Ch 4: Data Handling & Probability (आँकड़े और प्रायिकता)', items: [
          'Central Angle in Pie Chart (पाई चार्ट कोण) = (Component Value / Total) × 360°',
          'Probability P(E) = Favourable Outcomes / Total Equally Likely Outcomes'
        ]},
        { topic: 'Ch 5–6: Squares, Cubes & Roots (वर्ग, वर्गमूल, घन व घनमूल)', items: [
          'Sum of first n odd natural numbers = n²',
          'Non-square numbers between n² and (n+1)² = 2n',
          'Pythagorean Triplet: (2m, m² - 1, m² + 1) for m > 1',
          '√(a × b) = √a × √b | √(a/b) = √a / √b | ∛(a × b) = ∛a × ∛b'
        ]},
        { topic: 'Ch 7: Comparing Quantities (राशियों की तुलना)', items: [
          'Discount (बट्टा) = Marked Price (MP) - Selling Price (SP)',
          'Discount % = (Discount / MP) × 100 | SP = MP × (100 - Discount%)/100',
          'GST / Tax Added: Bill Amount = Price + (Tax% × Price)',
          'Compound Interest (चक्रवृद्धि ब्याज): A = P(1 + R/100)^n,  CI = A - P',
          'Half-yearly (अर्धवार्षिक): Rate = R/2, Time = 2n | Quarterly (तिमाही): Rate = R/4, Time = 4n'
        ]},
        { topic: 'Ch 8 & 12: Algebraic Expressions & Factorisation (बीजीय व्यंजक व गुणनखंड)', items: [
          '(a + b)² = a² + 2ab + b² | (a - b)² = a² - 2ab + b²',
          'a² - b² = (a + b)(a - b)',
          '(x + a)(x + b) = x² + (a + b)x + ab'
        ]},
        { topic: 'Ch 9: Mensuration (क्षेत्रमिति)', items: [
          'Trapezium Area (समलंब चतुर्भुज) = (1/2) × (a + b) × h',
          'Rhombus Area (समचतुर्भुज) = (1/2) × d₁ × d₂',
          'General Quadrilateral Area = (1/2) × d × (h₁ + h₂)',
          'Cube (घन): LSA = 4a², TSA = 6a², Volume = a³',
          'Cuboid (घनाभ): LSA = 2h(l + b), TSA = 2(lb + bh + hl), Volume = l × b × h',
          'Cylinder (बेलन): CSA = 2πrh, TSA = 2πr(r + h), Volume = πr²h',
          '1 m³ = 1000 Litres | 1 Litre = 1000 cm³'
        ]},
        { topic: 'Ch 10–11: Exponents & Direct/Inverse Proportion (घातांक व समानुपात)', items: [
          'Negative Exponent: a^(-m) = 1 / a^m | (a/b)^(-m) = (b/a)^m',
          'Direct Proportion (सीधा समानुपात): x₁/y₁ = x₂/y₂ = k',
          'Inverse Proportion (प्रतिलोम समानुपात): x₁ × y₁ = x₂ × y₂ = k'
        ]}
      ],
      '9': [
        { topic: 'Ch 1: Number Systems (संख्या पद्धति)', items: [
          'a^m × a^n = a^(m+n) | a^m / a^n = a^(m-n) | (a^m)^n = a^(mn)',
          'a^(p/q) = (q√a)^p | a^(-n) = 1/a^n | a^0 = 1',
          'Rationalising 1/(√a + √b): multiply Num & Den by (√a - √b)',
          '(√a + √b)(√a - √b) = a - b | (a + √b)(a - √b) = a² - b'
        ]},
        { topic: 'Ch 2: Polynomials (बहुपद)', items: [
          'Remainder Theorem: Remainder of p(x) ÷ (x - a) is p(a)',
          'Factor Theorem: (x - a) is factor of p(x) iff p(a) = 0',
          '(x + y + z)² = x² + y² + z² + 2xy + 2yz + 2zx',
          '(x + y)³ = x³ + y³ + 3xy(x + y) | (x - y)³ = x³ - y³ - 3xy(x - y)',
          'x³ + y³ = (x + y)(x² - xy + y²) | x³ - y³ = (x - y)(x² + xy + y²)',
          'x³ + y³ + z³ - 3xyz = (x + y + z)(x² + y² + z² - xy - yz - zx)',
          'If x + y + z = 0, then x³ + y³ + z³ = 3xyz'
        ]},
        { topic: 'Ch 3–4: Coordinate Geometry & Linear Equations (निर्देशांक व रैखिक समीकरण)', items: [
          'Quadrants: I (+, +), II (−, +), III (−, −), IV (+, −)',
          'Point on x-axis: (x, 0) | Point on y-axis: (0, y) | Origin: (0, 0)',
          'Linear Equation in 2 variables: ax + by + c = 0 (infinite solutions)'
        ]},
        { topic: 'Ch 6–9: Lines, Triangles, Quadrilaterals & Circles (ज्यामिति व वृत्त)', items: [
          'Midpoint Theorem: Line joining midpoints of 2 sides is ∥ to 3rd side & half of it',
          'Equal chords subtend equal angles at the centre of a circle',
          'Perpendicular from centre to a chord bisects the chord',
          'Angle subtended by arc at centre = 2 × angle at remaining part of circle',
          'Angles in the same segment are equal | Angle in a semicircle = 90°',
          'Cyclic Quadrilateral: Sum of opposite angles = 180°'
        ]},
        { topic: "Ch 10: Heron's Formula (हीरोन का सूत्र)", items: [
          'Semi-perimeter (अर्ध-परिमाप s) = (a + b + c) / 2',
          'Area of Triangle = √(s(s - a)(s - b)(s - c))',
          'Equilateral Triangle Area = (√3 / 4) × a² | Height = (√3 / 2) × a'
        ]},
        { topic: 'Ch 11: Surface Areas & Volumes (पृष्ठीय क्षेत्रफल व आयतन)', items: [
          'Cone (शंकु): Slant height l = √(r² + h²), CSA = πrl, TSA = πr(r + l), Vol = (1/3)πr²h',
          'Sphere (गोला): Surface Area = 4πr², Volume = (4/3)πr³',
          'Hemisphere (अर्धगोला): CSA = 2πr², TSA = 3πr², Volume = (2/3)πr³'
        ]},
        { topic: 'Ch 12: Statistics (सांख्यिकी)', items: [
          'Class Mark (वर्ग चिह्न) = (Upper Limit + Lower Limit) / 2',
          'Class Size = Upper Limit - Lower Limit',
          'Adjusted Frequency (for Histogram with varying widths) = (Min Width / Class Width) × Frequency'
        ]}
      ],
      '10': [
        { topic: 'Ch 1: Real Numbers (वास्तविक संख्याएँ)', items: [
          'Fundamental Theorem of Arithmetic: Every composite = unique product of primes',
          'HCF(a, b) × LCM(a, b) = a × b (for 2 positive integers)',
          'Terminating decimal if denominator = 2^m × 5^n'
        ]},
        { topic: 'Ch 2: Polynomials (बहुपद)', items: [
          'Quadratic p(x) = ax² + bx + c: Sum of zeroes (α + β) = -b/a, Product (αβ) = c/a',
          'Form Quadratic from zeroes: k[x² - (α + β)x + αβ]',
          'Cubic: α + β + γ = -b/a,  αβ + βγ + γα = c/a,  αβγ = -d/a'
        ]},
        { topic: 'Ch 3: Pair of Linear Equations (दो चर वाले रैखिक समीकरण युग्म)', items: [
          'a₁/a₂ ≠ b₁/b₂ ⇒ Unique solution (Intersecting / Consistent)',
          'a₁/a₂ = b₁/b₂ = c₁/c₂ ⇒ Infinite solutions (Coincident / Dependent)',
          'a₁/a₂ = b₁/b₂ ≠ c₁/c₂ ⇒ No solution (Parallel / Inconsistent)'
        ]},
        { topic: 'Ch 4: Quadratic Equations (द्विघात समीकरण)', items: [
          'Standard form: ax² + bx + c = 0 (a ≠ 0)',
          'Discriminant (विविक्तकर D) = b² - 4ac',
          'Quadratic Formula (श्रीधराचार्य सूत्र): x = (-b ± √(b² - 4ac)) / 2a',
          'D > 0: 2 distinct real roots | D = 0: 2 equal real roots | D < 0: No real roots'
        ]},
        { topic: 'Ch 5: Arithmetic Progressions (समांतर श्रेणी - AP)', items: [
          'General AP: a, a + d, a + 2d, ... | Common Difference d = a₂ - a₁',
          'nth Term (nवां पद aₙ) = a + (n - 1)d',
          'nth Term from end = l - (n - 1)d',
          'Sum Sₙ = (n/2)[2a + (n - 1)d] = (n/2)(a + l)',
          'Relation: aₙ = Sₙ - Sₙ₋₁ | Sum of first n natural numbers = n(n + 1)/2'
        ]},
        { topic: 'Ch 6: Triangles (त्रिभुज)', items: [
          'Thales / BPT: DE ∥ BC in ΔABC ⇒ AD/DB = AE/EC',
          'Similarity (समरूपता): AAA, SAS, SSS criteria',
          'Area Ratio of Similar Triangles: Area(ΔABC)/Area(ΔDEF) = (AB/DE)² = (BC/EF)² = (AC/DF)²',
          'Pythagoras Theorem: AC² = AB² + BC² (in right ΔABC at B)'
        ]},
        { topic: 'Ch 7: Coordinate Geometry (निर्देशांक ज्यामिति)', items: [
          'Distance Formula (दूरी सूत्र) = √((x₂ - x₁)² + (y₂ - y₁)²)',
          'Distance from Origin (0,0) = √(x² + y²)',
          'Midpoint (मध्यबिंदु) = ((x₁ + x₂)/2, (y₁ + y₂)/2)',
          'Section Formula (विभाजन सूत्र): ((m₁x₂ + m₂x₁)/(m₁ + m₂), (m₁y₂ + m₂y₁)/(m₁ + m₂))',
          'Centroid of Triangle (केन्द्रक) = ((x₁ + x₂ + x₃)/3, (y₁ + y₂ + y₃)/3)'
        ]},
        { topic: 'Ch 8–9: Trigonometry & Heights-Distances (त्रिकोणमिति व ऊँचाई-दूरी)', items: [
          'sinθ = P/H, cosθ = B/H, tanθ = P/B | cosecθ = 1/sinθ, secθ = 1/cosθ, cotθ = 1/tanθ',
          'tanθ = sinθ / cosθ | cotθ = cosθ / sinθ',
          'sin²θ + cos²θ = 1 | 1 + tan²θ = sec²θ | 1 + cot²θ = cosec²θ',
          'sin(90° - θ) = cosθ | cos(90° - θ) = sinθ | tan(90° - θ) = cotθ',
          'Angle of Elevation (उन्नयन कोण) = Angle of Depression (अवनमन कोण)'
        ]},
        { topic: 'Ch 10–11: Circles & Areas Related to Circles (वृत्त व त्रिज्यखंड)', items: [
          'Tangent ⊥ Radius at point of contact; 2 tangents from external point have equal length',
          'Sector Area (त्रिज्यखंड का क्षेत्रफल) = (θ / 360°) × πr²',
          'Arc Length (चाप की लंबाई) = (θ / 360°) × 2πr',
          'Segment Area (वृत्तखंड का क्षेत्रफल) = Sector Area - Triangle Area = (θ/360°)πr² - (1/2)r²sinθ',
          'Ring / Annulus Area = π(R² - r²)'
        ]},
        { topic: 'Ch 12: Surface Areas & Volumes (पृष्ठीय क्षेत्रफल व आयतन)', items: [
          'Cylinder: CSA = 2πrh, TSA = 2πr(r + h), Vol = πr²h',
          'Cone: l = √(r² + h²), CSA = πrl, TSA = πr(r + l), Vol = (1/3)πr²h',
          'Sphere: SA = 4πr², Vol = (4/3)πr³ | Hemisphere: CSA = 2πr², TSA = 3πr², Vol = (2/3)πr³',
          'Combined Solids: Total Volume = V₁ + V₂ | Total SA = sum of visible outer surfaces'
        ]},
        { topic: 'Ch 13: Statistics (सांख्यिकी)', items: [
          'Direct Mean (प्रत्यक्ष माध्य x̄) = Σ(fᵢxᵢ) / Σfᵢ',
          'Assumed Mean (कल्पित माध्य) x̄ = a + (Σfᵢdᵢ / Σfᵢ) where dᵢ = xᵢ - a',
          'Step-Deviation Mean: x̄ = a + (Σfᵢuᵢ / Σfᵢ) × h where uᵢ = (xᵢ - a)/h',
          'Median (माध्यिका) = l + ((n/2 - cf) / f) × h',
          'Mode (बहुलक) = l + ((f₁ - f₀) / (2f₁ - f₀ - f₂)) × h',
          'Empirical Formula: 3 Median = Mode + 2 Mean'
        ]},
        { topic: 'Ch 14: Probability (प्रायिकता)', items: [
          'P(E) = Favourable Outcomes / Total Possible Outcomes',
          'P(E) + P(not E) = 1 | 0 ≤ P(E) ≤ 1',
          'Sure Event P = 1 | Impossible Event P = 0',
          '1 Coin: 2 outcomes | 2 Coins: 4 | 1 Die: 6 | 2 Dice: 36 | Playing Cards: 52'
        ]}
      ],
      '11': [
        { topic: 'Ch 1–2: Sets, Relations & Functions (समुच्चय, संबंध व फलन)', items: [
          'n(A ∪ B) = n(A) + n(B) - n(A ∩ B)',
          'n(A ∪ B ∪ C) = n(A) + n(B) + n(C) - n(A∩B) - n(B∩C) - n(C∩A) + n(A∩B∩C)',
          "De Morgan's Laws: (A ∪ B)' = A' ∩ B' | (A ∩ B)' = A' ∪ B'"
        ]},
        { topic: 'Ch 3: Trigonometric Functions (त्रिकोणमितीय फलन)', items: [
          '180° = π radians | Radian = (π/180) × Degree',
          'sin(A ± B) = sinA cosB ± cosA sinB | cos(A ± B) = cosA cosB ∓ sinA sinB',
          'sin2A = 2sinA cosA | cos2A = cos²A - sin²A = 1 - 2sin²A = 2cos²A - 1',
          'tan(A + B) = (tanA + tanB) / (1 - tanA tanB)'
        ]},
        { topic: 'Ch 4–6: Complex Numbers & Permutations (सम्मिश्र संख्याएँ व क्रमचय-संचय)', items: [
          'i = √(-1), i² = -1, i³ = -i, i⁴ = 1 | Modulus |a + ib| = √(a² + b²)',
          'nPr = n! / (n - r)! | nCr = n! / (r!(n - r)!) | nCr = nC(n-r)'
        ]},
        { topic: 'Ch 7–10: Binomial, Sequences & Conics (द्विपद, श्रेणी व शांकव)', items: [
          '(a + b)^n = Σ nCr a^(n-r) b^r',
          'GP nth Term: aₙ = a · r^(n-1) | Sum Sₙ = a(r^n - 1)/(r - 1) (r ≠ 1)',
          'Circle: (x - h)² + (y - k)² = r² | Parabola: y² = 4ax | Ellipse: x²/a² + y²/b² = 1'
        ]},
        { topic: 'Ch 12–13: Limits, Derivatives & Statistics (सीमा, अवकलज व सांख्यिकी)', items: [
          'lim(x→0) (sin x)/x = 1 | lim(x→0) (e^x - 1)/x = 1',
          'd/dx(x^n) = n·x^(n-1) | d/dx(sin x) = cos x | d/dx(cos x) = -sin x',
          `Product Rule: (uv)' = u'v + uv' | Quotient Rule: (u/v)' = (u'v - uv') / v²`
        ]}
      ],
      '12': [
        { topic: 'Ch 1–2: Relations & Inverse Trigonometry (संबंध व प्रतिलोम त्रिकोणमिति)', items: [
          'sin⁻¹(-x) = -sin⁻¹x | cos⁻¹(-x) = π - cos⁻¹x | tan⁻¹(-x) = -tan⁻¹x',
          'sin⁻¹x + cos⁻¹x = π/2 | tan⁻¹x + cot⁻¹x = π/2',
          'tan⁻¹x + tan⁻¹y = tan⁻¹((x + y)/(1 - xy)) for xy < 1'
        ]},
        { topic: 'Ch 3–4: Matrices & Determinants (आव्यूह व सारणिक)', items: [
          '(AB)ᵀ = Bᵀ Aᵀ | (AB)⁻¹ = B⁻¹ A⁻¹',
          'A⁻¹ = adj(A) / |A| (when |A| ≠ 0) | A · adj(A) = |A| I',
          'Area of Triangle = (1/2) |det([x₁,y₁,1; x₂,y₂,1; x₃,y₃,1])|'
        ]},
        { topic: 'Ch 5–6: Continuity, Differentiation & Applications (अवकलन)', items: [
          'd/dx(e^x) = e^x | d/dx(ln x) = 1/x | d/dx(a^x) = a^x ln(a)',
          'd/dx(tan x) = sec²x | d/dx(sin⁻¹x) = 1 / √(1 - x²)',
          'Chain Rule: dy/dx = (dy/du) · (du/dx)'
        ]},
        { topic: 'Ch 7–8: Integrals & Applications (समाकलन)', items: [
          '∫ x^n dx = x^(n+1)/(n+1) + C (n ≠ -1) | ∫ (1/x) dx = ln|x| + C',
          '∫ e^x dx = e^x + C | ∫ sin x dx = -cos x + C | ∫ cos x dx = sin x + C',
          `Integration by Parts: ∫ u·v dx = u∫v dx - ∫(u' · ∫v dx) dx`
        ]},
        { topic: 'Ch 10–11: Vectors & 3D Geometry (सदिश व त्रिविमीय ज्यामिति)', items: [
          'Dot Product: A · B = |A||B| cosθ = a₁b₁ + a₂b₂ + a₃b₃',
          'Cross Product: |A × B| = |A||B| sinθ | Area of Parallelogram = |A × B|',
          'Direction Cosines: l² + m² + n² = 1 | Line: (x-x₁)/a = (y-y₁)/b = (z-z₁)/c'
        ]},
        { topic: 'Ch 13: Probability & Bayes Theorem (प्रायिकता व बेज़ प्रमेय)', items: [
          'Conditional Probability: P(A|B) = P(A ∩ B) / P(B)',
          'Independent Events: P(A ∩ B) = P(A) · P(B)',
          "Bayes' Theorem: P(Eᵢ|A) = P(Eᵢ)P(A|Eᵢ) / Σ P(Eₖ)P(A|Eₖ)"
        ]}
      ]
    };    let activeFormulaClass = '6';
    function populateChapterSelect() {
      const sel = document.getElementById('formulaChapterSelect');
      if (!sel) return;
      const chapters = class6to10Formulas[activeFormulaClass] || [];
      sel.innerHTML = '<option value="all">All NCERT Chapters (सभी अध्याय)</option>' +
        chapters.map((ch, idx) => `<option value="${idx}">${escapeHtml(ch.topic)}</option>`).join('');
    }

    function renderFormulaLibrary() {
      const container = document.getElementById('formulaLibraryBody');
      if (!container) return;
      const q = (document.getElementById('formulaSearchInput')?.value || '').trim().toLowerCase();
      const chIdx = document.getElementById('formulaChapterSelect')?.value || 'all';
      let sections = [];
      if (q) {
        Object.keys(class6to10Formulas).forEach((cls) => {
          class6to10Formulas[cls].forEach((sec) => {
            const matchedItems = sec.items.filter((it) => it.toLowerCase().includes(q) || sec.topic.toLowerCase().includes(q));
            if (matchedItems.length > 0) sections.push({ cls, topic: `Class ${cls} • ${sec.topic}`, items: matchedItems });
          });
        });
      } else if (chIdx !== 'all' && class6to10Formulas[activeFormulaClass]?.[Number(chIdx)]) {
        const sec = class6to10Formulas[activeFormulaClass][Number(chIdx)];
        sections = [{ cls: activeFormulaClass, topic: sec.topic, items: sec.items }];
      } else {
        sections = (class6to10Formulas[activeFormulaClass] || []).map((sec) => ({ cls: activeFormulaClass, topic: sec.topic, items: sec.items }));
      }
      if (sections.length === 0) {
        container.innerHTML = '<div class="text-xs text-[var(--text-muted)] text-center py-4">No matching NCERT formula found.</div>';
        return;
      }
      container.innerHTML = sections.map((sec) => `
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
          <div class="text-xs font-bold text-indigo-600 dark:text-indigo-400">${escapeHtml(sec.topic)}</div>
          <ul class="space-y-1.5 text-xs font-mono-math text-[var(--text-main)]">
            ${sec.items.map((it) => `<li class="leading-relaxed">• ${formatMathHtml(it)}</li>`).join('')}
          </ul>
        </div>
      `).join('');
    }

    document.querySelectorAll('.fclass-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFormulaClass = btn.dataset.fclass;
        const inp = document.getElementById('formulaSearchInput');
        if (inp) inp.value = '';
        document.querySelectorAll('.fclass-btn').forEach((b) => {
          const active = b.dataset.fclass === activeFormulaClass;
          b.classList.toggle('bg-indigo-600', active);
          b.classList.toggle('text-white', active);
          b.classList.toggle('bg-slate-100', !active);
          b.classList.toggle('dark:bg-slate-800', !active);
          b.classList.toggle('text-[var(--text-main)]', !active);
        });
        populateChapterSelect();
        renderFormulaLibrary();
      });
    });
    const fChap = document.getElementById('formulaChapterSelect');
    if (fChap) fChap.addEventListener('change', renderFormulaLibrary);
    const fSearch = document.getElementById('formulaSearchInput');
    if (fSearch) fSearch.addEventListener('input', renderFormulaLibrary);
    populateChapterSelect();
    renderFormulaLibrary();


    // ==================== 10-QUESTION TIMED MOCK TEST & MISTAKE NOTEBOOK ====================
    let mistakes = [];
    try {
      const sm = localStorage.getItem('mathmate_mistakes');
      if (sm) mistakes = JSON.parse(sm);
    } catch (e) {}

    function saveMistakes() {
      try { localStorage.setItem('mathmate_mistakes', JSON.stringify(mistakes.slice(0, 40))); } catch (e) {}
    }

    function renderMistakes() {
      const list = document.getElementById('mistakesList');
      if (!list) return;
      if (mistakes.length === 0) {
        list.innerHTML = `<div class="text-[var(--text-muted)] text-center py-4">${escapeHtml(t('No mistakes logged yet — great job!', 'अभी कोई गलती दर्ज नहीं है!'))}</div>`;
        return;
      }
      list.innerHTML = mistakes.map((m, i) => `
        <button type="button" data-mk-idx="${i}" class="mk-item w-full text-left p-2.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="font-mono-math font-semibold truncate">${escapeHtml(m.q)}</div>
            <div class="text-[11px] text-rose-600 dark:text-rose-400">Your ans: ${escapeHtml(m.yours || '—')} | Correct: <strong>${escapeHtml(m.ans)}</strong></div>
          </div>
          <span class="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">Solve →</span>
        </button>
      `).join('');
      document.querySelectorAll('.mk-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = mistakes[Number(btn.dataset.mkIdx)];
          if (item) {
            scanQuestionInput.value = item.solveStr;
            solveScannedQuestion(false);
            switchTab('scan');
          }
        });
      });
    }

    const clearMkBtn = document.getElementById('clearMistakesBtn');
    if (clearMkBtn) {
      clearMkBtn.addEventListener('click', () => {
        mistakes = [];
        saveMistakes();
        renderMistakes();
      });
    }

    // Also log wrong Practice Quiz answers to Mistake Notebook
    const quizChkBtn = document.getElementById('quizCheckBtn');
    if (quizChkBtn) {
      quizChkBtn.addEventListener('click', () => {
        const userAns = document.getElementById('quizAnswerInput').value.trim().replace(/\s+/g, '').toLowerCase();
        const validList = quizState.expected.toLowerCase().split(',');
        if (!validList.includes(userAns)) {
          const qt = document.getElementById('quizQuestionText').textContent;
          mistakes.unshift({ q: qt, yours: userAns, ans: quizState.expected, solveStr: quizState.solveStr });
          saveMistakes();
          renderMistakes();
        }
      });
    }

    let mockState = { active: false, idx: 0, score: 0, secs: 300, timer: null, questions: [] };
    function buildMockQuestions() {
      const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
      const qs = [];
      for (let i = 0; i < 10; i++) {
        const kind = i % 5;
        if (kind === 0) {
          const x = rand(2, 12), a = rand(2, 6), b = rand(1, 12);
          qs.push({ q: `Solve: ${a}x + ${b} = ${a * x + b}`, ans: String(x), solveStr: `${a}x + ${b} = ${a * x + b}` });
        } else if (kind === 1) {
          const p = [10, 20, 25, 50][rand(0, 3)], tot = rand(2, 12) * 20;
          qs.push({ q: `${p}% of ${tot} = ?`, ans: String((p / 100) * tot), solveStr: `${p}% of ${tot}` });
        } else if (kind === 2) {
          const a = rand(2, 8), d = rand(2, 5), n = rand(5, 10);
          qs.push({ q: `AP: a=${a}, d=${d}, n=${n}. Find aₙ`, ans: String(a + (n - 1) * d), solveStr: `a=${a} d=${d} n=${n} an=?` });
        } else if (kind === 3) {
          const k = rand(2, 6), p = rand(2, 4);
          qs.push({ q: `Find d/dx(${k}x^${p})`, ans: `${k * p}x^${p - 1}`, solveStr: `d/dx(${k}x^${p})` });
        } else {
          const sp = [40, 50, 60][rand(0, 2)], tm = rand(2, 5);
          qs.push({ q: `Speed=${sp} km/h, Time=${tm} hrs. Distance (km)?`, ans: String(sp * tm), solveStr: `${sp} * ${tm}` });
        }
      }
      return qs;
    }

    function finishMockTest() {
      clearInterval(mockState.timer);
      mockState.active = false;
      const area = document.getElementById('mockActiveArea');
      const resBox = document.getElementById('mockResultBox');
      if (area) area.classList.add('hidden');
      if (resBox) {
        resBox.classList.remove('hidden');
        resBox.innerHTML = `
          <div class="font-bold text-indigo-600 dark:text-indigo-400">Mock Test Completed! 🎉</div>
          <div>Final Score: <strong>${mockState.score} / 10</strong> (${mockState.score * 10}%)</div>
          <div class="text-[11px] text-[var(--text-muted)]">Any wrong answers were saved to your Mistake Notebook below.</div>
        `;
      }
      const startBtn = document.getElementById('mockStartBtn');
      if (startBtn) startBtn.textContent = 'Restart Test';
    }

    function showMockQuestion() {
      const item = mockState.questions[mockState.idx];
      if (!item) { finishMockTest(); return; }
      document.getElementById('mockProgressLbl').textContent = `Question ${mockState.idx + 1} / 10`;
      document.getElementById('mockScoreLbl').textContent = `Correct: ${mockState.score}`;
      document.getElementById('mockQuestionBox').textContent = item.q;
      const inp = document.getElementById('mockAnswerInput');
      inp.value = '';
      inp.focus();
    }

    const mockStartBtn = document.getElementById('mockStartBtn');
    if (mockStartBtn) {
      mockStartBtn.addEventListener('click', () => {
        clearInterval(mockState.timer);
        mockState = { active: true, idx: 0, score: 0, secs: 300, timer: null, questions: buildMockQuestions() };
        document.getElementById('mockResultBox').classList.add('hidden');
        document.getElementById('mockActiveArea').classList.remove('hidden');
        mockStartBtn.textContent = 'Restart';
        showMockQuestion();
        mockState.timer = setInterval(() => {
          mockState.secs--;
          const mm = String(Math.floor(mockState.secs / 60)).padStart(2, '0');
          const ss = String(mockState.secs % 60).padStart(2, '0');
          document.getElementById('mockTimerBadge').textContent = `${mm}:${ss}`;
          if (mockState.secs <= 0) finishMockTest();
        }, 1000);
      });
    }

    const mockSubmitBtn = document.getElementById('mockSubmitBtn');
    if (mockSubmitBtn) {
      mockSubmitBtn.addEventListener('click', () => {
        if (!mockState.active) return;
        const item = mockState.questions[mockState.idx];
        const ans = document.getElementById('mockAnswerInput').value.trim().replace(/\s+/g, '').toLowerCase();
        if (ans === item.ans.toLowerCase()) {
          mockState.score++;
        } else {
          mistakes.unshift({ q: item.q, yours: ans || 'skipped', ans: item.ans, solveStr: item.solveStr });
          saveMistakes();
          renderMistakes();
        }
        mockState.idx++;
        if (mockState.idx >= 10) finishMockTest();
        else showMockQuestion();
      });
    }

    renderMistakes();
