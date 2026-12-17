-- ============================================================================
--  profiles 表：存 用户名 / 签名 / 头像
-- ============================================================================
--  在 Supabase → SQL Editor 里整段执行。可重复执行，不会丢数据。
--
--  背景：Supabase 的 signUp 只写 auth.users，不写业务表；
--        此前站点从没往 profiles 写过，所以那张表一直是空的。
--        跑完本脚本后：老用户会被回填，新用户由触发器自动建档。
-- ============================================================================


-- ---------------------------------------------------------------------------
-- 1. 表结构（补上签名与头像两列）
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  username   text
);

-- 新增列（已存在则跳过）
alter table public.profiles add column if not exists signature      text;
alter table public.profiles add column if not exists avatar         text;
alter table public.profiles add column if not exists updated_at     timestamptz default now();

comment on column public.profiles.signature is '个性签名';
comment on column public.profiles.avatar    is '头像（base64 data URL，前端已压缩到 150px 左右）';


-- ---------------------------------------------------------------------------
-- 2. 行级安全 + 策略
--    没有策略时前端的 upsert 会被**静默拒绝**（不报错、表里也没有）
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists "profiles 可公开读"     on public.profiles;
drop policy if exists "profiles 只能写自己"   on public.profiles;
drop policy if exists "profiles 只能改自己"   on public.profiles;

create policy "profiles 可公开读"
  on public.profiles for select
  using (true);

create policy "profiles 只能写自己"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles 只能改自己"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);


-- ---------------------------------------------------------------------------
-- 3. 回填：把 auth.users 里已有的账号补进 profiles（含签名、头像）
-- ---------------------------------------------------------------------------
insert into public.profiles (id, username, signature, avatar)
select
  u.id,
  coalesce(
    nullif(u.raw_user_meta_data ->> 'username', ''),
    nullif(u.raw_user_meta_data ->> 'name', ''),
    split_part(u.email, '@', 1)
  ),
  coalesce(u.raw_user_meta_data ->> 'signature', ''),
  coalesce(u.raw_user_meta_data ->> 'avatar', '')
from auth.users u
on conflict (id) do update
  set username  = excluded.username,
      signature = case when coalesce(excluded.signature, '') <> '' then excluded.signature else public.profiles.signature end,
      avatar    = case when coalesce(excluded.avatar, '')    <> '' then excluded.avatar    else public.profiles.avatar    end,
      updated_at = now();


-- ---------------------------------------------------------------------------
-- 4. 触发器：以后任何注册都自动建档（用户名/签名/头像一起写）
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username, signature, avatar)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'username', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(new.email, '@', 1)
    ),
    coalesce(new.raw_user_meta_data ->> 'signature', ''),
    coalesce(new.raw_user_meta_data ->> 'avatar', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ---------------------------------------------------------------------------
-- 5. 验证
-- ---------------------------------------------------------------------------
select count(*) as 用户数 from public.profiles;

select
  p.username                as 名字,
  coalesce(nullif(p.signature,''), '—')      as 签名,
  case when coalesce(p.avatar,'') = '' then '无'
       else left(p.avatar, 32) || '…（' || length(p.avatar) || ' 字符）'
  end                       as 头像,
  p.created_at              as 注册时间
from public.profiles p
order by p.created_at desc
limit 20;
