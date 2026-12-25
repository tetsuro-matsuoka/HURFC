-- =============================================================
-- 追加SQL（2026-12 その15）：筋トレメニューの「総挙上重量」
--
-- volume_records … 選手 × 週 × 種目（SQ / BP / DL）ごとの総挙上重量（kg）
--   「メニュー」タブのカードの「記録する」で入れる。フィジカル（1RM の測定）とは別のデータ
--   week_start：メニュー表のその週のタブ名の日付（例：①12月21日～ → 2026-12-21）
-- メンバーは全員分を見られる。書き込みは本人分のみ。何度実行しても大丈夫です。
-- =============================================================

create table if not exists public.volume_records (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.users (id) on delete cascade,
  week_start date not null,
  lift       text not null check (lift in ('SQ', 'BP', 'DL')),
  total      numeric not null check (total > 0),
  created_at timestamptz not null default now(),
  unique (user_id, week_start, lift)
);

alter table public.volume_records enable row level security;
grant select, insert, update, delete on public.volume_records to authenticated;
grant all on public.volume_records to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

drop policy if exists "volume_select" on public.volume_records;
create policy "volume_select" on public.volume_records for select to authenticated using (public.is_member());
drop policy if exists "volume_write" on public.volume_records;
create policy "volume_write" on public.volume_records for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 画面にすぐ反映されるよう、データベースの設定を読み直す
notify pgrst, 'reload schema';
