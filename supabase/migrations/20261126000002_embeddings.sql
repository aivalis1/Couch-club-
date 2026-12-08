-- Title embeddings for shelf matching (pgvector, enabled on Supabase).
create extension if not exists vector with schema extensions;

create table public.title_embeddings (
  title_id uuid primary key references public.titles (id) on delete cascade,
  model text not null,
  embedding extensions.vector(1024) not null,
  created_at timestamptz not null default now()
);

create index title_embeddings_hnsw on public.title_embeddings
  using hnsw (embedding extensions.vector_cosine_ops);

alter table public.title_embeddings enable row level security;
-- No client policies: only server jobs (service role) read or write embeddings.
