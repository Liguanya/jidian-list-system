/* ============================================================
 * 装修专业 —— 主材市场参考价（可自行修改）
 * 单位：元 / 对应单位（m²、m、m³）
 * 口径：含税材料到场价，不含安装费；安装费由定额基价承担
 * ============================================================ */
window.DECO_PRICE = {
  // ---------- 楼地面 ----------
  tile_floor:    68,    // 陶瓷地砖 800×800 综合
  pvc_floor:     72,    // PVC / 橡胶卷材
  epoxy:         98,    // 环氧自流平
  cement_self:   55,    // 水泥基自流平
  carpet:        88,    // 化纤地毯
  raised_floor: 265,    // 防静电活动地板（铝质）

  // ---------- 踢脚线 ----------
  mortar:        12,    // 水泥砂浆（元/m²）
  metal_skirt:   62,    // 不锈钢/铝板踢脚
  plastic_skirt: 28,    // PVC/橡胶踢脚
  tile_skirt:    45,    // 瓷砖踢脚
  stone_skirt:  320,    // 石材踢脚

  // ---------- 墙柱面 ----------
  drywall:       78,    // 轻钢龙骨纸面石膏板隔墙（含龙骨）
  paint_wall:    22,    // 无机涂料（墙面）
  tile_wall:     62,    // 墙面瓷砖
  alu_panel:    195,    // 铝板 / 木饰面板
  stone_wall:   380,    // 石材（干挂）
  alu_curtain:  420,    // 铝单板幕墙

  // ---------- 天棚 ----------
  paint_ceil:    20,    // 天棚涂料
  ceil_board:    68,    // 吊顶面板（矿棉板/铝扣板/石膏板）

  // ---------- 门窗 ----------
  door_fire:    880,    // 钢质防火门
  door_wood:   1450,    // 成品木门（含套）
  door_steel:  1050,    // 钢质防盗门
  door_alu:     720,    // 铝合金（断桥）门
  door_glass:   560,    // 钢化玻璃门
  win_alu:      680,    // 断桥铝合金窗
  win_fire:     920,    // 防火窗
  win_louver:   320,    // 铝合金百叶窗
  glass_partition: 460, // 钢化玻璃隔断

  // ---------- 其他 ----------
  brick:        520,    // 页岩标砖（元/m³）
  washbasin:    780,    // 大理石/人造石洗漱台
  mirror:       180,    // 银镜
  railing:      320,    // 不锈钢栏杆（元/m）
  casing:       380,    // 不锈钢口套
  windowsill:   420,    // 石材窗台板
  metal_sill:    85,    // 铝合金披水板（元/m）
  paint_ext:     48,    // 外墙涂料 / 真石漆
  canopy:       620,    // 夹胶玻璃（雨棚）
  granite:      330     // 花岗岩
};

/* 规格对价格的修正系数：大规格瓷砖单价更高 */
window.DECO_PRICE_ADJ = {
  // 陶瓷地砖按周长修正
  tile_floor: function (perim) {
    if (!perim) return 1;
    if (perim <= 1200) return 0.78;
    if (perim <= 1600) return 0.88;
    if (perim <= 2400) return 1.00;
    if (perim <= 3200) return 1.15;
    return 1.32;
  },
  tile_wall: function (perim) {
    if (!perim) return 1;
    if (perim <= 2000) return 0.85;
    if (perim <= 2400) return 0.95;
    return 1.10;
  }
};
