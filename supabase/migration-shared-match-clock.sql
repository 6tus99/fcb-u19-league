-- Shared, server-timed match clock. No fixtures, scores or events are rewritten.
-- Existing event-corrections and live_started_at prerequisites are retained.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='matches' AND column_name='live_started_at') THEN
  RAISE EXCEPTION 'The existing live-clock migration is required first.';
 END IF;
END $$;
-- Ignore client clocks at kickoff. All devices use this one server timestamp.
CREATE OR REPLACE FUNCTION public.stamp_match_clock_start() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF OLD.status='scheduled' AND NEW.status='live' THEN
  IF NEW.commissioner_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=NEW.commissioner_id AND role='commissioner') THEN
   RAISE EXCEPTION 'Assign a Commissioner account before starting the match.';
  END IF;
  NEW.live_started_at:=statement_timestamp();
 ELSIF NEW.live_started_at IS DISTINCT FROM OLD.live_started_at THEN
  RAISE EXCEPTION 'The saved kickoff time cannot be reset. Start a scheduled match instead.';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zz_stamp_match_clock_start ON public.matches;
CREATE TRIGGER zz_stamp_match_clock_start BEFORE UPDATE ON public.matches
 FOR EACH ROW EXECUTE FUNCTION public.stamp_match_clock_start();
-- Invoker privileges preserve existing matches/events RLS. No private report,
-- audio URL or profile data is returned. Cancelled phase events are ignored.
CREATE OR REPLACE FUNCTION public.get_match_clock(p_match_id uuid)
RETURNS TABLE(match_id uuid,status text,started_at timestamptz,second_half_started_at timestamptz,half_ended_at timestamptz,server_now timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT m.id,m.status,m.live_started_at,
  (SELECT max(e.created_at) FROM public.match_events e WHERE e.match_id=m.id AND e.event_type='second_half' AND e.cancelled_at IS NULL AND e.created_at>=m.live_started_at),
  (SELECT max(e.created_at) FROM public.match_events e WHERE e.match_id=m.id AND e.event_type='half_time' AND e.cancelled_at IS NULL AND e.created_at>=m.live_started_at),
  statement_timestamp()
 FROM public.matches m WHERE m.id=p_match_id
$$;
REVOKE ALL ON FUNCTION public.get_match_clock(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_match_clock(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
