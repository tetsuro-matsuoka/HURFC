// 総挙上重量の「重さのたとえ」シール（SQ・BP・DL それぞれ8段階。10倍ごとに進化）
//  base：そのシールになる重さ（kg）／ per：base kg あたりの数（例：1kg で折りたたみ傘 約2本）／ unit：数え方
//  img：あとで絵に差し替えるときの画像（例：/images/stickers/sq-5.png）。null なら絵文字を表示
import type { VolumeLift } from "./types";

export type Sticker = { no: string; emoji: string; name: string; short: string; base: number; per: number; unit: string; img: string | null };

const S = (no: string, emoji: string, name: string, short: string, base: number, per: number, unit: string): Sticker => ({ no, emoji, name, short, base, per, unit, img: null });

export const STICKERS: Record<VolumeLift, Sticker[]> = {
  SQ: [
    S("SQ-01", "☂️", "折りたたみ傘級", "折りたたみ傘", 1, 2, "本"),
    S("SQ-02", "🚲", "ママチャリ級", "ママチャリ", 10, 1, "台"),
    S("SQ-03", "🛵", "原付スクーター級", "原付スクーター", 100, 1, "台"),
    S("SQ-04", "🚗", "軽自動車級", "軽自動車", 1000, 1, "台"),
    S("SQ-05", "🚌", "大型観光バス級", "大型観光バス", 10000, 1, "台"),
    S("SQ-06", "🚅", "新幹線級", "新幹線", 100000, 2, "両"),
    S("SQ-07", "⛴️", "大型フェリー級", "大型フェリー", 1000000, 1, "隻"),
    S("SQ-08", "🚢", "豪華客船級", "豪華客船", 10000000, 1, "セット"),
  ],
  BP: [
    S("BP-01", "🥛", "牛乳パック級", "1Lの牛乳パック", 1, 1, "本"),
    S("BP-02", "🌾", "お米の袋級", "お米の袋", 10, 1, "袋"),
    S("BP-03", "🧊", "冷蔵庫級", "ファミリー用冷蔵庫", 100, 1, "台"),
    S("BP-04", "🎹", "グランドピアノ級", "グランドピアノ", 1000, 3, "台"),
    S("BP-05", "🛖", "プレハブ部室級", "プレハブの部室", 10000, 1, "棟"),
    S("BP-06", "🏠", "一軒家級", "木造の一軒家", 100000, 2.5, "軒"),
    S("BP-07", "🏫", "校舎級", "小学校の校舎", 1000000, 1, "棟"),
    S("BP-08", "🏢", "マンション群級", "マンション数棟", 10000000, 1, "セット"),
  ],
  DL: [
    S("DL-01", "🥕", "大根級", "大きめの大根", 1, 1, "本"),
    S("DL-02", "🐕", "柴犬級", "柴犬", 10, 1, "匹"),
    S("DL-03", "🏉", "ラガーマン級", "大人のラガーマン", 100, 1, "人"),
    S("DL-04", "🐄", "乳牛級", "乳牛", 1000, 1.5, "頭"),
    S("DL-05", "🦖", "ティラノサウルス級", "ティラノサウルス", 10000, 1.3, "頭"),
    S("DL-06", "🐋", "シロナガスクジラ級", "シロナガスクジラ", 100000, 1, "頭"),
    S("DL-07", "🐋", "クジラの大群級", "シロナガスクジラ", 1000000, 7, "頭"),
    S("DL-08", "🐉", "伝説の海獣級", "伝説の海獣", 10000000, 0.5, "体"),
  ],
};

// 何番目のシールか（0〜7）。1kg 未満は -1（まだシールなし）
export const stickerIndex = (kg: number) => (kg >= 1 ? Math.min(7, Math.floor(Math.log10(kg) + 1e-9)) : -1);
// そのシールのたとえで何個分か
export const countOf = (s: Sticker, kg: number) => (kg / s.base) * s.per;
// 数の見せ方：10未満は小数1桁、それ以上は整数（3桁区切り）
export const fmtCount = (n: number) => (n < 10 ? (Math.round(n * 10) / 10).toLocaleString("ja-JP") : Math.round(n).toLocaleString("ja-JP"));
