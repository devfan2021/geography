#!/usr/bin/env python3
"""校验 content/ 内容包的数据完整性与文件引用（构建前后都可运行）。"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C = os.path.join(ROOT, "content")
PUB = os.path.join(ROOT, "app", "public")
RES = os.path.join(ROOT, "resource", "7上")

errors = []
warns = []


def err(msg):
    errors.append(msg)


def warn(msg):
    warns.append(msg)


def load(name):
    p = os.path.join(C, name)
    if not os.path.isfile(p):
        err(f"缺少内容文件 {name}")
        return {}
    return json.load(open(p))


manifest = load("manifest.json")
units_doc = load("7a/units.json")
mis_doc = load("7a/misconceptions.json")
q_doc = load("7a/questions.json")
p_doc = load("7a/papers.json")
c_doc = load("7a/cards.json")
r_doc = load("7a/resources.json")

units = units_doc.get("units", [])
topics = {t["id"]: (u["id"], t) for u in units for t in u.get("topics", [])}
questions = q_doc.get("questions", [])
qmap = {}
for q in questions:
    qid = q.get("id", "?")
    if qid in qmap:
        err(f"题目 id 重复: {qid}")
    qmap[qid] = q
papers = {p["id"]: p for p in p_doc.get("papers", [])}
cards = c_doc.get("cards", [])
mis = {m["id"]: m for m in mis_doc.get("misconceptions", [])}

# manifest / units
stages = manifest.get("stages", [])
if not any(s.get("status") == "active" for s in stages):
    err("manifest 缺少 active 学段")
if len(units) != 5:
    err(f"7上应为 5 个单元，实际 {len(units)}")
for u in units:
    for k in ("id", "no", "name", "shortName", "color", "description"):
        if not u.get(k):
            err(f"单元 {u.get('id')} 缺少字段 {k}")
    for t in u.get("topics", []):
        for k in ("id", "title", "summary", "standard", "mnemonic"):
            if not t.get(k):
                err(f"考点 {t.get('id')} 缺少字段 {k}")
        if not t.get("core") or not t.get("pitfalls") or not t.get("templates"):
            err(f"考点 {t['id']} 的 core/pitfalls/templates 不能为空")
if len(topics) != 19:
    warn(f"考点数量为 {len(topics)}（设计为 19）")

# misconceptions
if len(mis) != 13:
    err(f"易错专题应为 13 条，实际 {len(mis)}")
for mid, m in mis.items():
    for k in ("no", "title", "topicId", "symptom", "remedy", "keywords"):
        if not m.get(k):
            err(f"易错点 {mid} 缺少字段 {k}")
    if m.get("topicId") not in topics:
        err(f"易错点 {mid} 的 topicId 不存在: {m.get('topicId')}")

# questions
by_type = {"choice": 0, "fill": 0, "comprehensive": 0}
in_scope = 0
for q in questions:
    qid = q.get("id", "?")
    tid = q.get("topicId")
    if tid not in topics:
        err(f"{qid}: topicId 不存在 {tid}")
    else:
        if q.get("unit") != topics[tid][0]:
            err(f"{qid}: unit={q.get('unit')} 与考点所属单元 {topics[tid][0]} 不一致")
    for x in q.get("topicIds", []):
        if x not in topics:
            err(f"{qid}: topicIds 含不存在的考点 {x}")
    for x in q.get("misconceptionIds", []):
        if x not in mis:
            err(f"{qid}: misconceptionIds 含不存在的易错点 {x}")
    t = q.get("type")
    if t not in by_type:
        err(f"{qid}: 未知题型 {t}")
        continue
    by_type[t] += 1
    if q.get("scope", "7a") != "other":
        in_scope += 1
    if not q.get("stem"):
        err(f"{qid}: stem 为空")
    if not q.get("answer"):
        err(f"{qid}: answer 为空")
    if not q.get("explanation"):
        warn(f"{qid}: 缺少解析")
    if q.get("ability") not in ("识记", "理解", "应用", "综合"):
        err(f"{qid}: ability 非法 {q.get('ability')}")
    if t == "choice":
        opts = q.get("options", [])
        if len(opts) != 4 or [o.get("key") for o in opts] != ["A", "B", "C", "D"]:
            err(f"{qid}: 选项结构异常")
        for i, o in enumerate(opts):
            if not o.get("text") and not (q.get("optionImages") or {}).get(o.get("key")):
                err(f"{qid}: 选项 {o.get('key')} 无文本也无图片")
        if not re.fullmatch(r"[ABCD]", str(q.get("answer", "")).strip()):
            err(f"{qid}: 选择题答案非法 {q.get('answer')}")
    else:
        if not q.get("subQuestions") and t == "comprehensive":
            err(f"{qid}: 综合题缺少 subQuestions")
        for s in q.get("subQuestions", []):
            if not s.get("answer"):
                err(f"{qid}: 小问 ({s.get('no')}) 缺少答案")
    for img in q.get("images", []) + list((q.get("optionImages") or {}).values()):
        if not os.path.isfile(os.path.join(PUB, img)):
            err(f"{qid}: 图片不存在 {img}")
    src = q.get("source") or {}
    if src.get("paperId") not in papers:
        err(f"{qid}: source.paperId 不存在 {src.get('paperId')}")
    if q.get("paperId") not in papers:
        err(f"{qid}: paperId 不存在 {q.get('paperId')}")

# papers
used_qids = set()
for pid, p in papers.items():
    for k in ("id", "kind", "title", "minutes", "fullScore", "sections", "sourceName"):
        if not p.get(k):
            err(f"试卷 {pid} 缺少字段 {k}")
    total_score = 0
    n = 0
    for s in p.get("sections", []):
        for item in s.get("questions", []):
            if item["id"] not in qmap:
                err(f"试卷 {pid} 引用了不存在的题目 {item['id']}")
            if item.get("score", 0) <= 0:
                err(f"试卷 {pid} 题目 {item['id']} 分值非法")
            total_score += item.get("score", 0)
            n += 1
            used_qids.add(item["id"])
    if n == 0:
        err(f"试卷 {pid} 没有题目")
    if abs(total_score - p.get("fullScore", 0)) > 0.01:
        warn(f"试卷 {pid}: 题目分值合计 {total_score} 与 fullScore {p.get('fullScore')} 不一致")
for qid in qmap:
    if qid not in used_qids:
        err(f"题目 {qid} 未被任何试卷引用")

# cards
seen_legacy = set()
card_ids = set()
for c in cards:
    cid = c.get("id", "?")
    if cid in card_ids:
        err(f"闪卡 id 重复: {cid}")
    card_ids.add(cid)
    lk = c.get("legacyKey")
    if lk in seen_legacy:
        err(f"闪卡 legacyKey 重复: {lk}")
    seen_legacy.add(lk)
    if c.get("topicId") not in topics:
        err(f"闪卡 {cid}: topicId 不存在 {c.get('topicId')}")
    for k in ("q", "a"):
        if not c.get(k):
            err(f"闪卡 {cid} 缺少字段 {k}")

# resources
for g in r_doc.get("groups", []):
    for it in g.get("items", []):
        if not os.path.isfile(os.path.join(RES, it.get("rel", ""))):
            err(f"资料文件不存在: {it.get('rel')}")

print(f"单元 {len(units)} · 考点 {len(topics)} · 易错点 {len(mis)} · 题目 {len(questions)}（7上范围 {in_scope}）· 试卷 {len(papers)} · 闪卡 {len(cards)} · 资料 {sum(len(g.get('items', [])) for g in r_doc.get('groups', []))}")
print(f"题型分布: {by_type}")
print(f"试卷题目引用 {len(used_qids)} / 题目总数 {len(qmap)}")
if warns:
    print(f"\n⚠️ 警告 {len(warns)} 条:")
    for w in warns[:20]:
        print("  -", w)
if errors:
    print(f"\n❌ 错误 {len(errors)} 条:")
    for e in errors[:40]:
        print("  -", e)
    sys.exit(1)
print("\n✅ 内容校验通过")
