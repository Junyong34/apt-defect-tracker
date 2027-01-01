/* 부위에 '기타'를 더하고, 부위나 증상에서 '기타'를 고르면 직접 적은 말을 설명과 따로 저장한다.
   자주 나오는 말을 뽑아 나중에 선택지로 올리려는 것이다. 이미 등록된 글은 바꾸지 않는다.
   목록은 src/domain/types.ts와 같아야 한다(supabase/tests가 확인). */
alter table private.defects
  add column part_detail text not null default '' check (length(part_detail) <= 30),
  add column symptom_detail text not null default '' check (length(symptom_detail) <= 30);

create or replace function private.parse_defect(raw jsonb, scope text) returns private.defects
language plpgsql set search_path = '' as $$
declare
  d private.defects;
  pin jsonb;
  trades constant jsonb := '{
    "벽": ["도배", "도장", "타일", "줄눈", "코킹", "마감판", "걸레받이·몰딩", "전기"],
    "바닥": ["마루", "타일", "줄눈", "코킹"],
    "천장": ["도배", "도장", "마감판", "걸레받이·몰딩", "전기", "설비"],
    "문": ["문", "창호", "유리", "도장", "코킹"],
    "창": ["문", "창호", "유리", "도장", "코킹"],
    "가구": ["가구", "코킹"],
    "수도·욕실": ["설비", "코킹"],
    "전기·기기": ["전기", "설비"],
    "기타": ["도배", "도장", "타일", "줄눈", "코킹", "마감판", "걸레받이·몰딩", "유리", "마루", "문", "창호", "가구", "전기", "설비"],
    "설비": ["설비", "전기", "코킹"]
  }'::jsonb;
begin
  if jsonb_typeof(raw) is distinct from 'object' then
    perform private.fail(400, '입력 값이 올바르지 않습니다.');
  end if;
  d.part := private.input_choice(raw -> 'part', array(select jsonb_object_keys(trades)), '부위');
  d.symptom := private.input_choice(raw -> 'symptom', array[
    '찍힘', '긁힘', '파손', '들뜸', '균열', '오염', '틈·단차', '마감 불량', '흔들림·빠짐', '작동 불량', '누수', '물 고임', '결로·곰팡이', '기타'], '증상');
  d.note := private.input_text(raw -> 'note', 1000, '설명');
  -- 이전 화면은 이 칸을 보내지 않는다. '기타'가 아닌데 온 말은 버린다.
  d.part_detail := case when d.part = '기타' and raw ? 'partDetail' then private.input_text(raw -> 'partDetail', 30, '직접 적은 부위') else '' end;
  d.symptom_detail := case when d.symptom = '기타' and raw ? 'symptomDetail' then private.input_text(raw -> 'symptomDetail', 30, '직접 적은 증상') else '' end;
  if d.part = '기타' and d.part_detail = '' then
    perform private.fail(400, '부위가 ''기타''이면 어디인지 적어 주세요.');
  end if;
  -- 직접 적는 칸이 생기기 전의 글은 설명에만 적혀 있다.
  if d.symptom = '기타' and d.symptom_detail = '' and d.note = '' then
    perform private.fail(400, '증상이 ''기타''이면 어떤 증상인지 적어 주세요.');
  end if;
  d.trade := private.input_choice(raw -> 'trade', array(select jsonb_array_elements_text(trades -> d.part)) || array[''], '공종');
  if scope = 'common' then
    d.space := private.input_choice(raw -> 'space', array['주차장', '엘리베이터', '계단·복도', '외벽', '조경', '기타'], '위치');
    d.place_detail := private.input_text(raw -> 'placeDetail', 60, '자세한 위치');
  else
    d.space := private.input_choice(raw -> 'space', array[
      '현관', '현관창고', '복도', '거실', '주방/식당', '냉장고장', '침실1', '침실2', '침실3', '알파룸', '알파룸1', '알파룸2', '드레스룸', '파우더룸', '팬트리',
      '다용도실', '욕실1', '욕실2', '발코니', '발코니(주방)', '발코니(침실1)', '실외기실'], '위치');
    d.place_detail := '';
    pin := private.input_point(raw -> 'pin');
    d.pin_x := (pin ->> 'x')::float8;
    d.pin_y := (pin ->> 'y')::float8;
  end if;
  if (jsonb_typeof(raw -> 'foundOn') = 'string' and raw ->> 'foundOn' ~ '^\d{4}-\d{2}-\d{2}$') is not true then
    perform private.fail(400, '발견일을 다시 확인해 주세요.');
  end if;
  d.found_on := (raw ->> 'foundOn')::date;
  if d.found_on > private.today() then
    perform private.fail(400, '발견일을 다시 확인해 주세요.');
  end if;
  d.photos := private.input_photos(raw -> 'photos');
  return d;
end $$;

-- 아래 함수들은 직접 적은 말을 저장하고, 내려보내고, 검색하는 부분만 바꿨다.

create or replace function private.defect_json(actor private.members, my_type text, d private.defects) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', d.id, 'scope', d.scope, 'no', d.no, 'planType', d.plan_type,
    'space', d.space, 'placeDetail', d.place_detail, 'part', d.part, 'partDetail', d.part_detail, 'symptom', d.symptom, 'symptomDetail', d.symptom_detail, 'trade', d.trade, 'note', d.note,
    'foundOn', d.found_on,
    'pin', case when d.pin_x is not null then jsonb_build_object('x', d.pin_x, 'y', d.pin_y) end,
    'photos', d.photos,
    'status', d.status, 'review', d.review, 'reviewReason', d.review_reason, 'version', d.version,
    'createdOn', d.created_on, 'updatedOn', d.updated_on, 'doneOn', d.done_on,
    'deletedOn', (d.deleted_at at time zone 'Asia/Seoul')::date,
    'unit', case when d.scope = 'unit' then (select private.unit_json(u) from private.units u where u.id = d.unit_id) end,
    'isMine', (d.author_uid = actor.uid) is true,
    'canEdit', private.can_edit(actor, d),
    'canSetStatus', private.can_set_status(actor, d),
    'canDelete', d.deleted_at is null and private.owns_for_delete(actor, d),
    'households', case when d.scope = 'type' then 1 + cardinality(d.same_unit_ids) else 0 end,
    'isMarkedSame', coalesce(actor.unit_id = any (d.same_unit_ids), false),
    'canMarkSame', private.can_mark_same(actor, my_type, d))
$$;

create or replace function private.create_defect(new_scope text, input jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  actor private.members := private.begin_write('resident');
  my_type text := private.my_type(actor);
  home uuid := case when new_scope <> 'common' then actor.unit_id end;
  d private.defects;
  made uuid;
begin
  if new_scope <> 'common' and home is null then
    perform private.fail(403, '연결된 호수가 없습니다.');
  end if;
  if new_scope = 'type' and my_type is null then
    perform private.fail(403, '평면 타입이 확인된 뒤에 올릴 수 있습니다.');
  end if;
  d := private.parse_defect(input, new_scope);
  -- 같은 번호가 두 번 나오지 않게 번호를 매기는 곳마다 한 명씩 들어온다. 지운 글의 번호도 다시 쓰지 않는다.
  perform pg_advisory_xact_lock(hashtextextended('number ' || new_scope || coalesce(case when new_scope = 'type' then my_type else home::text end, ''), 0));
  insert into private.defects (scope, no, unit_id, author_uid, plan_type, review,
    space, place_detail, part, part_detail, symptom, symptom_detail, trade, note, found_on, pin_x, pin_y, photos)
  values (
    new_scope,
    1 + coalesce(case new_scope
      when 'unit' then (select max(x.no) from private.defects x where x.scope = 'unit' and x.unit_id = home)
      when 'type' then (select max(x.no) from private.defects x where x.scope = 'type' and x.plan_type = my_type)
      else (select max(x.no) from private.defects x where x.scope = 'common') end, 0),
    home, actor.uid,
    case when new_scope = 'type' then my_type end,
    case when new_scope <> 'unit' then 'pending' end,
    d.space, d.place_detail, d.part, d.part_detail, d.symptom, d.symptom_detail, d.trade, d.note, d.found_on, d.pin_x, d.pin_y, d.photos)
  returning id into made;
  perform private.attach_photos(actor, made, d.photos);
  return made;
end $$;

create or replace function public.update_defect(target text, input jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_write('resident');
  d private.defects := private.find_defect(target, true);
  parsed private.defects;
begin
  if not private.can_edit(actor, d) then
    perform private.no_defect();
  end if;
  parsed := private.parse_defect(input, d.scope);
  perform private.attach_photos(actor, d.id, parsed.photos);
  -- 공개된 글의 내용을 바꿔치기하지 못하게 다시 승인받는다. 이웃이 동의한 것은 고치기 전 내용이므로 함께 비운다.
  update private.defects x set
    space = parsed.space, place_detail = parsed.place_detail, part = parsed.part, part_detail = parsed.part_detail,
    symptom = parsed.symptom, symptom_detail = parsed.symptom_detail, trade = parsed.trade,
    note = parsed.note, found_on = parsed.found_on, pin_x = parsed.pin_x, pin_y = parsed.pin_y, photos = parsed.photos,
    updated_on = private.today(), version = x.version + 1,
    review = case when x.scope <> 'unit' then 'pending' end, review_reason = '', same_unit_ids = '{}'
  where x.id = d.id;
end $$;

create or replace function public.admin_defect_page(status text, dong int, trade text, words text, page int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('superAdmin');
  my_type text := private.my_type(actor);
  asked text[] := private.search_words(words);
begin
  return (
    with found as materialized (
      select d.id, d.created_on, d.no
      from private.defects d join private.units u on u.id = d.unit_id
      where d.scope = 'unit' and private.can_read(actor, my_type, d)
        and (admin_defect_page.status is null or d.status = admin_defect_page.status)
        and (admin_defect_page.dong is null or u.dong = admin_defect_page.dong)
        and (admin_defect_page.trade is null or d.trade = admin_defect_page.trade)
        and private.has_words(concat_ws(' ', u.dong || '동', u.ho || '호', d.space, d.part, d.part_detail, d.symptom, d.symptom_detail, d.note), asked)),
    here as (select count(*) as total, private.page_at(admin_defect_page.page, count(*)) as page from found),
    -- 번호는 집마다 1번부터라 같은 날 같은 번호가 여럿이다. id까지 봐야 쪽을 넘길 때 겹치거나 빠지지 않는다.
    shown as (
      select f.* from found f order by f.created_on desc, f.no desc, f.id
      limit private.page_size() offset (select (h.page - 1) * private.page_size() from here h))
    select jsonb_build_object('total', h.total, 'page', h.page, 'rows', (
      select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by d.created_on desc, d.no desc, d.id), '[]')
      from shown s join private.defects d on d.id = s.id))
    from here h);
end $$;

create or replace function public.admin_common_page(is_waiting boolean, status text, scope text, words text, page int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('admin');
  my_type text := private.my_type(actor);
  asked text[] := private.search_words(words);
begin
  return (
    with posts as (select * from private.defects d where d.scope <> 'unit' and private.can_read(actor, my_type, d)),
    found as materialized (
      select p.id, p.created_on, p.no
      from posts p
      where (is_waiting is not true or p.review = 'pending')
        and (admin_common_page.status is null or (p.scope = 'common' and p.review = 'approved' and p.status = admin_common_page.status))
        and (admin_common_page.scope is null or p.scope = admin_common_page.scope)
        and private.has_words(concat_ws(' ', p.space, p.part, p.part_detail, p.symptom, p.symptom_detail, p.place_detail, p.note), asked)),
    here as (select count(*) as total, private.page_at(admin_common_page.page, count(*)) as page from found),
    ranked as (
      select f.id, row_number() over (order by
        case when is_waiting then f.created_on end, case when is_waiting then f.no end, f.created_on desc, f.no desc, f.id) as place
      from found f),
    shown as (
      select r.* from ranked r order by r.place
      limit private.page_size() offset (select (h.page - 1) * private.page_size() from here h))
    select jsonb_build_object(
      'total', h.total, 'page', h.page,
      'waiting', (select count(*) from posts p where p.review = 'pending'),
      'all', (select count(*) from posts),
      'rows', (
        select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by s.place), '[]')
        from shown s join private.defects d on d.id = s.id))
    from here h);
end $$;
