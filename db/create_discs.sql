-- 所持ディスクを保存するテーブルを作成する
-- NeonでData APIを有効にしたあと、SQL Editor に全文を貼り付けて1回だけ実行する
-- (auth.user_id() と authenticated ロールは、Data APIを有効にすると作られる)

begin;

-- サブステータスの内容を検査する関数
-- 4枠まで、重複なし、メインと別のステータス、1枠6ヒットまで、合計9ヒットまで
create function public.is_valid_disc_subs(subs jsonb, main_stat text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(subs) <> 'array' then false
    else jsonb_array_length(subs) <= 4 and coalesce((
      select
        bool_and(coalesce(
          e ->> 'stat' in (
            '攻撃力(割合)', '攻撃力', '防御力(割合)', '防御力', 'HP(割合)', 'HP',
            '会心ダメージ', '会心率', '貫通値', '異常マスタリー'
          )
          and e ->> 'stat' <> main_stat
          and e ->> 'hits' ~ '^[1-6]$', false))
        and count(distinct e ->> 'stat') = count(*)
        and sum(case when e ->> 'hits' ~ '^[1-6]$' then (e ->> 'hits')::int else 99 end) <= 9
      from jsonb_array_elements(subs) as e
    ), true)
  end
$$;

create table public.discs (
  id bigint generated always as identity primary key,
  -- 持ち主。ログイン中の利用者のIDが自動で入る
  user_id text not null default (auth.user_id()),
  disc_set text not null check (char_length(disc_set) between 1 and 50),
  slot smallint not null,
  main_stat text not null,
  -- 例: [{"stat": "会心率", "hits": 3}]
  subs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),

  -- 部位ごとに設定できるメインステータス(仕様書どおり)
  constraint discs_main_stat_check check (
    case slot
      when 1 then main_stat = 'HP'
      when 2 then main_stat = '攻撃力'
      when 3 then main_stat = '防御力'
      when 4 then main_stat in ('攻撃力(割合)', '防御力(割合)', 'HP(割合)', '会心率', '会心ダメージ', '異常マスタリー')
      when 5 then main_stat in (
        '攻撃力(割合)', '防御力(割合)', 'HP(割合)', '貫通率',
        '物理属性ダメージボーナス', '炎属性ダメージボーナス', '氷属性ダメージボーナス',
        '電気属性ダメージボーナス', 'エーテル属性ダメージボーナス', '風属性ダメージボーナス')
      when 6 then main_stat in ('攻撃力(割合)', '防御力(割合)', 'HP(割合)', '異常掌握', '衝撃力', 'エネルギー自動回復')
      else false
    end
  ),
  constraint discs_subs_check check (public.is_valid_disc_subs(subs, main_stat))
);

create index discs_user_id_idx on public.discs (user_id);

-- 自分のディスクだけを読み書きできるようにする
alter table public.discs enable row level security;

create policy "自分のディスクを閲覧" on public.discs
  for select to authenticated using ((select auth.user_id()) = user_id);
create policy "自分のディスクを追加" on public.discs
  for insert to authenticated with check ((select auth.user_id()) = user_id);
create policy "自分のディスクを削除" on public.discs
  for delete to authenticated using ((select auth.user_id()) = user_id);

-- ログイン中の利用者に、画面で使う操作だけを許可する
revoke all on public.discs from public, authenticated;
grant usage on schema public to authenticated;
grant select, insert, delete on public.discs to authenticated;
grant execute on function public.is_valid_disc_subs(jsonb, text) to authenticated;

commit;
