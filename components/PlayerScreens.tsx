"use client";

// 選手向け画面
//  S03 データ入力（S02 ホームとランキングは PlayerHome.tsx）

import { Fragment, useState } from "react";
import type { Ctx } from "./Shared";
import {
  LIFTS,
  addDays,
  ABSENCE_REASONS,
  attendLabel,
  wd,
  CRITERIA_KEY,
  DEFAULT_MENU,
  menuLabel,
  WEIGHT_TIMINGS,
  dayKind,
  dailyDone,
  dayType,
  isLinked,
  metricBest,
  metricLatest,
  unitOf,
  weekLabel,
  weekStart,
  fmt0,
  fmt1,
  latestWeight,
  maxes,
  md,
  today,
  weights,
  fmtMetric,
  isMinSec,
} from "@/lib/calc";
import { deleteTraining, saveDaily, saveErrorText, saveMetricValues, savePhysical, saveTraining } from "@/lib/data";
import type { AbsenceReason, Attendance, LiftKey, PhysRec, WeightTiming } from "@/lib/types";

// フィジカル入力の Big3 の並び：SQ → BP → DL
const LIFT_ORDER: LiftKey[] = ["squat", "bench_press", "deadlift"];

/* ---------- S03 データ入力 ---------- */
// ホームの「入力する / 修正する」から来たときは、毎日の記録（出欠・体重）を開いた状態で始める
let nextTab: "daily" | "phys" | null = null;
export const openDailyForm = () => {
  nextTab = "daily";
};
// 筋トレメニューの「記録する」（SQ・BP・DL）から来たときは、フィジカルの入力を開いた状態で始める
export const openPhysForm = () => {
  nextTab = "phys";
};
export function InputScreen({ ctx }: { ctx: Ctx }) {
  // 最初はボタンだけ。押すと入力フォームが開き、もう一度押すと閉じる（ホームと同じ操作）
  const [tab, setTab] = useState<"daily" | "training" | "phys" | null>(() => {
    const open = nextTab;
    nextTab = null;
    return open;
  });
  // 今日の記録状況（右側のバッジ）
  const m = ctx.me;
  const t = today();
  // オフの日は体重、それ以外は体重と出欠の両方が入っていれば「入力済」
  const dailyState = dailyDone(m, t, ctx.practice) ? "入力済" : "未入力";
  const trainingState = m.training[weekStart(t)] != null ? "入力済" : m.excused?.[weekStart(t)] ? "対象外" : "未入力";
  // フィジカルは毎日測るものではないので、今日測った記録があるときだけ「入力済」、ないときは矢印
  const physState = m.physical[t] || Object.values(m.metrics).some((r) => r[t] != null) ? "入力済" : null;
  return (
    <>
      <h2 className="page">記録する</h2>
      {/* 横幅いっぱいの縦1列。左＝色の線・名前・説明、右＝今日の記録状況（入力済 / 未入力）
          色はホームと同じ：毎日の記録＝緑と青（出欠と体重）、筋トレ遂行率＝黄土、フィジカル＝赤 */}
      <div className="menu4 menu3">
        {(
          [
            ["daily", "m-daily", "毎日の記録", "出欠・体重", dailyState],
            ["training", "m-training", "筋トレ遂行率", "今週の評価", trainingState],
            ["phys", "m-physical", "フィジカル", "測定の記録", physState],
          ] as const
        ).map(([k, cls, l, sub, st]) => (
          <button key={k} className={`${cls} ${tab === k ? "on" : ""}`} onClick={() => setTab(tab === k ? null : k)} aria-pressed={tab === k}>
            <span className="mi-l">
              <b>{l}</b>
              <span>{sub}</span>
            </span>
            {st ? <em className={`mi-st ${st === "入力済" ? "done" : st === "未入力" ? "todo" : ""}`}>{st}</em> : <em className="mi-arrow">{tab === k ? "⌄" : "›"}</em>}
          </button>
        ))}
      </div>
      {tab === "daily" && <DailyForm ctx={ctx} />}
      {tab === "training" && (
        <div className="panel-training">
          <TrainingForm ctx={ctx} />
        </div>
      )}
      {tab === "phys" && (
        <div className="panel-physical">
          <PhysForm ctx={ctx} />
        </div>
      )}
    </>
  );
}

function DailyForm({ ctx }: { ctx: Ctx }) {
  const m = ctx.me;
  const initial = (d: string) => {
    const rec = m.daily[d];
    const before = weights(m).filter((x) => x.d < d);
    const prev = before.length ? before[before.length - 1] : latestWeight(m);
    return {
      att: (rec?.attendance ?? null) as Attendance | null,
      reason: (rec?.attendance === "欠席" ? rec.absence_reason ?? "" : "") as AbsenceReason | "",
      // その日に保存済みの値だけを入れる（無ければ空欄。前日の値が残って重複保存されないように）
      w: rec?.weight != null ? fmt1(rec.weight) : "",
      timing: (rec?.weight_timing ?? null) as WeightTiming | null,
      prev,
    };
  };
  const [date, setDate] = useState(today());
  // 入力中の値は「どの日付の入力か」と一緒に持つ。日付と合わないとき（別の日の入力が残っているとき）は使わず、
  // その日に保存済みの値（無ければ未選択・空欄）を表示する
  type Edit = { d: string; att: Attendance | null; reason: AbsenceReason | ""; w: string; timing: WeightTiming | null };
  const [edit, setEdit] = useState<Edit>(() => ({ d: today(), ...initial(today()) }));
  const cur: Edit = edit.d === date ? edit : { d: date, ...initial(date) };
  const att = cur.att,
    reason = cur.reason,
    w = cur.w,
    timing = cur.timing;
  const put = (v: Partial<Edit>) => setEdit({ ...cur, ...v, d: date });
  const setAtt = (v: Attendance | null) => put({ att: v });
  // 欠席理由（欠席を選んだときだけ表示・必須）。登録済みならその理由を復元
  const setReason = (v: AbsenceReason | "") => put({ reason: v });
  const setW = (f: string | ((c: string) => string)) => put({ w: typeof f === "function" ? f(cur.w) : f });
  // 体重の測定タイミング（4つのボタンから選ぶだけ。時刻は記録しない）
  const setTiming = (v: WeightTiming | null) => put({ timing: v });
  const [busy, setBusy] = useState(false);
  const prev = initial(date).prev;
  // オフの日（練習日ではない日）は出欠の入力なし。体重だけ記録できる
  const kind = dayKind(date, ctx.practice);
  const off = kind === "off";

  // 日付を変えたら、その日に保存済みの値（無ければ出欠は未選択・体重は空欄）から入力し直す
  const changeDate = (d: string) => {
    const dd = d > today() ? today() : d;
    setDate(dd);
    setEdit({ d: dd, ...initial(dd) });
  };
  // −／＋：空欄のときは前回の体重から始める
  const step = (n: number) =>
    setW((cur) => {
      const base = cur.trim() === "" ? prev?.v ?? 0 : parseFloat(cur) || 0;
      return Math.max(0, Math.round((base + n) * 10) / 10).toFixed(1);
    });

  const save = async () => {
    if (!off && !att) return ctx.toast("出席か欠席を選んでください");
    if (!off && att === "欠席" && !reason) return ctx.toast("欠席理由を選んでください");
    const weight = w.trim() === "" ? null : parseFloat(w);
    if (off && weight == null) return ctx.toast("体重を入力してください");
    if (weight != null && (isNaN(weight) || weight < 30 || weight > 250)) return ctx.toast("体重の数値を確認してください");
    setBusy(true);
    try {
      // 出席・オフのときは欠席理由を空にする（saveDaily 側でも null にする）
      const r = await saveDaily(m.id, date, off ? null : att, weight, !off && att === "欠席" && reason ? reason : null, {
        weight_timing: weight != null ? timing : null,
        weight_time: null, // 時刻の入力はなくしたので保存しない
      });
      await ctx.reload();
      const wantedTiming = weight != null && timing;
      ctx.toast(
        wantedTiming && !r.timingSaved
          ? "体重は保存しました。測ったタイミングはデータベースの更新（追加SQL その8）が必要なため保存できませんでした"
          : "保存しました ✓",
      );
      ctx.go("home");
    } catch (e) {
      ctx.toast(saveErrorText(e));
      setBusy(false);
    }
  };

  return (
    <>
    <div className="card">
      <label className="f" style={{ marginTop: 0 }}>
        日付
      </label>
      {/* ‹ › で1日ずつ切り替え（スマホの日付ピッカーが反応しにくい場合も確実に変えられる）。真ん中の欄からカレンダーでも選べる */}
      <div className="datebar" style={{ marginBottom: 0 }}>
        <button type="button" onClick={() => changeDate(addDays(date, -1))} aria-label="前の日">
          ‹
        </button>
        <input
          className="t"
          type="date"
          value={date}
          max={today()}
          style={{ flex: 1, minWidth: 0 }}
          onChange={(e) => e.target.value && changeDate(e.target.value.slice(0, 10))}
          onInput={(e) => (e.target as HTMLInputElement).value && changeDate((e.target as HTMLInputElement).value.slice(0, 10))}
        />
        <button
          type="button"
          onClick={() => date < today() && changeDate(addDays(date, 1))}
          disabled={date >= today()}
          style={date >= today() ? { opacity: 0.3 } : undefined}
          aria-label="次の日"
        >
          ›
        </button>
      </div>
      {/* その日に保存済みかどうか */}
      <div className="saved-state">
        {md(date)}（{wd(date)}）：
        {m.daily[date] ? <b>保存済み（{attendLabel(m.daily[date]) ?? "出欠なし"}{m.daily[date].weight != null ? `・${fmt1(m.daily[date].weight)}kg` : ""}）</b> : "まだ記録していません"}
      </div>
      {kind !== "unset" && (
        <div style={{ marginTop: 8 }}>
          <span className={`daytag ${kind}`}>{kind === "practice" ? `${date === today() ? "今日" : "この日"}は${dayType(date, ctx.practice)}日です` : "この日はオフ（練習日ではありません）"}</span>
        </div>
      )}
    </div>

    {/* 出欠カード（緑） */}
    <div className="card top-green">
      <h3>出欠</h3>
      {off ? (
        <p className="muted">オフの日は出欠の入力は不要です。体重だけ記録できます。</p>
      ) : (
        <div className="att">
          <button className={`yes ${att === "出席" ? "on" : ""}`} onClick={() => setAtt("出席")}>
            出席
          </button>
          <button className={`no ${att === "欠席" ? "on" : ""}`} onClick={() => setAtt("欠席")}>
            欠席
          </button>
        </div>
      )}
      {!off && att === "欠席" && (
        <>
          <label className="f" htmlFor="reason">
            欠席理由（必須）
          </label>
          <select id="reason" className="t" value={reason} onChange={(e) => setReason(e.target.value as AbsenceReason | "")}>
            <option value="">選択してください</option>
            {ABSENCE_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </>
      )}
    </div>

    {/* 体重カード（青） */}
    <div className="card top-blue">
      <h3>体重</h3>
      <div className="stepper">
        <button onClick={() => step(-0.1)}>−</button>
        <input className="t" type="number" inputMode="decimal" step="0.1" value={w} onChange={(e) => setW(e.target.value)} />
        <span className="unit">kg</span>
        <button onClick={() => step(0.1)}>＋</button>
      </div>
      <div className="prev">{prev ? `前回 ${fmt1(prev.v)}kg（${md(prev.d)}）` : ""}</div>
      <label className="f">測ったタイミング</label>
      <div className="timing">
        {WEIGHT_TIMINGS.map((x) => (
          <button
            key={x}
            type="button"
            className={timing === x ? "on" : ""}
            onClick={() => {
              setTiming(timing === x ? null : x); // もう一度押すと解除
            }}
          >
            {x}
          </button>
        ))}
      </div>
    </div>

    <button className="btn" style={{ marginTop: 0, marginBottom: 14 }} onClick={save} disabled={busy || ctx.readOnly}>
      {busy ? "保存中…" : `${md(date)}（${wd(date)}）の記録を保存する`}
    </button>
    </>
  );
}

// 週ごと（月曜〜日曜）の筋トレ遂行度（0〜10をタップするだけで保存）
function TrainingForm({ ctx }: { ctx: Ctx }) {
  const m = ctx.me;
  const cur = weekStart(today());
  const [ws, setWs] = useState(cur);
  const [busy, setBusy] = useState(false);
  const score = m.training[ws];
  const excused = !!m.excused?.[ws]; // その週は「対象外（怪我・体調不良）」
  // その週のメニュー（日程調整）と、そのメニュー用の評価基準（項目設定）
  const menu = ctx.weeks[ws]?.menu ?? DEFAULT_MENU;
  const criteria = ctx.settings[CRITERIA_KEY[menu]];

  // 「怪我・体調不良のため対象外」の ON / OFF。ON：点数ではなく対象外として保存 / OFF：その週の記録を消して未入力に戻す
  const toggleExcused = async () => {
    if (busy || ctx.readOnly) return;
    setBusy(true);
    try {
      if (excused) await deleteTraining(m.id, ws);
      else await saveTraining(m.id, ws, null);
      await ctx.reload();
      ctx.toast(excused ? "対象外をやめました。点数を入力できます" : "この週を「対象外（怪我・体調不良）」にしました ✓");
    } catch (e) {
      ctx.toast(e instanceof Error && e.message.includes("その14") ? e.message : saveErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const pick = async (n: number) => {
    if (busy || ctx.readOnly) return;
    setBusy(true);
    try {
      await saveTraining(m.id, ws, n);
      await ctx.reload();
      ctx.toast(`筋トレ遂行率 ${n} を記録しました ✓`);
    } catch (e) {
      ctx.toast(saveErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card">
        <div className="datebar" style={{ marginBottom: 6 }}>
          <button onClick={() => setWs(addDays(ws, -7))} aria-label="前の週">
            ‹
          </button>
          <b style={{ flex: 1, textAlign: "center" }}>
            {weekLabel(ws)}の筋トレ遂行率
          </b>
          <button onClick={() => ws < cur && setWs(addDays(ws, 7))} disabled={ws >= cur} style={ws >= cur ? { opacity: 0.3 } : undefined} aria-label="次の週">
            ›
          </button>
        </div>
        <p className="muted" style={{ textAlign: "center" }}>
          月曜〜日曜の分 ・ {excused ? "対象外（怪我・体調不良）" : score == null ? "未入力" : `記録済み：${score}`}
        </p>
        {/* コーチが「日程調整」で設定したその週の筋トレメニュー（未設定は A〜C） */}
        <div className="menu-of-week">
          この週は <b>{menuLabel(menu)}</b> です
        </div>
        {/* 対象外のときは点数のボタンを使えないように（チェックを外すと戻る） */}
        <div className={`score11 ${excused ? "off" : ""}`}>
          {Array.from({ length: 11 }, (_, n) => (
            <button key={n} className={score === n ? "on" : ""} onClick={() => pick(n)} disabled={busy || excused}>
              {n}
            </button>
          ))}
        </div>
        <p className="muted" style={{ textAlign: "center", marginTop: 8 }}>
          数字をタップすると、そのまま記録されます（あとから変更できます）
        </p>
        <label className={`ex-toggle ${excused ? "on" : ""}`}>
          <input type="checkbox" checked={excused} onChange={toggleExcused} disabled={busy} />
          <span>
            <b>怪我・体調不良のため対象外</b>
            <small>この週は点数を付けず、平均・チーム平均から外します</small>
          </span>
        </label>
      </div>
      {criteria && (
        <div className="card">
          <h3>
            評価基準 <small>{menu}</small>
          </h3>
          <p className="muted" style={{ whiteSpace: "pre-wrap", lineHeight: 1.8 }}>
            {criteria}
          </p>
        </div>
      )}
    </>
  );
}

function PhysForm({ ctx }: { ctx: Ctx }) {
  const m = ctx.me;
  const mx = maxes(m);
  const initial = (d: string): Record<LiftKey, string> => {
    // その日に保存済みの値だけを入れる（無ければ空欄。前回の値は下に「自己ベスト」などで表示）
    const src = m.physical[d] ?? null;
    const v = (k: LiftKey) => (src && src[k] != null ? String(src[k]) : "");
    return { bench_press: v("bench_press"), squat: v("squat"), deadlift: v("deadlift") };
  };
  // 項目設定で追加した項目（その日の記録があれば表示）
  // 入力欄を出すのは、体重・Big3（専用の入力欄あり）以外の項目。並び順は項目設定どおり
  const defs = ctx.metrics.filter((x) => !isLinked(x) && !x.derived); // 自動計算（スプリントモメンタム）も入力しない
  // Big3の名前は項目設定で変更した名前を使う
  const liftName = (k: LiftKey, l: string) => ctx.metrics.find((x) => x.key === k)?.name ?? l;
  // タイム種目（分:秒）は「分:秒」の文字で持つ（例 "4:50"）。保存するときに総秒数に直す
  const initialX = (d: string): Record<number, string> =>
    Object.fromEntries(
      defs.map((x) => {
        const v = m.metrics[x.id]?.[d];
        if (v == null) return [x.id, ""];
        return [x.id, isMinSec(x) ? `${Math.floor(v / 60)}:${Math.round(v % 60)}` : String(v)];
      }),
    );
  // "分:秒" → 総秒数（空なら null、おかしな値なら NaN）
  const toSeconds = (t: string): number | null => {
    const [mi = "", se = ""] = t.split(":");
    if (mi.trim() === "" && se.trim() === "") return null;
    const a = mi.trim() === "" ? 0 : Number(mi),
      b = se.trim() === "" ? 0 : Number(se);
    if (!Number.isInteger(a) || a < 0 || isNaN(b) || b < 0 || b >= 60) return NaN;
    return a * 60 + b;
  };
  const [date, setDate] = useState(today());
  const [vals, setVals] = useState<Record<LiftKey, string>>(initial(today()));
  const [xv, setXv] = useState<Record<number, string>>(initialX(today()));
  const [busy, setBusy] = useState(false);


  const save = async () => {
    const rec: PhysRec = { bench_press: null, squat: null, deadlift: null };
    let bad = false;
    LIFTS.forEach(([k]) => {
      const s = vals[k].trim();
      const n = s === "" ? null : parseFloat(s);
      if (n != null && (isNaN(n) || n < 0 || n > 500)) bad = true;
      rec[k] = n;
    });
    const xs = defs.map((x) => {
      const t = (xv[x.id] ?? "").trim();
      const n = isMinSec(x) ? toSeconds(t) : t === "" ? null : parseFloat(t);
      if (n != null && (isNaN(n) || n < 0 || n > 100000)) bad = true;
      return { metricId: x.id, value: n };
    });
    if (bad) return ctx.toast("数値を確認してください");
    const hasLift = LIFTS.some(([k]) => rec[k] != null);
    // 空欄にした項目は、その日にもともと記録があった場合だけ削除する
    const xChanged = xs.filter((x) => x.value != null || m.metrics[x.metricId]?.[date] != null);
    if (!hasLift && !xs.some((x) => x.value != null)) return ctx.toast("少なくとも1項目を入力してください");
    setBusy(true);
    try {
      if (hasLift) await savePhysical(m.id, date, rec);
      if (xChanged.length) await saveMetricValues(m.id, date, xChanged);
      await ctx.reload();
      const prs = LIFTS.filter(([k]) => {
        const v = rec[k];
        const best = mx[k];
        return v != null && (best == null || v > best);
      }).map(([k, l]) => liftName(k, l));
      // 項目設定の「フィジカル」項目も自己ベスト更新を判定
      defs
        .filter((x) => x.category === "フィジカル")
        .forEach((x) => {
          const v = xs.find((y) => y.metricId === x.id)?.value;
          const best = metricBest(m, x);
          if (v != null && (best == null || (x.better === "low" ? v < best : v > best))) prs.push(x.name);
        });
      if (prs.length) ctx.toast("🔥 自己ベスト更新！ " + prs.join("・"), true);
      else ctx.toast("保存しました ✓");
      ctx.go("home");
    } catch (e) {
      ctx.toast(saveErrorText(e));
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card">
        <label className="f" style={{ marginTop: 0 }}>
          測定日
        </label>
        <input
          className="t"
          type="date"
          value={date}
          max={today()}
          onChange={(e) => {
            if (!e.target.value) return;
            setDate(e.target.value);
            setVals(initial(e.target.value));
            setXv(initialX(e.target.value));
          }}
        />
        {/* 1種目1行：左に種目名と自己ベスト、右に入力欄と単位。並びは SQ → BP → DL → その他のフィジカル → 体組成 */}
        <div className="prows">
          {LIFT_ORDER.map((k) => {
            const l = LIFTS.find(([kk]) => kk === k)![1];
            return (
              <div className="prow" key={k}>
                <div className="pn">
                  <b>{liftName(k, l)}</b>
                  <small>自己ベスト {fmt0(mx[k])}kg</small>
                </div>
                <div className="pi">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={vals[k]}
                    onChange={(e) => setVals((cur) => ({ ...cur, [k]: e.target.value }))}
                    aria-label={liftName(k, l)}
                  />
                  <span className="pu">kg</span>
                </div>
              </div>
            );
          })}
          {(["フィジカル", "体組成"] as const).map((c) => {
            const list = defs.filter((x) => x.category === c);
            if (!list.length) return null;
            return (
              <Fragment key={c}>
                {c === "体組成" && <div className="prow-h">体組成</div>}
                {list.map((x) => {
                  const last = metricLatest(m, x);
                  const best = c === "フィジカル" ? metricBest(m, x) : null;
                  return (
                    <div className="prow" key={x.id}>
                      <div className="pn">
                        <b>{x.name}</b>
                        <small>
                          {best != null
                            ? `自己ベスト ${fmtMetric(x, best)}${unitOf(x)}`
                            : last
                              ? `前回 ${fmtMetric(x, last.v)}${unitOf(x)}`
                              : "まだ記録がありません"}
                        </small>
                      </div>
                      {isMinSec(x) ? (
                        // タイム種目：[ 分 ] : [ 秒 ]
                        <div className="pi">
                          {[0, 1].map((i) => {
                            const parts = (xv[x.id] ?? "").split(":");
                            return (
                              <Fragment key={i}>
                                {i === 1 && <span className="pu">:</span>}
                                <input
                                  className="ms"
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  max={i ? 59 : undefined}
                                  placeholder={i ? "秒" : "分"}
                                  value={parts[i] ?? ""}
                                  onChange={(e) => {
                                    const next = [parts[0] ?? "", parts[1] ?? ""];
                                    next[i] = e.target.value;
                                    setXv((cur) => ({ ...cur, [x.id]: next.join(":") }));
                                  }}
                                  aria-label={`${x.name}（${i ? "秒" : "分"}）`}
                                />
                              </Fragment>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="pi">
                          <input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            value={xv[x.id] ?? ""}
                            onChange={(e) => setXv((cur) => ({ ...cur, [x.id]: e.target.value }))}
                            aria-label={x.name}
                          />
                          <span className="pu">{unitOf(x)}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </Fragment>
            );
          })}
        </div>
        <p className="muted" style={{ marginTop: 10, fontSize: 12 }}>測った項目だけ入力すればOKです（空欄の項目は記録されません）。</p>
        <button className="btn" onClick={save} disabled={busy || ctx.readOnly}>
          {busy ? "保存中…" : "保存する"}
        </button>
      </div>
    </>
  );
}
