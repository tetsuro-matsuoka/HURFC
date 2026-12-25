"use client";

// 選手の下のメニュー「メニュー」：筋トレメニュー（Googleスプレッドシートのメニュー表を読み込んで表示）
//  ・週の切り替え（スプレッドシートのタブ＝週。最初は今日に合う週）
//  ・1年生のメニューがある週だけ「通常 / 1年生」
//  ・WARM-UP / バイク / A〜D メニューをボタンで切り替え（記録がある種類だけ）
//  ・1種目＝1枚のカード。空欄の項目は出さない。種目名にリンクがあればタップで開く
//  ・SQ・BP・DL には「記録する」：その週の総挙上重量（kg）をカードの中で入力・保存（フィジカルの 1RM とは別のデータ）
//  ・下に、SQ・BP・DL の総挙上重量の週ごとの推移グラフ

import { useEffect, useState } from "react";
import type { Ctx } from "./Shared";
import MultiLineChart from "./MultiLineChart";
import { StickerCard, VolumeRanking } from "./StickerCard";
import { MENU_SHEET_KEY, loadMenu, saveVolume, sheetIdOf } from "@/lib/data";
import { tabDate, type MenuSide, type MenuTab, type MenuWeek } from "@/lib/menuSheet";
import { today } from "@/lib/calc";
import type { VolumeLift } from "@/lib/types";

const BIG3: VolumeLift[] = ["SQ", "BP", "DL"];
const LIFT_COLOR: Record<VolumeLift, string> = { SQ: "#e8432b", BP: "#2563a8", DL: "#a96a00" };
const fmtKg = (v: number) => Math.round(v).toLocaleString("ja-JP");

export default function TrainingMenu({ ctx }: { ctx: Ctx }) {
  const id = sheetIdOf(ctx.settings[MENU_SHEET_KEY]);
  const [tabs, setTabs] = useState<MenuTab[]>([]);
  const [gid, setGid] = useState<string | undefined>(undefined);
  const [week, setWeek] = useState<MenuWeek | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [first, setFirst] = useState(false); // 1年生のメニューを見ているか
  const [sec, setSec] = useState<string | null>(null); // 選んでいるメニューの種類

  useEffect(() => {
    if (!id) return;
    let live = true;
    setLoading(true);
    setErr("");
    loadMenu(id, gid)
      .then((r) => {
        if (!live) return;
        setTabs(r.tabs);
        setWeek(r.week);
        if (!gid) setGid(r.gid);
        setFirst(false);
        setSec(null);
      })
      .catch((e) => live && setErr(e instanceof Error ? e.message : "読み込めませんでした"))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [id, gid]);

  if (!id)
    return (
      <div className="card tmenu">
        <p className="muted">コーチが「項目設定」でメニュー表（Googleスプレッドシート）を登録すると、ここに表示されます。</p>
      </div>
    );

  const side: MenuSide | null = week ? (first && week.first ? week.first : week.normal) : null;
  const current = side?.sections.find((s) => s.title === sec) ?? side?.sections[0] ?? null;
  const idx = tabs.findIndex((t) => t.gid === gid);
  // その週の日付（タブ名の「◯月◯日」）。総挙上重量はこの日付で保存する
  const ws = week ? tabDate(week.name, today()) : null;

  return (
    <div className="card tmenu">
      {/* 週の切り替え：‹ 週 › */}
      {tabs.length > 0 && (
        <div className="datebar compact tm-week">
          <button onClick={() => idx > 0 && setGid(tabs[idx - 1].gid)} disabled={idx <= 0} aria-label="前の週">
            ‹
          </button>
          <select className="t" value={gid} onChange={(e) => setGid(e.target.value)} aria-label="週を選ぶ">
            {tabs.map((t) => (
              <option key={t.gid} value={t.gid}>
                {t.name}
              </option>
            ))}
          </select>
          <button onClick={() => idx < tabs.length - 1 && setGid(tabs[idx + 1].gid)} disabled={idx >= tabs.length - 1} aria-label="次の週">
            ›
          </button>
        </div>
      )}
      {loading && <div className="loading" style={{ padding: 12 }}>読み込み中…</div>}
      {err && <div className="err-msg">{err}</div>}
      {!loading && week && side && (
        <>
          {/* 1年生のメニューがある週だけ */}
          {week.first && (
            <div className="seg tm-who">
              <button className={!first ? "on" : ""} onClick={() => (setFirst(false), setSec(null))}>
                通常
              </button>
              <button className={first ? "on" : ""} onClick={() => (setFirst(true), setSec(null))}>
                1年生
              </button>
            </div>
          )}
          {side.note && <p className="tm-note">{side.note}</p>}
          {side.sections.length ? (
            <>
              <div className="tm-secs" role="tablist">
                {side.sections.map((s) => (
                  <button key={s.title} className={current?.title === s.title ? "on" : ""} onClick={() => setSec(s.title)} role="tab" aria-selected={current?.title === s.title}>
                    {s.title.replace("WARM-UP ROUTINE", "WARM-UP")}
                  </button>
                ))}
              </div>
              {current && (
                <div className="tm-items">
                  {current.items.map((it, i) => {
                    const comment = it.fields.find((f) => f.label === "コメント");
                    const rest = it.fields.filter((f) => f.label !== "コメント");
                    return (
                      <div key={i} className="tm-item">
                        <div className="tm-item-h">
                          {it.href ? (
                            <a href={it.href} target="_blank" rel="noopener noreferrer">
                              {it.name} <span aria-hidden>↗</span>
                            </a>
                          ) : (
                            <b>{it.name}</b>
                          )}
                        </div>
                        {rest.length > 0 && (
                          <dl className="tm-fields">
                            {rest.map((f) => (
                              <div key={f.label}>
                                <dt>{f.label}</dt>
                                <dd className="num">{f.value}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                        {comment && <p className="tm-cmt">{comment.value}</p>}
                        {/* SQ・BP・DL：その週の総挙上重量をこのカードの中で記録 */}
                        {BIG3.includes(it.name.trim().toUpperCase() as VolumeLift) && (
                          <VolumeBox ctx={ctx} ws={ws} lift={it.name.trim().toUpperCase() as VolumeLift} />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <p className="muted">この週のメニューはまだ入っていません。</p>
          )}
        </>
      )}
    </div>
  );
}

// 総挙上重量の入力（カードの中）。記録済みなら「記録済 3,000kg」、押すと修正
function VolumeBox({ ctx, ws, lift }: { ctx: Ctx; ws: string | null; lift: VolumeLift }) {
  const m = ctx.me;
  const saved = ws ? m.volume?.[lift]?.[ws] ?? null : null;
  const [open, setOpen] = useState(false);
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  if (!ws) return <p className="muted tm-vol-note">この週のタブ名に日付がないため、記録できません</p>;
  const start = () => {
    setV(saved != null ? String(saved) : "");
    setOpen(true);
  };
  const save = async (clear = false) => {
    const n = clear ? null : Number(v);
    if (!clear && (!v.trim() || isNaN(n!) || n! <= 0)) return ctx.toast("総挙上重量（kg）を数字で入れてください");
    setBusy(true);
    try {
      await saveVolume(m.id, ws, lift, n);
      await ctx.reload();
      ctx.toast(clear ? `${lift} の記録を消しました` : `${lift} の総挙上重量 ${fmtKg(n!)}kg を記録しました ✓`);
      setOpen(false);
    } catch (e) {
      ctx.toast(e instanceof Error ? e.message : "保存できませんでした");
    } finally {
      setBusy(false);
    }
  };
  if (!open)
    return (
      <div className="tm-vol">
        {saved != null ? (
          <button className="tm-vol-done" onClick={start}>
            記録済 <b className="num">{fmtKg(saved)}</b>kg <span>修正</span>
          </button>
        ) : (
          <button className="tm-rec" onClick={start}>
            記録する
          </button>
        )}
      </div>
    );
  return (
    <div className="tm-vol open">
      <label>
        総挙上重量（kg）
        <input className="t" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="例：3000" autoFocus />
      </label>
      <div className="tm-vol-btns">
        <button className="tm-vol-save" onClick={() => save()} disabled={busy}>
          {busy ? "保存中…" : "保存"}
        </button>
        {saved != null && (
          <button className="tm-vol-del" onClick={() => save(true)} disabled={busy}>
            消す
          </button>
        )}
        <button className="tm-vol-cancel" onClick={() => setOpen(false)} disabled={busy}>
          やめる
        </button>
      </div>
    </div>
  );
}

// 総挙上重量の推移（SQ・BP・DL を切り替え）。記録した週だけ点が増えていく
function VolumeChart({ ctx }: { ctx: Ctx }) {
  const [lift, setLift] = useState<VolumeLift>("SQ");
  const pts = Object.entries(ctx.me.volume?.[lift] ?? {})
    .map(([d, v]) => ({ d, v }))
    .sort((a, b) => (a.d < b.d ? -1 : 1));
  return (
    <div className="card tmenu">
      <h3>
        総挙上重量の推移 <small>週ごと（kg）</small>
      </h3>
      <div className="seg" style={{ marginBottom: 10 }}>
        {BIG3.map((l) => (
          <button key={l} className={lift === l ? "on" : ""} onClick={() => setLift(l)}>
            {l}
          </button>
        ))}
      </div>
      {pts.length ? (
        <MultiLineChart series={[{ label: `${lift}（自分）`, color: LIFT_COLOR[lift], pts, dots: true }]} h={170} unit="kg" digits={0} fmt={fmtKg} weekly />
      ) : (
        <div className="empty">メニューの {lift} のカードで「記録する」を押すと、ここに週ごとの推移が出ます</div>
      )}
    </div>
  );
}

// 下のメニューの「メニュー」で開く画面
export function MenuScreen({ ctx }: { ctx: Ctx }) {
  return (
    <>
      <h2 className="page">筋トレメニュー</h2>
      <TrainingMenu ctx={ctx} />
      <VolumeChart ctx={ctx} />
      {/* 一番下：重さのたとえ進化カード（シール）と、みんなの総挙上重量 */}
      <StickerCard ctx={ctx} />
      <VolumeRanking ctx={ctx} />
    </>
  );
}
