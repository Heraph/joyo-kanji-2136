#!/usr/bin/env python3
"""
KANJIDIC2(XML/GZ) + KanjiVG(SVG 디렉터리 또는 ZIP)에서
상용한자(2,136자) 오프라인 캐시용 JSON을 생성하는 정제 스크립트.

사용 예시:
  python scripts/build_kanji_data.py \
    --kanjidic2 ./raw/kanjidic2.xml.gz \
    --kanjivg ./raw/kanjivg-20220427.zip \
    --korean-map ./raw/kanji_ko_meanings.json \
    --output ./data/kanji_full.json

옵션 설명:
  --kanjidic2   : EDRDG KANJIDIC2 XML 또는 .xml.gz 경로
  --kanjivg     : KanjiVG SVG ZIP 파일 또는 kanji/ 디렉터리 경로
  --korean-map  : {"漢": {"meaning": "한나라 한", "example": {"ja": "...", "yomi": "...", "ko": "..."}}}
                  형태의 선택적 한글 뜻/예문 매핑 JSON (미지정 시 기본 구조만 생성)
  --output      : 출력 JSON 경로 (기본: ./data/kanji_full.json)
"""

import argparse
import gzip
import json
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

JOYO_GRADES = {"1", "2", "3", "4", "5", "6", "8"}
SVG_NS = {"svg": "http://www.w3.org/2000/svg"}


def open_xml(path: Path):
    if path.suffix == ".gz":
        return gzip.open(path, "rb")
    return open(path, "rb")


def extract_kanjivg_paths(svg_bytes: bytes) -> list[str]:
    root = ET.fromstring(svg_bytes)
    paths = []
    for elem in root.iter():
        if elem.tag.endswith("path"):
            d = elem.attrib.get("d")
            if d:
                paths.append(d)
    return paths


def load_strokes_from_source(kanjivg_path: Path | None, codepoint_hex: str) -> list[str]:
    if not kanjivg_path:
        return []
    filename = f"{codepoint_hex.zfill(5)}.svg"
    if kanjivg_path.is_dir():
        target = kanjivg_path / filename
        if target.exists():
            return extract_kanjivg_paths(target.read_bytes())
        return []
    if kanjivg_path.is_file() and kanjivg_path.suffix == ".zip":
        # ZIP 내부의 kanji/XXXXX.svg 경로 탐색은 사전 인덱스 권장
        return []
    return []


def build_kanjivg_zip_index(kanjivg_path: Path | None):
    if not kanjivg_path or not kanjivg_path.is_file() or kanjivg_path.suffix != ".zip":
        return None, {}
    zf = zipfile.ZipFile(kanjivg_path, "r")
    index = {}
    for name in zf.namelist():
        if name.lower().endswith(".svg") and "-" not in Path(name).stem:
            stem = Path(name).stem.lower()
            index[stem] = name
    return zf, index


def parse_kanjidic2(kanjidic_path: Path, kanjivg_path: Path | None, ko_map: dict) -> list[dict]:
    zf, zip_index = build_kanjivg_zip_index(kanjivg_path)
    items = []

    try:
        with open_xml(kanjidic_path) as fh:
            tree = ET.parse(fh)
        root = tree.getroot()

        for char_el in root.findall("character"):
            literal = char_el.findtext("literal", "").strip()
            if not literal:
                continue

            grade = char_el.findtext("misc/grade", "").strip()
            if grade not in JOYO_GRADES:
                continue

            on_readings = [
                r.text.strip()
                for r in char_el.findall("reading_meaning/rmgroup/reading[@r_type='ja_on']")
                if r.text
            ]
            kun_readings = [
                r.text.strip()
                for r in char_el.findall("reading_meaning/rmgroup/reading[@r_type='ja_kun']")
                if r.text
            ]
            en_meanings = [
                m.text.strip()
                for m in char_el.findall("reading_meaning/rmgroup/meaning")
                if m.text and "m_lang" not in m.attrib
            ]

            hex_code = f"{ord(literal):05x}"
            if zf is not None and hex_code in zip_index:
                strokes = extract_kanjivg_paths(zf.read(zip_index[hex_code]))
            else:
                strokes = load_strokes_from_source(kanjivg_path, hex_code)

            extra = ko_map.get(literal, {})
            primary_reading = extra.get("primaryReading") or (
                kun_readings[0].split(".")[0].replace("-", "")
                if kun_readings
                else (on_readings[0] if on_readings else literal)
            )
            meaning = extra.get("meaning") or (en_meanings[0] if en_meanings else "뜻 미등록")
            example = extra.get("example") or {
                "ja": f"{literal}の れんしゅうです。",
                "yomi": f"{primary_reading}の れんしゅうです。",
                "ko": f"{literal} 연습 문장입니다. (korean-map으로 예문을 교체해 주세요.)"
            }

            items.append({
                "kanji": literal,
                "grade": int(grade),
                "meaning": meaning,
                "primaryReading": primary_reading,
                "onReadings": on_readings,
                "kunReadings": kun_readings,
                "audioText": primary_reading,
                "example": example,
                "strokes": strokes
            })
    finally:
        if zf is not None:
            zf.close()

    return items


def main():
    parser = argparse.ArgumentParser(description="KANJIDIC2 + KanjiVG 상용한자 오프라인 JSON 빌더")
    parser.add_argument("--kanjidic2", required=True, type=Path, help="KANJIDIC2 XML 또는 .xml.gz 경로")
    parser.add_argument("--kanjivg", default=None, type=Path, help="KanjiVG SVG 디렉터리 또는 ZIP 경로")
    parser.add_argument("--korean-map", default=None, type=Path, help="한글 뜻/예문 오버라이드 JSON 경로")
    parser.add_argument("--output", default=Path("./data/kanji_full.json"), type=Path, help="출력 JSON 경로")
    args = parser.parse_args()

    ko_map = {}
    if args.korean_map and args.korean_map.exists():
        ko_map = json.loads(args.korean_map.read_text(encoding="utf-8"))

    items = parse_kanjidic2(args.kanjidic2, args.kanjivg, ko_map)
    payload = {
        "meta": {
            "name": "상용한자 2136 오프라인 데이터셋",
            "totalTarget": 2136,
            "count": len(items),
            "sources": {
                "dictionary": "KANJIDIC2 (EDRDG)",
                "strokes": "KanjiVG (Ulrich Apel)"
            },
            "license": "CC BY-SA 3.0 / 4.0"
        },
        "items": items
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[완료] {len(items)}자 생성 -> {args.output}")


if __name__ == "__main__":
    main()
