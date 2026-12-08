-- The five launch leagues, mapped to TheSportsDB league IDs.
insert into public.leagues (id, name, provider_id) values
  ('nfl', 'NFL', '4391'),
  ('nba', 'NBA', '4387'),
  ('mlb', 'MLB', '4424'),
  ('nhl', 'NHL', '4380'),
  ('epl', 'Premier League', '4328')
on conflict (id) do nothing;
