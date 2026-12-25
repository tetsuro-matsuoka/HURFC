"use client";

// 「メニュー」の一番下
//  ・重さのたとえ進化カード（キラキラシール風）：総挙上重量を、乗り物・建物・生き物のたとえで。10倍ごとにシールが進化
//  ・みんなの総挙上重量（チームランキング）：普段は閉じた1行のバー
import { useState } from "react";
import type { Ctx } from "./Shared";
import { addDays, competitionRanks, playersOf, today } from "@/lib/calc";
import { RARITY_LABEL, countOf, fmtCount, getStickerProgress } from "@/lib/stickers";
import type { Member, VolumeLift } from "@/lib/types";

type Period = "all" | "week";
const LIFTS: VolumeLift[] = ["SQ", "BP", "DL"];
const kg = (v: number) => Math.round(v).toLocaleString("ja-JP");

// 期間の合計（累計＝すべての週 / 今週＝今日を含む7日間に始まった週＝メニュー表の今週のタブ）
function totalOf(m: Member, lift: VolumeLift, p: Period) {
  const t = today(),
    from = addDays(t, -6);
  return Object.entries(m.volume?.[lift] ?? {})
    .filter(([w]) => p === "all" || (w >= from && w <= t))
    .reduce((a, [, v]) => a + v, 0);
}

const PeriodSeg = ({ p, set }: { p: Period; set: (v: Period) => void }) => (
  <div className="seg mini st-seg">
    <button className={p === "all" ? "on" : ""} onClick={() => set("all")}>
      累計
    </button>
    <button className={p === "week" ? "on" : ""} onClick={() => set("week")}>
      今週
    </button>
  </div>
);

export function StickerCard({ ctx }: { ctx: Ctx }) {
  const [p, setP] = useState<Period>("all");
  const [lift, setLift] = useState<VolumeLift>("SQ");
  const [book, setBook] = useState(false); // 図鑑を開いているか
  const [shine, setShine] = useState(0); // タップでキラッ
  const total = totalOf(ctx.me, lift, p);
  const g = getStickerProgress(lift, total);
  const list = g.list;
  const s = g.current;
  const i = s ? list.indexOf(s) : -1;
  const next = g.next;
  const prog = g.progressPercent;
  // 図鑑：これまでに届いたシール（累計で数える）
  const best = getStickerProgress(lift, totalOf(ctx.me, lift, "all")).unlocked.length - 1;

  return (
    <div className="card st-card">
      <h3>
        重さのたとえ進化カード <small>総挙上重量</small>
      </h3>
      <div className="st-ctl">
        <PeriodSeg p={p} set={setP} />
        <div className="seg mini st-seg">
          {LIFTS.map((l) => (
            <button key={l} className={lift === l ? "on" : ""} onClick={() => setLift(l)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="st-row">
        {/* シール本体 */}
        {/* 絵があるシールは絵そのものを1枚のシールとして表示（光る動きは同じ）。絵がないシールは絵文字で作る */}
        <button
          key={shine}
          className={`sticker ${s ? `r-${s.rarity.toLowerCase()}` : "none"} ${s?.img ? "pic" : ""}`}
          onClick={() => setShine((n) => n + 1)}
          aria-label={s ? s.title : "まだシールなし"}
        >
          {s?.img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="st-pic" src={s.img} alt={s.title} />
          ) : (
            <>
              <span className="st-title">
                {lift} {kg(s ? s.thresholdKg : total)}kg
              </span>
              <span className="st-art">
                <span className="st-emoji">{s ? s.emoji : "？"}</span>
              </span>
              <span className="st-band">{s ? s.title : "まだシールなし"}</span>
              <span className="st-no">#{s ? s.id : `${lift}-00`}</span>
            </>
          )}
        </button>

        {/* 図鑑（届いたシール） */}
        <div className="st-book">
          <button className="st-book-btn" onClick={() => setBook(!book)} aria-expanded={book}>
            図鑑 {best + 1}/{list.length} {book ? "▲" : "▼"}
          </button>
          {book && (
            <div className="st-book-grid">
              {list.map((x, k) => (
                <span key={x.id} className={k <= best ? "got" : "yet"} title={k <= best ? x.title : "？？？"}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {k <= best ? x.img ? <img src={x.img} alt={x.title} /> : x.emoji : "？"}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 補足：今の重さとたとえ、1つ・2つ下のたとえ、次のシールまで */}
      <div className="st-info">
        <div className="st-total num">{kg(total)} kg</div>
        {s && (
          <div className={`st-rarity r-${s.rarity.toLowerCase()}`}>
            {RARITY_LABEL[s.rarity]}・#{s.id}
          </div>
        )}
        {s ? (
          <>
            <div className="st-now">
              {s.short} 約{fmtCount(countOf(s, total))}
              {s.unit}分
            </div>
            {i > 0 && (
              <div className="st-sub">
                {[list[i - 1], i > 1 ? list[i - 2] : null]
                  .filter((x): x is (typeof list)[number] => !!x)
                  .map((x) => `${x.short} 約${fmtCount(countOf(x, total))}${x.unit}分`)
                  .join(" / ")}
              </div>
            )}
          </>
        ) : (
          <div className="st-sub">メニューの {lift} のカードで「記録する」と、シールがもらえます</div>
        )}
        {next && (
          <>
            <div className="st-bar">
              <i style={{ width: `${prog}%` }} />
            </div>
            <div className="st-next">
              次の「{next.title}」まで あと <b className="num">{kg(g.remainingKg)}</b> kg！
            </div>
          </>
        )}
        {!next && <div className="st-next">最高ランクに到達！</div>}
      </div>
    </div>
  );
}

// みんなの総挙上重量（現役選手だけ）。普段は閉じた1行のバー
export function VolumeRanking({ ctx }: { ctx: Ctx }) {
  const [open, setOpen] = useState(false);
  const [p, setP] = useState<Period>("all");
  const [k, setK] = useState<"合計" | VolumeLift>("合計");
  const rows = playersOf(ctx.members)
    .map((m) => ({ id: m.id, name: m.name, v: k === "合計" ? LIFTS.reduce((a, l) => a + totalOf(m, l, p), 0) : totalOf(m, k, p) }))
    .filter((r) => r.v > 0)
    .sort((a, b) => b.v - a.v);
  const ranks = competitionRanks(rows);
  return (
    <div className={`card tm-card tm-training ${open ? "open" : ""}`}>
      <button className="tm-bar" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="tm-title">
          <b>みんなの総挙上重量を見る</b>
        </span>
        <span className="tm-toggle">{open ? "閉じる ▲" : "ひらく ▼"}</span>
      </button>
      {open && (
        <div style={{ marginTop: 10 }}>
          <div className="st-ctl">
            <PeriodSeg p={p} set={setP} />
            <div className="seg mini st-seg">
              {(["合計", ...LIFTS] as const).map((x) => (
                <button key={x} className={k === x ? "on" : ""} onClick={() => setK(x)}>
                  {x}
                </button>
              ))}
            </div>
          </div>
          {rows.length ? (
            <ol className="vr-list">
              {rows.map((r, i) => (
                <li key={r.id} className={r.id === ctx.me.id ? "me" : ""}>
                  <span className="vr-pos num">{ranks[i]}</span>
                  <span className="vr-name">{r.name}</span>
                  <span className="vr-v num">
                    {kg(r.v)}
                    <small>kg</small>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <div className="empty">まだ記録がありません</div>
          )}
        </div>
      )}
    </div>
  );
}
