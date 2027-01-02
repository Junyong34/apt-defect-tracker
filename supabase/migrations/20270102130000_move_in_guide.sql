/* 입주안내문: 입주민이 말로 찾아보는 글. 내용은 단지를 알 수 있는 자료라서 저장소에 두지 않고 따로 넣는다(README).

   표와 읽기 함수를 새로 만들기만 한다. 다른 표는 건드리지 않는다. */
create table private.move_in_guide (
  -- 안내문에 나온 순서
  no int primary key,
  chapter text not null check (chapter <> ''),
  title text not null check (title <> ''),
  -- 안내문에 찍힌 쪽 번호. 여러 쪽이면 '4, 7'. 안내문에 없고 우리가 덧붙인 글이면 비운다.
  pages text not null check (pages ~ '^([0-9]+(, [0-9]+)*)?$'),
  -- 한 줄이 한 문장이다. '## 소제목', '이름 | 값'. src/domain/moveInGuide.ts가 읽는다.
  body text not null check (body <> ''),
  -- 화면에는 나오지 않지만 이 말로도 찾힌다.
  aliases text not null default ''
);
alter table private.move_in_guide enable row level security;

create function public.list_move_in_guide() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('resident');
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'no', g.no, 'chapter', g.chapter, 'title', g.title, 'pages', g.pages, 'body', g.body, 'aliases', g.aliases) order by g.no), '[]')
    from private.move_in_guide g);
end $$;

revoke execute on function public.list_move_in_guide() from public, anon, authenticated, service_role;
grant execute on function public.list_move_in_guide() to authenticated;
