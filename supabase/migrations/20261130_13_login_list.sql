-- =============================================================
-- 追加SQL（2026-11 その13）：ログイン画面の名前の一覧
--
-- ログイン画面に出す名前を次の順にします（データは消しません。出す名前を絞るだけ）
--   1. 一番上：いちばん最初に登録したコーチ（初期設定で作ったコーチ）1人だけ
--   2. その下：現役の選手（OB・コーチ記録の人は出さない）。選手管理で決めた並び順
-- ほかのコーチと OB・コーチ記録の人はログイン画面に出ません（記録・ランキングはそのまま）
-- ※ 先に「その11（OB）」を実行してください。何度実行しても大丈夫です。
-- =============================================================

create or replace function public.login_members()
returns table (name text, login_email text, role text)
language sql stable security definer
set search_path = public
as $$
  select name, login_email, role from (
    (select u.name, u.login_email, u.role, 0 as grp, 0 as so, null::int as gr, u.created_at
       from public.users u
      where u.role = 'coach'
      order by u.created_at, u.name
      limit 1)
    union all
    (select u.name, u.login_email, u.role, 1 as grp, coalesce(u.sort_order, 2147483647), u.grade, u.created_at
       from public.users u
      where u.role = 'player' and coalesce(u.is_ob, false) = false)
  ) t
  order by grp, so, gr desc nulls last, name;
$$;

revoke all on function public.login_members() from public;
grant execute on function public.login_members() to anon, authenticated;

-- 画面にすぐ反映されるよう、データベースの設定を読み直す
notify pgrst, 'reload schema';
