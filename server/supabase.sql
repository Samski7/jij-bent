-- Eén keer uitvoeren in de SQL Editor van Supabase. Opnieuw uitvoeren mag.
-- De tabel is enkel bereikbaar voor de Edge Function "jij-bent" (service_role), nooit rechtstreeks vanuit de app.
create table if not exists public.jb_docs(
  k text primary key, body jsonb not null, ver int not null default 1, updated timestamptz not null default now());
alter table public.jb_docs enable row level security;
revoke all on public.jb_docs from public, anon, authenticated;
grant select, insert, update, delete on public.jb_docs to service_role;

-- De toegangscode wordt willekeurig gekozen en staat niet in dit (openbare) bestand. Wijzigen, waarna iedereen opnieuw moet aanmelden:
--   update public.jb_docs set body=jsonb_build_object('code','....','key',gen_random_uuid()) where k='app';
insert into public.jb_docs(k,body) values('app',
  jsonb_build_object('code',lpad((('x'||substr(md5(gen_random_uuid()::text),1,7))::bit(28)::int%10000)::text,4,'0'),'key',gen_random_uuid()))
  on conflict do nothing;
notify pgrst, 'reload schema';
