/* ============================================================
 * 装修专业智能组价 —— 主流程
 * 三窗口输入：图纸说明 / 营造做法表 / 工程量表
 * 三平台：预算（清单+定额）、概算（仅定额）、投标（保留原清单）
 * ============================================================ */
(function () {
  'use strict';

  var R = window.DECO.RULES;
  var P = window.DECO.PARSE;
  var PRICE = window.DECO_PRICE || {};
  var PRICE_ADJ = window.DECO_PRICE_ADJ || {};

  /* 概算模式：?mode=gs */
  var GS = /[?&]mode=gs(?:&|$)/.test(location.search);
  /* 投标模式：?mode=tb —— 保留用户清单编码/项目特征，只套定额 */
  var TB = /[?&]mode=tb(?:&|$)/.test(location.search);

  var state = {
    specText: '',
    specParsed: null,
    methodRows: [],
    qtyRows: [],
    items: []
  };

  /* ---------------- 工具 ---------------- */
  function $(id) { return document.getElementById(id); }
  function uLabel(u) {
  var s = String(u == null ? '' : u);
  if (s === 'm2') return 'm²';
  if (s === 'm3') return 'm³';
  return s;
}

function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }
  function setStatus(el, text, type) {
    if (!el) return;
    el.className = 'status status-' + (type || 'info');
    el.textContent = text;
  }
  function pad3(n) { return ('00' + n).slice(-3); }

  /* 基价库查询：用户编码 → 库编码（1-50→Z1-50，7-58→J7-58） */
  function libCode(code) {
    if (!code) return null;
    var m = String(code).match(/^(\d+)-(.+)$/);
    if (!m) return code;
    var n = parseInt(m[1], 10);
    if (n >= 7) return 'J' + code;
    return 'Z' + code;
  }
  function basePrice(code) {
    var db = window.BID_QUOTA_BASE;
    if (!db || !db.base) return null;
    var lc = libCode(code);
    var v = db.base[lc];
    if (v == null) v = db.base[code];
    return v == null ? null : Number(v);
  }
  function libMeta(code) {
    var db = window.BID_QUOTA_BASE;
    if (!db || !db.meta) return null;
    var lc = libCode(code);
    return db.meta[lc] || db.meta[code] || null;
  }
  function quotaName(code, fallback) {
    if (fallback) return fallback;
    var meta = libMeta(code);
    if (meta && meta[0]) return meta[0];
    return R.quotaMeta[code] ? R.quotaMeta[code][0] : '';
  }
  function quotaUnit(code, fallback) {
    var meta = libMeta(code);
    if (meta && meta[1]) return meta[1];
    if (R.quotaMeta[code] && R.quotaMeta[code][1]) return R.quotaMeta[code][1];
    return fallback || '';
  }

  /* 定额计量单位解析：100m² → {base:'m2', mult:100}；10m2 → {base:'m2', mult:10} */
  function parseUnit(u) {
    var s = String(u == null ? '' : u).replace(/\s/g, '');
    var mult = 1, rest = s;
    var m = s.match(/^(1000|100|50|10)(.*)$/);
    if (m) { mult = parseInt(m[1], 10); rest = m[2]; }
    rest = rest.replace(/[²]/g, '2').replace(/[³]/g, '3').replace(/\|/g, '');
    if (rest === 'm2') rest = 'm2';
    return { base: rest, mult: mult, raw: s };
  }

  /* ---------------- 规则匹配 ---------------- */
  function findRule(text) {
    var t = norm(text);
    if (!t) return null;
    for (var i = 0; i < R.mains.length; i++) {
      var r = R.mains[i];
      var blocked = false;
      if (r.notKeys) {
        for (var j = 0; j < r.notKeys.length; j++) {
          if (t.indexOf(norm(r.notKeys[j])) >= 0) { blocked = true; break; }
        }
      }
      if (blocked) continue;
      for (var k = 0; k < r.keys.length; k++) {
        if (t.indexOf(norm(r.keys[k])) >= 0) return r;
      }
    }
    return null;
  }

  /* 周长分档 */
  function pickTier(tiers, perim) {
    if (!tiers || !tiers.length) return null;
    if (perim == null) return tiers[Math.min(2, tiers.length - 1)];
    for (var i = 0; i < tiers.length; i++) {
      if (perim <= tiers[i].max) return tiers[i];
    }
    return tiers[tiers.length - 1];
  }

  /* 定额选择：when 命中的优先，无 when 的作兜底 */
  function pickQuota(rule, ctx) {
    var qs = rule.quota || [];
    var hit = [], plain = [];
    for (var i = 0; i < qs.length; i++) {
      if (qs[i].when) { if (qs[i].when.test(ctx)) hit.push(qs[i]); }
      else plain.push(qs[i]);
    }
    if (rule.quotaMode === 'stack') return hit.concat(plain);
    if (hit.length) return hit;
    return plain;
  }

  /* 构造层：只在当前部位的做法文本内扫描 */
  function applyLayers(ctx, layers) {
    var out = [];
    if (!layers || !ctx) return out;
    for (var i = 0; i < layers.length; i++) {
      var L = layers[i];
      if (!L.re.test(ctx)) continue;
      for (var j = 0; j < L.items.length; j++) {
        var it = L.items[j];
        out.push({
          code: it.code, name: it.name, unit: it.unit,
          layer: true,
          note: L.label || ''
        });
        /* 可调厚度项只保留，具体增减在备注里说明 */
      }
    }
    return out;
  }


  /* 单位归一：用户表格常见写法统一为清单库写法 */
  function normUnit(u) {
    var s = String(u == null ? '' : u).replace(/\s/g, '').toLowerCase();
    if (!s) return '';
    if (/^(m2|m²|㎡|平方米|平米|m\^2)$/.test(s)) return 'm2';
    if (/^(m3|m³|立方米|方|m\^3)$/.test(s)) return 'm3';
    if (/^(m|米|延长米|延米)$/.test(s)) return 'm';
    if (/^(kg|千克|公斤)$/.test(s)) return 'kg';
    if (/^(t|吨)$/.test(s)) return 't';
    if (/^(mm|毫米)$/.test(s)) return 'mm';
    return String(u == null ? '' : u).trim();
  }

  /* 主材单价 */
  function matPrice(mat, perim) {
    if (!mat) return null;
    var p = PRICE[mat.key];
    if (p == null) return null;
    var adj = PRICE_ADJ[mat.key];
    if (typeof adj === 'function') p = p * adj(perim);
    return Math.round(p * 100) / 100;
  }

  /* ---------------- 单行组价 ---------------- */
  function matchOne(row, idx) {
    var name = row.name || '';
    var qty = row.qty;
    var unit = normUnit(row.unit);

    /* 1. 找做法表对应部位 */
    var methodHit = state.methodRows.length ? P.bestPart(name, state.methodRows) : null;
    var methodText = methodHit ? methodHit.row.layers.join('；') : '';
    var partName = methodHit ? methodHit.row.part : '';

    /* 上下文：项目名 + 该部位全部做法层次 */
    var ctx = name + '；' + methodText;

    /* 2. 找主材规则 */
    var rule = findRule(name);
    if (!rule && methodText) rule = findRule(methodText);

    if (!rule) {
      return {
        no: idx, name: name, qty: qty, unit: unit,
        listCode: '030801801' + pad3(idx), listName: '补项',
        feat: '',
        quotas: [{ code: 'A-' + ('0' + idx).slice(-2), name: '补项', unit: unit || 'm2' }],
        matName: '', matPrice: null, matUnit: '', spec: '',
        source: partName, warn: '未匹配到装修规则，已列补项，请人工确认',
        fb: true
      };
    }

    /* 3. 清单编码（含条件分支） */
    var list = rule.list;
    if (rule.listWhen) {
      for (var i = 0; i < rule.listWhen.length; i++) {
        if (rule.listWhen[i].re.test(ctx)) { list = rule.listWhen[i].list; break; }
      }
    }

    /* 4. 周长分档 */
    var perim = P.perimeter(name);
    if (perim == null && methodText) perim = P.perimeter(methodText);

    var quotas = [];
    var tierInfo = null;

    /* 4a. 干挂分支优先于分档 */
    if (rule.dryHang && rule.dryHang.re.test(ctx)) {
      for (var d = 0; d < rule.dryHang.items.length; d++) {
        quotas.push(rule.dryHang.items[d]);
      }
      tierInfo = { code: '', name: '干挂做法', inferred: false };
    } else if (rule.tiers) {
      var tier = pickTier(rule.tiers, perim);
      if (tier) {
        quotas.push({ code: tier.code, name: tier.name, unit: list.unit || 'm2' });
        tierInfo = { code: tier.code, name: tier.name, inferred: perim == null };
      }
    }

    /* 4b. 固定 / 条件定额 */
    var fixed = pickQuota(rule, ctx);
    for (var q = 0; q < fixed.length; q++) {
      quotas.push({ code: fixed[q].code, name: fixed[q].name, unit: fixed[q].unit || list.unit || 'm2' });
    }

    /* 4c. 构造层 */
    if (rule.layers) {
      quotas = quotas.concat(applyLayers(ctx, rule.layers));
    }

    /* 4d. 附加定额（如踢脚装配式、墙面钢骨架） */
    if (rule.extraQuota) {
      for (var e = 0; e < rule.extraQuota.length; e++) {
        var eq = rule.extraQuota[e];
        if (!eq.re || eq.re.test(ctx)) {
          quotas.push({ code: eq.code, name: eq.name, unit: eq.unit || 'm2' });
        }
      }
    }

    /* 4e. 去重 */
    var seen = {}, uniq = [];
    for (var u = 0; u < quotas.length; u++) {
      if (seen[quotas[u].code]) continue;
      seen[quotas[u].code] = 1;
      uniq.push(quotas[u]);
    }
    quotas = uniq;

    /* 4f. 计量单位换算：清单按 m（踢脚线/栏杆），定额按 m² → 按高度折算 */
    var convNote = '';
    var lbase = parseUnit(list.unit).base;
    if (lbase === 'm') {
      var hm = ctx.match(/(?:高|高度)\s*[：:]?\s*(\d{2,4})\s*(?:mm|毫米)?/i) ||
               ctx.match(/(\d{2,4})\s*(?:mm|毫米)\s*高/i) ||
               ctx.match(/踢脚[^。；\n]{0,8}?(\d{2,4})\s*(?:mm|毫米|高)/i);
      var convH = hm ? parseInt(hm[1], 10) : 0;
      if (convH > 60 && convH <= 300) {
        var rate = convH / 1000;
        var applied = 0;
        for (var cv = 0; cv < quotas.length; cv++) {
          if (parseUnit(quotaUnit(quotas[cv].code, quotas[cv].unit)).base === 'm2') {
            quotas[cv].convRate = rate;
            applied++;
          }
        }
        if (applied) convNote = '按' + convH + 'mm高折算为m²';
      }
    }

    /* 5. 主材 */
    var mp = matPrice(rule.mat, perim);
    var matName = rule.mat ? rule.mat.name : '';
    if (rule.mat && perim && /瓷砖|面砖|地砖/.test(rule.mat.name)) {
      var sp = P.specText(ctx);
      if (sp) matName += ' ' + sp;
    }

    var specTxt = P.specText(ctx);

    /* 投标模式：用户上传的清单编码 / 项目特征原样保留 */
    if (TB && row.listCode) {
      list = { code: row.listCode, name: row.listName || list.name, unit: list.unit };
    }

    /* 6. 项目特征 */
    var feat = '';
    if (typeof rule.feat === 'function') {
      feat = rule.feat({ perim: perim, spec: specTxt, tileSpec: specTxt, tier: tierInfo });
    } else if (typeof rule.feat === 'string') {
      feat = rule.feat;
    }

    if (TB && row.feat) feat = row.feat;

    /* 7. 核对提示 */
    var warns = [];
    if (tierInfo && tierInfo.inferred) warns.push('未取到板块规格，已按' + tierInfo.name + '计，请核对');
    if (!methodHit && /楼地面|墙柱面|天棚/.test(rule.part || '')) {
      warns.push('做法表未匹配到对应部位，仅按项目名称组价');
    }
    if (rule.warnNote) warns.push(rule.warnNote);
    var missing = quotas.filter(function (x) { return basePrice(x.code) == null && !x.layer; });
    if (missing.length) warns.push('基价库无 ' + missing.map(function (x) { return x.code; }).join('/') + '，按定额本执行');

    return {
      no: idx, name: name, qty: qty, unit: unit,
      listCode: list.code, listName: list.name,
      feat: feat,
      quotas: quotas,
      matName: matName, matPrice: mp, matUnit: rule.mat ? rule.mat.unit : '',
      spec: specTxt,
      source: partName,
      warn: warns.join('；'),
      convNote: convNote,
      tier: tierInfo
    };
  }

  /* ---------------- 主流程 ---------------- */
  function run() {
    var statusEl = $('statusBar');
    if (!state.qtyRows.length) {
      setStatus(statusEl, '请先上传工程量表格', 'error');
      return;
    }
    if (!state.methodRows.length && !state.specText) {
      setStatus(statusEl, '建议先上传图纸说明与营造做法表，否则仅能按项目名称粗匹配', 'info');
    }

    var items = [];
    for (var i = 0; i < state.qtyRows.length; i++) {
      items.push(matchOne(state.qtyRows[i], i + 1));
    }
    state.items = items;
    render(items);
    setStatus(statusEl, '已完成 ' + items.length + ' 条清单组价' +
      (GS ? '（概算模式：不套清单编码与项目特征）' : ''), 'success');
  }

  /* ---------------- 渲染 ---------------- */
  function render(items) {
    var tbody = $('tableBody');
    if (!tbody) return;
    var rows = [];
    var totalMat = 0, totalQuota = 0, fbCount = 0, warnCount = 0, mismatch = false;

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.fb) fbCount++;
      if (it.warn) warnCount++;

      var quotaHtml = [];
      for (var q = 0; q < it.quotas.length; q++) {
        var qt = it.quotas[q];
        var bp = basePrice(qt.code);
        var qn = quotaName(qt.code, qt.name);
        var qu = quotaUnit(qt.code, qt.unit);   // 定额计量单位（页面显示）
        var eu = it.unit || '';                  // 导出用工程量单位
        var mp = q === 0 && it.matPrice != null ? it.matPrice : '';
        if (bp != null && it.qty) {
          var pu = parseUnit(qu), cu = parseUnit(it.unit);
          var qq = it.qty, pbase = pu.base;
          if (qt.convRate) { qq = it.qty * qt.convRate; pbase = cu.base; }
          if (pbase === cu.base) totalQuota += bp / pu.mult * qq;
          else mismatch = true;
        }
        quotaHtml.push(
          '<div class="q-line">' +
          '<span class="q-code">' + esc(qt.code) + '</span> ' +
          '<span class="q-name">' + esc(qn) + '</span>' +
          (qt.layer ? '<span class="tag tag-layer">构造层</span>' : '') +
          (qt.convRate ? '<span class="tag tag-part">' + esc(it.convNote || '单位折算') + '</span>' : '') +
          (bp == null ? '<span class="tag tag-pending">基价待补</span>' : '<span class="q-base">基价 ' + bp.toFixed(2) + '</span>') +
          '<span class="q-unit">/ ' + esc(qu) + '</span>' +
          '</div>'
        );
      }
      if (it.matPrice != null && it.qty && (!it.matUnit || it.matUnit === it.unit)) totalMat += it.matPrice * it.qty;

      rows.push(
        '<tr class="' + (it.fb ? 'row-warn' : '') + '">' +
        '<td>' + it.no + '</td>' +
        (GS ? '' : '<td class="col-lc">' + esc(it.listCode) + '</td>') +
        '<td class="col-name">' + esc(it.name) +
        (it.fb ? '<span class="tag tag-fb">补项</span>' : '') + '</td>' +
        (GS ? '' : '<td class="col-feat">' + esc(it.feat) + '</td>') +
        '<td class="col-quota">' + quotaHtml.join('') + '</td>' +
        '<td class="col-mat">' + (it.matPrice != null ? it.matPrice.toFixed(2) : '—') +
        (it.matName ? '<div class="mat-name">' + esc(it.matName) + '</div>' : '') + '</td>' +
        '<td class="col-qty">' + (it.qty != null ? it.qty : '') + '</td>' +
        '<td>' + esc(uLabel(it.unit)) + '</td>' +
        '<td class="col-src">' + esc(it.source || '—') + '</td>' +
        '<td class="col-warn">' + esc(it.warn || '') + '</td>' +
        '</tr>'
      );
    }
    tbody.innerHTML = rows.join('');

    /* 汇总卡片 */
    var sum = $('summary');
    if (sum) {
      sum.innerHTML =
        '<div class="summary-card"><div class="s-label">清单条数</div><div class="s-value">' + items.length + '</div></div>' +
        '<div class="summary-card"><div class="s-label">补项</div><div class="s-value">' + fbCount + '</div></div>' +
        '<div class="summary-card"><div class="s-label">需核对</div><div class="s-value">' + warnCount + '</div></div>' +
        '<div class="summary-card"><div class="s-label">主材合计（元）</div><div class="s-value">' + totalMat.toFixed(2) + '</div></div>' +
        '<div class="summary-card"><div class="s-label">定额基价合计（元）</div><div class="s-value">' + totalQuota.toFixed(2) +
        '<span class="s-note">' + (mismatch ? '含单位不一致项，已跳过折算' : '按定额计量单位折算') + '</span></div></div>';
      sum.style.display = 'flex';
    }

    var resultArea = $('resultArea');
    if (resultArea) resultArea.style.display = 'block';
    var btnGroup = $('btnGroup');
    if (btnGroup) btnGroup.style.display = 'flex';
  }

  /* ---------------- 导出 ---------------- */
  function buildRows() {
    var out = [];
    var n = 0;
    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i];
      for (var q = 0; q < it.quotas.length; q++) {
        var qt = it.quotas[q];
        n++;
        var qn = quotaName(qt.code, qt.name);
        var qu = quotaUnit(qt.code, qt.unit);
        var eu = it.unit || '';                  // 导出用工程量单位
        var mp = q === 0 && it.matPrice != null ? it.matPrice : '';
        if (GS) {
          /* 概算：建经 8 列，无清单编码/项目特征 */
          out.push([
            n, it.name,
            qt.code, qn,
            mp,
            it.qty != null ? it.qty : '',
            eu,
            it.source || ''
          ]);
        } else if (TB) {
          /* 投标：保留用户清单编码/项目特征，只套定额 —— 广联达 15 列 */
          out.push([
            n, it.name, '', it.matName || '', '', '',
            '', it.qty != null ? it.qty : '',
            it.listCode, '', qn,
            it.feat || '',
            eu, it.qty != null ? it.qty : '',
            mp
          ]);
        } else {
          /* 预算：广联达 10 列 */
          out.push([
            n, it.listCode, it.name,
            it.spec || '',
            qt.code, qn,
            mp,
            it.qty != null ? it.qty : '',
            eu,
            it.feat || ''
          ]);
        }
      }
    }
    return out;
  }

  function exportExcel() {
    if (!state.items.length) { alert('请先完成组价'); return; }
    var rows = buildRows();
    var header;
    var fname;
    var d = new Date();
    var ymd = '' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);

    if (GS) {
      header = ['序号', '项目名称', '定额编码', '定额名称', '主材价格', '数量', '单位', '做法来源'];
      fname = '装修概算组价_建经_' + ymd + '.xlsx';
    } else if (TB) {
      header = ['序号', '项目名称', '类型', '材质', '型号', '规格', '截面mm2', '工程量',
        '项目编码', '类型', '名称', '项目特征', '单位', '工程量', '主材单价'];
      fname = '装修清单定额报价表_广联达_' + ymd + '.xlsx';
    } else {
      header = ['序号', '清单编码', '项目名称', '强度等级', '定额编码', '定额名称',
        '主材价格', '数量', '单位', '项目特征'];
      fname = '装修清单定额报价表_广联达_' + ymd + '.xlsx';
    }

    var aoa = [header].concat(rows);
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = header.map(function (h) {
      if (h === '项目特征') return { wch: 42 };
      if (h === '定额名称' || h === '项目名称') return { wch: 30 };
      return { wch: 13 };
    });
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '装修组价');
    XLSX.writeFile(wb, fname);
  }

  /* ---------------- 文件读取 ---------------- */
  function readTextFile(file, cb) {
    var fr = new FileReader();
    fr.onload = function () { cb(String(fr.result || '')); };
    fr.readAsText(file, 'UTF-8');
  }

  function readPdf(file, cb) {
    var fr = new FileReader();
    fr.onload = function () {
      var buf = new Uint8Array(fr.result);
      if (!window.pdfjsLib) { cb(''); return; }
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/pdf.worker.min.js';
      window.pdfjsLib.getDocument({ data: buf }).promise.then(function (pdf) {
        var pages = [], p = 1;
        function next() {
          if (p > pdf.numPages) { cb(pages.join('\n')); return; }
          pdf.getPage(p).then(function (page) {
            page.getTextContent().then(function (tc) {
              var line = '', lastY = null;
              tc.items.forEach(function (it) {
                var y = it.transform ? Math.round(it.transform[5]) : null;
                if (lastY != null && y != null && Math.abs(y - lastY) > 3) {
                  pages.push(line); line = '';
                }
                line += it.str;
                if (it.hasEOL) { pages.push(line); line = ''; }
                lastY = y;
              });
              if (line) pages.push(line);
              p++; next();
            });
          });
        }
        next();
      }).catch(function () { cb(''); });
    };
    fr.readAsArrayBuffer(file);
  }

  function handleSpecFiles(files) {
    var arr = Array.prototype.slice.call(files);
    var texts = [], pending = arr.length;
    var statusEl = $('specStatus');
    setStatus(statusEl, '正在解析 ' + arr.length + ' 个文件…', 'info');

    arr.forEach(function (f, i) {
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      function done(t) {
        texts[i] = t || '';
        if (--pending === 0) finish();
      }
      if (ext === 'pdf') readPdf(f, done);
      else if (ext === 'txt' || ext === 'md' || ext === 'csv') readTextFile(f, done);
      else done('');
    });

    function finish() {
      var all = texts.filter(Boolean).join('\n');
      if (!all) {
        setStatus(statusEl, '未能从文件中提取文字（图片/图纸请把说明文字复制粘贴到下方文本框）', 'error');
        return;
      }
      state.specText = all;
      state.specParsed = P.spec(all);
      renderSpecCard();
      setStatus(statusEl, '已读取图纸说明 ' + all.length + ' 字', 'success');
    }
  }

  function renderSpecCard() {
    var card = $('specCard');
    if (!card) return;
    var sp = state.specParsed;
    if (!sp) { card.innerHTML = ''; card.style.display = 'none'; return; }
    var html = '<div class="card-title">识别到的造价要点</div>';
    var any = false;
    for (var i = 0; i < sp.topics.length; i++) {
      var t = sp.topics[i];
      if (!t.items || !t.items.length) continue;
      any = true;
      html += '<div class="spec-row"><span class="spec-key">' + esc(t.label) + '</span>' +
        '<span class="spec-val">' + esc(t.items.slice(0, 3).join(' / ')) + '</span></div>';
    }
    if (!any) html += '<div class="spec-empty">未识别到明确的装修做法要点，请核对文字内容</div>';
    card.innerHTML = html;
    card.style.display = 'block';
  }

  function handleMethodFiles(files) {
    var arr = Array.prototype.slice.call(files);
    var texts = [], pending = arr.length;
    var statusEl = $('methodStatus');
    setStatus(statusEl, '正在解析 ' + arr.length + ' 个文件…', 'info');

    arr.forEach(function (f, i) {
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      function done(t) { texts[i] = t || ''; if (--pending === 0) finish(); }
      if (ext === 'pdf') readPdf(f, done);
      else if (ext === 'txt' || ext === 'md' || ext === 'csv') readTextFile(f, done);
      else if (ext === 'xlsx' || ext === 'xls') {
        var fr = new FileReader();
        fr.onload = function () {
          try {
            var wb = XLSX.read(new Uint8Array(fr.result), { type: 'array' });
            var ws = wb.Sheets[wb.SheetNames[0]];
            var rows = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false });
            var parsed = P.rowsToMethod(rows);
            if (parsed.length) {
              state.methodRows = state.methodRows.concat(parsed);
              done('');
              return;
            }
            done(rows.map(function (r) { return (r || []).join('\t'); }).join('\n'));
          } catch (e) { done(''); }
        };
        fr.readAsArrayBuffer(f);
      } else done('');
    });

    function finish() {
      var all = texts.filter(Boolean).join('\n');
      if (all) {
        var parsed = P.method(all);
        if (parsed.length) state.methodRows = state.methodRows.concat(parsed);
      }
      renderMethodCard();
      if (state.methodRows.length) {
        setStatus(statusEl, '已识别 ' + state.methodRows.length + ' 个部位做法', 'success');
      } else {
        setStatus(statusEl, '未识别到做法表结构，请检查文件或改用粘贴', 'error');
      }
    }
  }

  function renderMethodCard() {
    var card = $('methodCard');
    if (!card) return;
    if (!state.methodRows.length) { card.innerHTML = ''; card.style.display = 'none'; return; }
    var html = '<div class="card-title">识别到的部位做法（' + state.methodRows.length + '）</div>';
    for (var i = 0; i < state.methodRows.length; i++) {
      var r = state.methodRows[i];
      html += '<div class="method-row">' +
        '<div class="method-part">' + esc(r.part) + '<span class="tag tag-part">' + esc(P.classOf(r.part)) + '</span></div>' +
        '<div class="method-layers">' + r.layers.map(function (l) {
          return '<div class="method-layer">' + esc(l) + '</div>';
        }).join('') + '</div></div>';
    }
    card.innerHTML = html;
    card.style.display = 'block';
  }

  /* ---------------- 工程量表列识别 ---------------- */
  function detectColumns(rows) {
    var head = null, hi = -1;
    for (var i = 0; i < Math.min(rows.length, 6); i++) {
      var r = rows[i] || [], hit = 0;
      for (var j = 0; j < r.length; j++) {
        if (/编码|项目名称|清单名称|特征|计量单位|单位|数量|工程量/.test(String(r[j] || ''))) hit++;
      }
      if (hit >= 2) { head = r; hi = i; break; }
    }
    if (!head) return null;
    var map = { headRow: hi };
    for (var k = 0; k < head.length; k++) {
      var h = String(head[k] || '').replace(/\s/g, '');
      if (!h) continue;
      if (map.code == null && /编码/.test(h)) map.code = k;
      else if (map.name == null && /项目名称|清单名称|名称/.test(h)) map.name = k;
      else if (map.feat == null && /项目特征|特征/.test(h)) map.feat = k;
      else if (map.unit == null && /计量单位|单位/.test(h)) map.unit = k;
      else if (map.qty == null && /工程量|数量/.test(h)) map.qty = k;
      else if (map.no == null && /序号/.test(h)) map.no = k;
    }
    return map;
  }
  function pick(r, col, key, def) {
    var idx = col && col[key] != null ? col[key] : def;
    var v = r[idx];
    return String(v == null ? '' : v).trim();
  }

  function handleQtyFile(file) {
    var statusEl = $('qtyStatus');
    setStatus(statusEl, '正在解析工程量表…', 'info');
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var wb = XLSX.read(new Uint8Array(fr.result), { type: 'array' });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var rows = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false });
        var col = detectColumns(rows);
        var start = col ? col.headRow + 1 : 0;
        var out = [];
        for (var i = start; i < rows.length; i++) {
          var r = rows[i] || [];
          var name = pick(r, col, 'name', 1);
          if (!name) name = String(r[0] == null ? '' : r[0]).trim();
          if (!name) continue;
          if (/^(项目名称|清单名称|分部分项|序号|合\s*计|小\s*计)$/.test(name)) continue;
          var qs = pick(r, col, 'qty', 2).replace(/[,，\s]/g, '');
          var qty = parseFloat(qs);
          var unit = pick(r, col, 'unit', 3);
          var code = pick(r, col, 'code', 4);
          if (!/^\d{9,12}$/.test(code)) code = '';
          out.push({
            name: name,
            qty: isNaN(qty) ? null : qty,
            unit: unit,
            listCode: code,
            listName: '',
            feat: pick(r, col, 'feat', 5)
          });
        }
        state.qtyRows = out;
        renderQtyCard();
        if (!out.length) {
          setStatus(statusEl, '未读到有效行，请确认表格 A列序号 / B列项目名称 / C列数量 / D列单位', 'error');
        } else {
          setStatus(statusEl, '已读取 ' + out.length + ' 条工程量', 'success');
        }
      } catch (e) {
        setStatus(statusEl, '表格解析失败：' + e.message, 'error');
      }
    };
    fr.readAsArrayBuffer(file);
  }

  function renderQtyCard() {
    var card = $('qtyCard');
    if (!card) return;
    if (!state.qtyRows.length) { card.innerHTML = ''; card.style.display = 'none'; return; }
    var html = '<div class="card-title">工程量（' + state.qtyRows.length + '）</div><div class="qty-list">';
    for (var i = 0; i < Math.min(state.qtyRows.length, 200); i++) {
      var r = state.qtyRows[i];
      html += '<div class="qty-item"><span class="qty-name">' + esc(r.name) + '</span>' +
        '<span class="qty-num">' + (r.qty != null ? r.qty : '—') + ' ' + esc(uLabel(r.unit)) + '</span></div>';
    }
    if (state.qtyRows.length > 200) html += '<div class="qty-more">… 共 ' + state.qtyRows.length + ' 条</div>';
    html += '</div>';
    card.innerHTML = html;
    card.style.display = 'block';
  }

  /* ---------------- 绑定 ---------------- */
  function bindDrop(areaId, inputId, handler, multiple) {
    var area = $(areaId), input = $(inputId);
    if (!area || !input) return;
    ['dragenter', 'dragover'].forEach(function (ev) {
      area.addEventListener(ev, function (e) { e.preventDefault(); area.classList.add('dragover'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      area.addEventListener(ev, function (e) { e.preventDefault(); area.classList.remove('dragover'); });
    });
    area.addEventListener('drop', function (e) {
      var files = e.dataTransfer.files;
      if (!files || !files.length) return;
      handler(multiple ? files : files[0]);
    });
    area.addEventListener('click', function (e) {
      if (e.target === input) return;
      input.click();
    });
    input.addEventListener('change', function () {
      if (!input.files || !input.files.length) return;
      handler(multiple ? input.files : input.files[0]);
      input.value = '';
    });
  }

  function init() {
    /* 模式标识 */
    var modeTag = $('modeTag');
    if (modeTag) {
      modeTag.textContent = GS ? '概算模式（不套清单编码）' : (TB ? '投标模式（保留原清单）' : '预算模式（清单+定额）');
    }
    if (GS) document.body.classList.add('gs-mode');
    if (TB) document.body.classList.add('tb-mode');
    /* 投标模式：显示返回投标平台入口。
       在投标平台门户的 iframe 内嵌时（window.self !== window.top）不显示，
       避免 iframe 内套一层门户；此时用门户自带的返回按钮。 */
    var backBid = $('backBid');
    var inFrame = false;
    try { inFrame = window.self !== window.top; } catch (e) { inFrame = true; }
    if (backBid && TB && !inFrame) backBid.style.display = '';
    var gsTip = $('gsTip');
    if (gsTip) {
      gsTip.style.display = (GS || TB) ? 'block' : 'none';
      /* 投标模式保留原清单，提示文案与概算模式不同，避免口径误读 */
      if (TB) {
        gsTip.innerHTML = '<strong>投标模式</strong>：保留你上传的清单编码、项目名称、项目特征与工程量，' +
          '只套定额编码、定额名称与主材单价，综合单价由广联达 / 建经软件自行合计。';
      }
    }

    /* 投标平台跨页传参：同源 liguanya.github.io 下由 work.html 写入 localStorage */
    try {
      var pl = localStorage.getItem('deco_qty_payload');
      if (pl) {
        localStorage.removeItem('deco_qty_payload');
        var pd = JSON.parse(pl);
        if (pd && pd.rows && pd.rows.length) {
          state.qtyRows = pd.rows;
          renderQtyCard();
          setStatus($('qtyStatus'), '已从投标平台接收 ' + pd.rows.length + ' 条清单', 'success');
        }
        if (pd && pd.method && pd.method.length) {
          state.methodRows = pd.method;
          renderMethodCard();
          setStatus($('methodStatus'), '已从投标平台接收做法 ' + pd.method.length + ' 个部位', 'success');
        }
      }
    } catch (e) {}

    bindDrop('specArea', 'specFile', handleSpecFiles, true);
    bindDrop('methodArea', 'methodFile', handleMethodFiles, true);
    bindDrop('uploadArea', 'excelFile', handleQtyFile, false);

    /* 粘贴解析 */
    var pasteBtn = $('specPasteBtn');
    if (pasteBtn) pasteBtn.addEventListener('click', function () {
      var t = ($('specPasteText') || {}).value || '';
      if (!t.trim()) { setStatus($('specStatus'), '请先粘贴文字', 'error'); return; }
      state.specText = (state.specText ? state.specText + '\n' : '') + t;
      state.specParsed = P.spec(state.specText);
      renderSpecCard();
      setStatus($('specStatus'), '已解析粘贴文字 ' + t.length + ' 字', 'success');
    });
    var pasteClear = $('specPasteClear');
    if (pasteClear) pasteClear.addEventListener('click', function () {
      if ($('specPasteText')) $('specPasteText').value = '';
    });

    var mPasteBtn = $('methodPasteBtn');
    if (mPasteBtn) mPasteBtn.addEventListener('click', function () {
      var t = ($('methodPasteText') || {}).value || '';
      if (!t.trim()) { setStatus($('methodStatus'), '请先粘贴做法表文字', 'error'); return; }
      var parsed = P.method(t);
      if (!parsed.length) { setStatus($('methodStatus'), '未识别到部位做法，请检查格式', 'error'); return; }
      state.methodRows = state.methodRows.concat(parsed);
      renderMethodCard();
      setStatus($('methodStatus'), '已解析 ' + parsed.length + ' 个部位做法', 'success');
    });
    var mPasteClear = $('methodPasteClear');
    if (mPasteClear) mPasteClear.addEventListener('click', function () {
      if ($('methodPasteText')) $('methodPasteText').value = '';
    });

    /* 按钮 */
    var runBtn = $('runBtn');
    if (runBtn) runBtn.addEventListener('click', run);
    var exportBtn = $('exportBtn');
    if (exportBtn) exportBtn.addEventListener('click', exportExcel);
    var resetBtn = $('resetBtn');
    if (resetBtn) resetBtn.addEventListener('click', function () {
      state = { specText: '', specParsed: null, methodRows: [], qtyRows: [], items: [] };
      ['specCard', 'methodCard', 'qtyCard', 'resultArea', 'btnGroup', 'summary'].forEach(function (id) {
        var el = $(id);
        if (el) { el.innerHTML = ''; el.style.display = 'none'; }
      });
      ['specStatus', 'methodStatus', 'qtyStatus', 'statusBar'].forEach(function (id) {
        var el = $(id);
        if (el) { el.textContent = ''; el.className = 'status'; }
      });
      ['specPasteText', 'methodPasteText'].forEach(function (id) {
        var el = $(id);
        if (el) el.value = '';
      });
    });

    /* 未上传工程量时禁用组价 */
    var check = setInterval(function () {
      if (runBtn) runBtn.disabled = !state.qtyRows.length;
      if (state.qtyRows.length) clearInterval(check);
    }, 500);
  }

  /* 调试出口 */
  window.DECO_APP = {
    state: state, run: run, matchOne: matchOne, render: render,
    findRule: findRule, basePrice: basePrice, libCode: libCode, buildRows: buildRows,
    setQty: function (rows) { state.qtyRows = rows; },
    setMethod: function (rows) { state.methodRows = rows; },
    setSpec: function (t) { state.specText = t; state.specParsed = P.spec(t); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
