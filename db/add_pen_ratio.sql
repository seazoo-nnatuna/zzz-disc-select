-- 作成済みのdiscsテーブルで、ディスク5のメインステータスに「貫通率」を使えるようにする
-- 貫通率に対応する前の create_discs.sql を実行した人だけ、SQL Editor に全文を貼り付けて実行する
-- (登録済みのディスクは消えない)

begin;

alter table public.discs drop constraint discs_main_stat_check;
alter table public.discs add constraint discs_main_stat_check check (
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
);

commit;
