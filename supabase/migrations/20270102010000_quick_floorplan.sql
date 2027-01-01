/* 빠른 가입도 신청하면서 도면을 보고 방향을 고르게 한다. 승인 전에는 신청한 호수의 타입 하나만 보여준다.
   타입은 신청에 적힌 값이 아니라 호수 표에서 읽는다. 반려되거나 정지되면 다시 닫힌다.
   신청은 누구나 할 수 있으므로 도면을 모르는 사람에게 숨기는 장치는 아니다. 나머지는 빠른 가입 파일의 것과 같다. */
create or replace function public.floorplan(plan_type text, known text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('member');
begin
  if actor.approval <> 'approved' and private.is_quick(actor.uid) and not (actor.approval = 'pending' and exists (
    select from private.units u
    where u.dong = (actor.unit_request ->> 'dong')::int and u.ho = (actor.unit_request ->> 'ho')::int and u.plan_type = floorplan.plan_type)) then
    return null;
  end if;
  return (
    select jsonb_build_object('type', f.plan_type, 'width', f.width, 'height', f.height, 'view', f.view, 'rooms', f.rooms, 'version', f.version)
      || case when f.version is distinct from known then jsonb_build_object(
        'image', translate(encode(f.image, 'base64'), E'\n', ''),
        'mirroredImage', translate(encode(f.mirrored_image, 'base64'), E'\n', '')) else '{}' end
    from private.floorplans f where f.plan_type = floorplan.plan_type);
end $$;
