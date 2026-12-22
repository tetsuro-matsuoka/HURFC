"use client";

// チームダッシュボード『体組成』
//  0. 一番上：当日の体重入力状況（未入力・入力済の選手。入力済は体重つき）
//  1. 上部：全体・FW・BK の体重の平均カード（区分・人数・選んだ日時点の平均だけ）
//  2. その下：全体・FW・BK の体重の推移グラフ（期間を切り替え）
//  3. 一番下：選手別の体組成（最新値）の表
// 一番下の表の列は「項目設定」の体組成の項目（体重・体脂肪率など。並び順どおり）
// カード・グラフの見た目は『フィジカル』と共通（GroupStats.tsx）

import { useMemo, useState } from "react";
import LineChart from "./LineChart";
import MultiLineChart from "./MultiLineChart";
import { DateBar, GroupCards, PeriodSeg, avg, groupTrend, splitGroups, valueAsOf, type GroupKey, type Period } from "./GroupStats";
import type { Ctx } from "./Shared";
import { addDays, fmt1, md, latestWeight, metricLatest, metricsOf, today, unitOf, weightAgo, weights, fmtMetric } from "@/lib/calc";
import type { Member } from "@/lib/types";

export default function BodyPanel({ ctx, ps }: { ctx: Ctx; ps: Member[] }) {
  const defs = metricsOf(ctx.metrics, "体組成");
  const [d, setD] = useState(today());
  const [period, setPeriod] = useState<Period>(30);
  const groups = splitGroups(ps);

  // 平均カード・推移グラフとも「体重」だけ（毎日の記録の体重。項目設定で名前を変えていればその名前で表示）
  const weightName = defs.find((x) => x.key === "weight")?.name ?? "体重";
  const weightPts = useMemo(() => new Map(ps.map((m) => [m.id, weights(m)])), [ps]);
  const at = (g: GroupKey, day: string) => avg(groups[g].map((m) => valueAsOf(weightPts.get(m.id) ?? [], day)));
  const first = [...weightPts.values()].map((p) => p[0]?.d).filter(Boolean).sort()[0] ?? null;
  const chart = groupTrend(d, period, first, at);

  return (
    <>
      {/* 一番上：今日の体重の入力状況（未入力・入力済の選手） */}
      <WeightToday ctx={ctx} ps={ps} />

      <div className="card">
        {/* 見出しは『フィジカル』の種目プルダウンと同じ位置に、短く1つだけ */}
        <div className="ctl-title">{weightName}（kg）</div>
        <DateBar d={d} setD={setD} />
        <GroupCards groups={groups} d={d} unit="kg" at={at} fmt={fmt1} diff={false} />
      </div>

      <div className="card">
        <h3>全体・FW・BK の{weightName}推移（kg）</h3>
        <PeriodSeg period={period} setPeriod={setPeriod} />
        <MultiLineChart series={chart} unit="kg" weight />
      </div>

      <PlayerBodyTable ctx={ctx} ps={ps} />
    </>
  );
}

// 選手別の体組成（最新値）の表
function PlayerBodyTable({ ctx, ps }: { ctx: Ctx; ps: Member[] }) {
  const defs = metricsOf(ctx.metrics, "体組成");
  const diffCell = (v: number | null) =>
    v == null ? (
      <span className="muted">—</span>
    ) : (
      <span className={v >= 0 ? "up" : "down"}>
        {v >= 0 ? "+" : ""}
        {fmt1(v)}
      </span>
    );
  return (
    <div className="card">
      <h3>
        選手別 体組成 <small>最新値 ・ 名前をタップで推移グラフ</small>
      </h3>
      <div className="scroll">
        <table className="tbl">
          <tbody>
            <tr>
              <th>選手</th>
              <th>体重の推移（30日）</th>
              <th className="r">体重7日差</th>
              <th className="r">体重30日差</th>
              {defs.map((x) => (
                <th className="r" key={x.id}>
                  {x.name}
                  {unitOf(x) && `(${unitOf(x)})`}
                </th>
              ))}
            </tr>
            {ps.map((m) => {
              const lw = latestWeight(m),
                a7 = weightAgo(m, 7),
                a30 = weightAgo(m, 30);
              return (
                <tr key={m.id} className="click" onClick={() => ctx.openPlayer(m.id)}>
                  <td style={{ whiteSpace: "nowrap" }}>{m.name}</td>
                  <td>
                    <LineChart pts={weights(m, 30)} h={30} width={110} label={false} color="var(--navy)" />
                  </td>
                  <td className="r num">{diffCell(lw && a7 ? lw.v - a7.v : null)}</td>
                  <td className="r num">{diffCell(lw && a30 ? lw.v - a30.v : null)}</td>
                  {defs.map((x) => (
                    <td className="r num" key={x.id}>
                      {fmtMetric(x, metricLatest(m, x)?.v)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ marginTop: 8 }}>
        表示する項目と並び順は「項目設定」で変更できます。
      </p>
    </div>
  );
}

// 当日の体重入力状況：今日、体重を記録した選手（体重つき）と、まだの選手。名前をタップでその選手の詳細
//  普段は閉じて1行のバー（見出し・人数・「本日の入力者確認 ▼」）。押すと名前の一覧が開く
function WeightToday({ ctx, ps }: { ctx: Ctx; ps: Member[] }) {
  const [open, setOpen] = useState(false);
  // 見る日付（最初は今日。今日より先には進めない）
  const [t, setT] = useState(today());
  const isToday = t === today();
  // その日より後に登録した選手は数えない
  const list = ps.filter((m) => m.joined <= t);
  const done = list.filter((m) => m.daily[t]?.weight != null);
  const yet = list.filter((m) => m.daily[t]?.weight == null);
  // 日付の操作でバーが開いたり閉じたりしないように、押した合図をバーに伝えない
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <div className={`card wt-card ${open ? "open" : ""}`}>
      <div className="wt-bar" role="button" tabIndex={0} onClick={() => setOpen(!open)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setOpen(!open)} aria-expanded={open}>
        <span className="wt-title">
          <b>{isToday ? "当日の" : ""}体重入力状況（{md(t)}）</b>
          <span className="wt-count">
            入力済 <b className="num">{done.length}</b>名 / 未入力 <b className="num">{yet.length}</b>名
          </span>
        </span>
        <span className="wt-toggle">{open ? "閉じる ▲" : isToday ? "本日の入力者確認 ▼" : "入力者確認 ▼"}</span>
      </div>
      {/* 日付の切り替え：◀ 日付 ▶（今日より先は選べない）。過去の日を見ているときは「今日に戻る」 */}
      <div className="wt-date" onClick={stop}>
        <button onClick={(e) => (stop(e), setT(addDays(t, -1)))} aria-label="前の日">
          ◀
        </button>
        <input type="date" value={t} max={today()} onClick={stop} onChange={(e) => e.target.value && setT(e.target.value > today() ? today() : e.target.value)} />
        <button onClick={(e) => (stop(e), !isToday && setT(addDays(t, 1)))} disabled={isToday} aria-label="次の日">
          ▶
        </button>
        {!isToday && (
          <button className="wt-today" onClick={(e) => (stop(e), setT(today()))}>
            今日に戻る
          </button>
        )}
      </div>
      {open && (
        <>
      <div className="wt-l no">未入力（{yet.length}名）</div>
      {yet.length ? (
        <div className="wt-badges">
          {yet.map((m) => (
            <button key={m.id} className="wt-b no" onClick={() => ctx.openPlayer(m.id)}>
              {m.name}
            </button>
          ))}
        </div>
      ) : (
        <p className="muted wt-none">全員入力済みです</p>
      )}
      <div className="wt-l ok">入力済み（{done.length}名）</div>
      {done.length ? (
        <div className="wt-badges">
          {done.map((m) => (
            <button key={m.id} className="wt-b ok" onClick={() => ctx.openPlayer(m.id)}>
              {m.name}
              <span className="num">{fmt1(Number(m.daily[t].weight))}kg</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="muted wt-none">まだ誰も入力していません</p>
      )}
        </>
      )}
    </div>
  );
}
