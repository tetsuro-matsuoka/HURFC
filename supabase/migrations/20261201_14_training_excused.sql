-- =============================================================
-- 追加SQL（2026-12 その14）：筋トレ遂行率の「対象外（怪我・体調不良）」
--
-- training_records に excused（対象外なら true）を追加します。
-- 対象外の週は点数ではなく「対象外」として扱い、本人の平均・チーム平均から外します。
-- 今までの記録はすべて「対象外ではない」（false）のままです。何度実行しても大丈夫です。
-- =============================================================

alter table public.training_records add column if not exists excused boolean not null default false;

-- 画面にすぐ反映されるよう、データベースの設定を読み直す
notify pgrst, 'reload schema';
