"use client";

// 折れ線グラフ（体重推移・Big3合計推移）
// 表示幅に合わせて描き直すので、スマホでも文字がつぶれません。

import { useEffect, useId, useRef, useState } from "react";
import { WEIGHT_DOTS_MAX, fmt1, md, niceScale, weightScale, weightSummary, type Point } from "@/lib/calc";
import { TipBox, useChartTip } from "./ChartTip";

// minRange：縦軸の最小の幅（値の差が小さくても線がつぶれないように。体重比などは小さく）/ digits：縦軸の小数の桁
// unit：吹き出しの数値の単位 / note：吹き出しに添える文（例：体重の測定タイミング「練習後」）
type Props = {
  pts: Point[];
  h?: number;
  color?: string;
  label?: boolean;
  width?: number;
  minRange?: number;
  digits?: number;
  unit?: string;
  note?: (d: string) => string;
  fmt?: (v: number) => string; // 目盛り・吹き出しの数値の表示（タイム種目は 4:50 の形など）
  onPick?: (d: string) => void; // 点をタップ（クリック）したとき
  // weight：体重のグラフ（縦軸は 最小−1kg〜最大+1kg・2kg刻みの破線、〇ポチは点数で自動、上に期間平均・変化幅）
  weight?: boolean;
};

export default function LineChart({ pts, h = 170, color = "var(--accent)", label = true, width, minRange = 2, digits = 1, unit = "", note, fmt, onPick, weight = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const tip = useChartTip(ref); // タップ／マウスで吹き出し（小さなグラフ label=false では使わない）
  const [w, setW] = useState(width ?? 600);
  const gid = "g" + useId().replace(/[^a-zA-Z0-9]/g, "");

  useEffect(() => {
    if (width || !ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver(() => setW(Math.max(200, el.clientWidth)));
    ro.observe(el);
    setW(Math.max(200, el.clientWidth));
    return () => ro.disconnect();
  }, [width]);

  if (pts.length < 2) {
    return label ? <div className="empty">データが2件以上になるとグラフを表示します</div> : <span className="muted">—</span>;
  }

  const vs = pts.map((p) => p.v);
  let lo = Math.min(...vs),
    hi = Math.max(...vs);
  if (hi - lo < minRange) {
    const c = (hi + lo) / 2;
    lo = c - minRange / 2;
    hi = c + minRange / 2;
  }
  // 少しだけ余白をとってから、キリの良い目盛りに合わせて上下を広げる
  const padY = (hi - lo) * 0.05;
  const sc = weight ? weightScale(vs) : niceScale(lo - padY, hi + padY);
  lo = sc.lo;
  hi = sc.hi;
  const L = label ? 38 : 4,
    R = 8,
    T = 10,
    B = label ? 22 : 4;
  const t0 = new Date(pts[0].d).getTime(),
    t1 = new Date(pts[pts.length - 1].d).getTime();
  const X = (d: string) => L + ((new Date(d).getTime() - t0) / (t1 - t0 || 1)) * (w - L - R);
  const Y = (v: number) => T + ((hi - v) / (hi - lo)) * (h - T - B);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${X(p.d).toFixed(1)},${Y(p.v).toFixed(1)}`).join("");
  const last = pts[pts.length - 1];
  const area = `${path}L${X(last.d).toFixed(1)},${h - B}L${X(pts[0].d).toFixed(1)},${h - B}Z`;
  const ticks = sc.ticks;
  const act = label && tip.active ? pts.find((p) => p.d === tip.active) ?? null : null;
  const fmtV = (v: number) => (Math.round(v * 10 ** Math.max(digits, 1)) / 10 ** Math.max(digits, 1)).toFixed(Math.max(digits, 1));

  const sum = weight && label ? weightSummary(pts) : null;
  return (
    <>
    {sum && <WeightSummary mean={sum.mean} change={sum.change} />}
    <div ref={ref} style={{ width: width ? width : "100%", height: h, position: "relative" }}>
      <svg className="chart" viewBox={`0 0 ${w} ${h}`} width="100%" style={{ display: "block", height: h }}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={0.18} />
            <stop offset="1" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        {label &&
          ticks.map((v, i) => (
            <g key={i}>
              <line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke="#e7e8e4" strokeWidth={1} strokeDasharray={weight ? "3 3" : undefined} />
              <text x={L - 6} y={Y(v) + 4} textAnchor="end">
                {fmt ? fmt(v) : v.toFixed(sc.dec)}
              </text>
            </g>
          ))}
        {label && (
          <>
            <text x={L} y={h - 4}>
              {md(pts[0].d)}
            </text>
            <text x={w - R} y={h - 4} textAnchor="end">
              {md(last.d)}
            </text>
          </>
        )}
        <path d={area} fill={`url(#${gid})`} />
        <path d={path} fill="none" stroke={color} strokeWidth={label ? 2.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
        {/* 〇ポチ：体重は点が31個以下なら測った日すべてに小さな白抜きの〇、32個以上なら出さない（触った日だけ大きな〇）。体重以外は最後の点だけ */}
        {label &&
          (weight
            ? pts.length <= WEIGHT_DOTS_MAX &&
              pts.map((p) => <circle key={p.d} cx={X(p.d)} cy={Y(p.v)} r={2.5} fill="#ffffff" stroke={color} strokeWidth={1.5} />)
            : <circle cx={X(last.d)} cy={Y(last.v)} r={4.5} fill={color} />)}
        {/* 選んだ日：縦の破線と強調の点 */}
        {act && (
          <g pointerEvents="none">
            <line x1={X(act.d)} x2={X(act.d)} y1={T} y2={h - B} stroke="#8a929c" strokeWidth={1} strokeDasharray="4 3" />
            <circle cx={X(act.d)} cy={Y(act.v)} r={6} fill="#fff" stroke={color} strokeWidth={3} />
          </g>
        )}
        {/* 透明な判定エリア（グラフ全体。縦の列のどこを触っても、その日付が選ばれる） */}
        {label && <rect x={L} y={0} width={Math.max(0, w - L - R)} height={h} fill="transparent" style={{ cursor: "pointer" }} {...tip.handlers(w, pts.map((p) => p.d), X, onPick)} />}
      </svg>
      {act && (
        <TipBox x={X(act.d)} w={w}>
          <div className="tip-d">{md(act.d)}</div>
          <div className="tip-v">
            {fmt ? fmt(act.v) : fmtV(act.v)}
            {unit && ` ${unit}`}
          </div>
          {note?.(act.d) && <div className={`tip-n ${note(act.d) === "時間未記録" ? "none" : ""}`}>{note(act.d)}</div>}
        </TipBox>
      )}
    </div>
    </>
  );
}

// 体重グラフの上：期間平均と変化幅（最初と最新の差）
export function WeightSummary({ mean, change }: { mean: number; change: number }) {
  return (
    <div className="w-sum">
      <span>
        期間平均 <b className="num">{fmt1(mean)}</b>kg
      </span>
      <span>
        変化幅{" "}
        <b className={`num ${change > 0 ? "up" : change < 0 ? "down" : ""}`}>
          {change > 0 ? "+" : ""}
          {fmt1(change)}
        </b>
        kg
      </span>
    </div>
  );
}
