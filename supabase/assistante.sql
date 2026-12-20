-- Assistante du bureau de trading : compteur de demandes par jour (limite de 10 appliquée dans la fonction « assistante »).
-- À coller une fois dans Supabase > SQL Editor > Run (projet « DCG », le même que le panda).

create table if not exists public.usage_assistante (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  jour date not null default current_date,
  nb integer not null default 0,
  primary key (user_id, jour)
);

alter table public.usage_assistante enable row level security;
drop policy if exists "usage_assistante : lecture perso" on public.usage_assistante;
create policy "usage_assistante : lecture perso" on public.usage_assistante for select using (user_id = auth.uid());

create or replace function public.incrementer_usage_assistante() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  insert into usage_assistante (user_id, jour, nb) values (auth.uid(), current_date, 1)
  on conflict (user_id, jour) do update set nb = usage_assistante.nb + 1
  returning nb into n;
  return n;
end $$;

revoke all on function public.incrementer_usage_assistante() from public, anon;
grant execute on function public.incrementer_usage_assistante() to authenticated;
