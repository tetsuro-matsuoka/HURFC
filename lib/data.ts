// データの読み書き（Supabase とのやりとりをここにまとめる）

import { supabase } from "./supabase";
import type { MenuTab, MenuWeek } from "./menuSheet";
import type { AbsenceReason, Attendance, Category, DayType, Menu, VolumeLift, WeekSetting, WeightTiming, MetricCategory, MetricDef, Members, PhysRec, Position, Practice, Role } from "./types";
import { isMinSec, isMomentum, makePractice, momentumDist, pickSprint, ymd } from "./calc";

function sb() {
  if (!supabase) throw new Error("Supabase の設定がありません");
  return supabase;
}

// ログイン画面用：名前の一覧（パスワードは含まない）
export type LoginEntry = { name: string; login_email: string; role: Role };
export async function loadLoginList(): Promise<LoginEntry[]> {
  const { data, error } = await sb().rpc("login_members");
  if (error) throw error;
  return (data ?? []) as LoginEntry[];
}

// 1回で取れる件数に上限（1000件）があるため、分けて全件取得する
async function fetchAll<T>(table: string, columns: string, orderBy = "id"): Promise<T[]> {
  const out: T[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await sb()
      .from(table)
      .select(columns)
      .order(orderBy)
      .range(from, from + size - 1);
    if (error) throw error;
    const rows = (data ?? []) as unknown as T[];
    out.push(...rows);
    if (rows.length < size) break;
  }
  return out;
}

type UserRow = {
  id: string;
  name: string;
  role: Role;
  grade: number | null;
  position: Position | null;
  sort_order: number | null;
  created_at: string;
  category?: Category | null;
  is_ob?: boolean | null;
  retired_on?: string | null;
  ob_kind?: "ob" | "coach" | null;
  grad_label?: string | null;
};
type DailyRow = {
  user_id: string;
  date: string;
  attendance: Attendance | null;
  absence_reason?: AbsenceReason | null;
  weight: number | null;
  weight_timing?: WeightTiming | null;
  weight_time?: string | null;
};
type PhysRow = { user_id: string; date: string } & PhysRec;
type MetricRecRow = { user_id: string; metric_id: number; date: string; value: number };
type VolumeRow = { user_id: string; week_start: string; lift: VolumeLift; total: number };
type TrainingRow = { user_id: string; week_start: string; score: number; excused?: boolean | null };

// 全メンバーと記録を読み込み、画面で使う形に変換する
export async function loadAll(): Promise<Members> {
  const [users, daily, physical, mrec, training, volume] = await Promise.all([
    // カテゴリーの欄（追加SQL その6）がまだ無い場合は、カテゴリーなしで読み込む
    //   OB の欄（追加SQL その11）がまだ無い場合は、全員を現役として読み込む
    //   OB・コーチの区分（追加SQL その12）がまだ無い場合は、区分なしで読み込む
    fetchAll<UserRow>("users", "id,name,role,grade,position,sort_order,created_at,category,is_ob,retired_on,ob_kind,grad_label")
      .catch(() => fetchAll<UserRow>("users", "id,name,role,grade,position,sort_order,created_at,category,is_ob,retired_on"))
      .catch(() => fetchAll<UserRow>("users", "id,name,role,grade,position,sort_order,created_at,category"))
      .catch(() => fetchAll<UserRow>("users", "id,name,role,grade,position,sort_order,created_at")),
    // 欠席理由の欄（追加SQL その5）がまだ無い場合は、欠席理由なしで読み込む
    // 新しく追加した欄（追加SQL その5・その8）がまだ無い場合は、無い欄を外して読み込む
    fetchAll<DailyRow>("daily_records", "id,user_id,date,attendance,absence_reason,weight,weight_timing,weight_time")
      .catch(() => fetchAll<DailyRow>("daily_records", "id,user_id,date,attendance,absence_reason,weight"))
      .catch(() => fetchAll<DailyRow>("daily_records", "id,user_id,date,attendance,weight")),
    fetchAll<PhysRow>("physical_records", "id,user_id,date,bench_press,squat,deadlift"),
    // 追加SQL（2026-11）が未実行でもアプリが止まらないよう、読めなければ空として扱う
    fetchAll<MetricRecRow>("metric_records", "id,user_id,metric_id,date,value").catch(() => []),
    // 対象外の欄（追加SQL その14）がまだ無い場合は、対象外なしで読み込む
    fetchAll<TrainingRow>("training_records", "id,user_id,week_start,score,excused")
      .catch(() => fetchAll<TrainingRow>("training_records", "id,user_id,week_start,score"))
      .catch(() => []),
    // 総挙上重量（追加SQL その15）がまだ無い場合は、空として扱う
    fetchAll<VolumeRow>("volume_records", "id,user_id,week_start,lift,total").catch(() => []),
  ]);
  const m: Members = {};
  users.forEach(
    (u) =>
      (m[u.id] = {
        id: u.id,
        name: u.name,
        role: u.role,
        grade: u.grade,
        position: u.position,
        category: u.category ?? null,
        sort_order: u.sort_order,
        joined: ymd(new Date(u.created_at)),
        daily: {},
        physical: {},
        metrics: {},
        training: {},
        excused: {},
        volume: { SQ: {}, BP: {}, DL: {} },
        is_ob: u.is_ob === true,
        retired_on: u.retired_on ? u.retired_on.slice(0, 10) : null,
        ob_kind: u.ob_kind === "coach" ? "coach" : "ob",
        grad_label: u.grad_label ?? null,
      }),
  );
  mrec.forEach((r) => {
    const mm = m[r.user_id];
    if (!mm) return;
    (mm.metrics[r.metric_id] ??= {})[r.date.slice(0, 10)] = Number(r.value);
  });
  // 対象外（怪我・体調不良）の週は点数に入れず、excused に入れる（平均・グラフ・チーム平均から自然に外れる）
  volume.forEach((r) => {
    const mm = m[r.user_id];
    if (mm && mm.volume[r.lift]) mm.volume[r.lift][r.week_start.slice(0, 10)] = Number(r.total);
  });
  training.forEach((r) => {
    if (!m[r.user_id]) return;
    if (r.excused) m[r.user_id].excused[r.week_start] = true;
    else m[r.user_id].training[r.week_start] = Number(r.score);
  });
  daily.forEach((r) => {
    if (m[r.user_id])
      m[r.user_id].daily[r.date.slice(0, 10)] = {
        attendance: r.attendance,
        absence_reason: r.attendance === "欠席" ? r.absence_reason ?? null : null,
        weight_timing: r.weight_timing ?? null,
        weight_time: r.weight_time ?? null,
        weight: r.weight == null ? null : Number(r.weight),
      };
  });
  physical.forEach((r) => {
    if (m[r.user_id])
      m[r.user_id].physical[r.date.slice(0, 10)] = {
        bench_press: r.bench_press == null ? null : Number(r.bench_press),
        squat: r.squat == null ? null : Number(r.squat),
        deadlift: r.deadlift == null ? null : Number(r.deadlift),
      };
  });
  // 出席率を数え始める日（入部日）＝「登録した日」と「いちばん古い記録の日」の早いほう
  // ※ 必ず出欠の記録（daily）を読み込んだ「後」で決める。前で決めると記録が0件の状態で判定され、
  //    登録日より前の練習日（例：登録 11/12 → 11/11）に後から入力した出席が集計から漏れていた
  Object.values(m).forEach((mm) => {
    const first = Object.keys(mm.daily).sort()[0];
    if (first && first < mm.joined) mm.joined = first;
  });
  return m;
}

// 日次データの保存（同じ日付があれば上書き）
// attendance が null のとき：オフの日（練習日ではない日）に体重だけ記録する場合
// 欠席理由は「欠席」のときだけ保存し、出席・オフのときは空（null）にする
export async function saveDaily(
  userId: string,
  date: string,
  attendance: Attendance | null,
  weight: number | null,
  absenceReason: AbsenceReason | null = null,
  timing: { weight_timing: WeightTiming | null; weight_time: string | null } = { weight_timing: null, weight_time: null },
) {
  const absence_reason = attendance === "欠席" ? absenceReason : null;
  const base = { user_id: userId, date, attendance, weight };
  // 新しい欄がまだデータベースに無い場合に備えて、多い順に試す（無い欄は外して保存し直す）
  const tries: Record<string, unknown>[] = [
    { ...base, absence_reason, ...timing },
    { ...base, absence_reason },
    base,
  ];
  let last: { message?: string; code?: string } | null = null;
  for (const [i, row] of tries.entries()) {
    const { error } = await sb().from("daily_records").upsert(row, { onConflict: "user_id,date" });
    // 戻り値 timingSaved：測った時間を保存できたか（データベースに欄が無く、外して保存した場合は false）
    if (!error) {
      // 保存できたかを読み直して確認（出欠が入っていない／日付が違う などを見逃さないため）
      const { data: back, error: e2 } = await sb()
        .from("daily_records")
        .select("date,attendance,weight")
        .eq("user_id", userId)
        .eq("date", date)
        .maybeSingle();
      if (e2) throw e2;
      if (!back) throw new Error(`${date} の記録が見つかりません（保存の権限を確認してください）`);
      if ((back.attendance ?? null) !== (attendance ?? null)) {
        throw new Error(`${date} の出欠が保存されていません（保存した値：${back.attendance ?? "空"}）`);
      }
      return { timingSaved: i === 0 };
    }
    last = error;
    const missingColumn =
      error.code === "PGRST204" || error.code === "42703" || /absence_reason|weight_timing|weight_time/.test(error.message ?? "");
    if (!missingColumn) break;
  }
  throw last;
}

// 保存に失敗したときに画面に出す文（原因が分かるように、Supabase からのメッセージも添える）
export function saveErrorText(e: unknown): string {
  const err = e as { message?: string; code?: string } | null;
  const msg = err?.message ?? "";
  if (!msg || /fetch|network|Failed to/i.test(msg)) return "保存に失敗しました。通信を確認してください";
  if (/row-level security|permission denied/i.test(msg)) return "保存に失敗しました（保存する権限がありません）。コーチに連絡してください";
  return `保存に失敗しました（原因：${msg}${err?.code ? ` / ${err.code}` : ""}）。この文をコーチに伝えてください`;
}

// フィジカルデータの保存（同じ日付があれば上書き）
export async function savePhysical(userId: string, date: string, rec: PhysRec) {
  const { error } = await sb()
    .from("physical_records")
    .upsert({ user_id: userId, date, ...rec }, { onConflict: "user_id,date" });
  if (error) throw error;
}

// 測定項目と設定（評価基準の説明文など）の読み込み
export type Meta = { metrics: MetricDef[]; settings: Record<string, string>; practice: Practice; weeks: Record<string, WeekSetting> };
export async function loadMeta(): Promise<Meta> {
  const [metrics, settings, practice, weeks] = await Promise.all([
    // 体重比の設定（追加SQL その7）がまだ無い場合は、体重比なしで読み込む
    fetchAll<MetricDef>("metrics", "id,key,name,unit,category,better,sort_order,show_ratio")
      .catch(() => fetchAll<MetricDef>("metrics", "id,key,name,unit,category,better,sort_order"))
      .catch(() => []),
    fetchAll<{ key: string; value: string }>("app_settings", "key,value", "key").catch(() => []),
    // 追加SQL（その4）が未実行なら「練習日の設定なし」として扱う
    //   活動の種類（追加SQL その10）が未実行なら、すべて「練習」として読む
    fetchAll<{ date: string; kind?: DayType | null }>("practice_days", "date,kind", "date")
      .catch(() => fetchAll<{ date: string; kind?: DayType | null }>("practice_days", "date", "date"))
      .catch(() => []),
    // 週ごとの設定（追加SQL その9）が未実行なら「設定なし」
    fetchAll<{ week_start: string; practice_days: number | null; menu: Menu | null }>("week_settings", "week_start,practice_days,menu", "week_start").catch(
      () => [],
    ),
  ]);
  const weekMap: Record<string, WeekSetting> = Object.fromEntries(weeks.map((w) => [w.week_start, { days: w.practice_days, menu: w.menu }]));
  metrics.forEach((x) => {
    x.show_ratio = x.show_ratio === true;
    if (isMinSec(x)) x.better = "low"; // タイム種目（分:秒）は小さいほど上位
  });
  // スプリントモメンタムは、体重とスプリントタイムから自動計算（大きいほど上位）
  //   計算に使う距離（10m / 30m）は項目設定で選んだもの（未設定は 30m）
  const sprint = pickSprint(metrics, momentumDist(Object.fromEntries(settings.map((x) => [x.key, x.value]))));
  metrics.forEach((x) => {
    if (isMomentum(x)) {
      x.derived = sprint;
      x.better = "high";
    }
  });
  metrics.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  return {
    metrics,
    settings: Object.fromEntries(settings.map((x) => [x.key, x.value])),
    // 週ごとの練習日数の設定は使わない（出席率はカレンダーの練習日で計算）
    practice: makePractice(
      practice.map((x) => x.date.slice(0, 10)),
      new Map(),
      new Map(practice.map((x) => [x.date.slice(0, 10), (x.kind ?? "練習") as DayType])),
    ),
    weeks: weekMap,
  };
}

// 週ごとの設定から「練習日数を設定した週」だけを取り出す
export const weekDaysOf = (weeks: Record<string, WeekSetting>) =>
  new Map(Object.entries(weeks).flatMap(([ws, w]) => (w.days != null ? [[ws, w.days] as [string, number]] : [])));

// 週ごとの設定を保存（コーチのみ。データベース側の権限でも確認）
export async function saveWeekSetting(weekStart: string, v: WeekSetting) {
  const { error } = await sb().from("week_settings").upsert({ week_start: weekStart, practice_days: v.days, menu: v.menu, updated_at: new Date().toISOString() });
  if (error) throw error;
}

// 日程の設定（コーチのみ。データベース側の権限でも確認）。kind が null ならオフ（行を消す）
export async function setPracticeDay(date: string, kind: DayType | null) {
  if (!kind) {
    const { error } = await sb().from("practice_days").delete().eq("date", date);
    if (error) throw error;
    return;
  }
  const { error } = await sb().from("practice_days").upsert({ date, kind }, { onConflict: "date" });
  if (!error) return;
  // 種類の列（追加SQL その10）がまだ無いときは、「練習」だけ今までどおり保存できる
  const noCol = error.code === "PGRST204" || error.code === "42703" || /kind/.test(error.message ?? "");
  if (noCol && kind === "練習") {
    const r = await sb().from("practice_days").upsert({ date }, { onConflict: "date" });
    if (r.error) throw r.error;
    return;
  }
  throw error;
}

// 測定項目の記録を保存（value が null ならその日の記録を消す）
export async function saveMetricValues(userId: string, date: string, values: { metricId: number; value: number | null }[]) {
  const up = values.filter((v) => v.value != null).map((v) => ({ user_id: userId, metric_id: v.metricId, date, value: v.value }));
  const del = values.filter((v) => v.value == null).map((v) => v.metricId);
  if (up.length) {
    const { error } = await sb().from("metric_records").upsert(up, { onConflict: "user_id,metric_id,date" });
    if (error) throw error;
  }
  if (del.length) {
    const { error } = await sb().from("metric_records").delete().eq("user_id", userId).eq("date", date).in("metric_id", del);
    if (error) throw error;
  }
}

// 筋トレ遂行度の保存（同じ週があれば上書き）
// その週の記録を消す（「対象外」をやめて、未入力に戻すとき）
export async function deleteTraining(userId: string, weekStart: string) {
  const { error } = await sb().from("training_records").delete().eq("user_id", userId).eq("week_start", weekStart);
  if (error) throw error;
}
// score が null なら「対象外（怪我・体調不良）」として保存（点数の欄は 0 を入れておき、平均には使わない）
export async function saveTraining(userId: string, weekStart: string, score: number | null) {
  const excused = score == null;
  const row = { user_id: userId, week_start: weekStart, score: score ?? 0, excused };
  const { error } = await sb().from("training_records").upsert(row, { onConflict: "user_id,week_start" });
  if (!error) return;
  const noCol = error.code === "PGRST204" || error.code === "42703" || /excused/.test(error.message ?? "");
  if (noCol && excused) throw new Error("「対象外」を保存できません。データベースの更新（追加SQL その14）が済んでいるか確認してください");
  if (noCol) {
    // 対象外の欄がまだ無いときは、点数だけ今までどおり保存
    const r = await sb().from("training_records").upsert({ user_id: userId, week_start: weekStart, score }, { onConflict: "user_id,week_start" });
    if (r.error) throw r.error;
    return;
  }
  throw error;
}

// ---- 項目設定（コーチのみ。データベース側の権限でも確認）----
export type MetricInput = { name: string; unit: string; category: MetricCategory; better: "high" | "low"; show_ratio: boolean };
// 体重比の欄（追加SQL その7）がまだ無いときは、その欄を外してもう一度保存する
const withoutRatio = ({ show_ratio: _r, ...rest }: Partial<MetricInput>) => rest; // eslint-disable-line @typescript-eslint/no-unused-vars
const noRatioColumn = (e: { message?: string } | null) => !!e?.message?.includes("show_ratio");
export async function addMetric(v: MetricInput, sortOrder: number) {
  let { error } = await sb().from("metrics").insert({ ...v, sort_order: sortOrder });
  if (noRatioColumn(error)) ({ error } = await sb().from("metrics").insert({ ...withoutRatio(v), sort_order: sortOrder }));
  if (error) throw error;
}
export async function updateMetric(id: number, v: Partial<MetricInput>) {
  let { error } = await sb().from("metrics").update(v).eq("id", id);
  if (noRatioColumn(error)) {
    if (Object.keys(withoutRatio(v)).length === 0) throw new Error("体重比の設定を保存できません。データベースの更新（追加SQL その7）が済んでいるか確認してください");
    ({ error } = await sb().from("metrics").update(withoutRatio(v)).eq("id", id));
  }
  if (error) throw error;
}
// 項目の並び順を保存（ids の順に 0, 1, 2, …）
export async function saveMetricOrder(ids: number[]) {
  const res = await Promise.all(ids.map((id, i) => sb().from("metrics").update({ sort_order: i }).eq("id", id)));
  const bad = res.find((r) => r.error);
  if (bad?.error) throw bad.error;
}
export async function deleteMetric(id: number) {
  const { error } = await sb().from("metrics").delete().eq("id", id);
  if (error) throw error;
}
// 保存したあと読み直して、本当に保存されたか確かめる（権限などで保存されなかったときはエラーにする）
export async function saveSetting(key: string, value: string) {
  const { error } = await sb().from("app_settings").upsert({ key, value }, { onConflict: "key" });
  if (error) throw error;
  const { data, error: e2 } = await sb().from("app_settings").select("value").eq("key", key).maybeSingle();
  if (e2) throw e2;
  if (!data || data.value !== value) throw new Error("設定を保存できませんでした（コーチでログインしているか確認してください）");
}

// コーチ専用の操作（メンバー追加・編集・並び替え・削除・初期設定）と選手のログインはサーバー側で実行
export async function adminCall(action: string, payload: Record<string, unknown>) {
  const { data } = await sb().auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch("/api/admin", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ action, ...payload }),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(json.error || "処理に失敗しました");
  return json;
}

// ---- 筋トレメニュー表（Googleスプレッドシート）----
// 項目設定で保存したURLから、スプレッドシートのIDを取り出す
export const MENU_SHEET_KEY = "menu_sheet_url";
export const sheetIdOf = (url: string | undefined) => /\/spreadsheets\/d\/([A-Za-z0-9_-]+)/.exec(url ?? "")?.[1] ?? null;
// サーバー（/api/menu）経由で読み込む。gid を省くと今日に合う週
export async function loadMenu(id: string, gid?: string): Promise<{ tabs: MenuTab[]; gid: string; week: MenuWeek }> {
  const { data } = await sb().auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`/api/menu?id=${encodeURIComponent(id)}${gid ? `&gid=${encodeURIComponent(gid)}` : ""}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const j = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(j.error || "メニュー表を読み込めませんでした");
  return j as { tabs: MenuTab[]; gid: string; week: MenuWeek };
}

// 筋トレメニューの総挙上重量を保存（total が null ならその週のその種目の記録を消す）。フィジカルとは別の表
export async function saveVolume(userId: string, weekStart: string, lift: VolumeLift, total: number | null) {
  const q =
    total == null
      ? sb().from("volume_records").delete().eq("user_id", userId).eq("week_start", weekStart).eq("lift", lift)
      : sb().from("volume_records").upsert({ user_id: userId, week_start: weekStart, lift, total }, { onConflict: "user_id,week_start,lift" });
  const { error } = await q;
  if (!error) return;
  if (error.code === "42P01" || error.code === "PGRST205" || /volume_records/.test(error.message ?? ""))
    throw new Error("保存できません。データベースの更新（追加SQL その15：総挙上重量）が済んでいるか確認してください");
  throw error;
}
