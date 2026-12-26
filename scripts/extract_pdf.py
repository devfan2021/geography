#!/usr/bin/env python3
"""从 resource/7上 的文字版 PDF 中抽取选择/综合题（题干、选项、答案、解析、配图）。

用法：
    /tmp/geovenv/bin/python scripts/extract_pdf.py [--only paperId]
输出：
    /tmp/geo_raw.json           抽取的原始题目（含 paper 归属）
    app/public/media/7a/...     裁切出的题目配图
说明：依赖 PyMuPDF（pip install pymupdf），仅构建期使用。
"""
import glob
import hashlib
import json
import math
import os
import re
import sys

import pymupdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "resource", "7上")
MEDIA_DIR = os.path.join(ROOT, "app", "public", "media", "7a")
OUT = "/tmp/geo_raw.json"

JUNK_PATTERNS = [
    r"^学科网（北京）股份有限公司$",
    r"^上海学习资料",
    r"^\d{1,3}$",
    r"^【公众号[:：]",
    r"^更多.*(下载|关注)",
    r"^第\s*\d+\s*页",
    r"^\d+\s*/\s*\d+$",
    r"^七年级地理上册单元测试卷",
    r"^（考试时间",
    r"^学校[:：]",
    r"^评卷人",
    r"^得分$",
    r"^注：每届",
    r"^微信公众号",
    r"^微信搜索",
    r"^关注.*公众号",
]
JUNK_RE = [re.compile(p) for p in JUNK_PATTERNS]
SECTION_RE = re.compile(r"^[一二三四五六七八九十]+\s*、\s*(单选题|选择题|填空题|解答题|综合题)")
QSTART_RE = re.compile(r"^(\d{1,2})\s*[．.]\s*(.*)$")
PART_RE = re.compile(r"^第\s*[ⅠⅡI]+\s*卷")
MARKER_RE = re.compile(r"【(答案|详解|解析|分析|点睛|点评|知识点|素养|考查|命题意图|试题分析)】")
LEAD_RE = re.compile(r"(?:完成|回答)(?:下面|下列)?(?:小)?题|完成下列各题|据此(?:完成|回答)|回答下列问题|完成下面小题")


def build_sources():
    peiyou = os.path.join(RES, "2026-2027学年上海七年级地理上学期期末复习培优卷")
    final_dir = os.path.join(RES, "7A期末地理复习")
    drill_dir = os.path.join(final_dir, "7A地理模拟卷易错题")
    sim_dir = os.path.join(final_dir, "2025-2026学年7A地理期末模拟题")

    def pick(pattern, base):
        hits = glob.glob(os.path.join(base, pattern))
        if not hits:
            raise FileNotFoundError(pattern)
        return sorted(hits)[0]

    src = []
    units = ["第一单元", "第二单元", "第三单元", "第四单元", "第五单元"]
    for i, u in enumerate(units, 1):
        src.append(dict(
            paperId=f"unit{i}", kind="unit", unit=i, minutes=60,
            title=f"第{'一二三四五'[i-1]}单元 · 达标卷（培优）",
            subtitle=f"{u} 期末复习培优卷",
            pdf=pick(f"{u}*解析版）.pdf", peiyou),
            sourceName="2026-2027上海七年级地理上学期期末复习培优卷",
        ))
    src.append(dict(
        paperId="final2425", kind="final", unit=None, minutes=60, fullScore=100,
        title="2024-2025 学年七年级地理期末测试卷",
        subtitle="期末整卷 · 60 分钟 / 100 分",
        pdf=pick("*2024-2025学年度初中地理七年级上学期期末测试卷（解析版）.pdf", final_dir),
        sourceName="2024-2025学年度初中地理七年级上学期期末测试卷",
    ))
    src.append(dict(
        paperId="mock2526", kind="mock", unit=None, minutes=60, fullScore=100,
        title="2025-2026 学年七年级地理期末模拟卷",
        subtitle="期末模拟 · 达标卷 · 60 分钟 / 100 分",
        pdf=pick("*全解全析*.pdf", sim_dir),
        sourceName="2025-2026学年7A地理期末模拟题·达标卷",
    ))
    drill_names = [
        ("drill01", "考题猜想 01 · 常考点巩固", "16 大考点 · 28 题训练", "*考题猜想01*解析版*.pdf"),
        ("drill02", "考题猜想 02 · 重难点攻关", "16 大考点 · 32 题训练", "*考题猜想02*解析版*.pdf"),
        ("drill03", "考题猜想 03 · 易错点梳理", "13 大易错点 · 25 题训练", "*考题猜想03*解析版*.pdf"),
    ]
    for pid, title, subtitle, pat in drill_names:
        src.append(dict(
            paperId=pid, kind="drill", unit=None, minutes=45,
            title=title, subtitle=subtitle,
            pdf=pick(pat, drill_dir),
            sourceName="7A地理模拟卷易错题·考题猜想",
        ))
    return src


def line_text(line):
    return "".join(s["text"] for s in line["spans"]).strip()


def extract_lines(doc):
    lines = []
    for pno, page in enumerate(doc, 1):
        d = page.get_text("dict")
        page_lines = []
        for b in d["blocks"]:
            if b.get("type") != 0:
                continue
            for ln in b["lines"]:
                t = line_text(ln)
                if not t:
                    continue
                if any(r.search(t) for r in JUNK_RE):
                    continue
                x0, y0, x1, y1 = ln["bbox"]
                page_lines.append(dict(page=pno, text=t, x0=x0, y0=y0, x1=x1, y1=y1, h=y1 - y0))
        lines.extend(page_lines)
    return lines


def clean_spaces(txt):
    txt = re.sub(r"\u3000+", " ", txt)
    txt = re.sub(r" {2,}", " ", txt)
    return txt.strip()


def join_lines(parts):
    out = ""
    for t in parts:
        t = t.strip()
        if not t:
            continue
        if out and out[-1].isascii() and out[-1].isalnum() and t[0].isascii() and t[0].isalnum():
            out += " "
        out += t
    return out


def split_markers(text):
    """把【答案】/【详解】等标记切分出来，返回 dict。"""
    res = {}
    ms = list(MARKER_RE.finditer(text))
    for i, m in enumerate(ms):
        key = m.group(1)
        end = ms[i + 1].start() if i + 1 < len(ms) else len(text)
        val = text[m.end():end].strip()
        if key not in res:
            res[key] = val
    return res


def parse_options(text):
    """从题干+选项混合文本中切出选项，返回 (stem, options) 或 (text, None)。"""
    # 从后往前找 A．位置，要求其后 B C D 按序出现且各选项不长
    candidates = [m.start() for m in re.finditer(r"A\s*[．.]", text)]
    for pos in reversed(candidates):
        tail = text[pos:]
        m = re.match(
            r"A\s*[．.]\s*(.*?)\s*B\s*[．.]\s*(.*?)\s*C\s*[．.]\s*(.*?)\s*D\s*[．.]\s*(.*)$",
            tail, re.S)
        if not m:
            continue
        texts = [m.group(i).strip() for i in range(1, 5)]
        if any(len(t) > 160 for t in texts):
            continue
        stem = text[:pos].strip()
        if len(stem) < 4:
            continue
        # 选项文本中不应再出现题号
        if re.search(r"\n?\d{1,2}[．.]\s*\S", texts[3]):
            continue
        return stem, texts
    return text, None


def split_subparts(text):
    """按 (1)(2)... 拆分，返回 {num: text}。只接受从 1 开始连续递增的编号序列。"""
    norm = text.replace("（", "(").replace("）", ")")
    ms = list(re.finditer(r"\((\d{1,2})\)\s*", norm))
    if not ms:
        return {}
    best = []
    for i, m in enumerate(ms):
        if int(m.group(1)) != 1:
            continue
        seq = [m]
        expect = 2
        for m2 in ms[i + 1:]:
            if int(m2.group(1)) == expect:
                seq.append(m2)
                expect += 1
        if len(seq) > len(best):
            best = seq
    if not best:
        return {}
    out = {}
    for i, m in enumerate(best):
        end = best[i + 1].start() if i + 1 < len(best) else len(norm)
        out[i + 1] = norm[m.end():end].strip()
    return out


def image_area_filter(info):
    x0, y0, x1, y1 = info["bbox"]
    w, h = x1 - x0, y1 - y0
    if w < 45 or h < 32:
        return False
    if h <= 46 and w / h >= 3.0:
        # 页眉/页脚的 logo、宣传条幅
        return False
    return True


def render_image(doc, page_no, bbox, out_base, zoom=2.0):
    page = doc[page_no - 1]
    x0, y0, x1, y1 = bbox
    pad = 3
    rect = pymupdf.Rect(max(0, x0 - pad), max(0, y0 - pad),
                        min(page.rect.width, x1 + pad), min(page.rect.height, y1 + pad))
    w = rect.width
    z = min(3.0, max(1.8, 900.0 / max(1.0, w)))
    pix = page.get_pixmap(matrix=pymupdf.Matrix(z, z), clip=rect, alpha=False)
    fname = out_base + ".jpg"
    pix.save(fname, jpg_quality=86)
    return fname


def build_subjective(q, body, answer_raw, explanation):
    """把填空/材料/综合题整理为统一结构：type=fill 或 comprehensive，带 subQuestions。"""
    q["options"] = []
    q["answer"] = answer_raw
    norm_ans = answer_raw.replace("（", "(").replace("）", ")")
    ans_parts = split_subparts(norm_ans)
    body_parts = split_subparts(body)
    expl_parts = split_subparts(explanation)
    has_sub = bool(ans_parts and len(ans_parts) >= 1 and any(k == 1 for k in ans_parts))
    def clean(txt):
        txt = re.sub(r"[（(]\s*\d+\s*分\s*[)）]", "", txt)
        txt = re.sub(r"[（(]\s*共\s*\d+\s*分\s*[)）]", "", txt)
        return re.sub(r"\s{2,}", " ", txt).strip()

    body = clean_spaces(clean(body))
    if has_sub:
        q["type"] = "comprehensive"
        # 材料与小问拆分
        m = re.search(r"[（(]1[)）]", body)
        if m:
            q["material"] = body[:m.start()].strip()
            prompts = body_parts
        else:
            q["material"] = body.strip()
            prompts = {}
        nums = sorted(set(ans_parts.keys()) | set(prompts.keys()))
        subs = []
        for n in nums:
            prompt = prompts.get(n, "")
            ans = ans_parts.get(n, "")
            exp = expl_parts.get(n, "")
            subs.append(dict(no=n, prompt=prompt or "（见材料）", answer=ans, explanation=exp))
        q["subQuestions"] = subs
        q["stem"] = q["material"]
    else:
        q["type"] = "fill"
        q["stem"] = body.strip()
        q["material"] = body.strip()
        q["subQuestions"] = []
        q.pop("material", None)


def parse_paper(src, only=None):
    doc = pymupdf.open(src["pdf"])
    lines = extract_lines(doc)
    # 每页嵌入图片（跳过解析版中整行宽度的【答案】/【详解】截图，它们不是题目配图）
    page_imgs = {}
    for pno, page in enumerate(doc, 1):
        infos = []
        for x in page.get_image_info(xrefs=True):
            if not image_area_filter(x):
                continue
            x0, _, x1, _ = x["bbox"]
            if (x1 - x0) >= page.rect.width * 0.9:
                continue
            infos.append(x)
        # 去重（同页同位置）
        seen = set()
        uniq = []
        for x in infos:
            key = tuple(round(v, 1) for v in x["bbox"])
            if key in seen:
                continue
            seen.add(key)
            uniq.append(dict(page=pno, bbox=list(x["bbox"])))
        uniq.sort(key=lambda x: (round(x["bbox"][1], 1), round(x["bbox"][0], 1)))
        page_imgs[pno] = uniq

    # 切分 section 与题目
    sections = []  # {kind, title, heading_idx}
    is_drill = src["kind"] == "drill"
    cur_kind = "choice" if is_drill else None
    cur_title = None
    if is_drill:
        sections.append(dict(kind="choice", title="一、选择题（专项训练）", line=-1))
        for idx, ln in enumerate(lines):
            if re.match(r"^(考点|易错点)\s*\d+", ln["text"]):
                sections.append(dict(kind="heading", title=ln["text"], line=idx))
    q_starts = []  # {num, idx, section, heading}
    last_num = 0
    cur_heading = None
    prev_was_heading = False
    for idx, ln in enumerate(lines):
        t = ln["text"]
        if is_drill and re.match(r"^(考点|易错点|重难点)\s*\d+", t):
            cur_heading = t.strip()
            prev_was_heading = True
            continue
        if not prev_was_heading:
            pass
        prev_was_heading = False
        sm = None if is_drill else SECTION_RE.match(t)
        if sm:
            kind_raw = sm.group(1)
            if kind_raw in ("单选题", "选择题"):
                cur_kind = "choice"
            elif kind_raw == "填空题":
                cur_kind = "fill"
            else:
                cur_kind = "subjective"
            cur_title = t
            sections.append(dict(kind=cur_kind, title=t, line=idx))
            continue
        if PART_RE.match(t):
            continue
        if cur_kind is None:
            continue
        qm = QSTART_RE.match(t)
        if not qm and is_drill and re.match(r"^\d{1,2}\s+(阅读|读图|读下|【.{1,11}】)", t):
            # 兼容 “10 阅读材料，完成下面小题。” 这类无标点题号
            qm = re.match(r"^(\d{1,2})\s*(.*)$", t)
        if qm:
            n = int(qm.group(1))
            if n == last_num + 1:
                q_starts.append(dict(num=n, idx=idx, section=cur_kind, heading=cur_heading))
                last_num = n

    # 计算材料分组：一段“读图/阅读材料，完成下面小题”引导语后、到首个【答案】标记前的题目共享同一组料配图
    start_idxs = {qs["idx"] for qs in q_starts}
    q_groups = {}
    cur_group = None
    group_seq = 0
    for idx, ln in enumerate(lines):
        t = ln["text"].strip()
        if idx in start_idxs:
            if LEAD_RE.search(t):
                group_seq += 1
                cur_group = group_seq
            if cur_group is not None:
                q_groups[idx] = cur_group
            continue
        if re.match(r"^(考点|易错点|重难点)\s*\d+", t) or SECTION_RE.match(t):
            cur_group = None
            continue
        if MARKER_RE.search(t):
            cur_group = None
            continue
        if LEAD_RE.search(t):
            group_seq += 1
            cur_group = group_seq

    # 建立每个 section 的起止行范围（用于界定题目结束）
    sec_bounds = []
    for si, s in enumerate(sections):
        start = s["line"] + 1
        end = sections[si + 1]["line"] if si + 1 < len(sections) else len(lines)
        sec_bounds.append((start, end))

    def line_in_sec(idx, kind):
        for s, (a, b) in zip(sections, sec_bounds):
            if a <= idx < b and s["kind"] == kind:
                return True
        return False

    questions = []
    for qi, qs in enumerate(q_starts):
        kind = qs["section"]
        skip = kind == "subjective" and src["paperId"].startswith("unit")
        # 培优卷解答题结构混乱（存在跨页共享材料、子题续编），默认跳过；
        # 仍参与配图归属计算，最后统一剔除，避免其配图被错误挂到前面的题目上
        # 找下一题（同 section 或任何 section 中属于本卷的下一题起始）
        nxt = None
        for j in range(qi + 1, len(q_starts)):
            nxt = q_starts[j]["idx"]
            break
        nxt = nxt if nxt is not None else len(lines)
        qlines = lines[qs["idx"]:nxt]
        # 若下一题在别的 section，需要在 section 结束处截断
        sec_end = len(lines)
        for s, (a, b) in zip(sections, sec_bounds):
            if a <= qs["idx"] < b:
                sec_end = b
                break
        qlines = [l for l in qlines if l["idx"] < sec_end] if False else qlines
        # 截断到 sec_end
        qlines = [l for l in qlines if lines.index(l) < sec_end] if False else qlines
        # 直接用行索引截断
        qlines = [lines[i] for i in range(qs["idx"], min(nxt, sec_end))]
        qlines = [l for l in qlines if not re.match(r"^(考点|易错点)\s*\d+", l["text"])]
        # 去掉题目起始的编号
        first_text = re.sub(r"^\d{1,2}\s*[．.]\s*", "", qlines[0]["text"])
        if qlines and qlines[0]["text"].strip().startswith(str(qs["num"])) and not re.match(r"^\d{1,2}\s*[．.]", qlines[0]["text"]):
            first_text = re.sub(r"^\d{1,2}\s*", "", qlines[0]["text"])
        raw_parts = [first_text] + [l["text"] for l in qlines[1:]]
        raw = join_lines(raw_parts)
        marks = split_markers(raw)
        answer_raw = marks.get("答案", "")
        expl_parts = []
        for k in ("详解", "解析", "分析", "点睛", "点评"):
            if k in marks:
                expl_parts.append(marks[k])
        explanation = "\n".join(p for p in expl_parts if p).strip()
        # 去掉【答案】后仍混在题干中的内容
        body = raw
        m0 = MARKER_RE.search(raw)
        if m0:
            body = raw[:m0.start()].strip()
        # 清洗题干
        body = re.sub(r"（本题\s*\d+\s*分）", "", body).strip()
        body = re.sub(r"【探究发现】|【研究性学习】|【教材变式】|【聚焦[^】]*】", "", body).strip()

        # 题目正文（题干/材料/选项，不含解析）的行范围，用于配图归属
        marker_pos = None
        for li, l in enumerate(qlines):
            if MARKER_RE.search(l["text"]):
                marker_pos = li
                break
        body_lines = qlines[:marker_pos] if marker_pos is not None else qlines
        body_ranges = {}
        for l in body_lines:
            pno = l["page"]
            if pno not in body_ranges:
                body_ranges[pno] = [l["y0"], l["y1"]]
            else:
                body_ranges[pno][0] = min(body_ranges[pno][0], l["y0"])
                body_ranges[pno][1] = max(body_ranges[pno][1], l["y1"])
        if marker_pos is not None:
            ml = qlines[marker_pos]
            if ml["page"] in body_ranges:
                body_ranges[ml["page"]][1] = max(body_ranges[ml["page"]][1], ml["y0"] - 2)
        # 跨页题目：中间/末页正文可能只有图片（选项图等）没有文本行，补齐该页正文范围
        first_pg = qlines[0]["page"]
        end_pg = qlines[marker_pos]["page"] if marker_pos is not None else qlines[-1]["page"]
        if end_pg > first_pg and first_pg in body_ranges:
            # 跨页题目的起始页：题干之后到页底都属于本题（含跨页前的配图）
            body_ranges[first_pg][1] = 842
        for pno in range(first_pg, end_pg + 1):
            if pno == first_pg:
                continue
            if pno in body_ranges:
                # 跨页题目的续页：页面顶部到正文/答案前都可能属于本题（含配图）
                body_ranges[pno][0] = 0
                continue
            if marker_pos is not None and pno == end_pg:
                body_ranges[pno] = [0, qlines[marker_pos]["y0"] - 2]
            else:
                body_ranges[pno] = [0, 842]

        q = dict(
            paperId=src["paperId"], number=qs["num"], section=kind, heading=qs.get("heading"),
            pageStart=qlines[0]["page"], pageEnd=qlines[-1]["page"],
            yStart=qlines[0]["y0"], yEnd=qlines[-1]["y1"],
            answerRaw=answer_raw, explanation=explanation,
            marks={k: v for k, v in marks.items() if k != "答案"},
            group=q_groups.get(qs["idx"]),
            _body_ranges=body_ranges,
            _has_marker=marker_pos is not None,
            _imgs=[],
            _skip=skip,
        )
        if kind == "choice":
            stem, options = parse_options(body)
            # 解析版材料题的小问常内嵌 A/B/C/D 选项，若题干含 (1) 则判定为材料题
            if options is not None and re.search(r"[（(]1[)）]", stem):
                options = None
            if options is None:
                build_subjective(q, body, answer_raw, explanation)
            else:
                q.update(type="choice", stem=clean_spaces(stem), options=[clean_spaces(o) for o in options])
                est = re.findall(r"[A-D]", answer_raw.upper())
                q["answer"] = est[0] if est else ""
        elif kind == "fill":
            build_subjective(q, body, answer_raw, explanation)
        else:
            build_subjective(q, body, answer_raw, explanation)
        questions.append(q)

    # 无答案标记的题目若跨页（下一页顶部到下一题之间还有选项图/配图），把该段页顶计入本题正文
    for i, q in enumerate(questions):
        if q.get("_has_marker") or i + 1 >= len(questions):
            continue
        nq = questions[i + 1]
        if nq["pageStart"] > q["pageEnd"]:
            pg = nq["pageStart"]
            ymax = nq["yStart"] - 6
            if pg in q["_body_ranges"]:
                q["_body_ranges"][pg][0] = 0
                q["_body_ranges"][pg][1] = max(q["_body_ranges"][pg][1], ymax)
            else:
                q["_body_ranges"][pg] = [0, ymax]

    # 配图：优先按题目正文范围内匹配；落在题前的材料图归给下方最近题目，并共享给同一材料组的题目
    def ikey(im):
        return (im["page"], tuple(round(v) for v in im["bbox"]))

    for pno, infos in page_imgs.items():
        for info in infos:
            x0, y0, x1, y1 = info["bbox"]
            cy = (y0 + y1) / 2
            target = None
            best_dist = None
            for q in questions:
                rng = q["_body_ranges"].get(pno)
                if not rng:
                    continue
                ymin = rng[0] - 26
                ymax = rng[1] + 8
                if ymin <= cy <= ymax:
                    dist = abs(cy - (rng[0] + rng[1]) / 2)
                    if best_dist is None or dist < best_dist:
                        best_dist = dist
                        target = q
            if target is not None:
                # 落在题目正文范围内的图片（题目自身配图/选项图）只归本题
                target["_imgs"].append(info)
                continue
            after = [q for q in questions
                     if (q["pageStart"] > pno)
                     or (q["pageStart"] == pno and q["yStart"] >= cy - 6)]
            if after:
                target = min(after, key=lambda q: (q["pageStart"], q["yStart"]))
            else:
                before = [q for q in questions
                          if (q["pageStart"] < pno)
                          or (q["pageStart"] == pno and q["yStart"] < cy)]
                if before:
                    target = max(before, key=lambda q: (q["pageStart"], q["yStart"]))
            if target is None:
                continue
            # 题前的共用图：同材料组共享；没有组标记时按同一答案块（直到首个带答案标记的题目）共享
            if target.get("group") is not None:
                for q in questions:
                    if q.get("group") == target["group"]:
                        q["_imgs"].append(info)
            elif target["pageStart"] > pno or cy < target["yStart"] - 2:
                started = False
                for q in questions:
                    if q is target:
                        started = True
                    if not started:
                        continue
                    q["_imgs"].append(info)
                    if q.get("_has_marker"):
                        break
            else:
                target["_imgs"].append(info)
    for q in questions:
        ded = []
        seen = set()
        for im in q["_imgs"]:
            k = ikey(im)
            if k in seen:
                continue
            seen.add(k)
            ded.append(im)
        q["_imgs"] = ded
        q["_imgs"].sort(key=lambda im: (im["page"], round(im["bbox"][1]), round(im["bbox"][0])))

    questions = [q for q in questions if not q.get("_skip")]

    q_media_dir = os.path.join(MEDIA_DIR, src["paperId"])
    os.makedirs(q_media_dir, exist_ok=True)

    for q in questions:
        dedup = []
        seen = set()
        for im in q["_imgs"]:
            k = ikey(im)
            if k in seen:
                continue
            seen.add(k)
            dedup.append(im)
        q["images"] = []
        q["optionImages"] = {}
        used_opt = set()
        # 选项为纯图片：四个空选项对应 4 张图（如有材料共用图，取面积最小的 4 张为选项图）
        if q["type"] == "choice" and dedup and all(t.strip() == "" for t in q["options"]):
            if len(dedup) >= 4:
                opt_imgs = sorted(dedup, key=lambda im: (im["bbox"][2] - im["bbox"][0]) * (im["bbox"][3] - im["bbox"][1]))[:4]
                opt_imgs.sort(key=lambda im: (im["page"], round(im["bbox"][1], 1), round(im["bbox"][0], 1)))
                for key, im in zip("ABCD", opt_imgs):
                    fn = render_image(doc, im["page"], im["bbox"],
                                      os.path.join(q_media_dir, f"q{q['number']:02d}-{key}"))
                    q["optionImages"][key] = os.path.relpath(fn, os.path.join(ROOT, "app", "public"))
                    used_opt.add(ikey(im))
        for im in dedup:
            if ikey(im) in used_opt:
                continue
            fn = render_image(doc, im["page"], im["bbox"],
                              os.path.join(q_media_dir, f"q{q['number']:02d}-{len(q['images'])+1}"))
            q["images"].append(os.path.relpath(fn, os.path.join(ROOT, "app", "public")))
        q.pop("_imgs", None)
    return questions, lines, sections


ANS_PAIR_RE = re.compile(r"(?<!\d)(\d{1,2})\s*[．.]\s*([A-D])(?![A-Za-z])")


def infer_choice_answer(text):
    for pat in (r"故选\s*([A-D])", r"故\s*([A-D])\s*正确", r"答案\s*(?:为|是|选)?\s*([A-D])",
                r"([A-D])\s*(?:项)?正确"):
        m = re.search(pat, text)
        if m:
            return m.group(1)
    return ""


TAIL_CUT_RE = re.compile(
    r"(?:"
    r"第\s*[ⅡIⅠ]{1,2}\s*卷"
    r"|(?:阅读|读|根据|结合)(?:下列|下面|以下|图文|所示|图中)?[^。]{0,18}?(?:完成下面?小题|完成下列各题|回答下列(?:问题|各题))"
    r"|(?:读图|读表|看图)[，,]\s*完成下面?小题"
    r"|据此完成下面?小题"
    r"|完成下面小题"
    r"|材料\s*[一二三四][：:]"
    r"|(?:重难点|考点|易错点)\s*\d+"
    r")"
)


def trim_explanation(expl):
    """去掉解析末尾误并进来的后续材料/下一题说明。"""
    if not expl:
        return ""
    m = TAIL_CUT_RE.search(expl)
    if m and m.start() >= 12:
        expl = expl[:m.start()]
    return expl.strip().strip("；;，, ")


def distribute_grouped(questions):
    """解析版中同一材料的多道选择题常合并给出答案：如【答案】5．C 6．A 7．C。
    按每个答案块自身的题号拆分答案与解析，避免把相邻单题解析/材料混进来。"""
    maxn = max([q["number"] for q in questions] or [0])
    ans_map = {}
    seg = {}

    def add_seg(n, text):
        text = trim_explanation(text)
        if 1 <= n <= maxn and len(text) >= 4 and n not in seg:
            seg[n] = text

    for q in questions:
        raw = q.get("answerRaw", "")
        pairs = []
        for num_s, letter in ANS_PAIR_RE.findall(raw):
            num = int(num_s)
            if 1 <= num <= maxn:
                ans_map.setdefault(num, letter)
                if num not in pairs:
                    pairs.append(num)
        expl = (q.get("explanation") or "").strip()
        if not expl:
            continue
        if len(pairs) >= 2:
            found = []
            pos = 0
            for n in sorted(pairs):
                m = re.search(rf"(?<!\d){n}\s*[．.]\s*", expl[pos:])
                if m:
                    st = pos + m.start()
                    en = pos + m.end()
                    found.append((st, en, n))
                    pos = en
            if not found:
                # 答案行编号与解析内编号不一致时（个别易错题试卷），改按解析自身的连续题号拆分
                cand = []
                for m in re.finditer(r"(?<!\d)(\d{1,2})\s*[．.]\s*", expl):
                    n = int(m.group(1))
                    if 1 <= n <= maxn and (not cand or n == cand[-1][2] + 1):
                        cand.append((m.start(), m.end(), n))
                if len(cand) >= 2 or (len(cand) == 1 and cand[0][2] != q["number"]):
                    found = cand
            if found:
                for i, (st, en, n) in enumerate(found):
                    end = found[i + 1][0] if i + 1 < len(found) else len(expl)
                    add_seg(n, expl[en:end])
                prefix = expl[:found[0][0]].strip()
                first = found[0][2]
                if len(prefix) >= 4 and first in seg:
                    seg[first] = prefix + seg[first]
            else:
                add_seg(q["number"], expl)
        else:
            txt = re.sub(r"^\s*\d{1,2}\s*[．.]\s*", "", expl)
            target = pairs[0] if pairs and pairs[0] != q["number"] else q["number"]
            add_seg(target, txt)

    for q in questions:
        n = q["number"]
        if q["type"] == "choice":
            if n in ans_map:
                q["answer"] = ans_map[n]
            elif not q.get("answer") and n in seg:
                a = infer_choice_answer(seg[n])
                if a:
                    q["answer"] = a
        if n in seg and len(seg[n]) > 8:
            q["explanation"] = seg[n]
        elif q.get("explanation"):
            q["explanation"] = trim_explanation(q["explanation"])


# 解析版中漏印配图的个别题组：从同目录的原卷版 PDF 中裁取对应图片补齐
ORIGINAL_FIGURE_PATCHES = [
    dict(paperId="unit3", file_glob="*第三单元*原卷版*.pdf", page=5,
         bbox=(53, 358, 186, 434), numbers=[26, 27]),   # 漫画“鲸吞农田”
    dict(paperId="unit5", file_glob="*第五单元*原卷版*.pdf", page=4,
         bbox=(53, 98, 279, 318), numbers=[16, 17, 18]), # 沿箭头方向递变示意图
]


def supplement_missing_figures(questions, sources):
    src_by_id = {s["paperId"]: s for s in sources}
    for patch in ORIGINAL_FIGURE_PATCHES:
        src = src_by_id.get(patch["paperId"])
        if not src:
            continue
        hits = glob.glob(os.path.join(os.path.dirname(src["pdf"]), patch["file_glob"]))
        if not hits:
            continue
        doc = pymupdf.open(hits[0])
        for q in questions:
            if q["paperId"] != patch["paperId"] or q["number"] not in patch["numbers"]:
                continue
            if q.get("images") or q.get("optionImages"):
                continue
            outdir = os.path.join(MEDIA_DIR, q["paperId"])
            os.makedirs(outdir, exist_ok=True)
            fn = render_image(doc, patch["page"], patch["bbox"],
                              os.path.join(outdir, f"q{q['number']:02d}-1"))
            q.setdefault("images", []).append(
                os.path.relpath(fn, os.path.join(ROOT, "app", "public")))


def main():
    only = None
    if "--only" in sys.argv:
        only = sys.argv[sys.argv.index("--only") + 1]
    out = OUT
    if "--out" in sys.argv:
        out = sys.argv[sys.argv.index("--out") + 1]
    sources = build_sources()
    all_q = []
    for src in sources:
        if only and src["paperId"] != only:
            continue
        qs, lines, sections = parse_paper(src, only)
        distribute_grouped(qs)
        bad = [q["number"] for q in qs if q["type"].startswith("choice_bad")]
        noch = [q["number"] for q in qs if q["type"] == "choice" and not q["answer"]]
        print(f"{src['paperId']:10s} {len(qs):3d} 题  bad_opts={bad}  no_answer={noch}  sections={[s['title'] for s in sections]}")
        for q in qs:
            q["_src"] = src
        all_q.extend(qs)
    supplement_missing_figures(all_q, sources)
    with open(out, "w") as f:
        json.dump(all_q, f, ensure_ascii=False, indent=1)
    print("total", len(all_q), "->", out)


if __name__ == "__main__":
    main()
