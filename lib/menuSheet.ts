// 筋トレメニュー表（Googleスプレッドシート）の読み取り
//  スプレッドシートの「ウェブで見る形（htmlview）」を読み、表のマスから週ごとのメニューを取り出す
//  ・タブ（シート）＝週。「種目マスタ」「原本」は除く
//  ・1つのシートは左右2列：左（A〜M列）＝通常メニュー、右（O〜Z列）＝1年生メニュー
//  ・上のほう（最初のメニュー名より上）＝その週の全体コメント（例：Week 2 / 目的：…）
//  ・「WARM-UP ROUTINE」「バイクメニュー」「Aメニュー」〜「Dメニュー」の行の次が見出し（メニュー・負荷・回数…）、その下が種目
//  ・種目名にリンクがあれば、そのリンク（動画など）

export type MenuItem = { name: string; href: string | null; fields: { label: string; value: string }[] };
export type MenuSection = { title: string; items: MenuItem[] };
export type MenuSide = { note: string; sections: MenuSection[] };
export type MenuWeek = { gid: string; name: string; normal: MenuSide; first: MenuSide | null };
export type MenuTab = { gid: string; name: string };

const EXCLUDE = ["種目マスタ", "原本"];
const SECTION = /^(WARM-?UP\s*ROUTINE|バイクメニュー|[A-DＡ-Ｄ]メニュー)$/i;

const decode = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();

// Google の転送用リンク（https://www.google.com/url?q=…）なら、本当の行き先に直す
function realHref(h: string | null): string | null {
  if (!h) return null;
  const u = h.replace(/&amp;/g, "&");
  try {
    const url = new URL(u);
    if (url.hostname.endsWith("google.com") && url.pathname === "/url") return url.searchParams.get("q") ?? u;
    return url.protocol === "https:" || url.protocol === "http:" ? u : null;
  } catch {
    return null;
  }
}

// タブの一覧（htmlview の中の items.push({name: "…", … gid: "…"})）
export function parseTabs(html: string): MenuTab[] {
  const out: MenuTab[] = [];
  const re = /items\.push\(\{name: "((?:[^"\\]|\\.)*)",[^}]*?gid: "(-?\d+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const name = JSON.parse(`"${m[1]}"`).trim();
    if (EXCLUDE.some((x) => name.startsWith(x))) continue;
    out.push({ gid: m[2], name });
  }
  return out;
}

type Cell = { t: string; href: string | null };

// 表のマスを、結合（colspan / rowspan）を考えて行×列に並べる
function parseGrid(html: string): Map<string, Cell> {
  const body = html.slice(html.indexOf("<tbody"), html.indexOf("</tbody>"));
  const grid = new Map<string, Cell>();
  const occ = new Set<string>();
  const rows = body.split(/<tr[^>]*>/).slice(1);
  rows.forEach((row, r) => {
    let c = 0;
    const re = /<td([^>]*)>([\s\S]*?)<\/td>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(row))) {
      while (occ.has(`${r},${c}`)) c++;
      const attrs = m[1];
      const cs = Number(/colspan="(\d+)"/.exec(attrs)?.[1] ?? 1);
      const rs = Number(/rowspan="(\d+)"/.exec(attrs)?.[1] ?? 1);
      const href = /<a[^>]*href="([^"]+)"/.exec(m[2])?.[1] ?? null;
      grid.set(`${r},${c}`, { t: decode(m[2]), href: realHref(href) });
      for (let dr = 0; dr < rs; dr++) for (let dc = 0; dc < cs; dc++) occ.add(`${r + dr},${c + dc}`);
      c += cs;
    }
  });
  return grid;
}

// 片側（左＝通常 / 右＝1年生）を読む。c0：その側の最初の列、width：列の数
function parseSide(grid: Map<string, Cell>, maxRow: number, c0: number, width: number): MenuSide {
  const at = (r: number, c: number) => grid.get(`${r},${c}`);
  const sections: MenuSection[] = [];
  const noteParts: string[] = [];
  let cur: MenuSection | null = null;
  let header: { col: number; label: string }[] | null = null;
  for (let r = 0; r <= maxRow; r++) {
    const first = at(r, c0)?.t ?? "";
    if (SECTION.test(first.replace(/\s+/g, " ").trim())) {
      cur = { title: first.replace(/Ｄ/g, "D").replace(/Ａ/g, "A").replace(/Ｂ/g, "B").replace(/Ｃ/g, "C"), items: [] };
      sections.push(cur);
      header = null;
      continue;
    }
    if (!cur) {
      // 最初のメニュー名より上：全体コメント
      for (let c = c0; c < c0 + width; c++) {
        const t = at(r, c)?.t;
        if (t) noteParts.push(t);
      }
      continue;
    }
    if (!header) {
      if (first === "メニュー") {
        header = [];
        for (let c = c0 + 1; c < c0 + width; c++) {
          const t = at(r, c)?.t;
          if (t) header.push({ col: c, label: t });
        }
      }
      continue;
    }
    const cell = at(r, c0);
    if (!cell || !cell.t) continue;
    const fields = header.map((h) => ({ label: h.label, value: at(r, h.col)?.t ?? "" })).filter((f) => f.value !== "");
    cur.items.push({ name: cell.t, href: cell.href, fields });
  }
  return { note: noteParts.join("\n"), sections: sections.filter((s) => s.items.length > 0) };
}

// 1つのシート（週）を読む
export function parseWeek(html: string, tab: MenuTab): MenuWeek {
  const grid = parseGrid(html);
  let maxRow = 0;
  grid.forEach((_, k) => (maxRow = Math.max(maxRow, Number(k.split(",")[0]))));
  const normal = parseSide(grid, maxRow, 0, 14);
  const right = parseSide(grid, maxRow, 14, 12);
  right.note = right.note.replace(/^1年生\s*/, ""); // 右上の「1年生」の見出しはコメントに入れない
  // 1年生：右側に種目が1つでもあれば
  const first = right.sections.length ? right : null;
  return { gid: tab.gid, name: tab.name, normal, first };
}

// タブ名の日付（例：「①12月21日～」→ 12月21日）。年は今日に近いほう
export function tabDate(name: string, today: string): string | null {
  const m = /(\d{1,2})月(\d{1,2})日/.exec(name);
  if (!m) return null;
  const y = Number(today.slice(0, 4)),
    mo = Number(m[1]),
    d = Number(m[2]);
  const nowMo = Number(today.slice(5, 7));
  const year = mo - nowMo > 6 ? y - 1 : nowMo - mo > 6 ? y + 1 : y;
  return `${year}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
