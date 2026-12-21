/* ============================================================
 * 装修专业 —— 图纸说明 / 营造做法表 解析器
 * ------------------------------------------------------------
 * 对外接口：
 *   DECO.PARSE.perimeter(text)        规格 → 周长(mm)
 *   DECO.PARSE.spec(text)             图纸说明 → 造价要点
 *   DECO.PARSE.method(text)           做法表文本 → [{part, layers, raw}]
 *   DECO.PARSE.rowsToMethod(rows)     Excel 二维数组 → 做法表结构
 * ============================================================ */
(function () {
  'use strict';

  /* 部位词表（用于识别做法表「部位」列） */
  var PART_WORDS = [
    '地面', '楼面', '楼地面', '地坪', '地面层',
    '踢脚', '踢脚线',
    '内墙', '外墙', '墙面', '墙裙', '柱面', '墙柱面',
    '天棚', '顶棚', '吊顶', '天花',
    '门', '窗', '门窗', '门套', '窗套',
    '台阶', '散水', '坡道', '雨棚', '雨篷',
    '屋面', '女儿墙', '窗台板', '洗漱台', '镜面', '栏杆', '扶手',
    '地台', '墩台', '幕墙', '隔断'
  ];

  /* 房间/空间词（用于把「办公室地面」拆成 房间=办公室 部位=地面） */
  var ROOM_WORDS = [
    '办公室', '会议室', '走廊', '走道', '门厅', '大堂', '电梯厅', '前室',
    '卫生间', '厕所', '盥洗室', '淋浴间', '厨房', '茶水间', '储藏间', '库房',
    '楼梯间', '楼梯', '机房', '设备间', '配电间', '弱电间', '水泵房',
    '地下车库', '车库', '车库坡道', '设备平台', '阳台', '露台', '屋面',
    '标准层', '首层', '一层', '二层', '三层', '地下室', '地上', '室内', '室外',
    '公共部位', '公共区', '办公区', '商业', '营业厅', '诊室', '病房', '教室',
    '宿舍', '餐厅', '报告厅', '多功能厅', '展厅', '门卫', '值班室', '控制室'
  ];

  /* 构造层次关键词（判断一行是不是「做法层次」） */
  var LAYER_HINTS = /厚|砂浆|混凝土|水泥|涂料|瓷砖|地砖|面砖|石材|大理石|花岗岩|石膏板|矿棉板|铝扣板|铝板|龙骨|防水|找平|找坡|垫层|焦渣|自流平|腻子|乳胶漆|真石漆|网格布|界面剂|素水泥浆|地毯|卷材|地板|踢脚|门|窗|玻璃|不锈钢|铝合金|木饰|栏杆|扶手|镜面|台面|百叶|幕墙|夯实|素土|回填|碎石|灰土|炉渣|保温|隔音|涂膜|结晶|打磨|抛光|砂垫层|隔离层|保护层/;

  /* 序号线前缀：1. 1、 (1) ① 一、 */
  var SEQ_RE = /^\s*(?:[\(（]?\d{1,2}(?:[\)）]|[\.、,，](?!\d))|[①②③④⑤⑥⑦⑧⑨⑩]|[一二三四五六七八九十]{1,2}[、\.](?!\d))\s*/;

  /* ---------------- 规格 → 周长 ---------------- */

  function perimeter(text) {
    var s = String(text || '');
    // 800*800 / 800×800 / 800x800 / 800X800
    var m = s.match(/(\d{2,4})\s*[*×xX✕]\s*(\d{2,4})/);
    if (m) {
      var a = parseFloat(m[1]), b = parseFloat(m[2]);
      if (a > 0 && b > 0) return Math.round((a + b) * 2);
    }
    // 周长 1200 / 周长1200mm以内
    var m2 = s.match(/周长\s*(?:为|在|小于|不超过)?\s*(\d{3,4})/);
    if (m2) return parseFloat(m2[1]);
    // 300×600 之类已覆盖；"600*600mm" 也覆盖
    return null;
  }

  /* 从文本提取规格描述（用于项目特征） */
  function specText(text) {
    var s = String(text || '');
    var m = s.match(/(\d{2,4})\s*[*×xX✕]\s*(\d{2,4})\s*(?:mm|毫米)?/);
    if (m) return m[1] + '×' + m[2];
    return '';
  }

  /* ---------------- 图纸说明 → 造价要点 ---------------- */

  var SPEC_TOPICS = [
    { key: 'waterproof', label: '防水做法', re: /防水|防潮|聚氨酯|聚合物水泥|SBS|自粘卷材|涂膜/ },
    { key: 'leveling',   label: '找平找坡', re: /找平|找坡|垫层|焦渣|细石混凝土|自流平/ },
    { key: 'material',   label: '材料要求', re: /地砖|瓷砖|面砖|石材|大理石|花岗岩|铝板|石膏板|矿棉板|铝扣板|涂料|乳胶漆|真石漆|地毯|卷材|地板/ },
    { key: 'door',       label: '门窗要求', re: /防火门|防火窗|铝合金|断桥|木质门|钢质门|玻璃门|百叶|五金|闭门器/ },
    { key: 'ceiling',    label: '吊顶要求', re: /吊顶|天棚|龙骨|矿棉板|铝扣板|石膏板|检修口/ },
    { key: 'general',    label: '其他要求', re: /基层|界面剂|网格布|钢丝网|养护|成品保护|样板|验收/ }
  ];

  function splitSentences(text) {
    return String(text || '')
      .replace(/\r/g, '\n')
      .split(/[。；;\n]+/)
      .map(function (x) { return x.trim(); })
      .filter(function (x) { return x.length >= 4; });
  }

  function spec(text) {
    var sents = splitSentences(text);
    var out = { topics: [], all: sents };
    SPEC_TOPICS.forEach(function (t) {
      var hits = sents.filter(function (x) { return t.re.test(x); });
      if (hits.length) out.topics.push({ key: t.key, label: t.label, items: hits });
    });
    // 汇总：所有命中句拼成一段，供规则引擎扫描
    var joined = out.topics.reduce(function (a, t) { return a + '；' + t.items.join('；'); }, '');
    out.text = joined || sents.join('；');
    return out;
  }

  /* ---------------- 做法表解析 ---------------- */

  function isPartLine(line) {
    var s = line.replace(SEQ_RE, '').trim();
    if (!s || s.length > 40) return false;
    // 含部位词，且不含明显做法特征（厚、砂浆、粘贴…）
    var hasPart = PART_WORDS.some(function (w) { return s.indexOf(w) >= 0; });
    var hasRoom = ROOM_WORDS.some(function (w) { return s.indexOf(w) >= 0; });
    if (!hasPart && !hasRoom) return false;
    if (/\d+\s*(?:厚|mm)/.test(s)) return false;
    return true;
  }

  function normalizePart(line) {
    var s = String(line || '').replace(SEQ_RE, '').trim();
    s = s.replace(/[：:]\s*$/, '').replace(/[：:]\s*/, '：');
    return s;
  }

  /**
   * 解析做法表纯文本
   * 支持三种形态：
   *   A. 部位<TAB>做法1<TAB>做法2（Excel 粘贴）
   *   B. 部位：做法1；做法2（单行）
   *   C. 部位单独一行，下面若干行层次（PDF 提取）
   */
  function method(text) {
    var lines = String(text || '').replace(/\r/g, '\n').split('\n');
    var rows = [];          // { part, layers:[] }
    var cur = null;

    lines.forEach(function (raw) {
      var line = raw.replace(/\u00a0/g, ' ').trim();
      if (!line) return;
      // 表头行跳过
      if (/^(部位|序号|名称|做法|构造|编号|项目)\s*$/.test(line) || /^(部位|项目名称)\s*[|｜\t]/.test(line) && line.length < 20) {
        if (/^部位|^序号|^项目名称/.test(line) && !/\d/.test(line)) return;
      }

      // 形态 A：Tab 分隔
      if (line.indexOf('\t') >= 0) {
        var cells = line.split('\t').map(function (x) { return x.trim(); }).filter(Boolean);
        if (cells.length >= 2 && isPartLine(cells[0])) {
          var layers = cells.slice(1)
            .join('；')
            .split(/[；;]/)
            .map(function (x) { return x.replace(SEQ_RE, '').trim(); })
            .filter(function (x) { return x.length >= 2; });
          if (layers.length) {
            cur = { part: normalizePart(cells[0]), layers: layers, raw: line };
            rows.push(cur);
            return;
          }
        }
      }

      // 形态 B：部位：做法1；做法2
      var mB = line.match(/^(.{2,30}?)[：:]\s*(.+)$/);
      if (mB && isPartLine(mB[1])) {
        var ls = mB[2].split(/[；;]/)
          .map(function (x) { return x.replace(SEQ_RE, '').trim(); })
          .filter(function (x) { return x.length >= 2; });
        if (ls.length) {
          cur = { part: normalizePart(mB[1]), layers: ls, raw: line };
          rows.push(cur);
          return;
        }
      }

      // 形态 B2：部位 + 空格 + 做法（如「踢脚 金属踢脚线150高」「办公室地面 800*800地砖」）
      var mB2 = line.match(/^(\S{2,12})\s+(\S.*)$/);
      if (mB2 && isPartLine(mB2[1]) && LAYER_HINTS.test(mB2[2])) {
        var b2l = mB2[2].split(/[；;]/)
          .map(function (x) { return x.replace(SEQ_RE, '').trim(); })
          .filter(function (x) { return x.length >= 2; });
        if (b2l.length) {
          cur = { part: normalizePart(mB2[1]), layers: b2l, raw: line };
          rows.push(cur);
          return;
        }
      }

      // 形态 C：部位行
      if (isPartLine(line) && !LAYER_HINTS.test(line.replace(PART_WORDS.join('|'), ''))) {
        cur = { part: normalizePart(line), layers: [], raw: line };
        rows.push(cur);
        return;
      }

      // 层次行
      var cleaned = line.replace(SEQ_RE, '').trim();
      if (cleaned.length < 2) return;
      if (!LAYER_HINTS.test(cleaned)) return;
      if (cur) {
        cur.layers.push(cleaned);
      } else {
        // 没有部位，归到「未分类」
        var last = rows[rows.length - 1];
        if (last && last.part === '未分类') last.layers.push(cleaned);
        else rows.push({ part: '未分类', layers: [cleaned], raw: line });
      }
    });

    // 清理空行
    rows = rows.filter(function (r) { return r.layers.length > 0; });
    return rows;
  }

  /**
   * Excel 二维数组 → 做法表结构
   * 约定：第一列部位，其余列做法；或 A部位 B做法（多行同部位）
   */
  function rowsToMethod(rows) {
    if (!rows || !rows.length) return [];
    var out = [];
    var cur = null;
    rows.forEach(function (r, i) {
      if (!r || !r.length) return;
      var c0 = String(r[0] == null ? '' : r[0]).trim();
      var rest = r.slice(1).map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean);
      if (!c0 && !rest.length) return;
      // 表头
      if (i < 3 && /^(部位|序号|项目名称|名称)$/.test(c0)) return;

      if (c0 && isPartLine(c0)) {
        var layers = [];
        rest.forEach(function (x) {
          x.split(/[；;\n]/).forEach(function (y) {
            var v = y.replace(SEQ_RE, '').trim();
            if (v.length >= 2) layers.push(v);
          });
        });
        cur = { part: normalizePart(c0), layers: layers, raw: c0 + ' ' + rest.join(' ') };
        out.push(cur);
      } else if (c0 && LAYER_HINTS.test(c0)) {
        // 部位列为空、做法列有内容 → 归上一部位
        var v0 = c0.replace(SEQ_RE, '').trim();
        if (cur) cur.layers.push(v0);
        else { cur = { part: '未分类', layers: [v0], raw: c0 }; out.push(cur); }
      } else if (!c0 && rest.length && cur) {
        rest.forEach(function (x) { if (LAYER_HINTS.test(x)) cur.layers.push(x.replace(SEQ_RE, '').trim()); });
      }
    });
    return out.filter(function (r) { return r.layers.length > 0; });
  }

  /* ---------------- 部位归类 ---------------- */

  var PART_CLASS = [
    { cls: '楼地面', re: /地面|楼面|地坪/ },
    { cls: '踢脚线', re: /踢脚/ },
    { cls: '天棚',   re: /天棚|顶棚|吊顶|天花/ },
    { cls: '门窗',   re: /门|窗|隔断/ },
    { cls: '墙柱面', re: /墙面|墙裙|柱面|内墙|外墙|幕墙/ },
    { cls: '其他',   re: /台阶|散水|坡道|雨棚|雨篷|栏杆|扶手|窗台|洗漱台|镜面|地台|墩台|口套/ }
  ];

  function classOf(part) {
    var s = String(part || '');
    // 先判门窗（避免"窗台板"被当门窗）
    if (/窗台板|口套|窗套|门套/.test(s)) return '其他';
    for (var i = 0; i < PART_CLASS.length; i++) {
      if (PART_CLASS[i].re.test(s)) return PART_CLASS[i].cls;
    }
    return '';
  }

  /* 部位匹配打分：工程量行 vs 做法表部位 */
  function partScore(qtyName, partName) {
    var q = String(qtyName || ''), p = String(partName || '');
    if (!q || !p) return 0;
    var score = 0;
    // 部位大类一致
    var cq = classOf(q), cp = classOf(p);
    if (cq && cp && cq === cp) score += 30;
    else if (cq && cp) return 0;
    // 房间词命中
    ROOM_WORDS.forEach(function (w) {
      if (q.indexOf(w) >= 0 && p.indexOf(w) >= 0) score += 25;
    });
    // 共同汉字片段（2字以上）
    for (var i = 0; i + 1 < p.length; i++) {
      var frag = p.substr(i, 2);
      if (/[\u4e00-\u9fa5]{2}/.test(frag) && q.indexOf(frag) >= 0) score += 6;
    }
    return score;
  }

  function bestPart(qtyName, methodRows) {
    var best = null, bestScore = 0;
    (methodRows || []).forEach(function (r) {
      var s = partScore(qtyName, r.part);
      if (s > bestScore) { bestScore = s; best = r; }
    });
    return bestScore >= 25 ? { row: best, score: bestScore } : null;
  }

  window.DECO = window.DECO || {};
  window.DECO.PARSE = {
    perimeter: perimeter,
    specText: specText,
    spec: spec,
    method: method,
    rowsToMethod: rowsToMethod,
    classOf: classOf,
    partScore: partScore,
    bestPart: bestPart,
    ROOM_WORDS: ROOM_WORDS,
    PART_WORDS: PART_WORDS
  };
})();
