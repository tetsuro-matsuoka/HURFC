// 総挙上重量の「重さのたとえ」シール（SQ・BP・DL それぞれ10段階）
//  thresholdKg：そのシールになる累計重量（kg）。DL は SQ・BP の半分
//  たとえの数：シールの重さ（thresholdKg）を「1つ分」として、合計がその何個分か（例：大型観光バス 約1.4台分）
//  img：シールの絵（public/images/stickers/ の画像）。null のシールは絵文字で表示
import type { VolumeLift } from "./types";

export type LiftType = VolumeLift;
export type Rarity = "NORMAL" | "RARE" | "SUPER_RARE" | "ULTRA_RARE";
export interface Sticker {
  id: string; // 例: "SQ-01"
  lift: LiftType;
  rank: number; // 1〜10
  thresholdKg: number; // 到達に必要な累計重量(kg)
  title: string; // シール名
  rarity: Rarity;
  short: string; // たとえの名前（例：大型観光バス）
  unit: string; // 数え方（例：台）
  emoji: string; // 絵がないときの絵文字
  img: string | null;
}

const IMG = (id: string) => `/images/stickers/${id.toLowerCase()}.webp`;
type Row = [id: string, rank: number, kg: number, title: string, rarity: Rarity, short: string, unit: string, emoji: string, hasImg: boolean];
const make = (lift: LiftType, rows: Row[]): Sticker[] =>
  rows.map(([id, rank, thresholdKg, title, rarity, short, unit, emoji, hasImg]) => ({ id, lift, rank, thresholdKg, title, rarity, short, unit, emoji, img: hasImg ? IMG(id) : null }));

// ※ 実在の会社のマーク・看板が描かれた絵（BP-05 自動販売機・BP-08 コンビニ）は入れていない（絵文字で表示）。マークのない絵ができたら hasImg を true に
export const STICKERS: Sticker[] = [
  // スクワット (SQ): 1kg 〜 2,500,000kg
  ...make("SQ", [
    ["SQ-01", 1, 1, "折りたたみ傘級", "NORMAL", "折りたたみ傘", "本", "☂️", true],
    ["SQ-02", 2, 100, "ママチャリ級", "NORMAL", "ママチャリ", "台", "🚲", true],
    ["SQ-03", 3, 1000, "原付スクーター級", "NORMAL", "原付スクーター", "台", "🛵", true],
    ["SQ-04", 4, 10000, "軽自動車級", "NORMAL", "軽自動車", "台", "🚗", true],
    ["SQ-05", 5, 50000, "中型トラック級", "RARE", "中型トラック", "台", "🚚", true],
    ["SQ-06", 6, 150000, "大型観光バス級", "RARE", "大型観光バス", "台", "🚌", true],
    ["SQ-07", 7, 350000, "新幹線級", "RARE", "新幹線", "両", "🚅", true],
    ["SQ-08", 8, 700000, "ジャンボ旅客機級", "SUPER_RARE", "ジャンボ旅客機", "機", "✈️", true],
    ["SQ-09", 9, 1300000, "超巨大コンテナ船級", "SUPER_RARE", "超巨大コンテナ船", "隻", "🚢", true],
    ["SQ-10", 10, 2500000, "超巨大宇宙ロケット級", "ULTRA_RARE", "超巨大宇宙ロケット", "機", "🚀", true],
  ]),
  // ベンチプレス (BP): 1kg 〜 2,500,000kg
  ...make("BP", [
    ["BP-01", 1, 1, "牛乳パック級", "NORMAL", "牛乳パック", "本", "🥛", true],
    ["BP-02", 2, 100, "お米級", "NORMAL", "お米の袋", "袋", "🌾", true],
    ["BP-03", 3, 1000, "冷蔵庫級", "NORMAL", "冷蔵庫", "台", "🧊", true],
    ["BP-04", 4, 10000, "グランドピアノ級", "NORMAL", "グランドピアノ", "台", "🎹", true],
    ["BP-05", 5, 50000, "自動販売機級", "RARE", "自動販売機", "台", "🥤", false],
    ["BP-06", 6, 150000, "プレハブ部室級", "RARE", "プレハブ部室", "棟", "🛖", true],
    ["BP-07", 7, 350000, "一軒家級", "RARE", "一軒家", "軒", "🏠", true],
    ["BP-08", 8, 700000, "コンビニ級", "SUPER_RARE", "コンビニ", "軒", "🏪", false],
    ["BP-09", 9, 1300000, "巨大ドームスタジアム級", "SUPER_RARE", "巨大ドームスタジアム", "棟", "🏟️", true],
    ["BP-10", 10, 2500000, "超高層電波タワー級", "ULTRA_RARE", "超高層電波タワー", "本", "🗼", true],
  ]),
  // デッドリフト (DL): 0.5kg 〜 1,250,000kg（SQ/BPの半分）
  ...make("DL", [
    ["DL-01", 1, 0.5, "大きめの大根級", "NORMAL", "大きめの大根", "本", "🥕", true],
    ["DL-02", 2, 50, "ラガーマン級", "NORMAL", "大人のラガーマン", "人", "🏉", true],
    ["DL-03", 3, 500, "乳牛級", "NORMAL", "乳牛", "頭", "🐄", true],
    ["DL-04", 4, 5000, "ティラノサウルス級", "NORMAL", "ティラノサウルス", "頭", "🦖", true],
    ["DL-05", 5, 25000, "アフリカゾウ級", "RARE", "アフリカゾウ", "頭", "🐘", true],
    ["DL-06", 6, 75000, "シロナガスクジラ級", "RARE", "シロナガスクジラ", "頭", "🐋", true],
    ["DL-07", 7, 175000, "超巨大クラーケン級", "RARE", "超巨大クラーケン", "匹", "🦑", true],
    ["DL-08", 8, 350000, "超巨大マンモス級", "SUPER_RARE", "超巨大マンモス", "頭", "🦣", true],
    ["DL-09", 9, 650000, "超巨大メガロドン級", "SUPER_RARE", "超巨大メガロドン", "匹", "🦈", true],
    ["DL-10", 10, 1250000, "伝説の巨竜級", "ULTRA_RARE", "伝説の巨竜", "頭", "🐉", true],
  ]),
];

/**
 * 累計重量から現在のシールと次のシールまでの進捗を取得する
 */
export function getStickerProgress(lift: LiftType, totalWeightKg: number) {
  const list = STICKERS.filter((s) => s.lift === lift).sort((a, b) => a.rank - b.rank);

  // 到達している中で最も高いランクを取得
  let current: Sticker | null = null;
  let next: Sticker | null = null;

  for (let i = 0; i < list.length; i++) {
    if (totalWeightKg >= list[i].thresholdKg) {
      current = list[i];
      next = list[i + 1] ?? null;
    } else {
      if (!current) next = list[i];
      break;
    }
  }

  // 次のシールまでの残り重量と進捗率(0〜100%)
  const remainingKg = next ? Math.max(0, next.thresholdKg - totalWeightKg) : 0;
  let progressPercent = 100;

  if (next) {
    const startKg = current ? current.thresholdKg : 0;
    const span = next.thresholdKg - startKg;
    progressPercent = span > 0 ? Math.min(100, Math.max(0, ((totalWeightKg - startKg) / span) * 100)) : 100;
  }

  return {
    list,
    current,
    next,
    remainingKg,
    progressPercent: Number(progressPercent.toFixed(1)),
    unlocked: list.filter((s) => totalWeightKg >= s.thresholdKg),
  };
}

// そのシールのたとえで何個分か（シールの重さを1つ分として）
export const countOf = (s: Sticker, kg: number) => kg / s.thresholdKg;
// 数の見せ方：10未満は小数1桁、それ以上は整数（3桁区切り）
export const fmtCount = (n: number) => (n < 10 ? (Math.round(n * 10) / 10).toLocaleString("ja-JP") : Math.round(n).toLocaleString("ja-JP"));
export const RARITY_LABEL: Record<Rarity, string> = { NORMAL: "ノーマル", RARE: "レア", SUPER_RARE: "スーパーレア", ULTRA_RARE: "ウルトラレア" };
