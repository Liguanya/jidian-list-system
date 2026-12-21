/* 定额基价查询（天津2020预算基价）
 * 数据：data/quota-base-2020.js（window.BID_QUOTA_BASE，按需懒加载）
 * 安装 1~12 册编码 8-210；建筑工程 J1-1；装修装饰 Z1-1
 * 基价 = 人工费+材料费+机械费，不含主材/设备；单位为定额单位
 */
(function () {
  if (window.__BQB_UI) return;
  window.__BQB_UI = 1;

  var BOOKS = {
    '1': '第一册 机械设备安装', '2': '第二册 电气设备安装', '3': '第三册 热力设备安装',
    '4': '第四册 炉窑砌筑', '5': '第五册 静置设备与工艺金属结构',
    '6': '第六册 工业管道', '7': '第七册 消防', '8': '第八册 给排水采暖燃气',
    '9': '第九册 通风空调', '10': '第十册 自动化仪表',
    '11': '第十一册 刷油防腐绝热', '12': '第十二册 建筑智能化',
    'J': '建筑工程（DBD29-101）', 'Z': '装修装饰工程（DBD29-201）'
  };

  function css() {
    var s = document.createElement('style');
    s.textContent = [
      '#bqbBtn{position:fixed;right:16px;bottom:16px;z-index:9998;padding:9px 14px;border-radius:20px;',
      'border:1px solid rgba(0,0,0,.08);background:#0f766e;color:#fff;font-size:13px;cursor:pointer;',
      'box-shadow:0 4px 14px rgba(15,118,110,.28);font-family:inherit}',
      '#bqbBtn:hover{background:#0d5f59}',
      '#bqbMask{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:9999;display:none;align-items:center;justify-content:center}',
      '#bqbMask.on{display:flex}',
      '#bqbBox{width:min(920px,94vw);max-height:86vh;background:#fff;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.25)}',
      '#bqbHead{padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;gap:10px}',
      '#bqbHead b{font-size:15px;color:#0f172a}',
      '#bqbHead span{font-size:12px;color:#64748b}',
      '#bqbHead i{margin-left:auto;cursor:pointer;font-style:normal;font-size:20px;color:#94a3b8}',
      '#bqbBar{padding:10px 18px;display:flex;gap:8px;flex-wrap:wrap;border-bottom:1px solid #f1f5f9}',
      '#bqbQ{flex:1;min-width:200px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;font-family:inherit}',
      '#bqbBook{padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;background:#fff;font-family:inherit}',
      '#bqbList{overflow:auto;padding:0 8px 10px}',
      '#bqbList table{width:100%;border-collapse:collapse;font-size:13px}',
      '#bqbList th{position:sticky;top:0;background:#f8fafc;text-align:left;padding:8px 10px;color:#475569;font-weight:600;border-bottom:1px solid #e2e8f0}',
      '#bqbList td{padding:7px 10px;border-bottom:1px solid #f1f5f9;color:#0f172a}',
      '#bqbList tr:hover td{background:#f0fdfa}',
      '#bqbList .c{font-family:ui-monospace,Menlo,monospace;color:#0f766e;cursor:pointer;white-space:nowrap}',
      '#bqbList .p{text-align:right;font-family:ui-monospace,Menlo,monospace}',
      '#bqbFoot{padding:8px 18px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b}'
    ].join('');
    document.head.appendChild(s);
  }

  function ui() {
    css();
    var b = document.createElement('button');
    b.id = 'bqbBtn'; b.textContent = '📘 定额基价';
    b.onclick = open;
    document.body.appendChild(b);

    var m = document.createElement('div');
    m.id = 'bqbMask';
    m.innerHTML = '<div id="bqbBox">' +
      '<div id="bqbHead"><b>天津2020预算基价</b><span id="bqbCnt">安装一至十二册 · 建筑工程 · 装修装饰</span><i id="bqbX">×</i></div>' +
      '<div id="bqbBar"><input id="bqbQ" placeholder="输入定额编码（如 8-210）或名称关键词（如 镀锌钢管 DN100）"><select id="bqbBook"><option value="">全部册</option></select></div>' +
      '<div id="bqbList"><table><thead><tr><th style="width:96px">编码</th><th>名称</th><th style="width:70px">单位</th><th style="width:96px;text-align:right">基价(元)</th></tr></thead><tbody id="bqbTb"></tbody></table></div>' +
      '<div id="bqbFoot">基价＝人工费+材料费+机械费（不含主材/设备）；安装费＝基价×定额工程量。点编码可复制。</div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) { if (e.target === m) close(); });
    document.getElementById('bqbX').onclick = close;
    var q = document.getElementById('bqbQ'), sel = document.getElementById('bqbBook');
    q.addEventListener('input', render);
    q.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    sel.addEventListener('change', render);
    Object.keys(BOOKS).forEach(function (k) {
      var o = document.createElement('option'); o.value = k; o.textContent = BOOKS[k]; sel.appendChild(o);
    });
  }

  function open() {
    if (window.BID_QUOTA_BASE) { show(); return; }
    var btn = document.getElementById('bqbBtn');
    btn.textContent = '⏳ 载入基价库…';
    var s = document.createElement('script');
    s.src = 'data/quota-base-2020.js?v=20261209b';
    s.onload = function () { btn.textContent = '📘 定额基价'; show(); };
    s.onerror = function () { btn.textContent = '📘 定额基价'; alert('基价库载入失败，请刷新后重试'); };
    document.body.appendChild(s);
  }

  function show() {
    document.getElementById('bqbMask').classList.add('on');
    var q = document.getElementById('bqbQ');
    q.value = q.value || ''; q.focus();
    render();
  }
  function close() { document.getElementById('bqbMask').classList.remove('on'); }

  function bookOf(code) {
    if (/^[JZ]/.test(code)) return code.charAt(0);
    return code.split('-')[0];
  }

  function render() {
    var D = window.BID_QUOTA_BASE || {};
    var base = D.base || {}, meta = D.meta || {};
    var q = (document.getElementById('bqbQ').value || '').trim().toLowerCase();
    var bk = document.getElementById('bqbBook').value;
    var codes = Object.keys(base);
    var out = [];
    for (var i = 0; i < codes.length && out.length < 300; i++) {
      var c = codes[i];
      if (bk && bookOf(c) !== bk) continue;
      var mt = meta[c] || ['', ''];
      if (q) {
        if (c.toLowerCase().indexOf(q) < 0 && String(mt[0]).toLowerCase().indexOf(q) < 0) continue;
      }
      out.push([c, mt[0] || '', mt[1] || '', base[c]]);
    }
    out.sort(function (a, b) {
      var pa = a[0].replace(/^[JZ]/, '0$&').split('-'), pb = b[0].replace(/^[JZ]/, '0$&').split('-');
      return (+pa[0] - +pb[0]) || (+pa[1] - +pb[1]);
    });
    var tb = document.getElementById('bqbTb');
    tb.innerHTML = out.map(function (r) {
      return '<tr><td class="c" title="点击复制">' + r[0] + '</td><td>' + (r[1] || '—') +
        '</td><td>' + (r[2] || '—') + '</td><td class="p">' + (r[3] || 0).toFixed(2) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" style="padding:24px;text-align:center;color:#94a3b8">没有匹配的定额</td></tr>';
    document.getElementById('bqbCnt').textContent = '共 ' + codes.length + ' 条' + (q ? '，匹配 ' + out.length + (out.length >= 300 ? '+' : '') + ' 条' : '') + ' · 安装一至十二册 / 建筑 J / 装修 Z';
    Array.prototype.forEach.call(tb.querySelectorAll('.c'), function (td) {
      td.onclick = function () {
        var t = td.textContent;
        if (navigator.clipboard) navigator.clipboard.writeText(t);
        td.textContent = '已复制 ' + t;
        setTimeout(function () { td.textContent = t; }, 900);
      };
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui);
  else ui();
})();
