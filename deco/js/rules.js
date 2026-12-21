/* ============================================================
 * 装修专业智能组价系统 —— 清单/定额匹配规则库
 * ------------------------------------------------------------
 * 规则来源：装修专业识别提示词（2026-12-21）
 * 编码口径：
 *   1-xxx 楼地面      2-xxx 墙柱面      3-xxx 天棚
 *   4-xxx 门窗        5-xxx 油漆涂料    6-xxx 其他
 *   7-xxx 防水（基价库对应 J7-xxx 建筑工程册第7章）
 * ------------------------------------------------------------
 * 结构约定：
 *   mains[]       主材规则，按顺序匹配，先命中先用（顺序敏感）
 *   FLOOR_LAYERS  楼地面公共构造层补充规则（找平/找坡/垫层/防水）
 *   WALL_LAYERS   墙柱面公共构造层补充规则
 * ============================================================ */
(function () {
  'use strict';

  /* ---------------- 周长分档表 ---------------- */

  // 楼地面块料：按瓷砖周长分 7 档
  var FLOOR_TILE_TIERS = [
    { max: 800,      code: '1-50', name: '陶瓷地砖楼地面 周长800mm以内' },
    { max: 1200,     code: '1-51', name: '陶瓷地砖楼地面 周长1200mm以内' },
    { max: 1600,     code: '1-52', name: '陶瓷地砖楼地面 周长1600mm以内' },
    { max: 2000,     code: '1-53', name: '陶瓷地砖楼地面 周长2000mm以内' },
    { max: 2400,     code: '1-54', name: '陶瓷地砖楼地面 周长2400mm以内' },
    { max: 3200,     code: '1-55', name: '陶瓷地砖楼地面 周长3200mm以内' },
    { max: Infinity, code: '1-56', name: '陶瓷地砖楼地面 周长3200mm以外' }
  ];

  // 墙柱面块料：按瓷砖周长分档
  var WALL_TILE_TIERS = [
    { max: 2000,     code: '2-234', name: '墙面镶贴块料 面砖 水泥砂浆粘贴 周长2000mm以内' },
    { max: 2400,     code: '2-235', name: '墙面镶贴块料 面砖 水泥砂浆粘贴 周长2400mm以内' },
    { max: Infinity, code: '2-236', name: '墙面镶贴块料 面砖 水泥砂浆粘贴 周长3200mm以内' }
  ];

  /* ---------------- 楼地面公共构造层 ---------------- */

  var FLOOR_LAYERS = [
    // 顺序敏感：配筋细石混凝土必须先于「细石混凝土找平」判断
    {
      re: /细石混凝土[^。；\n]{0,14}(?:内配|配|加|ф|Ф|Φ|ø)[^。；\n]{0,10}钢筋|配筋细石混凝土|细石混凝土[^。；\n]{0,6}(?:Ф|Φ|ø)@/i,
      items: [
        { code: '1-305', name: '在硬基层上现浇有筋细石混凝土找平层(厚度40mm)', unit: 'm2' },
        { code: '1-306', name: '在硬基层上现浇细石混凝土找平层(每增减5mm厚)', unit: 'm2', adjustable: true }
      ]
    },
    {
      re: /细石混凝土[^。；\n]{0,6}(?:找坡|找平)/,
      items: [
        { code: '1-304', name: '找平层 细石混凝土硬基层上 无筋厚度30mm', unit: 'm2' },
        { code: '1-306', name: '在硬基层上现浇细石混凝土找平层(每增减5mm厚)', unit: 'm2', adjustable: true }
      ]
    },
    {
      re: /水泥砂浆找平/,
      items: [{ code: '1-299', name: '找平层 水泥砂浆1:3 在混凝土或硬基层上 厚度20mm', unit: 'm2' }]
    },
    {
      re: /水泥基自流平找平/,
      items: [
        { code: '1-7', name: '自流平地面制作(面层4mm厚)', unit: 'm2' },
        { code: '1-8', name: '自流平地面制作(每增减1mm)', unit: 'm2', adjustable: true }
      ]
    },
    {
      re: /白灰焦渣/,
      items: [{ code: '1-274', name: '垫层 白灰焦渣1:3', unit: 'm3' }]
    },
    {
      re: /水泥焦渣/,
      items: [{ code: '1-275', name: '垫层 水泥焦渣1:6', unit: 'm3' }]
    },
    {
      re: /合成高分子防水|聚合物水泥防水|聚氨酯防水|防水涂料|防水层/,
      items: [
        { code: '7-58', name: '聚合物水泥防水涂料 1.0mm厚 平面', unit: 'm2' },
        { code: '7-60', name: '聚合物水泥防水涂料 每增减0.5mm厚 平面', unit: 'm2', adjustable: true }
      ]
    }
  ];

  /* ---------------- 墙柱面公共构造层 ---------------- */

  var WALL_LAYERS = [
    {
      re: /合成高分子防水|聚合物水泥防水|防水涂料/,
      items: [
        { code: '7-58', name: '聚合物水泥防水涂料 1.0mm厚 平面', unit: 'm2' },
        { code: '7-60', name: '聚合物水泥防水涂料 每增减0.5mm厚 平面', unit: 'm2', adjustable: true }
      ]
    },
    {
      re: /挂钢丝网|贴玻纤网格布|复合耐碱网布|玻纤网格布/,
      items: [{ code: '2-109', name: '墙面贴玻纤网格布、挂钢丝网 贴玻纤网格布', unit: 'm2' }]
    },
    {
      re: /水泥砂浆找平|水泥砂浆抹灰/,
      items: [{ code: '2-21', name: '砌块内墙面 涂TG胶浆、TG砂浆7mm M5干拌抹灰砂浆13mm M20干拌抹灰砂浆5mm', unit: 'm2' }]
    },
    {
      re: /界面剂|素水泥浆/,
      items: [{ code: '2-112', name: '墙面刷界面剂 加气混凝土面轻质墙体', unit: 'm2' }]
    }
  ];

  /* ---------------- 主材规则 ---------------- */

  var MAINS = [

    /* ========== 楼地面 ========== */
    {
      id: 'floor-ceramic', part: '楼地面',
      keys: ['地砖', '瓷砖', '防滑砖', '防滑地砖', '防滑瓷砖', '玻化砖', '抛光砖', '通体砖'],
      notKeys: ['踢脚', '墙面', '墙裙', '墙砖', '外墙'],
      list: { code: '011102003', name: '块料楼地面', unit: 'm2' },
      tiers: FLOOR_TILE_TIERS, tierBy: 'perimeter',
      layers: FLOOR_LAYERS,
      mat: { key: 'tile_floor', name: '陶瓷地砖', unit: 'm2' },
      feat: function (t) { return '面层：' + (t.tileSpec ? t.tileSpec + ' ' : '') + '陶瓷地砖，水泥砂浆粘贴；找平/找坡/防水按图纸做法另计'; }
    },
    {
      id: 'floor-pvc', part: '楼地面',
      keys: ['PVC卷材', 'PVC地胶', '地胶', '橡胶地板', '橡胶卷材', '石塑地板', 'SPC地板', '塑胶地板', '橡塑'],
      notKeys: ['踢脚'],
      list: { code: '011103002', name: '橡塑卷材楼地面', unit: 'm2' },
      quota: [{ code: '1-84', name: '橡塑面层 塑料卷材', unit: 'm2' }],
      layers: FLOOR_LAYERS,
      mat: { key: 'pvc_floor', name: 'PVC/橡胶卷材', unit: 'm2' },
      feat: function () { return '面层：PVC/橡胶卷材，专用胶粘剂粘贴；含基层清理、打磨'; }
    },
    {
      id: 'floor-epoxy', part: '楼地面',
      keys: ['环氧自流平', '自流坪', '耐磨环氧砂浆', '环氧砂浆', '防酸碱腐蚀耐磨环氧砂浆'],
      notKeys: ['水泥基', '踢脚', '墙面'],
      list: { code: '011101003', name: '自流平楼地面', unit: 'm2' },
      quota: [
        { code: '1-7', name: '自流平地面制作(面层4mm厚)', unit: 'm2' },
        { code: '1-8', name: '自流平地面制作(每增减1mm)', unit: 'm2', adjustable: true }
      ],
      layers: FLOOR_LAYERS,
      mat: { key: 'epoxy', name: '环氧自流平材料', unit: 'm2' },
      feat: function () { return '面层：环氧自流平，厚度按设计；含基层处理、底涂、中涂、面涂'; }
    },
    {
      id: 'floor-cement-self', part: '楼地面',
      keys: ['水泥基自流平'],
      notKeys: ['踢脚'],
      list: { code: '011101001', name: '水泥砂浆楼地面', unit: 'm2' },
      quota: [
        { code: '1-7', name: '自流平地面制作(面层4mm厚)', unit: 'm2' },
        { code: '1-8', name: '自流平地面制作(每增减1mm)', unit: 'm2', adjustable: true }
      ],
      layers: FLOOR_LAYERS,
      mat: { key: 'cement_self', name: '水泥基自流平材料', unit: 'm2' },
      feat: function () { return '面层：水泥基自流平，厚度按设计；含基层处理、界面剂'; }
    },
    {
      id: 'floor-carpet', part: '楼地面',
      keys: ['地毯', '块毯', '满铺毯'],
      list: { code: '011104001', name: '地毯楼地面', unit: 'm2' },
      quota: [{ code: '1-88', name: '地面铺设化纤地毯(不固定)', unit: 'm2' }],
      layers: FLOOR_LAYERS,
      mat: { key: 'carpet', name: '化纤地毯', unit: 'm2' },
      feat: function () { return '面层：化纤地毯，不固定铺设；含裁边、拼缝'; }
    },
    {
      id: 'floor-raised', part: '楼地面',
      keys: ['架空地板', '防静电地板', '防静电活动地板', '网络地板', 'OA地板'],
      list: { code: '011109001', name: '架空地板', unit: 'm2' },
      quota: [{ code: '1-118', name: '防静电活动地板 铝质', unit: 'm2' }],
      layers: FLOOR_LAYERS,
      mat: { key: 'raised_floor', name: '防静电活动地板', unit: 'm2' },
      feat: function () { return '面层：铝质防静电活动地板，含支架、横梁、收边'; }
    },

    /* ========== 踢脚线 ========== */
    {
      id: 'skirting-cement', part: '踢脚线',
      keys: ['水泥砂浆踢脚', '环氧涂料踢脚', '涂料踢脚'],
      list: { code: '011105001', name: '水泥砂浆踢脚线', unit: 'm' },
      quota: [{ code: '2-1', name: '砖内墙面 1:3水泥砂浆13mm 1:2.5水泥砂浆7mm', unit: 'm2' }],
      mat: { key: 'mortar', name: '水泥砂浆', unit: 'm2' },
      feat: function () { return '踢脚线高度按设计；1:3水泥砂浆打底13mm，1:2.5水泥砂浆面层7mm'; }
    },
    {
      id: 'skirting-metal', part: '踢脚线',
      keys: ['不锈钢踢脚', '铝板踢脚', '铝合金踢脚', '金属踢脚'],
      list: { code: '011105006', name: '金属踢脚线', unit: 'm' },
      quota: [{ code: '1-156', name: '金属板踢脚线', unit: 'm2' }],
      mat: { key: 'metal_skirt', name: '不锈钢/铝板踢脚线', unit: 'm2' },
      feat: function () { return '踢脚线：金属板成品，含固定卡件、阴阳角配件'; }
    },
    {
      id: 'skirting-plastic', part: '踢脚线',
      keys: ['橡胶踢脚', '地胶踢脚', 'PVC踢脚', '塑料踢脚'],
      list: { code: '011105004', name: '塑料板踢脚线', unit: 'm' },
      quota: [{ code: '1-84', name: '橡塑面层 塑料卷材', unit: 'm2' }],
      extraQuota: [{
        re: /安装配套龙骨|固定卡扣|阴阳角配件/,
        code: '1-147', name: '塑料板踢脚线 装配式', unit: 'm2'
      }],
      mat: { key: 'plastic_skirt', name: 'PVC/橡胶踢脚线', unit: 'm2' },
      feat: function () { return '踢脚线：PVC/橡胶成品，粘贴或装配式安装'; }
    },
    {
      id: 'skirting-tile', part: '踢脚线',
      keys: ['瓷砖踢脚', '地砖踢脚', '块料踢脚'],
      list: { code: '011105003', name: '块料踢脚线', unit: 'm' },
      quota: [{ code: '1-143', name: '踢脚线 陶瓷地砖', unit: 'm2' }],
      mat: { key: 'tile_skirt', name: '陶瓷地砖踢脚线', unit: 'm2' },
      feat: function () { return '踢脚线：陶瓷地砖，水泥砂浆粘贴；高度按设计'; }
    },
    {
      id: 'skirting-stone', part: '踢脚线',
      keys: ['大理石踢脚', '花岗岩踢脚', '石材踢脚'],
      list: { code: '011105002', name: '石材踢脚线', unit: 'm' },
      quota: [
        { code: '1-131', name: '直线形踢脚线 大理石 水泥砂浆', unit: 'm2', when: /大理石/ },
        { code: '1-133', name: '直线形踢脚线 花岗岩 水泥砂浆', unit: 'm2', when: /花岗岩/ }
      ],
      mat: { key: 'stone_skirt', name: '石材踢脚线', unit: 'm2' },
      feat: function () { return '踢脚线：石材，水泥砂浆粘贴；含磨边、倒角'; }
    },

    /* ========== 墙柱面 ========== */
    {
      id: 'wall-drywall', part: '墙柱面',
      quotaMode: 'stack',
      keys: ['轻钢龙骨纸面石膏板墙', '轻钢龙骨墙', '轻钢龙骨石膏板隔墙', '轻钢龙骨隔墙',
        '纸面石膏板隔墙', '石膏板隔墙', '轻钢龙骨石膏板', '轻钢龙骨'],
      notKeys: ['吊顶', '天棚', '顶棚'],
      list: { code: '011207001', name: '轻质隔墙', unit: 'm2' },
      quota: [
        { code: '2-324', name: '玻璃棉毡隔离层', unit: 'm2', when: /岩棉|玻璃棉|保温棉|填充/ },
        { code: '2-320', name: '轻钢龙骨 中距竖603mm 横1500mm以内', unit: 'm2' },
        { code: '2-342', name: '石膏板墙面', unit: 'm2' }
      ],
      mat: { key: 'drywall', name: '纸面石膏板隔墙', unit: 'm2' },
      feat: function () { return '龙骨：轻钢龙骨竖603横1500以内；面板：纸面石膏板（双层时另计）；填充：岩棉'; }
    },
    {
      id: 'wall-paint', part: '墙柱面',
      keys: ['无机涂料', '涂料墙面', '乳胶漆墙面', '内墙涂料', '防霉涂料'],
      notKeys: ['顶棚', '天棚', '外墙'],
      list: { code: '011404001', name: '墙面喷刷涂料', unit: 'm2' },
      quota: [{ code: '5-200', name: '抹灰面油漆 乳胶漆 室内 墙面 二遍', unit: 'm2' }],
      layers: WALL_LAYERS,
      mat: { key: 'paint_wall', name: '无机涂料', unit: 'm2' },
      feat: function () { return '面层：无机涂料，涂饰底层一遍、面层一遍；含基层处理、找平、网格布'; }
    },
    {
      id: 'wall-follow-plaster', part: '墙柱面',
      keys: ['随砌随抹'],
      list: { code: '011201001', name: '墙、柱面一般抹灰', unit: 'm2' },
      quota: [{ code: '2-1', name: '砖内墙面 1:3水泥砂浆13mm 1:2.5水泥砂浆7mm', unit: 'm2' }],
      mat: { key: 'mortar', name: '水泥砂浆', unit: 'm2' },
      feat: function () { return '随砌随抹：砌体表面随砌随抹水泥砂浆，13+7mm'; }
    },
    {
      id: 'wall-tile', part: '墙柱面',
      keys: ['瓷砖墙面', '瓷砖墙', '墙砖', '面砖墙面', '内墙瓷砖', '块料墙面', '瓷砖'],
      notKeys: ['踢脚', '地面', '楼面', '地砖'],
      list: { code: '011203003', name: '块料墙、柱面', unit: 'm2' },
      tiers: WALL_TILE_TIERS, tierBy: 'perimeter',
      dryHang: {
        re: /干挂瓷砖|不锈钢挂件|轻钢龙骨挂件|干挂/,
        items: [
          { code: '2-245', name: '墙面型钢龙骨干挂面砖(面砖1200×1000)', unit: 'm2' },
          { code: '2-182', name: '墙面钢骨架制作安装', unit: 't' }
        ]
      },
      layers: WALL_LAYERS,
      mat: { key: 'tile_wall', name: '墙面瓷砖', unit: 'm2' },
      feat: function (t) { return '面层：' + (t.tileSpec ? t.tileSpec + ' ' : '') + '瓷砖，水泥砂浆粘贴（干挂时另计钢骨架）；找平/防水按图纸做法另计'; }
    },
    {
      id: 'wall-panel', part: '墙柱面',
      keys: ['铝板墙面', '木饰板', '木饰面', '铝方通墙面', '铝合金装饰板', '装饰板墙面'],
      list: { code: '011205001', name: '墙、柱面装饰板', unit: 'm2' },
      quota: [{ code: '2-345', name: '铝合金装饰板墙面', unit: 'm2' }],
      extraQuota: [{
        re: /镀锌角钢挂件|镀锌钢方通|骨架|龙骨/,
        code: '2-182', name: '墙面钢骨架制作安装', unit: 't'
      }],
      mat: { key: 'alu_panel', name: '铝板/木饰面板', unit: 'm2' },
      feat: function () { return '面层：铝合金装饰板/木饰面板；含钢骨架、挂件'; }
    },
    {
      id: 'wall-stone', part: '墙柱面',
      keys: ['石材墙面', '大理石墙面', '花岗岩墙面', '石材干挂'],
      list: { code: '011203001', name: '石材墙、柱面', unit: 'm2' },
      quota: [{ code: '2-182', name: '墙面钢骨架制作安装', unit: 't' }],
      mat: { key: 'stone_wall', name: '石材（大理石/花岗岩）', unit: 'm2' },
      feat: function () { return '面层：石材干挂；含钢骨架、不锈钢挂件、开槽磨边'; }
    },
    {
      id: 'wall-curtain', part: '墙柱面',
      keys: ['铝板幕墙', '铝板外墙', '铝单板', '铝板'],
      notKeys: ['墙面装饰板', '踢脚', '吊顶', '天棚', '口套'],
      list: { code: '011206003', name: '构件式金属板幕墙', unit: 'm2' },
      quota: [
        { code: '2-425', name: '铝板幕墙 铝板', unit: 'm2' },
        { code: '2-182', name: '墙面钢骨架制作安装', unit: 't' }
      ],
      mat: { key: 'alu_curtain', name: '铝单板幕墙', unit: 'm2' },
      feat: function () { return '幕墙：铝单板，含钢骨架、挂件、打胶、收边'; }
    },

    /* ========== 天棚 ========== */
    {
      id: 'ceil-paint', part: '天棚',
      keys: ['无机涂料顶棚', '涂料顶棚', '顶棚涂料', '天棚涂料', '顶棚', '天棚'],
      notKeys: ['吊顶', '铝扣板', '矿棉板', '石膏板', '铝方通', '龙骨'],
      list: { code: '011404002', name: '天棚喷刷涂料', unit: 'm2' },
      quota: [{ code: '5-201', name: '抹灰面油漆 乳胶漆 室内 天棚面 二遍', unit: 'm2' }],
      mat: { key: 'paint_ceil', name: '无机涂料', unit: 'm2' },
      feat: function () { return '天棚面：无机涂料二遍；含基层处理、腻子'; }
    },
    {
      id: 'ceil-suspend', part: '天棚',
      quotaMode: 'stack',
      keys: ['铝扣板', '矿棉板', '铝方通', '轻钢龙骨石膏板', '轻钢龙骨防水石膏板', '防水石膏板', '石膏板吊顶', '铝合金穿孔铝蜂窝彩钢板', '铝蜂窝彩钢板', '吊顶'],
      list: { code: '011302001', name: '平面吊顶天棚', unit: 'm2' },
      quota: [
        { code: '3-113', name: '平面、跌级天棚 矿棉板天棚面层 搁在龙骨上', unit: 'm2', when: /矿棉板/ },
        { code: '3-145', name: '平面、跌级天棚 方形铝扣板天棚 300*300', unit: 'm2', when: /铝扣板/ },
        { code: '3-116', name: '平面、跌级天棚 石膏板天棚面层 安在U形轻钢龙骨上', unit: 'm2', when: /石膏板/ },
        { code: '3-136', name: '平面、跌级天棚 铝蜂窝彩钢板吊顶', unit: 'm2', when: /铝蜂窝彩钢板/ },
        { code: '3-43', name: '平面、跌级天棚 装配式U形轻钢天棚龙骨(不上人型) 面层规格600*600mm 平面', unit: 'm2', when: /主龙骨|次龙骨|轻钢龙骨|龙骨/ }
      ],
      mat: { key: 'ceil_board', name: '吊顶面板', unit: 'm2' },
      feat: function (t) { return '吊顶面层：' + (t.tileSpec || '面板') + '；含U形轻钢龙骨、吊杆、收边'; }
    },

    /* ========== 门窗 ========== */
    {
      id: 'door-fire', part: '门窗',
      keys: ['防火门', '钢质防火门', '木质防火门'],
      list: { code: '010802004', name: '钢质防火门', unit: 'm2' },
      quota: [{ code: '4-48', name: '钢质防火门安装', unit: 'm2' }],
      mat: { key: 'door_fire', name: '钢质防火门', unit: 'm2' },
      feat: function () { return '钢质防火门，耐火极限按设计（甲/乙/丙级）；含闭门器、顺序器、五金'; }
    },
    {
      id: 'door-wood', part: '门窗',
      keys: ['木质门', '木门', '成品木门'],
      notKeys: ['防火'],
      list: { code: '010801002', name: '木质门带套', unit: 'm2' },
      quota: [{ code: '4-1', name: '成品木门扇安装', unit: 'm2' }],
      mat: { key: 'door_wood', name: '成品木门', unit: 'm2' },
      feat: function () { return '成品木门带门套；含合页、锁具、门吸等五金'; }
    },
    {
      id: 'door-steel', part: '门窗',
      keys: ['钢门', '钢质门', '防盗门', '钢质防盗门'],
      notKeys: ['防火'],
      list: { code: '010802003', name: '防盗门', unit: 'm2' },
      quota: [{ code: '4-44', name: '钢质防盗门安装', unit: 'm2' }],
      mat: { key: 'door_steel', name: '钢质防盗门', unit: 'm2' },
      feat: function () { return '钢质防盗门；含门框、门扇、锁具、五金'; }
    },
    {
      id: 'door-alu', part: '门窗',
      keys: ['铝合金门', '镁铝合金门', '断桥铝合金门', '断桥隔热铝合金', '铝合金平开'],
      notKeys: ['窗'],
      list: { code: '010801002', name: '木质门带套', unit: 'm2' },
      listWhen: [{ re: /断桥/, list: { code: '010802001', name: '金属(塑钢)门', unit: 'm2' } }],
      quota: [
        { code: '4-36', name: '断桥隔热铝合金平开门制作、安装', unit: 'm2', when: /断桥/ },
        { code: '4-30', name: '铝合金平开门(成品)安装', unit: 'm2' }
      ],
      mat: { key: 'door_alu', name: '铝合金门', unit: 'm2' },
      feat: function () { return '铝合金（断桥）平开门，成品安装；含五金、玻璃'; }
    },
    {
      id: 'door-glass', part: '门窗',
      keys: ['玻璃门', '钢化玻璃门', '全玻门'],
      list: { code: '010805004', name: '全玻自由门', unit: 'm2' },
      quota: [{ code: '4-112', name: '无框全玻门安装', unit: 'm2' }],
      mat: { key: 'door_glass', name: '钢化玻璃门', unit: 'm2' },
      feat: function () { return '无框全玻门，12mm钢化玻璃；含地弹簧、上下夹、拉手'; }
    },
    {
      id: 'window-alu', part: '门窗',
      keys: ['普通窗', '铝合金窗', '断桥铝合金窗', '塑钢窗', '窗'],
      notKeys: ['防火', '百叶', '窗帘', '窗台板', '窗套'],
      list: { code: '010807001', name: '金属(塑钢)窗', unit: 'm2' },
      quota: [
        { code: '4-171', name: '断桥隔热铝合金平开窗制作、安装', unit: 'm2', when: /断桥/ },
        { code: '4-165', name: '铝合金窗 铝合金平开窗安装', unit: 'm2' }
      ],
      mat: { key: 'win_alu', name: '铝合金（断桥）窗', unit: 'm2' },
      feat: function () { return '断桥铝合金平开窗；含型材、玻璃、五金、密封胶'; }
    },
    {
      id: 'window-fire', part: '门窗',
      keys: ['防火窗'],
      list: { code: '010807002', name: '金属防火窗', unit: 'm2' },
      quota: [{ code: '4-174', name: '乙级防火窗', unit: 'm2' }],
      mat: { key: 'win_fire', name: '防火窗', unit: 'm2' },
      feat: function () { return '乙级防火窗，耐火极限按设计；含五金、玻璃'; }
    },
    {
      id: 'window-louver', part: '门窗',
      keys: ['百叶窗', '金属百叶'],
      list: { code: '010807003', name: '金属百叶窗', unit: 'm2' },
      quota: [{ code: '4-167', name: '铝合金窗 铝合金百叶窗安装', unit: 'm2' }],
      mat: { key: 'win_louver', name: '铝合金百叶窗', unit: 'm2' },
      feat: function () { return '铝合金百叶窗；含框、叶片、五金'; }
    },
    {
      id: 'partition-glass', part: '门窗',
      keys: ['玻璃隔断'],
      list: { code: '011207003', name: '成品隔断', unit: 'm2' },
      quota: [{ code: '2-376', name: '全玻璃隔断 钢化玻璃', unit: 'm2' }],
      mat: { key: 'glass_partition', name: '钢化玻璃隔断', unit: 'm2' },
      feat: function () { return '全玻璃隔断，钢化玻璃；含边框、五金、打胶'; }
    },

    /* ========== 其他 ========== */
    {
      id: 'platform', part: '其他',
      keys: ['地台', '卫生间墩台', '卫生间地台', '墩台'],
      list: { code: '011101001', name: '水泥砂浆楼地面', unit: 'm2' },
      quota: [{ code: '3-2', name: '页岩标砖基础 干拌砌筑砂浆', unit: 'm3' }],
      mat: { key: 'brick', name: '页岩标砖', unit: 'm3' },
      feat: function () { return '地台：页岩标砖砌筑，干拌砌筑砂浆；表面另做面层'; }
    },
    {
      id: 'washbasin', part: '其他',
      keys: ['洗漱台', '大理石洗漱台', '人造石台面', '洗手台'],
      list: { code: '011505001', name: '洗漱台', unit: 'm2' },
      quota: [{ code: '6-157', name: '大理石洗漱台', unit: 'm2' }],
      mat: { key: 'washbasin', name: '大理石/人造石台面', unit: 'm2' },
      feat: function () { return '洗漱台：大理石/人造石台面；含支架、开孔、磨边'; }
    },
    {
      id: 'mirror', part: '其他',
      keys: ['银镜', '镜面玻璃', '镜面'],
      list: { code: '011505003', name: '镜面玻璃', unit: 'm2' },
      quota: [{ code: '6-130', name: '镜面玻璃 1m2以外 带框', unit: 'm2' }],
      mat: { key: 'mirror', name: '银镜', unit: 'm2' },
      feat: function () { return '镜面玻璃，带框安装；含基层板、边框、打胶'; }
    },
    {
      id: 'railing', part: '其他',
      keys: ['栏杆', '扶手', '栏板'],
      list: { code: '011503001', name: '带扶手的栏杆、栏板', unit: 'm' },
      quota: [{ code: '1-188', name: '不锈钢管栏杆 直线形 竖条式', unit: 'm' }],
      mat: { key: 'railing', name: '不锈钢栏杆', unit: 'm' },
      feat: function () { return '不锈钢管栏杆，直线形竖条式；高度按设计；含预埋件、扶手'; }
    },
    {
      id: 'door-casing', part: '其他',
      keys: ['不锈钢口套', '电梯口套', '门套', '窗套'],
      list: { code: '010808004', name: '成品门窗套', unit: 'm2' },
      quota: [{ code: '4-200', name: '不锈钢窗套', unit: 'm2' }],
      mat: { key: 'casing', name: '不锈钢口套', unit: 'm2' },
      feat: function () { return '不锈钢口套；含基层板、折边、打胶'; }
    },
    {
      id: 'windowsill', part: '其他',
      keys: ['窗台板', '人造石窗台板', '石材窗台板', '大理石窗台板'],
      list: { code: '010809001', name: '窗台板', unit: 'm2' },
      quota: [{ code: '4-233', name: '窗台板(厚度25mm) 大理石', unit: 'm2' }],
      mat: { key: 'windowsill', name: '石材窗台板', unit: 'm2' },
      feat: function () { return '石材窗台板，厚25mm；含磨边、倒角、打胶'; }
    },
    {
      id: 'metal-sill', part: '其他',
      keys: ['披水板', '金属窗台板'],
      list: { code: '010809001', name: '窗台板', unit: 'm2' },
      quota: [{ code: '4-235', name: '铝合金披水/窗台板', unit: 'm' }],
      mat: { key: 'metal_sill', name: '铝合金披水板', unit: 'm' },
      feat: function () { return '铝合金披水板/金属窗台板；含折边、固定、打胶'; }
    },
    {
      id: 'exterior-paint', part: '外墙',
      quotaMode: 'stack',
      keys: ['外墙涂料', '真石漆', '外墙乳胶漆', '外墙漆'],
      list: { code: '011403001', name: '抹灰面油漆', unit: 'm2' },
      quota: [
        { code: '5-218', name: '抹灰面油漆 外墙真石漆 胶带条分格', unit: 'm2', when: /真石漆/ },
        { code: '5-243', name: '抹灰面外墙喷丙烯酸有光外用乳胶漆', unit: 'm2', when: /乳胶漆|涂料/ },
        { code: '5-281', name: '喷(刷)刮涂料 刮腻子 墙面 满刮二遍', unit: 'm2', when: /腻子/ }
      ],
      mat: { key: 'paint_ext', name: '外墙涂料', unit: 'm2' },
      feat: function () { return '外墙：真石漆/乳胶漆，含腻子、底漆、分格'; }
    },
    {
      id: 'canopy', part: '其他',
      keys: ['雨棚', '雨篷', '玻璃雨棚'],
      list: { code: '011506001', name: '装饰板雨篷', unit: 'm2' },
      quota: [{ code: '6-141', name: '雨篷 夹胶玻璃简支式(点支式)', unit: 'm2' }],
      mat: { key: 'canopy', name: '夹胶玻璃', unit: 'm2' },
      feat: function () { return '玻璃雨棚，夹胶玻璃简支式/点支式；含钢骨架、驳接件'; }
    },
    {
      id: 'steps', part: '其他',
      quotaMode: 'stack',
      keys: ['台阶'],
      list: { code: '010502032', name: '台阶', unit: 'm2' },
      quota: [
        { code: '1-254', name: '台阶 花岗岩 水泥砂浆', unit: 'm2' },
        { code: '2-157', name: '装饰抹灰厚度增减及分格嵌缝 墙面 每增减一道素水泥浆 无108胶', unit: 'm2' }
      ],
      mat: { key: 'granite', name: '花岗岩', unit: 'm2' },
      feat: function () { return '台阶：花岗岩面层，水泥砂浆结合层'; }
    },
    {
      id: 'apron', part: '其他',
      quotaMode: 'stack',
      keys: ['散水', '坡道'],
      list: { code: '010502029', name: '散水', unit: 'm2' },
      listWhen: [{ re: /坡道/, list: { code: '010502031', name: '坡道', unit: 'm2' } }],
      quota: [
        { code: '1-35', name: '花岗岩楼地面 周长3200mm以内 单色', unit: 'm2' },
        { code: '2-157', name: '装饰抹灰厚度增减及分格嵌缝 墙面 每增减一道素水泥浆 无108胶', unit: 'm2' }
      ],
      mat: { key: 'granite', name: '花岗岩', unit: 'm2' },
      feat: function () { return '散水/坡道：花岗岩面层；含垫层、伸缩缝'; }
    }
  ];

  /* ---------------- 定额名称/单位补全表 ---------------- */
  // 用于输出时统一显示名称（部分规则只给了编码）
  var QUOTA_META = {
    '1-50':  ['陶瓷地砖楼地面 周长800mm以内', 'm2'],
    '1-51':  ['陶瓷地砖楼地面 周长1200mm以内', 'm2'],
    '1-52':  ['陶瓷地砖楼地面 周长1600mm以内', 'm2'],
    '1-53':  ['陶瓷地砖楼地面 周长2000mm以内', 'm2'],
    '1-54':  ['陶瓷地砖楼地面 周长2400mm以内', 'm2'],
    '1-55':  ['陶瓷地砖楼地面 周长3200mm以内', 'm2'],
    '1-56':  ['陶瓷地砖楼地面 周长3200mm以外', 'm2'],
    '1-7':   ['自流平地面制作(面层4mm厚)', 'm2'],
    '1-8':   ['自流平地面制作(每增减1mm)', 'm2'],
    '1-35':  ['花岗岩楼地面 周长3200mm以内 单色', 'm2'],
    '1-84':  ['橡塑面层 塑料卷材', 'm2'],
    '1-88':  ['地面铺设化纤地毯(不固定)', 'm2'],
    '1-118': ['防静电活动地板 铝质', 'm2'],
    '1-131': ['直线形踢脚线 大理石 水泥砂浆', 'm2'],
    '1-133': ['直线形踢脚线 花岗岩 水泥砂浆', 'm2'],
    '1-143': ['踢脚线 陶瓷地砖', 'm2'],
    '1-147': ['塑料板踢脚线 装配式', 'm2'],
    '1-156': ['金属板踢脚线', 'm2'],
    '1-188': ['不锈钢管栏杆 直线形 竖条式', 'm'],
    '1-254': ['台阶 花岗岩 水泥砂浆', 'm2'],
    '1-274': ['垫层 白灰焦渣1:3', 'm3'],
    '1-275': ['垫层 水泥焦渣1:6', 'm3'],
    '1-299': ['找平层 水泥砂浆1:3 在混凝土或硬基层上 厚度20mm', 'm2'],
    '1-304': ['找平层 细石混凝土硬基层上 无筋厚度30mm', 'm2'],
    '1-305': ['在硬基层上现浇有筋细石混凝土找平层(厚度40mm)', 'm2'],
    '1-306': ['在硬基层上现浇细石混凝土找平层(每增减5mm厚)', 'm2'],
    '2-1':   ['砖内墙面 1:3水泥砂浆13mm 1:2.5水泥砂浆7mm', 'm2'],
    '2-21':  ['砌块内墙面 涂TG胶浆、TG砂浆7mm M5干拌抹灰砂浆13mm M20干拌抹灰砂浆5mm', 'm2'],
    '2-109': ['墙面贴玻纤网格布、挂钢丝网 贴玻纤网格布', 'm2'],
    '2-112': ['墙面刷界面剂 加气混凝土面轻质墙体', 'm2'],
    '2-157': ['装饰抹灰厚度增减及分格嵌缝 墙面 每增减一道素水泥浆 无108胶', 'm2'],
    '2-182': ['墙面钢骨架制作安装', 't'],
    '2-234': ['墙面镶贴块料 面砖 水泥砂浆粘贴 周长2000mm以内', 'm2'],
    '2-235': ['墙面镶贴块料 面砖 水泥砂浆粘贴 周长2400mm以内', 'm2'],
    '2-236': ['墙面镶贴块料 面砖 水泥砂浆粘贴 周长3200mm以内', 'm2'],
    '2-245': ['墙面型钢龙骨干挂面砖(面砖1200×1000)', 'm2'],
    '2-320': ['轻钢龙骨 中距竖603mm 横1500mm以内', 'm2'],
    '2-324': ['玻璃棉毡隔离层', 'm2'],
    '2-342': ['石膏板墙面', 'm2'],
    '2-345': ['铝合金装饰板墙面', 'm2'],
    '2-376': ['全玻璃隔断 钢化玻璃', 'm2'],
    '2-425': ['铝板幕墙 铝板', 'm2'],
    '3-2':   ['页岩标砖基础 干拌砌筑砂浆', 'm3'],
    '3-34':  ['平面、跌级天棚 装配式U形轻钢天棚龙骨(不上人型) 面层规格600*600mm 平面', 'm2'],
    '3-43':  ['平面、跌级天棚 装配式U形轻钢天棚龙骨(不上人型) 面层规格600*600mm 平面', 'm2'],
    '3-113': ['平面、跌级天棚 矿棉板天棚面层 搁在龙骨上', 'm2'],
    '3-116': ['平面、跌级天棚 石膏板天棚面层 安在U形轻钢龙骨上', 'm2'],
    '3-136': ['平面、跌级天棚 铝蜂窝彩钢板吊顶', 'm2'],
    '3-145': ['平面、跌级天棚 方形铝扣板天棚 300*300', 'm2'],
    '4-1':   ['成品木门扇安装', 'm2'],
    '4-30':  ['铝合金平开门(成品)安装', 'm2'],
    '4-36':  ['断桥隔热铝合金平开门制作、安装', 'm2'],
    '4-44':  ['钢质防盗门安装', 'm2'],
    '4-48':  ['钢质防火门安装', 'm2'],
    '4-112': ['无框全玻门安装', 'm2'],
    '4-165': ['铝合金窗 铝合金平开窗安装', 'm2'],
    '4-167': ['铝合金窗 铝合金百叶窗安装', 'm2'],
    '4-171': ['断桥隔热铝合金平开窗制作、安装', 'm2'],
    '4-174': ['乙级防火窗', 'm2'],
    '4-200': ['不锈钢窗套', 'm2'],
    '4-233': ['窗台板(厚度25mm) 大理石', 'm2'],
    '4-235': ['铝合金披水板/金属窗台板', 'm'],
    '5-200': ['抹灰面油漆 乳胶漆 室内 墙面 二遍', 'm2'],
    '5-201': ['抹灰面油漆 乳胶漆 室内 天棚面 二遍', 'm2'],
    '5-218': ['抹灰面油漆 外墙真石漆 胶带条分格', 'm2'],
    '5-243': ['抹灰面外墙喷丙烯酸有光外用乳胶漆', 'm2'],
    '5-281': ['喷(刷)刮涂料 刮腻子 墙面 满刮二遍', 'm2'],
    '6-130': ['镜面玻璃 1m2以外 带框', 'm2'],
    '6-141': ['雨篷 夹胶玻璃简支式(点支式)', 'm2'],
    '6-157': ['大理石洗漱台', 'm2'],
    '7-58':  ['聚合物水泥防水涂料 1.0mm厚 平面', 'm2'],
    '7-60':  ['聚合物水泥防水涂料 每增减0.5mm厚 平面', 'm2']
  };

  /* ---------------- 导出 ---------------- */
  window.DECO = window.DECO || {};
  window.DECO.RULES = {
    mains: MAINS,
    floorLayers: FLOOR_LAYERS,
    wallLayers: WALL_LAYERS,
    floorTileTiers: FLOOR_TILE_TIERS,
    wallTileTiers: WALL_TILE_TIERS,
    quotaMeta: QUOTA_META
  };
})();
