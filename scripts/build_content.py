#!/usr/bin/env python3
"""将 /tmp/geo_raw.json（extract_pdf.py 的输出）整理为 content/7a 下的结构化内容：
    - questions.json  去重后的题库（含单元/考点/易错点标签、难度、能力层级）
    - papers.json     试卷结构（单元达标卷、期末整卷、模拟卷、专项训练）
    - cards.json      由旧版 data.js 迁移的 81 张记忆闪卡
"""
import json
import os
import re
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, "content", "7a")
RAW = "/tmp/geo_raw.json"
OLD_CARDS = "/tmp/old_cards.json"
RES = os.path.join(ROOT, "resource", "7上")

TOPIC_KEYWORDS = {
    "u1-1": ["地理位置", "半球", "纬度位置", "海陆位置", "亚洲东部", "太平洋", "北温带", "热带", "寒带", "四至", "最北", "最南", "最东", "最西", "漠河", "曾母暗沙", "帕米尔", "乌苏里", "跨经度", "跨纬度", "战略位置", "疆域", "祖国", "优越性"],
    "u1-2": ["海洋国土", "临海", "渤海", "黄海", "东海", "南海", "内海", "琼州海峡", "台湾岛", "海南岛", "钓鱼岛", "崇明岛", "半岛", "海岸线", "邻国", "隔海相望", "领海", "岛屿", "群岛", "边海防", "海洋权益", "海域", "边防", "蓝色经济"],
    "u1-3": ["省级行政", "行政区划", "简称", "行政中心", "省会", "自治区", "直辖市", "特别行政区", "34 个", "34个", "轮廓", "省份", "省区", "秦晋", "得陇望蜀", "黔驴", "蜀", "湘", "鄂", "粤", "豫", "皖", "赣", "闽", "琼", "桂", "黔", "滇", "秦", "晋", "陇", "鲁", "苏", "浙", "冀", "津", "沪", "渝", "省区轮廓", "行政区"],
    "u1-4": ["人口", "计划生育", "三孩", "二孩", "老龄化", "黑河", "腾冲", "胡焕庸", "人口普查", "出生率", "自然增长率", "劳动力", "人口增长", "人口数量", "人口分布", "人口问题", "人口国策", "人口迁移"],
    "u1-5": ["民族", "少数民族", "壮族", "汉族", "泼水节", "那达慕", "雪顿", "火把节", "傣族", "蒙古族", "藏族", "彝族", "满族", "维吾尔族", "回族", "大杂居", "小聚居", "文化特色", "戏曲", "剪纸", "民族风情", "民族政策"],
    "u2-1": ["地形", "地势", "阶梯", "高原", "盆地", "平原", "丘陵", "山脉", "走向", "海拔", "山区", "大兴安岭", "太行", "巫山", "雪峰", "昆仑", "祁连", "横断", "秦岭", "天山", "阴山", "青藏高原", "内蒙古高原", "黄土高原", "云贵高原", "塔里木", "准噶尔", "柴达木", "四川盆地", "东北平原", "华北平原", "长江中下游", "剖面", "别称", "聚宝盆", "天府之国", "鱼米之乡", "地形区", "最高峰", "喜马拉雅", "地势特征"],
    "u2-2": ["气候", "气温", "降水", "季风", "干湿", "湿润", "半湿润", "半干旱", "干旱区", "等温线", "等降水量", "温度带", "季风区", "雨带", "梅雨", "伏旱", "温带大陆性", "亚热带季风", "热带季风", "高原山地气候", "气候类型", "气候特征", "吐鲁番", "海口", "漠河", "温差", "气温曲线", "气候分布", "杏花", "气候资源", "季风气候", "气候资料"],
    "u2-3": ["河流", "江河", "长江", "黄河", "珠江", "黑龙江", "塔里木河", "内流河", "外流河", "湖泊", "鄱阳湖", "青海湖", "运河", "三峡", "水能", "凌汛", "汛期", "含沙量", "水文", "流域", "上游", "中游", "下游", "河段", "径流", "水源补给", "结冰期", "水位", "汉江", "渭河", "桃花峪", "河口", "宜昌", "湖口", "母亲河", "河流补给", "小溪", "水系", "江"]
}

TOPIC_KEYWORDS.update({
    "u3-1": ["自然资源", "可再生", "非可再生", "总量丰富", "资源大国", "节约资源", "一次性", "资源基本国情", "自然资源总量", "人均占有量", "资源特征", "自然资源特征"],
    "u3-2": ["土地资源", "耕地", "林地", "草地", "基本农田", "土地利用", "土地日", "林区", "草场", "耕地优势度", "乱占耕地", "后备耕地", "土地类型", "土地生产力", "土地荒漠化", "土地资源分布"],
    "u3-3": ["水资源", "南水北调", "引汉济渭", "跨流域", "水库", "调水", "缺水", "节水", "水污染", "海绵城市", "节约用水", "供水", "水窖", "滴灌", "喷灌", "兴修水利", "水利", "水资源的", "调水工程", "水资源空间分布", "水资源时间分布"],
    "u3-4": ["矿产", "煤炭", "石油", "天然气", "能源", "西气东输", "太阳能", "风能", "新能源", "光伏", "铁矿", "稀土", "能源结构", "石油资源", "煤炭资源", "清洁能源", "核电", "能源消费", "碳达峰", "碳中和", "能源基地"],
    "u3-5": ["海洋资源", "海盐", "盐场", "渔场", "渔业", "海产", "舟山", "长芦", "海上风电", "海洋牧场", "休渔", "海水淡化", "海水养殖", "海洋重工", "海洋生态", "大黄鱼", "带鱼", "乌贼", "海洋空间", "海洋生物", "海洋化学", "海洋强国", "蓝色经济", "帆船"],
    "u4-1": ["农业", "种植业", "畜牧业", "林业", "渔业", "粮食", "春耕", "农作物", "小麦", "水稻", "甘蔗", "甜菜", "油菜", "牧区", "农业谚语", "水果", "枇杷", "菜系", "育种", "黑土", "因地制宜", "粮食安全", "耕地类型", "农业生产", "农产品", "经济作物", "棉花", "大豆", "玉米", "种植区", "产区", "土地日", "春旱", "麦"],
    "u4-2": ["工业", "工业基地", "辽中南", "京津唐", "沪宁杭", "珠江三角洲", "制造业", "重工业", "轻工业", "高新技术", "中关村", "产业园", "新能源汽车", "航空航天", "航天", "芯片", "低空经济", "疫苗", "汽车零部件", "工业分布", "工业发展", "工业区", "工业门类", "智能制造", "比亚迪", "冷湖", "天文观测"],
    "u4-3": ["交通运输", "交通", "运输", "铁路", "高铁", "公路", "航空", "水运", "管道", "京广", "京沪", "陇海", "兰新", "京九", "青藏铁路", "枢纽", "集装箱", "港口", "滚装", "国道", "银西", "川藏铁路", "快递", "春运", "票价", "货运", "客运", "铁路线", "桥隧", "中欧班列", "航运", "快递业", "运输方式", "物流", "318 国道", "徐闻"],
    "u5-1": ["环境问题", "环境污染", "污染", "雾霾", "大气污染", "排放", "污水", "垃圾", "固体废物", "填埋", "焚烧", "回收", "生态破坏", "荒漠化", "沙化", "水土流失", "治理", "保护环境", "碳达峰", "绿色", "可持续发展", "全球变暖", "温室", "环保", "排污", "臭氧", "PM2.5", "尾气", "生态", "美丽中国", "碳中和"],
    "u5-2": ["气象灾害", "干旱", "洪涝", "台风", "寒潮", "沙尘", "暴雨", "雪灾", "冰雹", "旱涝", "气象", "伏旱", "干热风", "沙尘暴", "台风摩羯", "寒潮天气"],
    "u5-3": ["地质灾害", "地震", "滑坡", "泥石流", "崩塌", "火山", "海啸", "防灾", "减灾", "避险", "逃生", "救援", "救灾", "应急", "地质灾害", "地震灾害", "灾害防御"]
})

HEADING_TOPIC = {
    "drill01": {"考点01": "u1-1", "考点02": "u1-2", "考点03": "u1-3", "考点04": "u1-4", "考点05": "u1-5",
                "考点06": "u2-3", "考点07": "u3-2", "考点08": "u3-5", "考点09": "u4-2", "考点10": "u5-2",
                "考点11": "u2-2", "考点12": "u3-3", "考点13": "u4-1", "考点14": "u2-1", "考点15": "u5-1", "考点16": "u2-1"},
    "drill02": {"重难点01": "u1-1", "重难点02": "u1-3", "重难点03": "u1-4", "重难点04": "u1-5", "重难点05": "u2-1",
                "重难点06": "u2-2", "重难点07": "u2-2", "重难点08": "u2-3", "重难点09": "u3-3", "重难点10": "u3-2",
                "重难点11": "u3-4", "重难点12": "u3-5", "重难点13": "u4-1", "重难点14": "u4-2", "重难点15": "u4-3", "重难点16": "u5-1"},
    "drill03": {"易错点01": "u1-1", "易错点02": "u1-2", "易错点03": "u1-3", "易错点04": "u1-5", "易错点05": "u2-2",
                "易错点06": "u2-2", "易错点07": "u2-3", "易错点08": "u3-1", "易错点09": "u4-1", "易错点10": "u4-2",
                "易错点11": "u4-3", "易错点12": "u5-1", "易错点13": "u5-2"}
}

HEADING_MIS = {
    "drill03": {"易错点01": "m01", "易错点02": "m02", "易错点03": "m03", "易错点04": "m04", "易错点05": "m05",
                "易错点06": "m06", "易错点07": "m07", "易错点08": "m08", "易错点09": "m09", "易错点10": "m10",
                "易错点11": "m11", "易错点12": "m12", "易错点13": "m13"}
}

UNIT_OF_TOPIC = {}
TOPIC_TITLES = {}
with open(os.path.join(CONTENT, "units.json")) as f:
    for u in json.load(f)["units"]:
        for t in u["topics"]:
            UNIT_OF_TOPIC[t["id"]] = u["id"]
            TOPIC_TITLES[t["id"]] = t["title"]

MISCONCEPTIONS = json.load(open(os.path.join(CONTENT, "misconceptions.json")))["misconceptions"]

PAPER_TITLES = {
    "unit1": "第一单元 · 屹立东方的伟大中国 达标卷",
    "unit2": "第二单元 · 独特多彩的自然环境 达标卷",
    "unit3": "第三单元 · 丰富多样的自然资源 达标卷",
    "unit4": "第四单元 · 蓬勃发展的国民经济 达标卷",
    "unit5": "第五单元 · 复杂多样的环境问题与自然灾害 达标卷",
    "final2425": "2024-2025 学年七年级地理期末测试卷",
    "mock2526": "2025-2026 学年七年级地理期末模拟卷",
    "drill01": "考题猜想 01 · 常考点巩固",
    "drill02": "考题猜想 02 · 重难点攻关",
    "drill03": "考题猜想 03 · 易错点梳理",
}
COMP_SCORES = {
    "final2425": {21: 14, 22: 12, 23: 14, 24: 10, 25: 10},
    "mock2526": {26: 12, 27: 14, 28: 12, 29: 12},
}
DRILL03_EXTRA_MIS = {21: ("m12", "u5-1"), 22: ("m12", "u5-1"), 23: ("m12", "u5-1")}

# 人工复核后的考点归属修正（依据题干+解析通读）
OVERRIDE = {
    "unit2-q16": "u2-2", "unit3-q01": "u4-1", "unit3-q06": "u5-2",
    "unit2-q04": "u2-2", "unit2-q15": "u2-3", "unit2-q22": "u2-2", "unit2-q38": "u2-3",
    "unit4-q26": "u4-3", "mock2526-q05": "u4-2", "drill01-q26": "u4-3",
    "drill01-q04": "u3-5", "drill01-q05": "u3-5",
    "unit4-q02": "u3-2", "unit4-q04": "u4-2", "unit5-q13": "u5-2", "drill03-q10": "u2-1",
    "drill01-q15": "u3-1", "drill02-q19": "u4-1", "drill03-q15": "u3-1", "drill03-q16": "u3-1",
    "drill03-q21": "u3-3", "drill03-q22": "u3-3", "drill03-q23": "u3-3",
    "mock2526-q20": "u4-2", "mock2526-q18": "u4-2", "mock2526-q19": "u4-2",
    "unit5-q14": "u5-3", "unit5-q02": "u4-2", "mock2526-q03": "u3-5",
    "mock2526-q23": "u1-4", "mock2526-q25": "u1-4",
    "drill02-q21": "u5-1", "drill02-q31": "u3-4", "drill02-q32": "u5-1", "drill03-q16": "u5-1", "drill01-q14": "u5-1",
    "drill03-q01": "u1-2", "drill03-q04": "u1-3", "drill03-q05": "u1-2",
    "drill02-q02": "u1-3",
}
# 非 7 上（中国地理总论）范围、作为跨册/拓展题保留在试卷中但不进入单元/考点练习
SCOPE_OTHER = {"final2425-q25", "final2425-q24", "unit3-q34", "unit3-q35", "drill01-q27", "drill03-q24"}

# 原卷解析缺失时，由教师视角补充的精简解析
EXTRA_EXPLANATION = {
    "drill02-q05": "我国人口自然增长率下降，主要与生育观念转变（少生优生）、育儿成本增加、养老观念转变等因素有关；人口政策调整（如二孩、三孩政策）是鼓励生育的应对措施，不属于下降原因，故①错、②③④对，选 B。",
    "drill02-q07": "闽剧是福建的地方戏曲，福建的行政中心是福州；兰州是甘肃省的行政中心，对应陇剧/秦腔地区，故 D 对应错误。",
    "drill02-q10": "受海陆位置和夏季风影响，我国年降水量自东南沿海向西北内陆递减（距海越远，水汽越少），故 D 正确。",
    "drill02-q11": "读图可知，四地中丁地年降水量最大（柱状最高/数值最大），故 D 正确；甲地降水季节变化、乙地雨季长短、丙地7月降水量均需与图中数据逐一核对。",
}


def norm_text(s):
    s = unicodedata.normalize("NFKC", s or "")
    s = re.sub(r"[\s，。、；：？！“”‘’（）()《》〈〉—\-－_．.,;:?!\"'\[\]【】/\\|]+", "", s)
    return s.lower()


def keyword_score(text, kws):
    return sum(text.count(k) for k in kws)


def classify(q):
    """返回 (primary_topic, topic_ids[], unit, scores)"""
    pid = q["paperId"]
    heading = q.get("heading") or ""
    hm = re.search(r"(考点|重难点|易错点)\s*(\d+)", heading)
    heading_key = f"{hm.group(1)}{int(hm.group(2)):02d}" if hm else None

    primary_text = " ".join([
        q.get("stem", ""), q.get("material", ""), " ".join(q.get("options", [])),
        " ".join(s.get("prompt", "") for s in q.get("subQuestions", [])),
        " ".join(s.get("answer", "") for s in q.get("subQuestions", [])),
        q.get("answer", "") if isinstance(q.get("answer"), str) else "",
    ])
    secondary_text = q.get("explanation", "")
    scores = {}
    for tid, kws in TOPIC_KEYWORDS.items():
        sc = 2 * keyword_score(primary_text, kws) + keyword_score(secondary_text, kws)
        if sc > 0:
            scores[tid] = sc / (len(kws) ** 0.5)
    best = max(scores, key=scores.get) if scores else None
    ordered = sorted(scores.items(), key=lambda x: -x[1])

    # 专项训练以小节标题为准
    if heading_key and pid in HEADING_TOPIC and heading_key in HEADING_TOPIC[pid]:
        primary = HEADING_TOPIC[pid][heading_key]
        tids = [primary]
        for tid, sc in ordered[:2]:
            if tid != primary and sc >= 0.45 * (ordered[0][1] if ordered else 1):
                tids.append(tid)
        return primary, tids, UNIT_OF_TOPIC[primary], scores
    if pid == "drill03" and q["number"] in DRILL03_EXTRA_MIS and not heading_key:
        primary = DRILL03_EXTRA_MIS[q["number"]][1]
        return primary, [primary], "u5", scores
    if best is None:
        # 无关键词命中：单元卷回退到本单元，整卷回退到 u1-1
        if pid.startswith("unit"):
            unit = "u" + pid[4:]
            primary = next(t for t in UNIT_OF_TOPIC if UNIT_OF_TOPIC[t] == unit)
        else:
            primary = "u1-1"
        return primary, [primary], UNIT_OF_TOPIC[primary], scores
    tids = [best]
    for tid, sc in ordered[1:3]:
        if sc >= 0.62 * scores[best]:
            tids.append(tid)
    return best, tids, UNIT_OF_TOPIC[best], scores


def link_misconceptions(q, primary_topic):
    pid = q["paperId"]
    heading = q.get("heading") or ""
    hm = re.search(r"(考点|重难点|易错点)\s*(\d+)", heading)
    if pid == "drill03":
        if hm:
            key = f"易错点{int(hm.group(2)):02d}"
            if key in HEADING_MIS["drill03"]:
                return [HEADING_MIS["drill03"][key]]
        if q["number"] in DRILL03_EXTRA_MIS:
            return [DRILL03_EXTRA_MIS[q["number"]][0]]
    if pid.startswith("drill"):
        return []
    text = " ".join([q.get("stem", ""), " ".join(q.get("options", [])), q.get("material", ""),
                     " ".join(s.get("prompt", "") for s in q.get("subQuestions", []))])
    scored = []
    for m in MISCONCEPTIONS:
        if m["topicId"] != primary_topic:
            continue
        sc = keyword_score(text, m["keywords"])
        if sc >= 1:
            scored.append((sc, m["id"]))
    scored.sort(reverse=True)
    out = [mid for sc, mid in scored[:1] if sc >= 1]
    return out


def hash_legacy(q, a):
    """与旧版静态站 app.js cardKey 完全一致的 djb2 + base36。"""
    h = 5381
    for ch in q + "|" + a:
        h = ((h * 33) ^ ord(ch)) & 0xFFFFFFFF
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    if h == 0:
        return "0"
    out = ""
    while h:
        out = digits[h % 36] + out
        h //= 36
    return out


def source_rel(pdf_abs):
    return os.path.relpath(pdf_abs, RES).replace("\\", "/")


def clean_qtext(s):
    if not s:
        return s
    s = s.replace("\u3000", " ").strip()
    s = re.sub(r"^\s+", "", s)
    return s


def clean_stem(s, qtype):
    s = clean_qtext(s)
    if qtype == "choice":
        # 段落中误并进的下一组材料引导语（正常只在材料题出现）
        s = re.sub(r"(?:读图|读下图|阅读图文材料)?[，,]?\s*完成下面(?:小)?题[。.]?\s*", "", s)
        s = re.sub(r"\s{2,}", " ", s).strip()
    return s


def main():
    raw = json.load(open(RAW))
    # 丢弃题目残缺（选项全空且没有选项图片）
    drop = []
    for q in raw:
        if q["type"] == "choice" and all(o.strip() == "" for o in q["options"]) and not q.get("optionImages"):
            drop.append((q["paperId"], q["number"]))
    dropped = set(drop)

    questions = []
    canon_by_hash = {}
    ref = {}  # paperId -> number -> canonical qid
    paper_questions = {}  # paperId -> list of (number, qid, type)
    qid_seq = {}

    for q in raw:
        pid = q["paperId"]
        num = q["number"]
        if (pid, num) in dropped:
            continue
        qid_probe = f"{pid}-q{num:02d}"
        primary, tids, unit, scores = classify(q)
        if qid_probe in OVERRIDE:
            primary = OVERRIDE[qid_probe]
            tids = [primary]
            unit = UNIT_OF_TOPIC[primary]
        # 去重键
        if q["type"] == "choice":
            dk = "c|" + norm_text(q["stem"]) + "|" + "|".join(norm_text(o) for o in q["options"])
        else:
            dk = "s|" + norm_text(q.get("stem", "")) + "|" + "|".join(
                norm_text(s.get("prompt", "")) for s in q.get("subQuestions", []))
        if dk in canon_by_hash:
            cid = canon_by_hash[dk]
            ref.setdefault(pid, {})[num] = cid
            # 合并易错点标签
            cq = next(x for x in questions if x["id"] == cid)
            for mid in link_misconceptions(q, cq["topicId"]):
                if mid not in cq["misconceptionIds"]:
                    cq["misconceptionIds"].append(mid)
            paper_questions.setdefault(pid, []).append((num, cid, cq["type"]))
            continue
        qid = f"{pid}-q{num:02d}"
        canon_by_hash[dk] = qid
        ref.setdefault(pid, {})[num] = qid
        src = q.get("_src", {})
        item = {
            "id": qid,
            "paperId": pid,
            "number": num,
            "unit": unit,
            "topicId": primary,
            "topicIds": tids,
            "misconceptionIds": link_misconceptions(q, primary),
            "scope": "other" if qid in SCOPE_OTHER else "7a",
            "type": q["type"],
            "stem": clean_stem(q["stem"], q["type"]),
            "images": q.get("images", []),
            "options": [{"key": k, "text": clean_qtext(t)} for k, t in zip("ABCD", q.get("options", []))] if q["type"] == "choice" else [],
            "answer": q.get("answer", ""),
            "explanation": (q.get("explanation") or "").strip() or EXTRA_EXPLANATION.get(qid, ""),
            "source": {
                "paperId": pid,
                "number": num,
                "page": q.get("pageStart", 1),
                "pdf": source_rel(src.get("pdf", "")) if src.get("pdf") else "",
            },
        }
        if q.get("optionImages"):
            item["optionImages"] = q["optionImages"]
        if q.get("material"):
            item["material"] = clean_qtext(q["material"])
        if q.get("subQuestions"):
            item["subQuestions"] = [
                {"no": s["no"], "prompt": clean_qtext(s.get("prompt", "")),
                 "answer": clean_qtext(s.get("answer", "")) or clean_qtext(s.get("explanation", "")),
                 "explanation": (s.get("explanation") or "").strip()}
                for s in q["subQuestions"]
            ]
        # 难度与能力层级
        if item["type"] == "comprehensive":
            item["difficulty"] = 3
            item["ability"] = "综合"
        elif item["type"] == "choice":
            has_fig = bool(item["images"] or item.get("optionImages"))
            refs_fig = bool(re.search(r"图|材料|表|示意|统计", item["stem"]))
            if has_fig or refs_fig:
                item["difficulty"] = 2
                item["ability"] = "应用"
            elif len(item["stem"]) <= 32 and not re.search(r"原因|影响|意义|有利|不利|正确|错误|分析|说明|比较", item["stem"]):
                item["difficulty"] = 1
                item["ability"] = "识记"
            else:
                item["difficulty"] = 2
                item["ability"] = "理解"
        else:
            item["difficulty"] = 2
            item["ability"] = "理解"
        questions.append(item)
        paper_questions.setdefault(pid, []).append((num, qid, item["type"]))

    # ---------- 组卷 ----------
    papers = []
    order = ["unit1", "unit2", "unit3", "unit4", "unit5", "final2425", "mock2526", "drill01", "drill02", "drill03"]
    qbyid = {x["id"]: x for x in questions}
    for pid in order:
        rows = paper_questions.get(pid, [])
        if not rows:
            continue
        src = next(x for x in raw if x["paperId"] == pid).get("_src", {})
        kind = pid.rstrip("0123456789") if not pid.startswith("drill") else "drill"
        if pid.startswith("unit"):
            kind = "unit"
        elif pid == "final2425":
            kind = "final"
        elif pid == "mock2526":
            kind = "mock"
        # 分组
        if kind == "unit":
            objs = [(n, qid) for n, qid, t in rows if t == "choice"]
            subs = [(n, qid) for n, qid, t in rows if t != "choice"]
            sections = []
            if objs:
                sections.append({"title": "一、选择题", "kind": "objective",
                                 "questions": [{"id": qid, "score": 2} for n, qid in objs]})
            if subs:
                total = sum(2 for _ in objs) + 2 * len([1 for n, qid in subs if qbyid[qid]["type"] == "fill"])
                comps = [qid for n, qid in subs if qbyid[qid]["type"] == "comprehensive"]
                remaining = max(60, total + 4 * len(comps)) - total
                per = round(remaining / max(1, len(comps))) if comps else 0
                sec_qs = []
                for n, qid in subs:
                    sc = 2 if qbyid[qid]["type"] == "fill" else per
                    sec_qs.append({"id": qid, "score": sc})
                sections.append({"title": "二、非选择题", "kind": "subjective", "questions": sec_qs})
            full = sum(q["score"] for s in sections for q in s["questions"])
            n_total = len(rows)
            minutes = max(45, min(120, round(n_total * 2.5 / 5) * 5))
            paper = {
                "id": pid, "kind": "unit", "unit": int(pid[4:]),
                "title": PAPER_TITLES[pid], "subtitle": f"建议 {minutes} 分钟 · 共 {n_total} 题",
                "minutes": minutes, "fullScore": full, "sections": sections,
                "sourceName": src.get("sourceName", ""), "pdf": source_rel(src.get("pdf", "")),
            }
        elif kind in ("final", "mock"):
            objs = [(n, qid) for n, qid, t in rows if t == "choice"]
            comps = [(n, qid) for n, qid, t in rows if t != "choice"]
            sections = [
                {"title": "第Ⅰ卷 选择题", "kind": "objective",
                 "questions": [{"id": qid, "score": 2} for n, qid in objs]},
                {"title": "第Ⅱ卷 综合题", "kind": "subjective",
                 "questions": [{"id": qid, "score": COMP_SCORES.get(pid, {}).get(n, 10)} for n, qid in comps]},
            ]
            full = sum(q["score"] for s in sections for q in s["questions"])
            paper = {
                "id": pid, "kind": kind, "unit": None,
                "title": PAPER_TITLES[pid], "subtitle": f"{'60' if pid=='final2425' else '60'} 分钟 / {full} 分",
                "minutes": 60, "fullScore": full, "sections": sections,
                "sourceName": src.get("sourceName", ""), "pdf": source_rel(src.get("pdf", "")),
            }
        else:
            # 专项训练：按小节标题分组
            secs = []
            cur = None
            for n, qid, t in rows:
                q = qbyid[qid]
                # 用原始记录的 heading 分组
                orow = next(x for x in raw if x["paperId"] == pid and x["number"] == n)
                h = orow.get("heading") or ("易错点 12 环境问题的地区差异" if pid == "drill03" and 21 <= n <= 23 else "综合训练")
                h = re.sub(r"\s+", " ", h).strip()
                if cur is None or cur["title"] != h:
                    cur = {"title": h, "kind": "objective" if t == "choice" else "subjective", "questions": []}
                    secs.append(cur)
                score = 2 if t == "choice" else max(2, len(q.get("subQuestions", [])) * 2)
                cur["questions"].append({"id": qid, "score": score})
            for s in secs:
                has_sub = any(qbyid[x["id"]]["type"] != "choice" for x in s["questions"])
                s["kind"] = "subjective" if has_sub and all(qbyid[x["id"]]["type"] != "choice" for x in s["questions"]) else ("mixed" if has_sub else "objective")
            full = sum(q["score"] for s in secs for q in s["questions"])
            n_total = len(rows)
            paper = {
                "id": pid, "kind": "drill", "unit": None,
                "title": PAPER_TITLES[pid], "subtitle": f"专项突破 · 共 {n_total} 题",
                "minutes": max(30, min(90, round(n_total * 1.5 / 5) * 5)), "fullScore": full, "sections": secs,
                "sourceName": src.get("sourceName", ""), "pdf": source_rel(src.get("pdf", "")),
            }
        papers.append(paper)

    # ---------- 卡片迁移 ----------
    cards = []
    old = json.load(open(OLD_CARDS))
    for i, c in enumerate(old, 1):
        text = " ".join([c["q"], c["a"], c.get("why", ""), " ".join(c.get("wrong", []))])
        scores = {tid: keyword_score(text, kws) / (len(kws) ** 0.5) for tid, kws in TOPIC_KEYWORDS.items()}
        unit_prefix = f"u{c['unit']}-"
        unit_scores = {tid: sc for tid, sc in scores.items() if tid.startswith(unit_prefix)}
        best = max(unit_scores, key=unit_scores.get) if unit_scores and max(unit_scores.values()) > 0 else next(
            t for t in UNIT_OF_TOPIC if UNIT_OF_TOPIC[t] == f"u{c['unit']}")
        cards.append({
            "id": f"c{i:02d}",
            "unit": f"u{c['unit']}",
            "topicId": best,
            "legacyKey": hash_legacy(c["q"], c["a"]),
            "q": c["q"],
            "a": c["a"],
            "wrong": c.get("wrong", []),
            "why": c.get("why", ""),
        })
    # legacyKey 唯一性检查
    keys = [c["legacyKey"] for c in cards]
    if len(set(keys)) != len(keys):
        print("WARN duplicate legacy keys")

    os.makedirs(CONTENT, exist_ok=True)
    json.dump({"questions": questions}, open(os.path.join(CONTENT, "questions.json"), "w"), ensure_ascii=False, indent=1)
    json.dump({"papers": papers}, open(os.path.join(CONTENT, "papers.json"), "w"), ensure_ascii=False, indent=1)
    json.dump({"cards": cards}, open(os.path.join(CONTENT, "cards.json"), "w"), ensure_ascii=False, indent=1)

    # ---------- 报表 ----------
    from collections import Counter
    print(f"dropped malformed: {sorted(dropped)}")
    print(f"questions: {len(questions)}  papers: {len(papers)}  cards: {len(cards)}")
    print("by type:", dict(Counter(q["type"] for q in questions)))
    print("by unit:", dict(sorted(Counter(q["unit"] for q in questions).items())))
    print("by topic:", dict(sorted(Counter(q["topicId"] for q in questions).items())))
    print("with images:", sum(1 for q in questions if q["images"] or q.get("optionImages")))
    print("no explanation:", [(q["id"]) for q in questions if not q["explanation"]])
    print("no answer choice:", [(q["id"]) for q in questions if q["type"] == "choice" and not q["answer"]])
    print("mis linked:", sum(1 for q in questions if q["misconceptionIds"]))
    for p in papers:
        print(f"  paper {p['id']:10s} {p['kind']:6s} {p['minutes']:>3}min {p['fullScore']:>3}分  sections={len(p['sections'])}  q={sum(len(s['questions']) for s in p['sections'])}")
    print("cards by topic:", dict(sorted(Counter(c["topicId"] for c in cards).items())))


if __name__ == "__main__":
    main()
