"use client";

// 選手の下のメニュー「メニュー」：筋トレメニュー（Googleスプレッドシートのメニュー表を読み込んで表示）
//  ・週の切り替え（スプレッドシートのタブ＝週。最初は今日に合う週）
//  ・1年生のメニューがある週だけ「通常 / 1年生」
//  ・WARM-UP / バイク / A〜D メニューをボタンで切り替え（記録がある種類だけ）
//  ・1種目＝1枚のカード。空欄の項目は出さない。種目名にリンクがあればタップで開く
//  ・SQ・BP・DL には「記録する」（記録する → フィジカルを開く）

import { useEffect, useState } from "react";
import type { Ctx } from "./Shared";
import { MENU_SHEET_KEY, loadMenu, sheetIdOf } from "@/lib/data";
import type { MenuSide, MenuTab, MenuWeek } from "@/lib/menuSheet";
import { openPhysForm } from "./PlayerScreens";

const BIG3 = ["SQ", "BP", "DL"];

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
                          {BIG3.includes(it.name.trim().toUpperCase()) && (
                            <button
                              className="tm-rec"
                              onClick={() => {
                                openPhysForm();
                                ctx.go("input");
                              }}
                            >
                              記録する
                            </button>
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

// 下のメニューの「メニュー」で開く画面
export function MenuScreen({ ctx }: { ctx: Ctx }) {
  return (
    <>
      <h2 className="page">筋トレメニュー</h2>
      <TrainingMenu ctx={ctx} />
    </>
  );
}
