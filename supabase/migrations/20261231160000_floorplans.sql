-- 평면 타입별 도면: 기본 방향과 좌우 반전 그림(JPEG), 방 위치.
--
-- 표를 새로 만들기만 한다. 이미 있는 회원, 호수, 하자 글, 기록은 건드리지 않는다.
-- 파일이 14개로 고정이고 모두 합쳐 몇 MB라 파일 저장소 대신 표에 둔다. 권한을 다른 자료와 같은 함수에서 검사하고,
-- 두 방향과 방 위치가 언제나 함께 바뀐다. 사진은 이렇게 두지 않는다.
-- 도면과 방 위치는 저장소에 올리지 않는다. 따로 받은 SQL이나 관리자 화면으로 넣는다.

create table private.floorplans (
  plan_type text primary key check (plan_type in ('59A', '59B', '59C', '59D', '59E', '74A', '84A')),
  -- 방 위치와 표시 범위의 기준 크기. 그림을 바꿔도 그대로 두어 이미 찍은 위치가 어긋나지 않는다.
  width int not null check (width > 0),
  height int not null check (height > 0),
  view jsonb not null check (jsonb_typeof(view) = 'array' and jsonb_array_length(view) = 4),
  rooms jsonb not null default '[]' check (jsonb_typeof(rooms) = 'array'),
  image bytea not null check (length(image) <= 1000000 and substring(image from 1 for 3) = '\xffd8ff'::bytea),
  mirrored_image bytea not null check (length(mirrored_image) <= 1000000 and substring(mirrored_image from 1 for 3) = '\xffd8ff'::bytea),
  -- 내용이 바뀌면 함께 바뀐다. 화면이 받아 둔 그림을 다시 받을지 이 값으로 안다.
  version text not null generated always as (md5(image) || md5(mirrored_image)) stored
);
alter table private.floorplans enable row level security;

/* JPEG의 [너비, 높이]. 크기를 읽을 수 없으면 거절한다. src/domain/validate.ts의 jpegSize와 같다. */
create function private.jpeg_size(encoded text) returns int[]
language plpgsql set search_path = '' as $$
declare
  file bytea;
  at int := 2;
  marker int;
begin
  -- base64로 100만 바이트는 줄바꿈 없이 약 133만 자다. 풀기 전에 거른다.
  if encoded is null or length(encoded) > 1333336 then
    perform private.fail(400, '도면 그림은 한 장에 1MB까지 올릴 수 있습니다.');
  end if;
  file := decode(encoded, 'base64');
  if substring(file from 1 for 3) is distinct from '\xffd8ff'::bytea then
    perform private.fail(400, 'JPEG 그림만 올릴 수 있습니다.');
  end if;
  while at + 9 <= length(file) and get_byte(file, at) = 255 loop
    marker := get_byte(file, at + 1);
    if marker between 192 and 207 and marker not in (196, 200, 204) then
      if get_byte(file, at + 7) * 256 + get_byte(file, at + 8) > 0 and get_byte(file, at + 5) * 256 + get_byte(file, at + 6) > 0 then
        return array[get_byte(file, at + 7) * 256 + get_byte(file, at + 8), get_byte(file, at + 5) * 256 + get_byte(file, at + 6)];
      end if;
      exit;
    end if;
    at := at + 2 + get_byte(file, at + 2) * 256 + get_byte(file, at + 3);
  end loop;
  perform private.fail(400, '그림 크기를 읽을 수 없습니다.');
  return null;
end $$;

/* 가입하면서 방향을 고를 때도 쓰므로 승인 전에도 본다. known은 화면이 이미 받아 둔 그림의 version이다.
   같으면 그림을 빼고 보내, 무료 전송량(한 달 5GB)을 아낀다. 권한은 그때도 똑같이 검사한다. */
create function public.floorplan(plan_type text, known text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('member');
  return (
    select jsonb_build_object('type', f.plan_type, 'width', f.width, 'height', f.height, 'view', f.view, 'rooms', f.rooms, 'version', f.version)
      || case when f.version is distinct from known then jsonb_build_object(
        'image', translate(encode(f.image, 'base64'), E'\n', ''),
        'mirroredImage', translate(encode(f.mirrored_image, 'base64'), E'\n', '')) else '{}' end
    from private.floorplans f where f.plan_type = floorplan.plan_type);
end $$;

/* 도면이 등록된 타입. 그림은 floorplan으로 받는다. */
create function public.admin_floorplans() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('superAdmin');
  return (select coalesce(jsonb_agg(f.plan_type order by f.plan_type), '[]') from private.floorplans f);
end $$;

/* 하자 위치는 도면 안의 비율로 저장한다. 두 방향의 크기가 다르거나 새 그림의 비율이 달라지면 이미 찍은 위치가 어긋난다. */
create function public.admin_set_floorplan(plan_type text, image text, mirrored_image text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('superAdmin');
  size int[] := private.jpeg_size(image);
  current private.floorplans;
begin
  if (admin_set_floorplan.plan_type in ('59A', '59B', '59C', '59D', '59E', '74A', '84A')) is not true then
    perform private.fail(400, '평면 타입이 올바르지 않습니다.');
  end if;
  if size <> private.jpeg_size(mirrored_image) then
    perform private.fail(400, '기본 방향과 좌우 반전 그림의 크기가 같아야 합니다.');
  end if;
  select * into current from private.floorplans f where f.plan_type = admin_set_floorplan.plan_type for update;
  if current.plan_type is not null and abs((size[1]::float8 * current.height) / (size[2]::float8 * current.width) - 1) > 0.01 then
    perform private.fail(400, '지금 도면과 가로세로 비율이 다릅니다. 이미 찍은 하자 위치가 어긋나므로 같은 범위로 자른 그림을 올려 주세요.');
  end if;
  insert into private.floorplans as f (plan_type, width, height, view, image, mirrored_image)
  values (admin_set_floorplan.plan_type, size[1], size[2], jsonb_build_array(0, 0, size[1], size[2]),
    decode(admin_set_floorplan.image, 'base64'), decode(admin_set_floorplan.mirrored_image, 'base64'))
  on conflict on constraint floorplans_pkey do update set image = excluded.image, mirrored_image = excluded.mirrored_image;
  perform private.write_log(actor, case when current.plan_type is null then '도면 등록' else '도면 교체' end, admin_set_floorplan.plan_type);
end $$;

-- ── 누가 부를 수 있는지 ───────────────────────────────

revoke execute on all functions in schema private from public, anon, authenticated, service_role;

grant execute on function
  public.floorplan(text, text),
  public.admin_floorplans(),
  public.admin_set_floorplan(text, text, text)
to authenticated;
