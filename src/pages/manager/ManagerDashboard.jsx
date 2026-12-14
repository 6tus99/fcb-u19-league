import TeamBadge from '../../components/TeamBadge';
import TeamProfileEditor from '../../components/TeamProfileEditor';
import BulkSquadEntry from '../../components/BulkSquadEntry';
import PlayerPositionEditor from '../../components/PlayerPositionEditor';
import { MAIN_POSITIONS } from '../../utils/playerPositions';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Grid from '@mui/material/Grid';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Alert from '@mui/material/Alert';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import LeaderboardRounded from '@mui/icons-material/LeaderboardRounded';
import EmojiEventsRounded from '@mui/icons-material/EmojiEventsRounded';
import LeagueLogo from '../../components/LeagueLogo';
import PersonRounded from '@mui/icons-material/PersonRounded';
import { alpha } from '@mui/material/styles';
import StatTile from '../../components/StatTile';
import PageHeader from '../../components/PageHeader';
import GlassCard from '../../components/GlassCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import MatchCard from '../../components/MatchCard';
import EmptyState from '../../components/EmptyState';
import StatusChip from '../../components/StatusChip';
import { computeStandings, formatDate } from '../../utils/standings';
import { useAuth } from '../../context/AuthContext';
import supabase from '../../lib/supabase';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import { mergeSquad, requestPlayerName } from '../../utils/squad';

const REQUESTS_SELECT =
  '*, player:profiles!requests_player_profile_id_fkey (id, full_name, email), squad_player:squad_players!requests_squad_player_id_fkey(id,full_name)';

export default function ManagerDashboard() {
  const { profile } = useAuth();
  const [team, setTeam] = useState(null);
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [squad, setSquad] = useState([]);
  const [available, setAvailable] = useState([]);
  const [requests, setRequests] = useState([]);
  const [selected, setSelected] = useState('');
  const [addMode, setAddMode] = useState('name');
  const [playerName, setPlayerName] = useState('');
  const [mainPosition, setMainPosition] = useState('');
  const [positionDetail, setPositionDetail] = useState('');
  const [editPosition, setEditPosition] = useState(null);
  const [squadRecords, setSquadRecords] = useState([]);
  const [linkSquad, setLinkSquad] = useState('');
  const sending = useRef(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [loaded, setLoaded] = useState(false);

  const teamId = profile?.team_id;

  const loadRequests = useCallback(async () => {
    if (!teamId) return;
    const rq = await supabase
      .from('requests')
      .select(REQUESTS_SELECT)
      .eq('team_id', teamId)
      .in('type', ['add_player', 'link_player'])
      .order('created_at', { ascending: false });
    if (rq.error) { setMessage({ severity: 'error', text: rq.error.message }); return; }
    setRequests(rq.data || []);
  }, [teamId]);

  const loadClub = useCallback(async () => {
    if (!teamId) { setLoaded(true); return; }
    try {
      const results = await Promise.all([
        supabase.from('teams').select('*').eq('id', teamId).maybeSingle(),
        supabase.from('teams').select('*'),
        supabase.from('matches').select('*'),
        supabase.from('profiles').select('id, full_name, role, team_id, main_position, detailed_position, position_updated_at').eq('team_id', teamId).in('role', ['player', 'manager']),
        supabase.from('profiles').select('id, full_name, email, role, team_id').in('role', ['player', 'fan']).order('full_name'),
        supabase.from('squad_players').select('*').eq('team_id', teamId),
      ]);
      const failed = results.find(r => r.error);
      if (failed) throw failed.error;
      const [t, all, m, sq, av, names] = results;
      setTeam(t.data); setTeams(all.data || []); setMatches(m.data || []);
      setSquadRecords(names.data || []);
      setSquad(mergeSquad(sq.data || [], names.data || []));
      setAvailable((av.data || []).filter(p => p.id !== profile.id && (!p.team_id || p.team_id === teamId)));
    } catch (error) { setMessage({ severity: 'error', text: error.message || 'Could not refresh your squad.' }); }
    finally { setLoaded(true); }
    await loadRequests();
  }, [teamId, profile.id, loadRequests]);
  useEffect(() => { loadClub(); }, [loadClub]);
  useAutoRefresh(loadClub, 15000);

  if (!loaded) return <LoadingSpinner message="Loading your club…" />;

  if (!teamId || !team) {
    return (
      <div>
        <PageHeader title="My Team" subtitle="Manager area" />
        {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
        <GlassCard>
          <EmptyState message="You are not assigned to a team yet. Ask your league admin to assign you." />
        </GlassCard>
      </div>
    );
  }

  // players who already have a pending add-request for this team are hidden
  // from the dropdown (and blocked at the database level as well)
  const pendingPlayerIds = new Set(
    requests.filter((r) => r.status === 'pending').map((r) => r.player_profile_id)
  );
  const openPlayers = available.filter(p => !pendingPlayerIds.has(p.id) && (addMode === 'link' || !p.team_id));
  const pendingLinks = new Set(requests.filter(r => r.status === 'pending').map(r => r.squad_player_id));
  const unlinkedSquad = squadRecords.filter(p => !p.profile_id && !pendingLinks.has(p.id));

  const submitAdd = async () => {
    if (sending.current) return;
    const cleanName = playerName.trim().replace(/\s+/g, ' ');
    if (addMode === 'name' ? cleanName.length < 2 : !selected || (addMode === 'link' && !linkSquad)) return;
    if (addMode !== 'name' && pendingPlayerIds.has(selected)) {
      setMessage({ severity: 'warning', text: 'A pending request already exists for this player.' }); return;
    }
    if (addMode === 'name' && !mainPosition) { setMessage({ severity: 'warning', text: 'Choose a main position for this player.' }); return; }
    sending.current = true; setBusy(true); setMessage(null);
    try {
      const { error } = await supabase.from('requests').insert({
        type: addMode === 'link' ? 'link_player' : 'add_player',
        requested_by: profile.id, team_id: teamId,
        player_profile_id: addMode === 'name' ? null : selected,
        player_name: addMode === 'name' ? cleanName : null,
        squad_player_id: addMode === 'link' ? linkSquad : null,
        main_position: addMode === 'link' ? null : mainPosition || null,
        detailed_position: addMode === 'link' ? null : positionDetail.trim() || null,
        note: note.trim() || null,
      });
      if (error) throw error;
      setMessage({ severity: 'success', text: 'Request sent to the league admin. Nothing is added or linked until approved.' });
      setSelected(''); setPlayerName(''); setLinkSquad(''); setNote(''); setMainPosition(''); setPositionDetail('');
      await loadRequests();
    } catch (error) { setMessage({ severity: 'error', text: error.message || 'Request not saved. Please retry.' }); }
    finally { sending.current = false; setBusy(false); }
  };

  const teamMatches = matches
    .filter((m) => m.home_team_id === team.id || m.away_team_id === team.id)
    .sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at));
  const row = computeStandings(matches, teams).find((r) => r.team.id === team.id);
  const rank = row
    ? computeStandings(matches, teams).findIndex((r) => r.team.id === team.id) + 1
    : null;

  return (
    <div>
      <PageHeader title="My Team" subtitle="Manager dashboard" />

      <Paper
        sx={{
          p: { xs: 3, md: 4 },
          borderRadius: 3.5,
          border: '1px solid',
          borderColor: 'cardBorder',
          mb: 3,
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          flexWrap: 'wrap',
          bgcolor: 'tint',
          backgroundImage: `linear-gradient(120deg, ${alpha(team.primary_color, 0.22)} 0%, rgba(0,0,0,0) 60%)`,
        }}
      >
        <TeamBadge team={team} size={64} />
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h4">{team.name}</Typography>
          {row && (
            <Typography color="text.secondary">
              {row.P} played • {row.W}–{row.D}–{row.L} • {row.GF}–{row.GA} goals •{' '}
              <Typography component="span" sx={{ color: 'primary.main', fontWeight: 800 }}>{row.Pts} points</Typography>
            </Typography>
          )}
        </Box>
        {row && (
          <Box sx={{ textAlign: 'center' }}>
            <Typography variant="h3" sx={{ fontWeight: 900, color: 'primary.main' }}>
              #{rank}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              in the table
            </Typography>
          </Box>
        )}
      </Paper>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 3 }}><Button component={RouterLink} to={`/teams/${team.id}`}>View team profile</Button><TeamProfileEditor key={team.id} team={team} onSaved={loadClub} /></Box>
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile
            icon={<LeaderboardRounded sx={{ fontSize: 26 }} />}
            label="Position"
            value={rank ? `#${rank} of ${teams.length}` : '—'}
            tone="blue"
            to="/standings?detail=1"
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile
            icon={<EmojiEventsRounded sx={{ fontSize: 26 }} />}
            label="Points"
            value={row ? row.Pts : 0}
            tone="green"
            to="/standings?detail=1"
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile
            icon={<LeagueLogo size={38} />}
            label="Wins"
            value={row ? row.W : 0}
            sub={row ? `${row.D} draws • ${row.L} losses` : ''}
            tone="amber"
            to="/manager/matches?result=wins"
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile
            icon={<PersonRounded sx={{ fontSize: 26 }} />}
            label="Squad size"
            value={squad.length}
            tone="slate"
            onClick={() => { const section = document.getElementById('manager-squad'); section?.scrollIntoView({ block: 'start' }); section?.focus({ preventScroll: true }); }}
          />
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <GlassCard title="Fixtures & results">
            {teamMatches.length === 0 ? (
              <EmptyState message="No matches scheduled yet." />
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {teamMatches.map((m) => (
                  <MatchCard key={m.id} match={m} teams={teams} />
                ))}
              </Box>
            )}
          </GlassCard>
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <Box id="manager-squad" tabIndex={-1} sx={{ scrollMarginTop: '140px', '&:focus-visible': { outline: '3px solid', outlineColor: 'primary.main' } }}><GlassCard title={`Squad (${squad.length})`}>
            {squad.length === 0 ? (
              <EmptyState message="No approved squad members yet. Submit a player name below for admin approval." />
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {squad.map((p) => (
                  <Box key={p.id} sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, py: 0.75, borderBottom: 1, borderColor: 'divider' }}>
                    <Box sx={{ flex: '1 1 140px', minWidth: 0 }}><Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{p.full_name}</Typography><Typography variant="caption" color="text.secondary">{p.main_position || 'Position not set'}{p.detailed_position ? ` · ${p.detailed_position}` : ''}</Typography></Box>
                    {p.role !== 'manager' && <Button size="small" aria-label={`Edit position for ${p.full_name}`} onClick={() => setEditPosition(p)}>Edit position</Button>}
                    <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
                      {p.role === 'manager' ? 'Manager' : p.squad_player_id ? (p.account_linked ? 'Account linked' : 'No website account') : 'Registered player'}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </GlassCard></Box>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block' }}>
            Player events (goals, cards) can be recorded by the commissioner during live match control.{' '}
            <RouterLink to="/standings" style={{ fontWeight: 700 }}>
              View standings →
            </RouterLink>
          </Typography>
        </Grid>
      </Grid>

      <GlassCard title="Add many players" sx={{ mt: 3 }}><BulkSquadEntry onSubmitted={loadRequests} /></GlassCard>
      <Dialog open={Boolean(editPosition)} onClose={() => setEditPosition(null)} maxWidth="xs" fullWidth>
        <DialogContent>{editPosition && <PlayerPositionEditor player={editPosition} onSaved={loadClub} />}</DialogContent>
        <DialogActions><Button onClick={() => setEditPosition(null)}>Close</Button></DialogActions>
      </Dialog>
      <Grid container spacing={3} sx={{ mt: 0 }}>
        <Grid size={{ xs: 12, md: 6 }}>
          <GlassCard title="Add a player">
            <Alert severity="info" sx={{ mb: 2, fontSize: 13 }}>
              Submit a player's name even without a website account. The admin must approve before they appear in your squad or match player list. To use account-only activities or manage a profile, the player must register. Never create an account for them.
            </Alert>
            {message && <Alert severity={message.severity} sx={{ mb: 1.5 }} onClose={() => setMessage(null)}>{message.text}</Alert>}
            <Box component="form" onSubmit={e => { e.preventDefault(); submitAdd(); }}>
              <TextField select fullWidth label="Request type" value={addMode} disabled={busy}
                onChange={e => { setAddMode(e.target.value); setSelected(''); setLinkSquad(''); }} sx={{ mb: 1.5 }}>
                <MenuItem value="name">Add name — no account needed</MenuItem>
                <MenuItem value="registered">Add a registered player</MenuItem>
                <MenuItem value="link">Link an existing squad player to their account</MenuItem>
              </TextField>
              {addMode === 'name' ? <TextField fullWidth required label="Player full name" value={playerName} disabled={busy}
                onChange={e => setPlayerName(e.target.value)} inputProps={{ maxLength: 150 }} sx={{ mb: 1.5 }} /> : <>
                {addMode === 'link' && <TextField select fullWidth required label="Existing approved squad player" value={linkSquad} disabled={busy}
                  onChange={e => setLinkSquad(e.target.value)} sx={{ mb: 1.5 }}>
                  {unlinkedSquad.map(p => <MenuItem key={p.id} value={p.id}>{p.full_name} · {p.id.slice(0, 8)}</MenuItem>)}
                </TextField>}
                <TextField select fullWidth required label="Registered account" value={selected} disabled={busy}
                  onChange={e => setSelected(e.target.value)} sx={{ mb: 1.5 }}>
                  {openPlayers.map(p => <MenuItem key={p.id} value={p.id}>{p.full_name} ({p.email})</MenuItem>)}
                </TextField>
                {!openPlayers.length && <Alert severity="info" sx={{ mb: 1.5 }}>No eligible registered accounts available. Players must register themselves first. Accounts with pending requests are hidden.</Alert>}
                {addMode === 'link' && <Alert severity="warning" sx={{ mb: 1.5 }}>Confirm the exact person and account with the player. Names are never linked automatically. The admin must approve the link. Previous squad match events remain attached to the same squad record.</Alert>}
              </>}
              {addMode !== 'link' && <>
                <TextField select fullWidth label="Player main position" required={addMode === 'name'} value={mainPosition} disabled={busy} onChange={e => setMainPosition(e.target.value)} sx={{ mb: 1.5 }}>
                  <MenuItem value="">Not set</MenuItem>{MAIN_POSITIONS.map(pos => <MenuItem key={pos} value={pos}>{pos}</MenuItem>)}
                </TextField>
                <TextField fullWidth label="Player detailed position (optional)" value={positionDetail} disabled={busy} onChange={e => setPositionDetail(e.target.value)} inputProps={{ maxLength: 100 }} sx={{ mb: 1.5 }} />
              </>}
              <TextField fullWidth label="Note for the admin (optional)" value={note} disabled={busy} onChange={e => setNote(e.target.value)} inputProps={{ maxLength: 1000 }} sx={{ mb: 1.5 }} />
              <Button type="submit" variant="contained" startIcon={<PersonAddAlt1Rounded />}
                disabled={busy || (addMode === 'name' ? playerName.trim().length < 2 : !selected || (addMode === 'link' && !linkSquad))}>
                {busy ? 'Sending…' : 'Send request to admin'}
              </Button>
            </Box>
          </GlassCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <GlassCard title="Squad requests">
            {requests.length === 0 ? (
              <EmptyState message="No requests yet. When you add a player, the request appears here until the admin responds." />
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {requests.map((r) => (
                  <Box
                    key={r.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.5,
                      py: 0.75,
                      borderBottom: '1px solid',
                      borderColor: 'cardBorder',
                      flexWrap: 'wrap',
                    }}
                  >
                    <Box sx={{ flexGrow: 1, minWidth: 140 }}>
                      <Typography sx={{ fontWeight: 600 }}>
                        {requestPlayerName(r)}{r.type === 'link_player' ? ` → ${r.player?.full_name || 'account'} (link)` : ''}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {r.main_position ? `${r.main_position}${r.detailed_position ? ` · ${r.detailed_position}` : ''} • ` : ''}{formatDate(r.created_at)}
                        {r.note ? ` • ${r.note}` : ''}
                      </Typography>
                    </Box>
                    <StatusChip status={r.status} />
                  </Box>
                ))}
              </Box>
            )}
          </GlassCard>
        </Grid>
      </Grid>
    </div>
  );
}
