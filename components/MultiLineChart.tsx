"use client";

// 複数の折れ線を重ねて比較するグラフ（体組成の「全体・FW・BK」の推移など）
// 表示幅に合わせて描き直すので、スマホでも横にはみ出しません。

import { useEffect, useRef, useState } from "react";
import { WEIGHT_DOTS_MAX, md, niceScale, weightScale, weightSummary, type Point } from "@/lib/calc";
import { WeightSummary } from "./LineChart";
import { TipBox, useChartTip } from "./ChartTip";

// dash：点線で描く（平均の基準線など）
// dots：すべての記録の点に丸を付ける（自分の推移など）
export type Series = { label: string; color: string; pts: Point[]; dash?: boolean; dots?: boolean };

// minRange：縦軸の最小の幅（体重比のように差が小さい値でも線がつぶれないように）
// unit：吹き出しの単位 / note：吹き出しで1本目の線（自分）に添える文（例：「練習後」）
// fmt：目盛り・吹き出しの数値の表示（タイム種目は 4:50 の形など）
// noteAny：吹き出しの文を、1本目の線に点が無い日にも出す（例：その週のメニュー）
// onPick：グラフをタップ（クリック）したときに選んだ日付を知らせる
type Props = {
  series: Series[];
  h?: number;
  digits?: number;
  minRange?: number;
  unit?: string;
  note?: (d: string) => string;
  noteAny?: boolean;
  fmt?: (v: number) => string;
  onPick?: (d: string) => void;
  // weekly：横軸には記録がある日（週の月曜日）だけを表示（間の日付は出さない。多いときは間引く）
  weekly?: boolean;
  // weight：体重のグラフ（縦軸は 最小−1kg〜最大+1kg・2kg刻みの破線、〇ポチは点数で自動、上に1本目の線の期間平均・変化幅）
  weight?: boolean;
};
export default function MultiLineChart({ series, h = 200, digits = 1, minRange = 1, unit = "", note, noteAny, fmt, onPick, weekly, weight = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const tip = useChartTip(ref);
  const [w, setW] = useState(600);

  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver(() => setW(Math.max(220, el.clientWidth)));
    ro.observe(el);
    setW(Math.max(220, el.clientWidth));
    return () => ro.disconnect();
  }, []);

  const all = series.flatMap((s) => s.pts);
  const dates = all.map((p) => p.d).sort();

  return (
    <div ref={ref} style={{ width: "100%" }}>
      {/* 凡例 */}
      <div className="legend">
        {series.map((s) => (
          <span key={s.label}>
            <i style={s.dash ? { background: `repeating-linear-gradient(90deg, ${s.color} 0 4px, transparent 4px 7px)` } : { background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      {/* 体重：1本目の線（自分・全体）の期間平均と変化幅 */}
      {weight && (() => {
        const sm = weightSummary(series[0]?.pts ?? []);
        return sm ? <WeightSummary mean={sm.mean} change={sm.change} /> : null;
      })()}
      {all.length < 2 || dates[0] === dates[dates.length - 1] ? (
        <div className="empty">データが2日分以上になるとグラフを表示します</div>
      ) : (
        <Chart series={series} w={w} h={h} digits={digits} minRange={minRange} first={dates[0]} last={dates[dates.length - 1]} tip={tip} unit={unit} note={note} noteAny={noteAny} fmt={fmt} onPick={onPick} weekly={weekly} weight={weight} />
      )}
    </div>
  );
}

function Chart({
  series,
  w,
  h,
  digits,
  minRange,
  first,
  last,
  tip,
  unit,
  note,
  noteAny,
  fmt,
  onPick,
  weekly,
  weight,
}: {
  series: Series[];
  w: number;
  h: number;
  digits: number;
  minRange: number;
  first: string;
  last: string;
  tip: ReturnType<typeof useChartTip>;
  unit: string;
  note?: (d: string) => string;
  noteAny?: boolean;
  fmt?: (v: number) => string;
  onPick?: (d: string) => void;
  weekly?: boolean;
  weight?: boolean;
}) {
  const vs = series.flatMap((s) => s.pts.map((p) => p.v));
  let lo = Math.min(...vs),
    hi = Math.max(...vs);
  if (hi - lo < minRange) {
    const c = (hi + lo) / 2;
    lo = c - minRange / 2;
    hi = c + minRange / 2;
  }
  // 少しだけ余白をとってから、キリの良い目盛りに合わせて上下を広げる
  const pad = (hi - lo) * 0.05;
  const sc = weight ? weightScale(vs) : niceScale(lo - pad, hi + pad);
  lo = sc.lo;
  hi = sc.hi;
  const L = 40,
    R = 10,
    T = 10,
    B = 22;
  const t0 = new Date(first).getTime(),
    t1 = new Date(last).getTime();
  const X = (d: string) => L + ((new Date(d).getTime() - t0) / (t1 - t0 || 1)) * (w - L - R);
  const Y = (v: number) => T + ((hi - v) / (hi - lo)) * (h - T - B);
  const ticks = sc.ticks;
  const mid = new Date((t0 + t1) / 2);
  const midStr = `${mid.getFullYear()}-${String(mid.getMonth() + 1).padStart(2, "0")}-${String(mid.getDate()).padStart(2, "0")}`;

  // 吹き出しで選べる日付（どれかの線に値がある日）
  const allDates = [...new Set(series.flatMap((s) => s.pts.map((p) => p.d)))].sort();
  const act = tip.active;
  const at = (s: Series) => (act ? s.pts.find((p) => p.d === act) ?? null : null);
  const fmtV = (v: number) => (fmt ? fmt(v) : v.toFixed(Math.max(digits, 1)));
  return (
    <div style={{ position: "relative" }}>
    <svg className="chart" viewBox={`0 0 ${w} ${h}`} width="100%" style={{ display: "block", height: h }}>
      {ticks.map((v, i) => (
        <g key={i}>
          <line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke="#e7e8e4" strokeWidth={1} strokeDasharray={weight ? "3 3" : undefined} />
          <text x={L - 6} y={Y(v) + 4} textAnchor="end">
            {fmt ? fmt(v) : v.toFixed(sc.dec)}
          </text>
        </g>
      ))}
      {weekly ? (
        // 週ごとのデータ：記録がある週の月曜日だけ（幅に入りきらないときは等間隔に間引く。最初と最後は必ず出す）
        (() => {
          const max = Math.max(2, Math.floor((w - L - R) / 46));
          const step = Math.ceil(allDates.length / max);
          const show = allDates.filter((_, i) => i % step === 0 || i === allDates.length - 1);
          if (show.length > 2 && allDates.indexOf(show[show.length - 1]) - allDates.indexOf(show[show.length - 2]) < step) show.splice(show.length - 2, 1);
          return show.map((d, i) => (
            <text key={d} x={X(d)} y={h - 4} textAnchor={i === 0 && show.length > 1 ? "start" : i === show.length - 1 && show.length > 1 ? "end" : "middle"}>
              {md(d)}
            </text>
          ));
        })()
      ) : (
        <>
          <text x={L} y={h - 4}>
            {md(first)}
          </text>
          <text x={(L + w - R) / 2} y={h - 4} textAnchor="middle">
            {md(midStr)}
          </text>
          <text x={w - R} y={h - 4} textAnchor="end">
            {md(last)}
          </text>
        </>
      )}
      {series.map((s) => {
        if (!s.pts.length) return null;
        const path = s.pts.map((p, i) => `${i ? "L" : "M"}${X(p.d).toFixed(1)},${Y(p.v).toFixed(1)}`).join("");
        const end = s.pts[s.pts.length - 1];
        return (
          <g key={s.label}>
            <path
              d={path}
              fill="none"
              stroke={s.color}
              strokeWidth={s.dash ? 1.8 : 2.4}
              strokeDasharray={s.dash ? "5 4" : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {/* 体重：点線（平均）以外の線は、点が31個以下なら測った日すべてに小さな白抜きの〇、32個以上なら出さない（触った日だけ大きな〇） */}
            {weight
              ? !s.dash &&
                s.pts.length <= WEIGHT_DOTS_MAX &&
                s.pts.map((p) => <circle key={p.d} cx={X(p.d)} cy={Y(p.v)} r={2.5} fill="#ffffff" stroke={s.color} strokeWidth={1.5} />)
              : s.dots
                ? s.pts.map((p) => <circle key={p.d} cx={X(p.d)} cy={Y(p.v)} r={3.5} fill={s.color} />)
                : !s.dash && <circle cx={X(end.d)} cy={Y(end.v)} r={3.5} fill={s.color} />}
          </g>
        );
      })}
      {/* 選んだ日：縦の破線と、各線の強調の点 */}
      {act && (
        <g pointerEvents="none">
          <line x1={X(act)} x2={X(act)} y1={T} y2={h - B} stroke="#8a929c" strokeWidth={1} strokeDasharray="4 3" />
          {series.map((s) => {
            const p = at(s);
            return p ? <circle key={s.label} cx={X(p.d)} cy={Y(p.v)} r={5.5} fill="#fff" stroke={s.color} strokeWidth={3} /> : null;
          })}
        </g>
      )}
      {/* 透明な判定エリア（グラフ全体。縦の列のどこを触っても、その日付が選ばれる） */}
      <rect x={L} y={0} width={Math.max(0, w - L - R)} height={h} fill="transparent" style={{ cursor: "pointer" }} {...tip.handlers(w, allDates, X, onPick)} />
    </svg>
    {act && (
      <TipBox x={X(act)} w={w}>
        <div className="tip-d">{md(act)}</div>
        {series.map((s, i) => {
          const p = at(s);
          if (!p) return null;
          return (
            // 1本目（自分・全体など）は大きく、2本目以降は小さく。名前は凡例の最初の言葉（「BK平均 72.5kg」→「BK平均」）
            <div key={s.label} className={i === 0 ? "tip-v" : "tip-s"}>
              <i style={{ background: s.color }} />
              <span className="tip-l">{s.label.split(" ")[0]}</span>
              {fmtV(p.v)}
              {unit && ` ${unit}`}
            </div>
          );
        })}
        {/* 測った時間など（1本目＝自分の点がある日だけ） */}
        {(noteAny || (series[0] && at(series[0]))) && note?.(act) && <div className={`tip-n ${note(act) === "時間未記録" ? "none" : ""}`}>{note(act)}</div>}
      </TipBox>
    )}
    </div>
  );
}
