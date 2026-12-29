import csv, json, re
from pathlib import Path

in_path = Path("raw/joyo_ko.csv")
out_path = Path("raw/kanji_ko_meanings.json")
out = {}

with open(in_path, "r", encoding="utf-8-sig", newline="") as f:
    reader = csv.reader(f)
    for row in reader:
        if len(row) < 2:
            continue
        meaning = row[0].strip()
        kanji = row[1].strip()
        on_raw = row[2].strip() if len(row) > 2 else ""
        kun_raw = row[3].strip() if len(row) > 3 else ""

        if not meaning or len(kanji) != 1:
            continue

        # 훈독 첫 번째를 대표 읽기로, 없으면 음독 첫 번째 사용
        pick_src = kun_raw or on_raw
        primary = re.split(r"[、,/・\s]+", pick_src)[0].strip() if pick_src else ""

        entry = {"meaning": meaning}
        if primary:
            entry["primaryReading"] = primary
        out[kanji] = entry

out_path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"[매핑 완료] 총 {len(out)}자 -> {out_path}")
for k in list(out.keys())[:3]:
    print(" ", k, "->", out[k])
