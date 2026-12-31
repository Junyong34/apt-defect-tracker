/* 증상과 공종을 늘리고 부위 '설비'를 '수도·욕실'과 '전기·기기'로 나눈다.
   등록된 글은 바꾸지 않는다. '설비'는 이미 등록한 글을 고칠 수 있고, 아직 새로 배포하지 않은 화면에서도 등록되도록 계속 받는다.
   목록은 src/domain/types.ts와 같아야 한다(supabase/tests가 확인). */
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
  if d.symptom = '기타' and d.note = '' then
    perform private.fail(400, '증상이 ''기타''이면 설명을 적어 주세요.');
  end if;
  d.trade := private.input_choice(raw -> 'trade', array(select jsonb_array_elements_text(trades -> d.part)) || array[''], '공종');
  if scope = 'common' then
    d.space := private.input_choice(raw -> 'space', array['주차장', '엘리베이터', '계단·복도', '외벽', '조경', '기타'], '위치');
    d.place_detail := private.input_text(raw -> 'placeDetail', 60, '자세한 위치');
  else
    d.space := private.input_choice(raw -> 'space', array[
      '현관', '현관창고', '복도', '거실', '주방/식당', '침실1', '침실2', '침실3', '알파룸', '알파룸1', '알파룸2', '드레스룸', '파우더룸', '팬트리',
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
