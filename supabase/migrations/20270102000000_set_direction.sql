/* 승인된 입주민이 우리 집 도면의 방향(기본, 좌우 반전)을 직접 정하거나 바로잡는다.
   빠른 가입은 승인 전에 도면을 보여주지 않아 방향을 물을 수 없으므로 승인된 뒤에 묻는다.
   호수는 요청에서 받지 않고 회원 표에서 읽는다. 평면 타입과 다른 호수는 바꿀 수 없다.
   방향은 호수에 저장되어 가족이 함께 쓰고, 관리자가 정한 방향도 실제로 사는 사람이 고칠 수 있다. 하자 위치는 기본 방향으로 저장되어 그대로다. */
create function public.set_direction(mirrored boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('resident');
  unit private.units;
begin
  if set_direction.mirrored is null then
    perform private.fail(400, '도면 방향을 골라 주세요.');
  end if;
  select * into unit from private.units u where u.id = actor.unit_id for update;
  if not found then
    perform private.fail(403, '연결된 호수가 없습니다.');
  end if;
  if unit.plan_type is null then
    perform private.fail(409, '평면 타입이 정해진 뒤에 고를 수 있습니다.');
  end if;
  if unit.orientation_checked and unit.mirrored = set_direction.mirrored then
    return;
  end if;
  update private.units u set mirrored = set_direction.mirrored, orientation_checked = true where u.id = unit.id;
  perform private.write_log(actor, '도면 방향 선택',
    format('%s동 %s호 %s', unit.dong, unit.ho, case when set_direction.mirrored then '좌우 반전' else '기본 방향' end));
end $$;

revoke execute on function public.set_direction(boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_direction(boolean) to authenticated;
