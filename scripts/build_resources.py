#!/usr/bin/env python3
"""扫描 resource/7上 下的 PDF，生成 content/7a/resources.json（资料中心的目录元数据）。"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "resource", "7上")
OUT = os.path.join(ROOT, "content", "7a", "resources.json")

CN = {"1": "一", "2": "二", "3": "三", "4": "四", "5": "五"}


def clean_name(name):
    name = name.replace(".pdf", "")
    name = re.sub(r"（2026-2027上海七年级地理上学期地理期末核心考点）", "", name)
    name = re.sub(r"【2026-2027上海七年级地理上学期期末复习培优卷】", "", name)
    name = re.sub(r"【测试范围：中华中图版全册】", "", name)
    name = re.sub(r"（中华中图版）", "", name)
    name = re.sub(r"^7A", "", name)
    return name.strip()


def main():
    files = []
    for dirpath, dirnames, filenames in os.walk(RES):
        dirnames.sort()
        for fn in sorted(filenames):
            if not fn.lower().endswith(".pdf"):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, RES).replace("\\", "/")
            size_mb = round(os.path.getsize(full) / 1048576, 1)
            files.append({"rel": rel, "name": fn, "dir": os.path.relpath(dirpath, RES).replace("\\", "/"), "size": size_mb})

    groups = []

    def add_group(gid, title, desc, items):
        if items:
            groups.append({"id": gid, "title": title, "desc": desc, "items": items})

    # 1 教科书 / 图册
    g = []
    for f in files:
        if f["dir"] == "." and ("教科书" in f["name"] or "图册" in f["name"]):
            label = "地理图册 · 七年级上册" if "图册" in f["name"] else "电子教科书 · 七年级上册"
            g.append({"rel": f["rel"], "name": label, "tag": "大文件 · 按需分片加载", "size": f["size"],
                      "desc": "约 %s MB，阅读器通过 HTTP Range 分片按需读取，首次打开需等待文档解析。" % f["size"]})
    add_group("books", "📖 电子教科书与图册", "官方教材与图册原书，可对照考点精讲查原文、看插图（大体积 PDF 建议用本地服务器打开）。", g)

    # 2 核心考点
    g = []
    for f in files:
        if "核心考点" in f["dir"]:
            m = re.match(r"(\d)(第[一二三四五]单元.*)", f["name"])
            label = clean_name(m.group(2) if m else f["name"])
            g.append({"rel": f["rel"], "name": label, "tag": "图文精讲", "size": f["size"], "desc": "期末核心考点讲义（扫描版，适合对照精读）"})
    add_group("core", "📌 期末核心考点（5 份）", "2026-2027 学年上海七年级地理上学期期末核心考点，按单元编写的图文精讲。", g)

    # 3 培优卷
    g = []
    order = {"第一单元": 1, "第二单元": 2, "第三单元": 3, "第四单元": 4, "第五单元": 5}
    pei = [f for f in files if "培优卷" in f["dir"]]
    def keyfn(f):
        unit = next((v for k, v in order.items() if k in f["name"]), 9)
        typ = 0 if "原卷版" in f["name"] else 1
        return (unit, typ)
    for f in sorted(pei, key=keyfn):
        unit = next((k for k in order if k in f["name"]), "")
        typ = "原卷版（先做）" if "原卷版" in f["name"] else "解析版（做完对照）"
        g.append({"rel": f["rel"], "name": f"{unit} · {typ}", "tag": "单元达标卷", "size": f["size"], "desc": "对应模考中心的单元达标卷；原卷版用于作答，解析版用于核对答案与解析。"})
    add_group("peiyou", "📝 单元培优卷（原卷 + 解析）", "5 个单元各含原卷版与解析版；网站已将其中可结构化的题目录入题库，可在线作答。", g)

    # 4 期末整卷 & 模拟
    g = []
    for f in files:
        if f["dir"] == "7A期末地理复习" and ("2024-2025" in f["name"] or "西延安" in f["name"]):
            label = clean_name(f["name"])
            tag = "期末整卷" if "2024-2025" in f["name"] else "名校真题"
            g.append({"rel": f["rel"], "name": label, "tag": tag, "size": f["size"], "desc": "2024-2025 学年期末测试卷 / 西延安中学真题" if tag == "期末整卷" else "西延安中学 2024-2025 真题（扫描版，网站未结构化录入，供打印练习）"})
        if "7A地理期末模拟题" in f["dir"]:
            name = clean_name(f["name"]).replace("七年级地理期末模拟卷·达标卷", "2025-2026 期末模拟卷")
            tag = "全解全析" if "全解全析" in f["name"] else "参考答案" if "参考" in f["name"] else "答题卡" if "答题卡" in f["name"] else "考试版"
            g.append({"rel": f["rel"], "name": name, "tag": tag, "size": f["size"], "desc": "2025-2026 学年 7A 地理期末模拟题（60 分钟 / 100 分），网站已按此卷搭建在线模考。"})
    add_group("final", "🏁 期末整卷与模拟卷", "期末真题与模拟卷的 PDF 原件；对应的在线模考见「模考中心」。", g)

    # 5 考题猜想
    g = []
    for f in files:
        if "考题猜想" in f["name"]:
            base = re.sub(r"（(原卷版|解析版)）\.pdf$", "", f["name"])
            typ = "原卷版" if "原卷版" in f["name"] else "解析版"
            g.append({"rel": f["rel"], "name": clean_name(base) + " · " + typ, "tag": "专项训练", "size": f["size"], "desc": "按考点/易错点编排的专项训练，网站已录入为专项训练卷与易错诊所。"})
    add_group("drill", "🎯 考题猜想专项（原卷 + 解析）", "常考点巩固 28 题、重难点攻关 32 题、易错点梳理 25 题。", g)

    # 6 考点大串讲
    g = []
    for f in files:
        if "7A地理知识点" in f["dir"]:
            g.append({"rel": f["rel"], "name": clean_name(f["name"]), "tag": "考点串讲", "size": f["size"], "desc": "单元考点大串讲（扫描版），适合考前快速过一遍。"})
    add_group("lecture", "🧑‍🏫 7A 考点大串讲（5 份）", "按单元梳理的考点串讲讲义。", g)

    # 7 速记清单
    g = []
    for f in files:
        if "考点速记清单" in f["dir"]:
            if "七上" in f["name"]:
                name = "七上 · 第 1-5 单元考点速记清单（超全汇总）"
                tag = "7 上期末必备"
            else:
                m = re.search(r"第(\d)单元\s*(.*?)（考点清单）", f["name"])
                name = f"七下 · 第{m.group(1)}单元 {m.group(2)}（考点清单）" if m else clean_name(f["name"])
                tag = "7 下 · 提前预览"
            g.append({"rel": f["rel"], "name": name, "tag": tag, "size": f["size"], "desc": "考点速记清单（多数为扫描版），适合打印或碎片时间速记。"})
    add_group("memorize", "🗂️ 考点速记清单（7 上 + 7 下预览）", "7 上第 1-5 单元汇总一份；同时放入 7 下 5 个单元的考点清单，供学有余力提前预习。", g)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({"groups": groups}, open(OUT, "w"), ensure_ascii=False, indent=1)
    total = sum(len(x["items"]) for x in groups)
    print("groups", len(groups), "items", total, "->", OUT)
    for x in groups:
        print(" ", x["id"], len(x["items"]), x["title"])


if __name__ == "__main__":
    main()
