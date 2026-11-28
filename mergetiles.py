#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
MakeCode Arcade：把「代码里的 img 常量 + CombinedTiles 布局」烘焙成编辑器资源，
并按指定命名规则与已有的 tilemap.g.jres / *.ts **合并**。

两种工作模式
------------
【合并模式】默认。解析 --source 里的 img 常量 + CombinedTiles 布局，把资源
  合并进 .jres / .ts。必须有 --source（或显式 --demo）。
  ⚠ 不给任何输出路径时 **什么都不写**，只打印计划 —— 不会凭空造项目。

【诊断模式】--check-gts / --fix-gts。只关心「磁盘上的 .jres ↔ .g.ts 是否同步」，
  不解析源布局，因此不需要 --source，也绝不写 .jres / .ts。

典型用法
--------
# 1) 就地合并（自动备份 .bak，可反复跑，幂等）
python3 makecode_tiles_merge.py \
    --source sample_input.ts \
    --jres tilemap.g.jres --ts main.ts \
    --tile-prefix myTile --tile-pad 2 --tilemap-name level2

# 2) 只读核对项目里 g.ts 与 jres 是否同步（CI 友好：不同步返回退出码 1）
python3 makecode_tiles_merge.py --jres tilemap.g.jres --check-gts

# 3) 只在「确实不同步」时才重建 g.ts 并留 .bak；同步则什么都不做
python3 makecode_tiles_merge.py --jres tilemap.g.jres --fix-gts

# 4) 无条件按 jres 全量重建 g.ts（合并流程的一部分，可同时写 jres/ts）
python3 makecode_tiles_merge.py --source sample_input.ts \
    --jres tilemap.g.jres --ts main.ts --emit-gts

# 5) 跑内置演示数据（17 个纯色 tile + 10x8 布局），必须显式 --demo
python3 makecode_tiles_merge.py --demo --jres-out /tmp/demo.g.jres --ts-out /tmp/demo.ts

关于 g.ts 的三档
----------------
它是 pxt 由 .jres 派生的生成物（文件头 "Auto-generated code. Do not edit."，
IDE 里只读），项目里出现第二份会报 transparency16 重复声明。三者互斥：
  --check-gts  纯只读诊断；整条命令不写任何文件
  --fix-gts    条件修复：先诊断，仅不同步/缺失才全量重建 + .bak；同步则空操作
  --emit-gts   无条件全量重建（不是打补丁），不抑制 jres/ts 两路写盘
不带路径时 g.ts 路径由 jres 名派生（tilemap.g.jres -> tilemap.g.ts）。
脚本不碰 pxt.json（手工改它风险很高）。

⚠ --namespace 与 --emit-gts / --fix-gts 不能同时使用：pxt 的
   emitTilemapsFromJRes 硬编码 namespace myTiles，getShortIDCore 也按
   myTiles. 算短 id，自定义命名空间会让 .jres 的限定名与生成的声明对不上。

命名规则
--------
tiles    : <tile-prefix><编号>，编号从 --tile-start 起、按 --tile-pad 补零；
           合并时遇到同名按 --on-conflict 顺延 / 覆盖 / 报错。
           若已有资源里存在像素完全相同的 tile，默认直接复用（--no-reuse 关闭）。
tilemap  : --tilemap-name；同名时按 --on-conflict 顺延成 level3 / level4 ...
           tileset[0] 恒为透明块（编辑器橡皮），名称由 --transparency-key 指定。

格式依据（microsoft/pxt 源码，已逐字节核对）
-------------------------------------------
pxtlib/tilemap.ts        serializeTilemap / decodeTilemap / emitTilemapsFromJRes
pxtlib/spriteutils.ts    Bitmap(4bpp row-major packed) / encodeTilemap / decodeTile
pxtlib/imageConverter.ts image/x-mkcd-f4 运行时图像为「逐列」4bpp 打包
libs/game/assetTemplates.ts  assets.tile / tilemap 标签模板与 helper 注册
"""

import argparse
import base64
import json
import os
import re
import shutil
import sys
from collections import OrderedDict

TILE_SIZE = 16                     # TileScale.Sixteen
TILE_MIME = "image/x-mkcd-f4"
MAP_MIME = "application/mkcd-tilemap"
BEGIN_FMT = "// <makecode-tiles name=\"{name}\">"
END_MARK = "// </makecode-tiles>"


# ------------------------------------------------------------------ img ----

def parse_img(text: str):
    """解析 img`...` 字面量（也可只给字符网格），返回 row-major 二维像素数组。"""
    text = text.strip()
    if text.startswith("img"):
        text = text[3:]
    text = text.strip()
    if text.startswith("`"):
        text = text[1:]
    if text.endswith("`"):
        text = text[:-1]
    rows = []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        tokens = line.split() if " " in line else list(line)
        row = []
        for t in tokens:
            if t == ".":
                row.append(0)
            elif len(t) == 1 and t in "0123456789abcdef":
                row.append(int(t, 16))
            else:
                raise ValueError(
                    f"非法像素字符 {t!r}：MakeCode img 只接受 . 与 0-9/a-f 单个字符"
                    "（例如 16 应写成 0-f 范围内的调色板索引，不是 '10'）")
        rows.append(row)
    if not rows or any(len(r) != len(rows[0]) for r in rows):
        raise ValueError("img 必须是规整的矩形字符网格")
    return rows


def encode_f4(grid) -> bytes:
    """image/x-mkcd-f4：8 字节头 + 逐列 4bpp 打包（低 nibble = 上方像素）。

    注意这里「逐列」，与编辑器内部 Bitmap 的「逐行」packed 不是一回事；
    前者是运行时 Image buffer，后者只用于 tilemap 的墙层。
    """
    h, w = len(grid), len(grid[0])
    if w != TILE_SIZE or h != TILE_SIZE:
        raise ValueError(f"tile 必须是 {TILE_SIZE}x{TILE_SIZE}，当前 {w}x{h}")
    header = bytes([0x87, 0x04, w & 0xFF, (w >> 8) & 0xFF,
                    h & 0xFF, (h >> 8) & 0xFF, 0x00, 0x00])
    body = bytearray()
    for x in range(w):
        for k in range(0, h, 2):
            body.append((grid[k][x] & 0xF) | ((grid[k + 1][x] & 0xF) << 4))
    return bytes(header + bytes(body))


def img_literal(grid) -> str:
    return "img`\n" + "\n".join(
        " ".join(format(v, "x") if v else "." for v in row) for row in grid
    ) + "\n`"


def transparent_grid():
    return [[0] * TILE_SIZE for _ in range(TILE_SIZE)]


def solid(color: int):
    ch = "." if color == 0 else format(color & 0xF, "x")
    return "\n".join(" ".join([ch] * 16) for _ in range(16))


# ------------------------------------------------------- 解析源 TypeScript ----

def parse_source(path):
    """从源 TS 里提取 const NAME = img`...` 与 new CombinedTiles([...], w, h)。"""
    text = open(path, encoding="utf-8").read()
    # 去掉行注释，避免布局数组里的 // 干扰
    clean = re.sub(r"//[^\n]*", "", text)

    tiles = OrderedDict()
    pat = re.compile(r"(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*img`([\s\S]*?)`")
    for m in pat.finditer(clean):
        tiles[m.group(1)] = parse_img("img`" + m.group(2) + "`")

    layout, w, h = None, None, None
    m = re.search(r"new\s+CombinedTiles\s*\(\s*\[([\s\S]*?)\]\s*,\s*(\d+)\s*,\s*(\d+)\s*\)", clean)
    if m:
        names = [t.strip() for t in m.group(1).split(",") if t.strip()]
        w, h = int(m.group(2)), int(m.group(3))
        layout = [names[i * w:(i + 1) * w] for i in range(h)]
        if any(len(r) != w for r in layout):
            raise ValueError(f"CombinedTiles 数组长度 {len(names)} 与 {w}x{h} 不符")
    return tiles, layout, w, h


def demo_source():
    """没有 --source 时的内置占位数据，形状与用户原代码一致。"""
    tiles = OrderedDict((f"tile{i}", parse_img(solid(i))) for i in range(1, 18))
    layout = [
        ["tile1"] * 10,
        ["tile1"] * 10,
        ["tile2", "tile3", "tile4", "tile5", "tile2", "tile3", "tile4", "tile5", "tile2", "tile3"],
        ["tile6", "tile7", "tile8", "tile9", "tile6", "tile7", "tile8", "tile9", "tile6", "tile10"],
        ["tile11", "tile12", "tile13", "tile14", "tile11", "tile12", "tile13", "tile14", "tile11", "tile15"],
        ["tile16"] * 10,
        ["tile17"] * 10,
        ["tile16"] * 10,
    ]
    return tiles, layout, 10, 8


# --------------------------------------------------------------- jres 工具 ----

def load_jres(path):
    if not path or not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def namespace_of(jres, fallback="myTiles"):
    star = jres.get("*")
    if isinstance(star, dict) and star.get("namespace"):
        return str(star["namespace"]).rstrip(".")
    # 有些项目 '*' 不带 namespace，但每条资源自带 "namespace": "myTiles."
    for k, e in jres.items():
        if k != "*" and isinstance(e, dict) and e.get("namespace"):
            return str(e["namespace"]).rstrip(".")
    return fallback


def detect_key_style(jres, ns):
    """真实 MakeCode 项目里 jres 的 key 有两种风格：

      qualified : "myTiles.tile1"（IDE 导出，条目同时带 id / namespace / dataEncoding）
      short     : "tile1"（靠 '*' 的 namespace 在 inflateJRes 里补全）

    必须沿用项目原有风格，否则新资源会混搭，tileset 里出现
    myTiles.myTiles.tile1 这种编译不过的引用。
    """
    tiles = [k for k in jres if k != "*" and is_tile_entry(jres, k)]
    if not tiles:
        return "short"
    qualified = sum(1 for k in tiles if k.startswith(ns + "."))
    return "qualified" if qualified > len(tiles) / 2 else "short"


def jres_id(ns, key, style):
    """把 jres key 转成 tileset / g.ts 里用的限定名，已带前缀的不再重复拼。

    inflateJRes 里 id = v.id || base.namespace + "." + key，所以
    qualified key 必须显式写 id，短 key 则不能写全限定 id。
    """
    if style == "qualified" or key.startswith(ns + "."):
        return key
    return f"{ns}.{key}"


def is_tile_entry(jres, key):
    e = jres.get(key)
    if not isinstance(e, dict):
        return False
    return bool(e.get("tilemapTile")) or e.get("mimeType") == TILE_MIME


def is_map_entry(e):
    return isinstance(e, dict) and e.get("mimeType") == MAP_MIME


def pixel_key_of_entry(e):
    """已有 tile 条目的像素指纹：直接用编码后的字节比较。"""
    if not isinstance(e, dict) or e.get("mimeType") != TILE_MIME or not e.get("data"):
        return None
    try:
        return base64.b64decode(e["data"])
    except Exception:
        return None


def make_tile_name(prefix, n, pad):
    return f"{prefix}{str(n).zfill(pad)}"


def next_free_name(jres, prefix, start, pad, policy):
    """按命名规则找下一个可用编号。"""
    n = start
    made = []
    while True:
        name = make_tile_name(prefix, n, pad)
        if name not in jres or policy == "overwrite":
            return n, name, made
        if policy == "error":
            raise RuntimeError(f"tile 名称冲突：{name}（--on-conflict error）")
        made.append(name)
        n += 1


def next_free_map_name(jres, want, policy):
    if want not in jres or policy == "overwrite":
        return want
    if policy == "error":
        raise RuntimeError(f"tilemap 名称冲突：{want}（--on-conflict error）")
    m = re.match(r"^(.*?)(\d+)$", want)
    base, n = (m.group(1), int(m.group(2))) if m else (want, 0)
    while True:
        n += 1
        cand = f"{base}{n}"
        if cand not in jres:
            return cand


def find_identical_map(jres, tileset, raw):
    """已有地图里若存在 tileset + 字节完全一致的一张，直接复用它的名字。

    这样就地反复跑不会无限顺延出 level3 / level4 —— 幂等，且不往项目资源里
    写任何 MakeCode 不认识的自定字段。
    """
    for key, e in jres.items():
        if key == "*" or not is_map_entry(e):
            continue
        try:
            d = bytes.fromhex(base64.b64decode(e["data"]).decode("ascii"))
        except Exception:
            continue
        if d == raw and e.get("tileset") == tileset:
            return key
    return None


def find_transparency(jres, explicit_key):
    """tileset[0] 必须是透明块：按名字 → displayName → 全 0 像素 → 新建。"""
    for key, e in jres.items():
        if key == "*" or not is_tile_entry(jres, key):
            continue
        if key == explicit_key:
            return key, False
    for key, e in jres.items():
        if key != "*" and is_tile_entry(jres, key) and \
           isinstance(e, dict) and e.get("displayName") == "transparency16":
            return key, False
    zero = encode_f4(transparent_grid())
    for key, e in jres.items():
        if key != "*" and is_tile_entry(jres, key) and pixel_key_of_entry(e) == zero:
            return key, False
    return explicit_key, True     # (key, 需要新建)


# ------------------------------------------------------------------ 合并 ----

def merge_jres(cfg, grids_by_src, layout):
    """返回 (合并后的 jres, report)。report 里带 tileset keys / indices / 名称等。"""
    jres = load_jres(cfg.jres)
    inherited_ns = namespace_of(jres)
    ns = cfg.namespace or inherited_ns
    if cfg.namespace:
        print(f"[warn] 显式指定了 --namespace={cfg.namespace}：pxt 的 "
              "emitTilemapsFromJRes 硬编码 namespace myTiles，getShortIDCore 也按 "
              "myTiles. 计算短 id；自定义命名空间会让 .jres 里的限定名与生成的 "
              ".g.ts 声明对不上。仅建议用于「纯 IDE、无 g.ts」的流程。")
        if jres and cfg.namespace != inherited_ns:
            print(f"[warn] 同时把 '*' 的命名空间从 {inherited_ns} 改为 {cfg.namespace}："
                  "已有资源的限定名会跟着变")
    policy = cfg.on_conflict
    style = detect_key_style(jres, ns)
    if jres:
        print(f"[jres] key 风格: {style}（沿用项目原有写法，避免限定名重复拼接）")

    # 1) 源 tile 按像素去重（等价于 uniqueTensors，但按内容而非对象引用）
    #    同时记录「每个源变量名 -> 代表名」，这样两个像素相同但名字不同的常量
    #    会共享同一个资源 key，而不是有一个查不到映射。
    unique_order, seen_pixels, rep_by_src = [], {}, {}
    for name in [n for row in layout for n in row]:
        grid = grids_by_src[name]
        fp = encode_f4(grid)
        if fp not in seen_pixels:
            seen_pixels[fp] = len(unique_order)
            unique_order.append((name, grid, fp))
            rep_by_src[name] = name
        else:
            rep_by_src[name] = unique_order[seen_pixels[fp]][0]

    # 2) 先确定透明块（tileset[0]），像素复用时要排除它，
    #    否则一个纯透明的源 tile 会被映射到 index 0（= 橡皮）而不是可编辑图块
    trans_key, trans_new = find_transparency(jres, cfg.transparency_key)

    # 3) 像素级复用已有资源（合并的关键：不重复造同一块图）
    existing_fp = {}
    if cfg.reuse:
        for key, e in jres.items():
            if key == "*" or key == trans_key or not is_tile_entry(jres, key):
                continue
            fp = pixel_key_of_entry(e)
            if fp is not None and fp not in existing_fp:
                existing_fp[fp] = key

    reused, to_create = {}, []
    for name, grid, fp in unique_order:
        if fp in existing_fp:
            reused[name] = existing_fp[fp]
        else:
            to_create.append((name, grid, fp))

    def new_tile_entry(key, short_name, fp):
        """按项目原有写法生成完整条目。

        qualified key 必须显式写 id：inflateJRes 里 id = v.id || base.namespace + "."
        + key，若不写 id 会把 "myTiles.tile1" 补成 "myTiles.myTiles.tile1"。
        """
        e = {
            "data": base64.b64encode(fp).decode(),
            "mimeType": TILE_MIME,
            "tilemapTile": True,           # 关键：让它出现在 My Tiles
            "displayName": short_name,     # assets.tile`short_name` 用的是它
        }
        if style == "qualified":
            e.update({
                "id": key,                 # 全限定，与 g.ts const 的 full name 一致
                "namespace": ns + ".",
                "dataEncoding": "base64",
            })
        return e

    if trans_new:
        key = jres_id(ns, cfg.transparency_key, style)
        jres[key] = new_tile_entry(key, cfg.transparency_key,
                                   encode_f4(transparent_grid()))
        trans_key = key

    # 4) 按命名规则为新 tile 分配编号
    allocated, n = {}, cfg.tile_start
    name_prefix = (ns + "." if style == "qualified" else "") + cfg.tile_prefix
    for name, grid, fp in to_create:
        n, key, skipped = next_free_name(jres, name_prefix, n, cfg.tile_pad, policy)
        jres[key] = new_tile_entry(key, make_tile_name(cfg.tile_prefix, n, cfg.tile_pad), fp)
        allocated[name] = key
        n += 1

    key_by_rep = {**reused, **allocated}
    key_of_src = {src: key_by_rep[rep] for src, rep in rep_by_src.items()}
    tile_keys = [trans_key] + [key_by_rep[u[0]] for u in unique_order]
    index_of_key = {k: i for i, k in enumerate(tile_keys)}

    # 5) 布局 → 索引（透明块占 0，所以自定义 tile 从 1 开始）
    indices = bytearray()
    for row in layout:
        for src_name in row:
            indices.append(index_of_key[key_of_src[src_name]])

    h = len(layout)
    w = len(layout[0])
    # layers 是编辑器内部 Bitmap：row-major 4bpp packed，全 0 = 没有墙
    wall = bytes((w * h + 1) // 2)
    raw = bytes([TILE_SIZE, w & 0xFF, (w >> 8) & 0xFF,
                 h & 0xFF, (h >> 8) & 0xFF]) + bytes(indices) + wall

    tileset_ids = [jres_id(ns, k, style) for k in tile_keys]
    identical = None if getattr(cfg, "fresh", False) else find_identical_map(jres, tileset_ids, raw)
    if identical:
        map_name, map_action = identical, "identical-reuse"
    else:
        map_name = next_free_map_name(jres, cfg.tilemap_name, policy)
        map_action = ("overwrite" if map_name in jres and policy == "overwrite"
                      else "create")
    jres[map_name] = {
        "id": map_name,
        "mimeType": MAP_MIME,
        "data": base64.b64encode(raw.hex().encode("ascii")).decode(),
        "tileset": tileset_ids,
        "displayName": map_name,
    }

    # 6) 维护 '*' 通配条目（不要覆盖掉已有字段）
    star = jres.get("*") if isinstance(jres.get("*"), dict) else {}
    star = {**star, "mimeType": TILE_MIME, "dataEncoding": "base64", "namespace": ns}
    jres["*"] = star

    report = {
        "namespace": ns, "key_style": style, "tileset_ids": tileset_ids,
        "w": w, "h": h, "raw": raw, "indices": bytes(indices),
        "map_name": map_name, "map_action": map_action,
        "tile_keys": tile_keys, "trans_key": trans_key,
        "trans_new": trans_new, "allocated": allocated, "reused": reused,
        "unique_count": len(unique_order),
    }
    # inline 模式需要每个 tileset 位置的像素网格
    src_grid_by_key = {key_by_rep[u[0]]: u[1] for u in unique_order}
    report["grid_by_key"] = {trans_key: transparent_grid(), **src_grid_by_key}
    return jres, report


# -------------------------------------------------------------------- ts ----

def build_ts_block(cfg, jres, rep):
    """生成带标记的 TS 块。reference 依赖 .jres；inline 自带全部像素。"""
    name = rep["map_name"]
    lines = [BEGIN_FMT.format(name=name)]
    if cfg.ts_mode == "reference":
        lines.append(f"tiles.setCurrentTilemap(tilemap`{name}`)")
        # assets.tile`name` 走的是 displayName / 短 id，永远不带命名空间前缀
        refs = ", ".join(f"assets.tile`{k.split('.')[-1]}`"
                         for k in rep["tile_keys"] if k != rep["trans_key"])
        lines.append(f"// My Tiles: {refs}")
        lines.append(f"// tileset[0] = {rep['tileset_ids'][0]}（橡皮）")
        lines.append("// 若有多个此标记块，只有最后执行的 setCurrentTilemap 生效；"
                     "不需要的块改成声明或移进函数即可")
    else:
        w, h = rep["w"], rep["h"]
        hex_map = (f"{w & 0xFF:02x}{w >> 8:02x}{h & 0xFF:02x}{h >> 8:02x}"
                   + rep["indices"].hex())
        lines += [
            "tiles.setCurrentTilemap(tiles.createTilemap(",
            f"    hex`{hex_map}`,",
            f"    {img_literal([[0] * w for _ in range(h)])},",
            "    [",
        ]
        for k in rep["tile_keys"]:
            lines.append(f"        {img_literal(rep['grid_by_key'][k])},")
        lines += ["    ],", "    TileScale.Sixteen", "))"]
    lines.append(END_MARK)
    return "\n".join(lines)


def find_legacy_call(text):
    """定位旧版 baked_main.ts 里的 tiles.setCurrentTilemap(tiles.createTilemap(...))。"""
    m = re.search(r"tiles\.setCurrentTilemap\s*\(", text)
    if not m:
        return None
    start = m.start()
    depth, end = 0, None
    for i in range(m.end() - 1, len(text)):
        c = text[i]
        if c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                end = i + 1
                break
    return (start, end) if end else None


def merge_ts(text, block, name):
    """只替换「同名」标记块（幂等）；其它名字的地图块原样保留，新名字追加到末尾。

    未打标记但存在旧版内联 createTilemap 调用时，替换那一段（上一轮烘焙产物）。
    多块并存时只有最后执行的 setCurrentTilemap 生效，可把不需要的块改成声明或
    移进自己的函数里。
    """
    begin = BEGIN_FMT.format(name=name)
    b = text.find(begin)
    if b >= 0:
        e = text.find(END_MARK, b)
        if e < 0:
            raise RuntimeError(f"找到 {begin} 但缺少 {END_MARK}，请手工修复")
        return text[:b] + block + text[e + len(END_MARK):], "replace-same-name"

    if "// <makecode-tiles" not in text:
        legacy = find_legacy_call(text)
        if legacy:
            return text[:legacy[0]] + block + text[legacy[1]:], "replace-legacy-inline"

    sep = "" if (not text or text.endswith("\n")) else "\n"
    return text + sep + "\n" + block + "\n", "append"


# ------------------------------------------------------------------ g.ts ----
# 复刻 pxt 的 emitProjectImages / emitTilemapsFromJRes（pxtlib/tilemap.ts）。
# 生成物只读、全量重建，绝不做增量补丁：IDE 每次保存资源都会按 jres 重写它。

WARNING = "Auto-generated code. Do not edit."


def derive_gts_path(jres_path):
    """pxt: filename.substring(0, len - "jres".length) + "ts"。

    tilemap.g.jres -> tilemap.g.ts；自定义 assets.g.jres -> assets.g.ts。
    """
    if jres_path.endswith(".jres"):
        return jres_path[:-4] + "ts"
    return jres_path + ".ts"


def decode_f4(data_b64):
    """把 image/x-mkcd-f4 的 data 解回 row-major 网格（逐列 packed 的逆运算）。"""
    b = base64.b64decode(data_b64)
    w = b[2] | (b[3] << 8)
    h = b[4] | (b[5] << 8)
    grid = [[0] * w for _ in range(h)]
    p = b[8:]
    for x in range(w):
        col = p[x * (h // 2):(x + 1) * (h // 2)]
        for k, v in enumerate(col):
            grid[2 * k][x] = v & 0xF
            grid[2 * k + 1][x] = (v >> 4) & 0xF
    return grid


def format_byte(value, nbytes=2):
    """pxt spriteutils.formatByte：低位在前、不足右补 0。0x0a -> '0a00'。"""
    s = format(value, "x")
    if len(s) & 1:
        s = "0" + s
    while len(s) < nbytes * 2:
        s += "0"
    return s


def short_id_tile(key):
    """pxt getShortIDCore(AssetType.Tile, key, allowNoPrefix=true)。"""
    prefix = "myTiles."
    if key.startswith(prefix) and "." not in key[len(prefix):]:
        return key[len(prefix):]
    return key


def tile_scale(tile_width):
    return {4: "TileScale.Four", 8: "TileScale.Eight",
            16: "TileScale.Sixteen", 32: "TileScale.ThirtyTwo"}.get(tile_width)


def emit_factory_helper(kind, entries):
    """逐字符复刻 pxtlib/tilemap.ts 的 emitFactoryHelper。"""
    ind = "    "
    parts = []
    for keys, expression in entries:
        cases = "\n".join(f"{ind * 3}case \"{k}\":" for k in keys if k)
        parts.append(cases + f"return {expression};")
    body = "\n".join(parts)
    return ("\n" + f"{ind}helpers._registerFactory(\"{kind}\", function(name: string) {{\n"
            + f"{ind * 2}switch(helpers.stringTrim(name)) {{\n"
            + body + "\n"
            + f"{ind * 2}}}\n"
            + f"{ind * 2}return null;\n"
            + f"{ind}}})\n")


def encode_tilemap_expr(entry):
    """等价于 encodeTilemap(decodeTilemap(entry), "typescript")。"""
    raw = bytes.fromhex(base64.b64decode(entry["data"]).decode("ascii"))
    w = raw[1] | (raw[2] << 8)
    h = raw[3] | (raw[4] << 8)
    indices = raw[5:5 + w * h]
    layers = raw[5 + w * h:]
    grid = [[0] * w for _ in range(h)]
    for i in range(w * h):
        byte = layers[i // 2]
        grid[i // w][i % w] = (byte >> 4) & 0xF if i % 2 else byte & 0xF
    hex_map = format_byte(w) + format_byte(h) + indices.hex()
    tileset = ",".join(entry.get("tileset") or [])
    scale = tile_scale(raw[0])
    if scale is None:
        raise ValueError(f"不支持的 tileWidth={raw[0]}")
    return (f"tiles.createTilemap(hex`{hex_map}`, "
            f"{img_literal(grid)}, [{tileset}], {scale})")


def emit_gts(jres):
    """全量重建：emitProjectImages(jres) + "\\n" + emitTilemapsFromJRes(jres)。"""
    # --- emitProjectImages：官方无条件输出 4 个 factory；tile 条目因
    #     mimeType == IMAGE_MIME_TYPE 也会被收进 image factory（冗余但无害）---
    image_entries = []
    for key, e in jres.items():
        if key == "*" or not isinstance(e, dict):
            continue
        if e.get("mimeType") == TILE_MIME:
            image_entries.append(([key, e.get("displayName")],
                                  img_literal(decode_f4(e["data"]))))
    images_body = (emit_factory_helper("image", image_entries)
                   + emit_factory_helper("animation", [])
                   + emit_factory_helper("song", [])
                   + emit_factory_helper("json", []))
    images_part = (f"// {WARNING}\nnamespace myImages {{\n{images_body}\n}}\n"
                   f"// {WARNING}\n")

    # --- emitTilemapsFromJRes ---
    out, tile_entries, map_entries = "", [], []
    for key, e in jres.items():
        if key == "*" or not isinstance(e, dict):
            continue
        if e.get("tilemapTile"):
            var_name = key.split(".")[-1]
            out += (f"    //% fixedInstance jres blockIdentity=images._tile\n"
                    f"    export const {var_name} = image.ofBuffer(hex``);\n")
            tile_entries.append(([e.get("displayName"), short_id_tile(key)], var_name))
        if e.get("mimeType") == MAP_MIME:
            map_entries.append(([e.get("displayName"), e.get("id")],
                                encode_tilemap_expr(e)))
    if map_entries:
        out += emit_factory_helper("tilemap", map_entries)
    if tile_entries:
        out += emit_factory_helper("tile", tile_entries)
    tiles_part = f"// {WARNING}\nnamespace myTiles {{\n{out}\n}}\n// {WARNING}\n"
    return images_part + "\n" + tiles_part


def parse_gts(text):
    """只读提取 g.ts 里已注册的常量与 case，用于和 jres 对照。"""
    consts = set(re.findall(r"export\s+const\s+(\w+)\s*=\s*image\.ofBuffer", text))
    cases = {}
    for m in re.finditer(
            r'helpers\._registerFactory\("(\w+)",\s*function\s*\(name:\s*string\)\s*\{'
            r'(.*?)\n\s*return null;\s*\}\s*\)', text, re.S):
        cases[m.group(1)] = set(re.findall(r'case\s+"([^"]+)"', m.group(2)))
    return consts, cases


def validate_jres(jres, ns):
    """校验 .jres 自身能否编译：tileset 引用、索引范围。

    --check-gts 只比对 factory case 会漏掉 tileset 里的坏引用；而那正是
    「g.ts 看起来完整、项目却构建失败」的典型原因。
    """
    issues = []
    known = set()
    for k, e in jres.items():
        if k != "*" and isinstance(e, dict) and is_tile_entry(jres, k):
            known.add(k)
            known.add(k.split(".")[-1])
    for k, e in jres.items():
        if k == "*" or not is_map_entry(e):
            continue
        ts = e.get("tileset") or []
        for x in ts:
            if x.startswith(f"{ns}.{ns}."):
                issues.append(f"{k}: tileset 引用重复拼接命名空间 -> {x}")
            elif x.startswith(ns + "."):
                short = x[len(ns) + 1:]
                if short not in known:
                    issues.append(f"{k}: tileset 引用在 jres 里找不到 -> {x}")
        try:
            raw = bytes.fromhex(base64.b64decode(e["data"]).decode("ascii"))
            w = raw[1] | (raw[2] << 8)
            h = raw[3] | (raw[4] << 8)
            idx = raw[5:5 + w * h]
            if idx and (max(idx) >= len(ts) or min(idx) < 0):
                issues.append(f"{k}: 索引 {min(idx)}..{max(idx)} 越界（tileset {len(ts)} 项）")
        except Exception as ex:
            issues.append(f"{k}: data 无法解码（{ex}）")
    return issues


def check_gts(text, jres):
    """返回 (是否同步, 明细)。只读，不写盘。"""
    consts, cases = parse_gts(text)
    want_consts, want_tile_cases, want_map_cases = set(), set(), set()
    for key, e in jres.items():
        if key == "*" or not isinstance(e, dict):
            continue
        if e.get("tilemapTile"):
            want_consts.add(key.split(".")[-1])
            want_tile_cases.update(k for k in (e.get("displayName"),
                                               short_id_tile(key)) if k)
        if e.get("mimeType") == MAP_MIME:
            want_map_cases.update(k for k in (e.get("displayName"), e.get("id")) if k)
    details = {
        "consts": (want_consts - consts, consts - want_consts),
        "tile": (want_tile_cases - cases.get("tile", set()),
                 cases.get("tile", set()) - want_tile_cases),
        "tilemap": (want_map_cases - cases.get("tilemap", set()),
                    cases.get("tilemap", set()) - want_map_cases),
    }
    ok = all(not miss and not extra for miss, extra in details.values())
    return ok, details


# ------------------------------------------------------------------ 校验 ----

def selfcheck(jres, rep):
    raw = rep["raw"]
    entry = jres[rep["map_name"]]
    decoded = base64.b64decode(entry["data"]).decode("ascii")
    assert bytes.fromhex(decoded) == raw, "level1.data 回读不一致"
    w, h = rep["w"], rep["h"]
    assert len(raw) == 5 + w * h + (w * h + 1) // 2, "地图字节长度不对"
    assert entry["tileset"][0] == rep["tileset_ids"][0], "tileset[0] 必须是透明块"
    used = set(rep["indices"])
    assert 0 not in used and max(used) < len(entry["tileset"]), "索引越界或误用 0"
    for k in rep["tile_keys"]:
        e = jres[k]
        assert e.get("tilemapTile") is True and e.get("mimeType") == TILE_MIME, k
        b = base64.b64decode(e["data"])
        assert b[:6] == bytes([0x87, 0x04, 16, 0, 16, 0]) and len(b) == 136, k
    assert jres["*"]["namespace"] == rep["namespace"]
    return True


def write_merged(path, content, cfg, src=None):
    """写盘；仅当「输出路径 == 输入路径」（就地合并）时才自动留一份 .bak。"""
    if cfg.dry_run:
        return None
    in_place = bool(src and path and os.path.exists(path)
                    and os.path.abspath(src) == os.path.abspath(path))
    if in_place:
        bak = path + ".bak"
        if not os.path.exists(bak):
            shutil.copyfile(path, bak)   # 不用 copy2，避免部分环境 copystat 受限
    elif path and os.path.exists(path):
        print(f"[warn] 另存会覆盖已有文件 {path}（用 --jres-out / --ts-out 换路径可避免）")
    os.makedirs(os.path.dirname(os.path.abspath(path)) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    return path


# ------------------------------------------------------------ 诊断模式 ----

def print_gts_details(details):
    """打印 check_gts 的差异明细，返回是否有差异。"""
    diff = False
    for kind, (miss, extra) in details.items():
        if miss or extra:
            diff = True
            print(f"  [{kind}] 缺失 {sorted(miss)}  多余 {sorted(extra)}")
    return diff


def run_diagnostic(cfg, mode, gts_arg):
    """--check-gts / --fix-gts 的独立路径。

    只读磁盘上已有的 .jres 作为基准，不解析 --source、不做资源合并、
    绝不写 .jres / .ts。check 纯只读；fix 仅在确实不同步时才重建 g.ts。
    """
    if cfg.source or cfg.demo:
        print(f"[info] 诊断模式不解析源布局，已忽略 "
              f"{'--source ' + cfg.source if cfg.source else '--demo'}；"
              "本次只比对磁盘上已有的 .jres 与 .g.ts。")
    jres_path = cfg.jres or cfg.jres_out or "tilemap.g.jres"
    if not os.path.exists(jres_path):
        raise SystemExit(
            f"[error] --{mode}-gts 需要已有的 .jres 作为基准，但找不到 {jres_path}。\n"
            "        请用 --jres <path> 指向项目里的 tilemap.g.jres。\n"
            "        诊断模式不解析源布局、不合并新资源、不写 .jres / .ts。")
    jres = load_jres(jres_path)
    if not jres:
        raise SystemExit(f"[error] {jres_path} 为空或不是合法 JSON，无法作为诊断基准。")

    gts_path = derive_gts_path(jres_path) if gts_arg == "<derive>" else gts_arg
    ns = namespace_of(jres)
    if ns != "myTiles":
        if mode == "fix":
            raise SystemExit(
                f"[error] .jres 的 '*' namespace 是 {ns}，但 pxt 生成的 .g.ts "
                "固定声明在 namespace myTiles，修复出来仍是坏的。\n"
                "        请先把 '*' 与 tileset 限定名改回 myTiles，再执行 --fix-gts。")
        print(f"[warn] .jres 的 '*' namespace 是 {ns}（非 myTiles）："
              "check 只读，会照常报告差异。")

    issues = validate_jres(jres, ns)
    exists = os.path.exists(gts_path)
    if exists:
        ok, details = check_gts(open(gts_path, encoding="utf-8").read(), jres)
    else:
        ok, details = False, {"文件": ([os.path.basename(gts_path)], [])}

    print("\n=== g.ts 诊断报告 ===")
    if issues:
        print("[jres 自检] 发现 .jres 自身的数据问题：")
        for it in issues:
            print("  -", it)
        print("  → 这是 .jres 里的错误，重建 g.ts 无法修复；请先修正 .jres 的 tileset。")
    print(f"模式             : {mode}（{'纯只读' if mode == 'check' else '条件修复'}）")
    print(f"jres 基准        : {jres_path}  ({len(jres)} 条)")
    print(f"g.ts 目标        : {gts_path}" + ("" if exists else "  [缺失]"))
    print(f"jres / ts 写盘   : 否（诊断模式只关心 g.ts）")
    print(f"namespace        : {ns}")

    if mode == "check":
        if exists and ok and not issues:
            print("结论             : 同步 ✓  factory case 与常量声明均与 .jres 一致")
            return 0
        print("结论             : 不同步 ✗" if not (exists and ok) else "jres 自检未通过 ✗")
        print_gts_details(details)
        if issues:
            print("  → .jres 本身有错，修 g.ts 不够；先把上面的 tileset 引用改对。")
        else:
            print("  → 想修复请改用 --fix-gts（只在坏的时候重建并留 .bak）")
        return 1

    # ---- fix ----
    if issues:
        raise SystemExit("[error] .jres 自身存在 tileset 数据错误（见上方自检），"
                         "重建 g.ts 只会把错误原样复制过去。请先修正 .jres。")
    if exists and ok:
        print("结论             : 已同步，无需修复（未写盘）")
        return 0

    print("结论             : " + ("文件缺失" if not exists else "不同步") + " → 准备全量重建")
    print_gts_details(details)
    gts_text = emit_gts(jres)
    ok2, d2 = check_gts(gts_text, jres)
    if not ok2:
        raise RuntimeError(f"生成的 g.ts 自校验失败：{d2}")
    write_merged(gts_path, gts_text, cfg, gts_path if exists else None)
    verb = "新建" if not exists else "重建"
    print(f"已{verb}            : {gts_path}" +
          ("  （dry-run，未写盘）" if cfg.dry_run else "  （原文件已备份为 .bak）" if exists else ""))
    return 0


# ------------------------------------------------------------------ main ----

def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    src_g = p.add_mutually_exclusive_group()
    src_g.add_argument("--source", metavar="FILE",
                       help="含 img 常量 + new CombinedTiles(...) 的 .ts（必填，--demo 除外）")
    src_g.add_argument("--demo", action="store_true",
                       help="显式使用内置占位数据（17 个纯色 tile + 10x8 布局），仅用于演示/自测")
    p.add_argument("--jres", help="已有 tilemap.g.jres：输入兼输出（合并）；诊断模式的基准")
    p.add_argument("--jres-out", help="另存合并后的 jres（默认写回 --jres）")
    p.add_argument("--ts", help="已有 .ts：输入兼输出（合并）")
    p.add_argument("--ts-out", help="另存合并后的 ts")

    p.add_argument("--tile-prefix", default="myTile", help="tile 名称前缀，默认 myTile")
    p.add_argument("--tile-start", type=int, default=0, help="起始编号，默认 0")
    p.add_argument("--tile-pad", type=int, default=0, help="编号补零宽度，例如 2 -> myTile00")
    p.add_argument("--tilemap-name", default="level1", help="tilemap 资源名，默认 level1")
    p.add_argument("--namespace", help="资源命名空间，默认沿用已有 '*' 或 myTiles")
    p.add_argument("--transparency-key", default="transparency16", help="tileset[0] 透明块 key")

    p.add_argument("--on-conflict", choices=["skip", "overwrite", "error"], default="skip",
                   help="名称冲突：skip=编号/名称顺延（默认），overwrite=覆盖，error=报错")
    p.add_argument("--no-reuse", dest="reuse", action="store_false", default=True,
                   help="关闭「像素相同则复用已有 tile」")
    p.add_argument("--fresh", action="store_true",
                   help="忽略「同内容地图复用」，强制按名称规则再建一张新地图")
    p.add_argument("--ts-mode", choices=["reference", "inline"], default="reference",
                   help="reference=引用 tilemap`name`（依赖 jres，默认）；inline=自带全部 img 字面量")
    g = p.add_mutually_exclusive_group()
    g.add_argument("--check-gts", nargs="?", const="<derive>", default=None,
                   metavar="PATH",
                   help="纯只读诊断 g.ts 与 jres 是否同步；整条命令不写任何文件（不同步退出码 1）")
    g.add_argument("--fix-gts", nargs="?", const="<derive>", default=None,
                   metavar="PATH",
                   help="条件修复：仅当 g.ts 缺失/不同步才全量重建并留 .bak；不写 jres/ts")
    g.add_argument("--emit-gts", nargs="?", const="<derive>", default=None,
                   metavar="PATH",
                   help="无条件按 jres 全量重建 g.ts（可给路径；不给则从 jres 名派生）")
    p.add_argument("--dry-run", action="store_true", help="只打印计划与生成内容，不写盘")
    cfg = p.parse_args(argv)

    # ---- g.ts 三档模式 ----
    if cfg.check_gts is not None:
        gts_mode, gts_arg = "check", cfg.check_gts
    elif cfg.fix_gts is not None:
        gts_mode, gts_arg = "fix", cfg.fix_gts
    elif cfg.emit_gts is not None:
        gts_mode, gts_arg = "emit", cfg.emit_gts
    else:
        gts_mode, gts_arg = "none", None

    # --namespace 与「会生成 g.ts」的档位不兼容：pxt 生成器硬编码 myTiles
    if cfg.namespace and gts_mode in ("fix", "emit"):
        raise SystemExit(
            f"[error] --namespace 不能与 --{gts_mode}-gts 同时使用。\n"
            "        pxt 的 emitTilemapsFromJRes 固定生成 `namespace myTiles`，"
            "getShortIDCore 也按 myTiles. 算短 id；\n"
            f"        自定义命名空间（{cfg.namespace}）会让 .jres 的限定名与 "
            ".g.ts 声明不一致，生成即编译失败。\n"
            "        请去掉 --namespace（默认沿用已有 '*'，通常是 myTiles），"
            "或改用 --check-gts 只读核对。")
    if cfg.namespace and gts_mode == "check":
        print("[warn] --check-gts 为纯只读核对，仍会继续；但自定义 namespace 与 "
              "pxt 生成的 myTiles 声明不兼容，核对结果会显示缺失。")

    # 诊断模式：独立路径，不解析 --source、不写 jres/ts
    if gts_mode in ("check", "fix"):
        return run_diagnostic(cfg, gts_mode, gts_arg)

    # ---- 以下为「合并模式」 ----
    if cfg.source:
        tiles, layout, w, h = parse_source(cfg.source)
        print(f"[source] {cfg.source}: {len(tiles)} 个 img 常量, 布局 {w}x{h}")
    elif cfg.demo:
        tiles, layout, w, h = demo_source()
        print(f"[DEMO] 显式使用内置占位数据（{len(tiles)} 个纯色 tile，{w}x{h} 布局），"
              "这不是你的项目内容；正式使用请给 --source。")
    else:
        raise SystemExit(
            "[error] 合并模式需要 --source <你的代码.ts>（含 img 常量 + "
            "new CombinedTiles([...], w, h)）。\n"
            "        只想跑演示数据请显式加 --demo；只想核对 g.ts 请用 "
            "--check-gts（不需要 --source）。")
    if layout is None:
        raise SystemExit("源文件中没找到 new CombinedTiles([...], w, h)，无法推断布局")
    missing = {n for row in layout for n in row} - set(tiles)
    if missing:
        raise SystemExit(f"布局引用了未定义的 img 常量：{sorted(missing)}")

    # 输出通道：只写用户显式指定的路径。什么都不给就只是「计划」，不凭空造项目。
    want_jres = bool(cfg.jres or cfg.jres_out)
    want_ts = bool(cfg.ts or cfg.ts_out)
    cfg.jres_out = cfg.jres_out or cfg.jres or "tilemap.g.jres"
    cfg.ts_out = cfg.ts_out or cfg.ts or "baked_main.ts"
    if not want_jres and not want_ts and gts_mode == "none":
        print("[plan] 未指定任何输出路径：本次只打印计划，不写任何文件。\n"
              "       要产出请给 --jres / --ts / --jres-out / --ts-out，"
              "或加 --emit-gts。")

    before = load_jres(cfg.jres)
    jres, rep = merge_jres(cfg, tiles, layout)
    selfcheck(jres, rep)
    pre_issues = validate_jres(before, rep["namespace"])
    if pre_issues:
        print(f"[warn] 输入的 .jres 里已有 {len(pre_issues)} 处数据问题"
              "（多半是上一次工具留下的），合并不会自动修复它们：")
        for it in pre_issues[:5]:
            print("  -", it)

    # 兜底：namespace 也可能是「上一次用 --namespace 写进 jres 的」，
    # 这一轮不带 --namespace 同样会生成坏的 g.ts，必须在任何写盘之前拦住
    if gts_mode == "emit" and rep["namespace"] != "myTiles":
        raise SystemExit(
            f"[error] .jres 的 '*' namespace 是 {rep['namespace']}，但 pxt 生成的 "
            ".g.ts 固定声明在 namespace myTiles，两者对不上会编译失败。\n"
            "        请先把 '*' 与 tileset 限定名改回 myTiles（去掉 --namespace "
            "重跑一次），再执行 --emit-gts。")

    # g.ts 路径：显式指定优先，否则从 jres 名派生（tilemap.g.jres -> tilemap.g.ts）
    gts_path = None
    if gts_arg is not None:
        gts_path = derive_gts_path(cfg.jres_out) if gts_arg == "<derive>" else gts_arg

    # 输出 jres（4 空格，对齐 IDE 的 JSON.stringify(..., null, 4)）
    jres_text = json.dumps(jres, indent=4, ensure_ascii=False) + "\n"
    if want_jres:
        write_merged(cfg.jres_out, jres_text, cfg, cfg.jres)

    # 输出 ts
    old_ts = ""
    if cfg.ts and os.path.exists(cfg.ts):
        old_ts = open(cfg.ts, encoding="utf-8").read()
    block = build_ts_block(cfg, jres, rep)
    new_ts, action = merge_ts(old_ts, block, rep["map_name"])
    if want_ts:
        write_merged(cfg.ts_out, new_ts, cfg, cfg.ts)

    # 输出 g.ts
    gts_status = "默认不写（生成物，归 IDE 管）"
    gts_details = None
    if gts_mode == "emit":
        gts_text = emit_gts(jres)
        ok, gts_details = check_gts(gts_text, jres)
        if not ok:
            raise RuntimeError(f"生成的 g.ts 自校验失败：{gts_details}")
        write_merged(gts_path, gts_text, cfg,
                     gts_path if os.path.exists(gts_path) else None)
        gts_status = f"emit 全量重建  ->  {gts_path}" + ("（dry-run）" if cfg.dry_run else "")
    else:
        # 默认：只提示，绝不动它
        candidates = [derive_gts_path(cfg.jres_out)]
        for t in (cfg.ts, cfg.ts_out):
            if t:
                candidates.append(os.path.join(
                    os.path.dirname(os.path.abspath(t)), "tilemap.g.ts"))
        found = next((c for c in dict.fromkeys(candidates) if os.path.exists(c)), None)
        if found:
            print(f"[hint] 检测到 {found}：本脚本默认不改写它（IDE 保存资源时会"
                  "按 .jres 重写）。用 --check-gts 只读核对，或 --fix-gts / "
                  "--emit-gts 重建。")
            gts_status = f"未写（检测到 {found}）"

    # 报告
    print("\n=== 合并报告 ===")
    print(f"namespace        : {rep['namespace']}")
    print(f"tilemap          : {rep['map_name']}  ({w}x{h}, {len(rep['indices'])} 格)  [{rep['map_action']}]")
    print(f"透明块           : {rep['trans_key']}" + ("（新建）" if rep["trans_new"] else "（复用）"))
    print(f"复用已有 tile    : {len(rep['reused'])} 个 " +
          (", ".join(f"{a}->{b}" for a, b in list(rep['reused'].items())[:6]) or ""))
    print(f"新建 tile        : {len(rep['allocated'])} 个 " +
          (", ".join(list(rep['allocated'].values())[:8]) or "") +
          (" ..." if len(rep['allocated']) > 8 else ""))
    print(f"tileset          : {len(rep['tile_keys'])} 项（含橡皮）")
    print(f"jres 条目        : {len(before)} -> {len(jres)}")
    wrote_any = (want_jres and not cfg.dry_run) or (want_ts and not cfg.dry_run) \
                or (gts_mode == "emit" and not cfg.dry_run)
    print(f"jres 输出        : {cfg.jres_out if want_jres else '(未写盘)'}"
          + ("（dry-run）" if want_jres and cfg.dry_run else ""))
    print(f"ts 合并方式      : {action}  ->  {cfg.ts_out if want_ts else '(未写盘)'}"
          + ("（dry-run）" if want_ts and cfg.dry_run else ""))
    print(f"g.ts             : {gts_status}")
    if gts_details and gts_mode == "emit":
        print_gts_details(gts_details)
        if all(not a and not b for a, b in gts_details.values()):
            print("  生成内容自校验：factory case 与常量声明均与 .jres 一致")
    if not wrote_any:
        print("本次未写任何文件  : 是（只打印计划）")
    if cfg.dry_run:
        print("\n--- ts 块预览 ---\n" + block)

    return 0


if __name__ == "__main__":
    sys.exit(main())
