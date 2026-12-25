// 筋トレメニュー表（Googleスプレッドシート）を読み込んで返す窓口（ログインしたメンバーだけ）
//  GET /api/menu?id=<スプレッドシートのID>&gid=<シートのID（省略可）>
//  → { tabs: 週の一覧, gid: 返したシート, week: そのシートのメニュー }
//  スプレッドシートは「リンクを知っている全員が閲覧可」にしておく。読み込んだ結果は5分間ためておく
//  スプレッドシートのURLは「項目設定」で保存（app_settings の menu_sheet_url）。ここにはURLを書かない

import { createClient } from "@supabase/supabase-js";
import { parseTabs, parseWeek, tabDate } from "@/lib/menuSheet";

export const dynamic = "force-dynamic";

const json = (data: unknown, status = 200) => Response.json(data, { status });
const fail = (msg: string, status = 400) => json({ error: msg }, status);

// 日本時間の今日
const todayJST = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

async function getText(url: string) {
  const res = await fetch(url, { next: { revalidate: 300 } });
  if (!res.ok) throw new Error("スプレッドシートを読み込めませんでした（共有が「リンクを知っている全員」になっているか確認してください）");
  return res.text();
}

export async function GET(req: Request) {
  // ログインしているメンバーか確かめる
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return fail("サーバーの環境変数が設定されていません", 500);
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return fail("ログインが必要です", 401);
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: who, error } = await admin.auth.getUser(token);
  if (error || !who.user) return fail("ログインが必要です", 401);

  const q = new URL(req.url).searchParams;
  const id = q.get("id") ?? "";
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(id)) return fail("スプレッドシートのURLが正しくありません");
  try {
    const base = `https://docs.google.com/spreadsheets/d/${id}/htmlview`;
    const tabs = parseTabs(await getText(base));
    if (!tabs.length) return fail("週のシートが見つかりませんでした");
    // 表示するシート：指定があればそれ、なければ今日に合う週（タブ名の日付が今日以前でいちばん新しい週）、なければ最後のシート
    let gid = q.get("gid");
    if (!gid || !tabs.some((t) => t.gid === gid)) {
      const t = todayJST();
      const dated = tabs.map((x) => ({ x, d: tabDate(x.name, t) })).filter((y) => y.d && y.d <= t);
      gid = (dated.sort((a, b) => (a.d! < b.d! ? -1 : 1)).pop()?.x ?? tabs[tabs.length - 1]).gid;
    }
    const tab = tabs.find((t) => t.gid === gid)!;
    const week = parseWeek(await getText(`${base}/sheet?headers=false&gid=${gid}`), tab);
    return json({ tabs, gid, week });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "読み込みに失敗しました", 502);
  }
}
