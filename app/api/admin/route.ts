// サーバー側で行う操作の窓口
// ・setup        : 最初のコーチ作成（メンバーが0人のときだけ）＋サンプルデータ投入
// ・player_login : 選手のログイン（選手は合言葉なし。名前だけでログインできる）
// --- ここから下はコーチのみ ---
// ・add     : メンバー追加（選手：名前・学年・ポジション / コーチ：名前・合言葉）
// ・update  : 選手の名前・学年・ポジションの変更
// ・reorder : 選手の並び順の変更
// ・category: 選手のカテゴリー（レギュラー・ベンチ・ベンチ外・未設定）の変更
// ・ob      : 選手を引退（OB）にする / 現役に戻す
// ・clear_attendance: 練習日を解除した日の、全選手の出欠（と欠席理由）を消す。体重は残す
// ・ob_record: OB・コーチの記録を追加（新しい記録用メンバーを作る）・編集（名前・区分・卒業年度・ポジションと、その日の体重・測定値）
// ・delete  : メンバー削除（その人の記録も消えます）
// 秘密鍵（SUPABASE_SECRET_KEY）はこのサーバー側でのみ使い、ブラウザには送りません。

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { generateSample } from "@/lib/sample";
import { byOrder, CATEGORIES, GRADES, POSITIONS } from "@/lib/calc";

export const dynamic = "force-dynamic";

type Body = {
  action?: string;
  name?: string;
  password?: string;
  role?: string;
  id?: string;
  ids?: string[];
  grade?: number | null;
  category?: string | null;
  position?: string | null;
  sample?: boolean;
  ob?: boolean;
  // ob_record（OB・コーチの記録の追加・編集）
  ob_kind?: string;
  grad_label?: string | null;
  date?: string;
  weight?: number | null;
  lifts?: Record<string, number | null>;
  metrics?: Record<string, number | null>;
};

const json = (data: unknown, status = 200) => Response.json(data, { status });
const fail = (msg: string, status = 400) => json({ error: msg }, status);

function adminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return null;
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

// ログインに使う内部用メールアドレス（実際にメールは送りません）
const loginEmail = () => `m-${crypto.randomUUID()}@hurfc-members.local`;

// 日本時間の今日
function todayJST() {
  const d = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

// 選手用のパスワード（誰にも知らせない。選手は合言葉なしでログインするため）
const randomPassword = () => crypto.randomUUID() + crypto.randomUUID();

// 学年・ポジションの入力値チェック（不正な値は「未設定」にする）
const toGrade = (v: unknown) => (GRADES.includes(Number(v)) ? Number(v) : null);
const toPosition = (v: unknown) => (POSITIONS.includes(v as never) ? (v as string) : null);

type Extra = { grade?: number | null; position?: string | null; sort_order?: number | null };

async function createMember(admin: SupabaseClient, name: string, password: string, role: "player" | "coach", extra: Extra = {}) {
  const email = loginEmail();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(error?.message.includes("Password") ? "合言葉は6文字以上にしてください" : error?.message || "作成に失敗しました");
  const { error: e2 } = await admin.from("users").insert({ id: data.user.id, name, role, login_email: email, ...extra });
  if (e2) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw new Error(e2.code === "23505" ? "同じ名前のメンバーがいます" : e2.message);
  }
  return data.user.id;
}

// 選手を今の並び順で取得
async function loadPlayers(admin: SupabaseClient) {
  const { data, error } = await admin.from("users").select("id,name,grade,sort_order").eq("role", "player");
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; name: string; grade: number | null; sort_order: number | null }[]).sort(byOrder);
}

// 並び順を保存（ids の順に 0, 1, 2, …）
async function saveOrder(admin: SupabaseClient, ids: string[]) {
  const results = await Promise.all(ids.map((id, i) => admin.from("users").update({ sort_order: i }).eq("id", id)));
  const bad = results.find((r) => r.error);
  if (bad?.error) throw new Error(bad.error.message);
}

export async function POST(req: Request) {
  const admin = adminClient();
  if (!admin) return fail("サーバーの環境変数（SUPABASE_SECRET_KEY）が設定されていません", 500);

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return fail("リクエストが正しくありません");
  }
  const name = String(body.name ?? "").trim();
  const password = String(body.password ?? "");

  try {
    // ---- 初期設定（メンバーが0人のときだけ実行できる）----
    if (body.action === "setup") {
      const { count, error } = await admin.from("users").select("id", { count: "exact", head: true });
      if (error) throw new Error("データベースの準備ができていません（SQLの実行を確認してください）");
      if ((count ?? 0) > 0) return fail("初期設定はすでに完了しています", 409);
      if (!name || password.length < 6) return fail("名前と6文字以上の合言葉を入力してください");
      await createMember(admin, name, password, "coach");
      if (body.sample) {
        for (const p of generateSample(todayJST())) {
          const id = await createMember(admin, p.name, randomPassword(), "player", { grade: p.grade, position: p.position });
          await admin.from("daily_records").insert(p.daily.map((d) => ({ user_id: id, ...d })));
          await admin.from("physical_records").insert(p.physical.map((d) => ({ user_id: id, ...d })));
        }
      }
      return json({ ok: true });
    }

    // ---- 選手のログイン（合言葉なし）----
    // 名前から選手を探し、ログイン用の使い捨ての鍵を発行してブラウザに返す（メールは送らない）
    if (body.action === "player_login") {
      if (!name) return fail("名前を選んでください");
      const { data: u } = await admin.from("users").select("login_email").eq("name", name).eq("role", "player").maybeSingle();
      if (!u) return fail("選手が見つかりません", 404);
      const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: u.login_email });
      if (error || !data.properties) throw new Error("ログインに失敗しました");
      return json({ token_hash: data.properties.hashed_token, type: data.properties.verification_type });
    }

    // ---- ここから下はコーチだけが使える ----
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return fail("ログインが必要です", 401);
    const { data: who, error: whoErr } = await admin.auth.getUser(token);
    if (whoErr || !who.user) return fail("ログインが必要です", 401);
    const { data: me } = await admin.from("users").select("role").eq("id", who.user.id).single();
    if (!me || me.role !== "coach") return fail("コーチのみ実行できます", 403);

    if (body.action === "add") {
      if (!name) return fail("名前を入力してください");
      if (body.role === "coach") {
        if (password.length < 6) return fail("コーチの合言葉は6文字以上にしてください");
        await createMember(admin, name, password, "coach");
        return json({ ok: true });
      }
      const grade = toGrade(body.grade);
      const position = toPosition(body.position);
      if (!grade || !position) return fail("学年とポジションを選んでください");
      // 並び順：同じ学年以上の選手のすぐ後ろに入れる（学年が上の人が上になるように）
      const players = await loadPlayers(admin);
      let at = 0;
      players.forEach((p, i) => {
        if ((p.grade ?? 0) >= grade) at = i + 1;
      });
      const ids = players.map((p) => p.id);
      const newId = await createMember(admin, name, randomPassword(), "player", { grade, position, sort_order: at });
      ids.splice(at, 0, newId);
      await saveOrder(admin, ids);
      return json({ ok: true });
    }

    if (body.action === "update") {
      if (!body.id || !name) return fail("名前を入力してください");
      const grade = toGrade(body.grade);
      const position = toPosition(body.position);
      if (!grade || !position) return fail("学年とポジションを選んでください");
      const { error } = await admin.from("users").update({ name, grade, position }).eq("id", body.id).eq("role", "player");
      if (error) throw new Error(error.code === "23505" ? "同じ名前のメンバーがいます" : error.message);
      return json({ ok: true });
    }

    if (body.action === "category") {
      if (!body.id) return fail("対象が指定されていません");
      const category = CATEGORIES.includes(body.category as never) ? body.category : null;
      const { error } = await admin.from("users").update({ category }).eq("id", body.id).eq("role", "player");
      if (error) {
        throw new Error(
          error.message.includes("category")
            ? "カテゴリーを保存できません。データベースの更新（追加SQL その6）が済んでいるか確認してください"
            : error.message,
        );
      }
      return json({ ok: true });
    }

    if (body.action === "ob") {
      if (!body.id) return fail("対象が指定されていません");
      const ob = body.ob === true;
      // 引退した日（日本時間の今日）。現役に戻すときは消す
      const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
      const { error } = await admin.from("users").update({ is_ob: ob, retired_on: ob ? today : null }).eq("id", body.id).eq("role", "player");
      if (error) {
        throw new Error(
          /is_ob|retired_on/.test(error.message)
            ? "保存できません。データベースの更新（追加SQL その11：OB）が済んでいるか確認してください"
            : error.message,
        );
      }
      return json({ ok: true });
    }

    if (body.action === "clear_attendance") {
      const date = String(body.date ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("日付が正しくありません");
      // 出欠と欠席理由を空に（欠席理由の欄がまだ無いときは出欠だけ）
      let r = await admin.from("daily_records").update({ attendance: null, absence_reason: null }).eq("date", date);
      if (r.error && /absence_reason/.test(r.error.message)) r = await admin.from("daily_records").update({ attendance: null }).eq("date", date);
      if (r.error) throw new Error(r.error.message);
      // 体重も出欠も空になった行は消す（体重がある行は残す）
      const d = await admin.from("daily_records").delete().eq("date", date).is("attendance", null).is("weight", null);
      if (d.error) throw new Error(d.error.message);
      return json({ ok: true });
    }

    if (body.action === "ob_record") {
      if (!name) return fail("名前を入力してください");
      const ob_kind = body.ob_kind === "coach" ? "coach" : "ob";
      const grad_label = ob_kind === "ob" ? String(body.grad_label ?? "").trim().slice(0, 30) || null : null;
      const position = toPosition(body.position);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date)) ? String(body.date) : todayJST();
      const num = (v: unknown) => (v == null || v === "" || isNaN(Number(v)) || Number(v) <= 0 ? null : Number(v));
      const colErr = (msg: string) =>
        /ob_kind|grad_label|is_ob/.test(msg) ? "保存できません。データベースの更新（追加SQL その11・その12）が済んでいるか確認してください" : msg;

      let id = body.id ?? "";
      if (!id) {
        // 記録用のメンバー（ログインには使わない）を作る
        id = await createMember(admin, name, randomPassword(), "player", { position });
        const { error } = await admin.from("users").update({ is_ob: true, retired_on: null, ob_kind, grad_label }).eq("id", id);
        if (error) {
          await admin.from("users").delete().eq("id", id);
          await admin.auth.admin.deleteUser(id);
          throw new Error(colErr(error.message));
        }
      } else {
        const { error } = await admin.from("users").update({ name, position, ob_kind, grad_label }).eq("id", id).eq("role", "player").eq("is_ob", true);
        if (error) throw new Error(error.code === "23505" ? "同じ名前のメンバーがいます" : colErr(error.message));
      }

      // その日の体重（空なら消す）
      const weight = num(body.weight);
      if (weight != null) {
        const { error } = await admin.from("daily_records").upsert({ user_id: id, date, weight }, { onConflict: "user_id,date" });
        if (error) throw new Error(error.message);
      } else {
        await admin.from("daily_records").update({ weight: null }).eq("user_id", id).eq("date", date);
      }
      // Big3（空ばかりならその日の行を消す）
      const lifts = { squat: num(body.lifts?.squat), bench_press: num(body.lifts?.bench_press), deadlift: num(body.lifts?.deadlift) };
      if (Object.values(lifts).some((v) => v != null)) {
        const { error } = await admin.from("physical_records").upsert({ user_id: id, date, ...lifts }, { onConflict: "user_id,date" });
        if (error) throw new Error(error.message);
      } else {
        await admin.from("physical_records").delete().eq("user_id", id).eq("date", date);
      }
      // そのほかの測定項目（空なら消す）
      for (const [mid, v] of Object.entries(body.metrics ?? {})) {
        const metric_id = Number(mid);
        if (!Number.isInteger(metric_id)) continue;
        const value = num(v);
        const { error } =
          value != null
            ? await admin.from("metric_records").upsert({ user_id: id, metric_id, date, value }, { onConflict: "user_id,metric_id,date" })
            : await admin.from("metric_records").delete().eq("user_id", id).eq("metric_id", metric_id).eq("date", date);
        if (error) throw new Error(error.message);
      }
      return json({ ok: true, id });
    }

    if (body.action === "reorder") {
      if (!Array.isArray(body.ids)) return fail("並び順が指定されていません");
      // 送られてきた順番を保存（送られてこなかった選手は後ろに付ける）
      const players = await loadPlayers(admin);
      const known = new Set(players.map((p) => p.id));
      const ids = body.ids.filter((id) => known.has(id));
      players.forEach((p) => !ids.includes(p.id) && ids.push(p.id));
      await saveOrder(admin, ids);
      return json({ ok: true });
    }

    if (body.action === "delete") {
      if (!body.id) return fail("対象が指定されていません");
      if (body.id === who.user.id) return fail("自分自身は削除できません");
      // auth のユーザーを消すと、users・記録も連動して消えます（SQLで設定済み）
      const { error } = await admin.auth.admin.deleteUser(body.id);
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }

    return fail("不明な操作です");
  } catch (e) {
    return fail(e instanceof Error ? e.message : "処理に失敗しました", 500);
  }
}
