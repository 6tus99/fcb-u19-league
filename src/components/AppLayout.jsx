import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate, Link as RouterLink } from 'react-router-dom';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Avatar from '@mui/material/Avatar';
import Chip from '@mui/material/Chip';
import Badge from '@mui/material/Badge';
import useMediaQuery from '@mui/material/useMediaQuery';
import Tooltip from '@mui/material/Tooltip';
import Container from '@mui/material/Container';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Alert from '@mui/material/Alert';
import TextField from '@mui/material/TextField';
import Snackbar from '@mui/material/Snackbar';
import Fab from '@mui/material/Fab';
import LeagueLogo from './LeagueLogo';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import ArrowBackIosRounded from '@mui/icons-material/ArrowBackIosRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import HomeRounded from '@mui/icons-material/HomeRounded';
import LightModeRounded from '@mui/icons-material/LightModeRounded';
import DarkModeRounded from '@mui/icons-material/DarkModeRounded';
import SpaceDashboardRounded from '@mui/icons-material/SpaceDashboardRounded';
import HourglassTopRounded from '@mui/icons-material/HourglassTopRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import ChatRounded from '@mui/icons-material/ChatRounded';
import StadiumRounded from '@mui/icons-material/StadiumRounded';
import LeaderboardRounded from '@mui/icons-material/LeaderboardRounded';
import NewspaperRounded from '@mui/icons-material/NewspaperRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import SportsSoccerRounded from '@mui/icons-material/SportsSoccerRounded';
import { navigationItemActive, communityShortcut } from '../utils/navigationSections';
import AddPhotoAlternateRounded from '@mui/icons-material/AddPhotoAlternateRounded';
import { useAuth } from '../context/AuthContext';
import { sha256Hex } from '../utils/crypto';
import { useThemeMode } from '../context/ThemeContext';
import kumaStandStadium from '../assets/kuma-stand-stadium.jpeg';
import { AQUATIC_LIGHT, AQUATIC_DARK, AQUATIC_BASE } from '../utils/backgrounds';
import { isDashboardPath } from '../utils/dashboardAccess';
import { homeForRole, dashboardForRole } from './ProtectedRoute';
import NotificationBell from './NotificationBell';
import supabase from '../lib/supabase';

const NAV = {
  admin: [
    { to: '/admin', label: 'Dashboard' },
    { to: '/admin/users', label: 'Users' },
    { to: '/admin/requests', label: 'Requests' },
    { to: '/admin/teams', label: 'Teams' },
    { to: '/admin/matches', label: 'Matches' },
    { to: '/admin/news', label: 'News Desk' },
    { to: '/admin/officials', label: 'Officials' },
    { to: '/admin/settings', label: 'Settings' },
    { to: '/social', label: 'Pa-Stand' },
    { to: '/news', label: 'News' },
  ],
  commissioner: [
    { to: '/commissioner/match-center', label: 'Match Center' },
    { to: '/standings', label: 'Standings' },
    { to: '/social', label: 'Pa-Stand' },
    { to: '/news', label: 'News' },
  ],
  manager: [
    { to: '/manager', label: 'My Team' },
    { to: '/manager/matches', label: 'Team Matches' },
    { to: '/standings', label: 'Standings' },
    { to: '/social', label: 'Pa-Stand' },
    { to: '/news', label: 'News' },
  ],
  player: [
    { to: '/player', label: 'My Team' },
    { to: '/player/matches', label: 'Team Matches' },
    { to: '/standings', label: 'Standings' },
    { to: '/social', label: 'Pa-Stand' },
    { to: '/news', label: 'News' },
  ],
  editor: [
    { to: '/fan', label: 'Home' },
    { to: '/editor/news', label: 'News Desk' },
    { to: '/social', label: 'Pa-Stand' },
    { to: '/news', label: 'News' },
  ],
  fan: [
    { to: '/fan', label: 'Home' },
    { to: '/social', label: 'Pa-Stand' },
    { to: '/standings', label: 'Standings' },
    { to: '/news', label: 'News' },
  ],
};

const NAV_ICONS = { '/fan': HomeRounded, '/social': StadiumRounded, '/standings': LeaderboardRounded, '/news': NewspaperRounded };

// The arrow is the only visibility control. Each shortcut kicks off from
// the same anchor, then drops into its own position with one soft bounce.
const DRAWER_BOTTOM = 'max(calc(196px + env(safe-area-inset-bottom, 0px)), calc(50dvh - 24px))';
const shortcutStyle = (visible, slot) => ({
  position: 'absolute',
  right: 8,
  top: 60 + slot * 60,
  zIndex: 1,
  width: 48,
  height: 48,
  minHeight: 48,
  bgcolor: 'primary.main',
  color: '#17276a',
  border: '2px solid rgba(255,255,255,0.4)',
  boxShadow: '0 5px 14px rgba(5,15,40,0.3)',
  opacity: visible ? 1 : 0,
  visibility: visible ? 'visible' : 'hidden',
  pointerEvents: visible ? 'auto' : 'none',
  transformOrigin: 'center',
  transform: visible ? 'translateY(0) scale(1) rotate(0deg)'
    : `translateY(-${60 + slot * 60}px) scale(0.15) rotate(-100deg)`,
  transition: visible ? 'box-shadow 180ms ease, background-color 180ms ease'
    : `transform 260ms cubic-bezier(.55,0,.8,.4) ${(2 - slot) * 40}ms, opacity 180ms ease ${(2 - slot) * 40}ms, visibility 0s linear 350ms`,
  animation: visible ? `football-drop-${slot} 580ms cubic-bezier(.2,.75,.25,1) ${slot * 80}ms both` : 'none',
  [`@keyframes football-drop-${slot}`]: {
    '0%': { opacity: 0, transform: `translateY(-${60 + slot * 60}px) scale(.18) rotate(-100deg)` },
    '65%': { opacity: 1, transform: 'translateY(7px) scale(1.04,.94) rotate(7deg)' },
    '83%': { opacity: 1, transform: 'translateY(-4px) scale(.98,1.02) rotate(-3deg)' },
    '100%': { opacity: 1, transform: 'translateY(0) scale(1) rotate(0deg)' },
  },
  '&:hover': { bgcolor: 'primary.main', boxShadow: '0 0 0 4px rgba(143,194,68,.24), 0 6px 18px rgba(5,15,40,.35)' },
  '&:focus-visible': { outline: '3px solid #fff', outlineOffset: 3 },
  '@media (prefers-reduced-motion: reduce)': {
    animation: 'none', transition: 'none', transform: 'none',
  },
});

const ROLE_LABEL = {
  admin: 'League Admin',
  commissioner: 'Commissioner',
  manager: 'Team Manager',
  player: 'Player',
  editor: 'Editor',
  fan: 'Fan',
};

export default function AppLayout() {
  const { profile, signOut, refreshProfile } = useAuth();

  // heartbeat: keep my "last seen" fresh for the Messages screen
  const lastPing = useRef(0);
  useEffect(() => {
    const myId = profile?.id;
    if (!myId) return undefined;
    const ping = () => {
      const nowTs = Date.now();
      if (nowTs - lastPing.current < 60000) return;
      lastPing.current = nowTs;
      supabase
        .from('profiles')
        .update({ last_seen_at: new Date().toISOString() })
        .eq('id', myId)
        .then(() => {});
    };
    ping();
    const onVis = () => {
      if (document.visibilityState === 'visible') ping();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    const id = setInterval(ping, 60000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
      clearInterval(id);
    };
  }, [profile?.id]);
  const isPhone = useMediaQuery('(max-width: 600px)');
  const { mode, setChoice } = useThemeMode();
  const location = useLocation();
  const shortcut = communityShortcut(location.pathname);
  const isKumaStand = location.pathname === '/social';
  const showBetting = !location.pathname.startsWith('/fan/betting') && !/^\/messages\/.+/.test(location.pathname);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const shortcutsApplicable = Boolean(shortcut) || showBetting || isKumaStand;
  const shortcutTrayVisible = drawerOpen && !composerOpen;

  useEffect(() => {
    const updateComposer = (event) => setComposerOpen(Boolean(event.detail?.open));
    window.addEventListener('social-composer-state', updateComposer);
    return () => window.removeEventListener('social-composer-state', updateComposer);
  }, []);
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl] = useState(null);
  const [leagueName, setLeagueName] = useState('FCB Under 19 Football League');
  const [season, setSeason] = useState('');
  const [pendingChange, setPendingChange] = useState(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState(null);

  useEffect(() => {
    setDrawerOpen(false);
    setComposerOpen(false);
  }, [location.key]);

  useEffect(() => {
    supabase.from('league_settings').select('key, value').then(({ data }) => {
      (data || []).forEach((row) => {
        if (row.key === 'league_name' && row.value) setLeagueName(row.value);
        if (row.key === 'season' && row.value) setSeason(row.value);
      });
    });
  }, []);

  // A role upgrade granted by an admin waits here until the user verifies the
  // 6-digit code sent to their phone (multi-authentication step).
  const loadPendingChange = useCallback(async () => {
    if (!profile?.id) {
      setPendingChange(null);
      return;
    }
    const { data } = await supabase
      .from('pending_role_changes')
      .select('id, new_role, phone, expires_at')
      .eq('profile_id', profile.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(1);
    const row = data?.[0];
    setPendingChange(row && new Date(row.expires_at) > new Date() ? row : null);
  }, [profile?.id]);

  useEffect(() => {
    loadPendingChange();
    if (!profile?.id) return undefined;
    // Live: the verify banner appears the moment an admin grants the role —
    // no page refresh needed (same realtime pattern as chat/notifications).
    const channel = supabase
      .channel(`pending-role-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pending_role_changes',
          filter: `profile_id=eq.${profile.id}`,
        },
        () => loadPendingChange()
      )
      .subscribe();
    const poll = setInterval(loadPendingChange, 30000); // fallback
    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [profile?.id, loadPendingChange]);

  // Live toasts: when a notification arrives while the app is open
  // (match started, goal, foul, substitution, halves, added time,
  // full time…), it pops up here. Realtime is the instant path, with a
  // light poll as a fallback.
  const [toast, setToast] = useState(null);
  const lastNotifRef = useRef(null);

  useEffect(() => {
    if (!profile?.id) return undefined;
    let on = true;
    // Don't toast notifications that arrived before this session opened.
    supabase
      .from('notifications')
      .select('id')
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data }) => {
        if (on) lastNotifRef.current = data?.[0]?.id || null;
      });
    const channel = supabase
      .channel(`app-toasts-${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` },
        (payload) => {
          lastNotifRef.current = payload.new?.id;
          setToast({ id: payload.new?.id, title: payload.new?.title, body: payload.new?.body, link: payload.new?.link });
        }
      )
      .subscribe();
    const pollId = setInterval(async () => {
      const { data } = await supabase
        .from('notifications')
        .select('id, title, body, link')
        .order('created_at', { ascending: false })
        .limit(1);
      const n = data?.[0];
      if (n && n.id !== lastNotifRef.current) {
        lastNotifRef.current = n.id;
        setToast({ id: n.id, title: n.title, body: n.body, link: n.link });
      }
    }, 20000);
    return () => {
      on = false;
      supabase.removeChannel(channel);
      clearInterval(pollId);
    };
  }, [profile?.id]);

  const submitVerify = async () => {
    const code = verifyCode.trim();
    if (!code) return;
    setVerifyBusy(true);
    setVerifyMsg(null);
    // The code is hashed on this device; the database function checks it
    // against the stored hash and applies the role.
    const codeHash = await sha256Hex(code);
    const { error } = await supabase.rpc('verify_role_code', { code_hash: codeHash });
    setVerifyBusy(false);
    if (error) {
      let text = error.message || 'Verification failed. Try again.';
      if (text.includes('does not exist')) {
        text =
          'Role verification is not active yet. The admin needs to run the role-code SQL (Supabase -> SQL Editor -> Run). Your code is stored and will work as soon as that is done.';
      }
      setVerifyMsg({ severity: 'error', text });
      return;
    }
    setPendingChange(null);
    setVerifyOpen(false);
    window.location.reload(); // re-fetch the profile so the new role applies
  };

  // Layout mode. Everyone lands in the FAN layout after logging in; when
  // they click "My dashboard" (or land directly inside their dashboard
  // area), the layout switches to their ROLE layout and stays there —
  // even while they open shared pages like Standings. The home button
  // takes them back to the fan view.
  const inRoleAreaPath = isDashboardPath(location.pathname);
  const [view, setView] = useState(profile.role !== 'fan' && inRoleAreaPath ? 'role' : 'fan');
  const items = view === 'role' ? NAV[profile.role] || NAV.fan : NAV.fan;

  useEffect(() => {
    if (inRoleAreaPath && profile.role !== 'fan') setView('role');
    else if (location.pathname === '/fan') setView('fan');
  }, [inRoleAreaPath, location.pathname, profile.role]);

  // All dashboard entry points now share the route-level password gate.
  // This button only chooses the destination; notifications, bookmarks,
  // typed URLs and browser history are checked by the same guard.
  const requestDashboardEntry = () => navigate(dashboardForRole(profile.role));

  // While the user is inside their own dashboard area, the back arrow in
  // the top-left becomes a HOME button that takes them to the fan view.
  const inRoleArea = profile.role !== 'fan' && inRoleAreaPath;
  // unread received messages — badge on the Messages tab
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const loadUnread = useCallback(async () => {
    const myId = profile?.id;
    if (!myId) return;
    const { count } = await supabase
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .eq('recipient_id', myId)
      .is('read_at', null);
    setUnreadMsgs(count || 0);
  }, [profile?.id]);

  useEffect(() => {
    if (!profile?.id) return undefined;
    loadUnread();
    const channel = supabase
      .channel('unread-badge')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient_id=eq.${profile.id}` },
        () => loadUnread()
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: `recipient_id=eq.${profile.id}` },
        () => loadUnread()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id, loadUnread]);

  const name = profile.display_name || profile.full_name || profile.email || '?';
  const initials = name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  // ---------- my profile: photo + nickname ----------
  const [profileOpen, setProfileOpen] = useState(false);
  const [nick, setNick] = useState('');
  // undefined = unchanged, null = removed, string = new photo URL
  const [avatarNext, setAvatarNext] = useState(undefined);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState(null);
  const profilePhoto = avatarNext === undefined ? profile.avatar_url || null : avatarNext;

  const openProfile = () => {
    setAnchorEl(null);
    setNick(profile.display_name || '');
    setAvatarNext(undefined);
    setProfileMsg(null);
    setProfileOpen(true);
  };

  const onPhotoFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 4 * 1024 * 1024) {
      setProfileMsg({ severity: 'error', text: 'Photo is too big — max 4 MB.' });
      return;
    }
    const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
    setUploadingPhoto(true);
    setProfileMsg(null);
    // storage policy: first folder must be the user's own id (same as posts)
    const path = `${profile.id}/avatar-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from('social-media')
      .upload(path, f);
    setUploadingPhoto(false);
    if (upErr) {
      setProfileMsg({ severity: 'error', text: upErr.message });
      return;
    }
    const { data } = supabase.storage.from('social-media').getPublicUrl(path);
    setAvatarNext(data.publicUrl);
  };

  const saveProfile = async () => {
    setProfileBusy(true);
    setProfileMsg(null);
    try {
      const payload = { display_name: nick.trim() || null };
      if (avatarNext !== undefined) payload.avatar_url = avatarNext || null;
      const { error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('id', profile.id);
      if (error) throw new Error(error.message);
      refreshProfile();
      setProfileOpen(false);
    } catch (err) {
      setProfileMsg({ severity: 'error', text: err.message });
    }
    setProfileBusy(false);
  };

  const handleSignOut = async () => {
    setAnchorEl(null);
    await signOut();
    navigate('/login');
  };

  const handleBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate(homeForRole(profile.role));
  };

  return (
    <Box
      data-page-background={isKumaStand ? 'kuma-stand-stadium' : 'aquatic'}
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflowX: 'clip',
        // Aquatic background: sunlit lagoon (light) / deep sea (dark)
        backgroundColor: mode === 'dark' ? AQUATIC_BASE.dark : AQUATIC_BASE.light,
        backgroundImage: isKumaStand ? 'none' : mode === 'dark' ? AQUATIC_DARK : AQUATIC_LIGHT,
        // A fixed layer works on phones without relying on iOS background-attachment.
        // The supplied stadium photograph is exclusive to the Pa-Stand feed.
        position: 'relative',
        isolation: 'isolate',
        ...(isKumaStand && { '&::before': {
          content: '""', position: 'fixed', inset: 0, zIndex: -1, pointerEvents: 'none',
          backgroundImage: `${mode === 'dark'
            ? 'linear-gradient(rgba(5,14,35,0.48), rgba(5,14,35,0.26) 50%, rgba(5,14,35,0.54))'
            : 'linear-gradient(rgba(244,248,251,0.64), rgba(244,248,251,0.38) 50%, rgba(244,248,251,0.70))'}, url(${kumaStandStadium})`,
          backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat',
        } }),
        backgroundAttachment: 'fixed',
      }}
    >
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: 'appbar',
          backdropFilter: 'blur(8px)',
          borderBottom: mode === 'dark' ? '1px solid rgba(255,255,255,0.14)' : '1px solid rgba(23,39,106,0.12)',
          color: 'headerText',
        }}
      >
        <Toolbar sx={{ gap: { xs: 0.75, sm: 1 }, minHeight: 64, color: 'inherit', overflowX: 'hidden' }}>
          <IconButton
            onClick={
              inRoleArea
                ? () => {
                    setView('fan');
                    navigate('/fan');
                  }
                : handleBack
            }
            size="small"
            aria-label={inRoleArea ? 'Go to fan home' : 'Go back'}
            sx={{ color: 'headerIcon', flexShrink: 0 }}
          >
            {inRoleArea ? <HomeRounded sx={{ fontSize: 20 }} /> : <ArrowBackIosRounded sx={{ fontSize: 20 }} />}
          </IconButton>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.75, sm: 1 }, minWidth: 0, flexGrow: 1 }}>
            <LeagueLogo size={isPhone ? 34 : 44} sx={{ flexShrink: 0 }} />
            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              {/* The league name takes whatever space is left in the header
                  (it is the only shrinkable element), so the header can
                  NEVER be wider than the screen — on phones it shows as
                  many words as fit and clips with "…"; on wide screens
                  the full name shows at normal size. */}
              <Typography
                variant="subtitle1"
                noWrap
                sx={{
                  fontWeight: 800,
                  lineHeight: 1.15,
                  color: 'headerText',
                  fontSize: { xs: 13, sm: undefined },
                }}
              >
                {leagueName}
              </Typography>
              <Chip
                label={ROLE_LABEL[profile.role]}
                size="small"
                sx={{
                  height: 16,
                  fontSize: 9,
                  fontWeight: 700,
                  mt: 0.25,
                  bgcolor: mode === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(16,29,74,0.12)',
                  color: mode === 'dark' ? '#ffffff' : '#101d4a',
                  // On phones the chip makes no room for the league name,
                  // so it moves out of the header — the role is still
                  // obvious from the pages and the dashboard button.
                  display: { xs: 'none', sm: 'inline-flex' },
                }}
              />
            </Box>
          </Box>
          {pendingChange ? (
            <Button
              size="small"
              variant="contained"
              startIcon={<HourglassTopRounded fontSize="small" />}
              onClick={() => {
                setVerifyCode('');
                setVerifyMsg(null);
                setVerifyOpen(true);
              }}
              sx={{
                flexShrink: 0,
                fontWeight: 800,
                bgcolor: '#facc15',
                color: '#1a1a1a',
                '&:hover': { bgcolor: '#eab308' },
              }}
            >
              Verify role
            </Button>
          ) : profile.role !== 'fan' ? (
            // Responsive (user request): on small screens it shrinks to the
            // icon alone (tooltip says "My dashboard"); on a screen wide
            // enough, it shows the icon AND the "My dashboard" word.
            // White-filled when you're already inside the dashboard.
            <Tooltip title={isPhone ? 'My dashboard' : ''}>
              <Button
                size="small"
                variant={inRoleArea ? 'contained' : 'outlined'}
                startIcon={<SpaceDashboardRounded fontSize="small" />}
                onClick={requestDashboardEntry}
                aria-label="My dashboard"
                sx={{
                  flexShrink: 0,
                  fontWeight: 700,
                  ...(inRoleArea
                    ? mode === 'dark'
                      ? {
                          bgcolor: '#ffffff',
                          color: '#17276a',
                          '&:hover': { bgcolor: 'rgba(255,255,255,0.92)' },
                        }
                      : {
                          bgcolor: '#17276a',
                          color: '#ffffff',
                          '&:hover': { bgcolor: 'rgba(23,39,106,0.88)' },
                        }
                    : {
                        color: mode === 'dark' ? '#ffffff' : '#17276a',
                        borderColor: mode === 'dark' ? 'rgba(255,255,255,0.55)' : 'rgba(23,39,106,0.45)',
                        '&:hover': mode === 'dark'
                          ? { borderColor: '#ffffff', bgcolor: 'rgba(255,255,255,0.12)' }
                          : { borderColor: '#17276a', bgcolor: 'rgba(23,39,106,0.06)' },
                      }),
                }}
              >
                {!isPhone ? 'My dashboard' : null}
              </Button>
            </Tooltip>
          ) : null}
          <IconButton
            onClick={() => setChoice(mode === 'dark' ? 'light' : 'dark')}
            size="small"
            aria-label={mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            sx={{ color: 'headerIcon', flexShrink: 0 }}
          >
            {mode === 'dark' ? <DarkModeRounded /> : <LightModeRounded />}
          </IconButton>
          <NotificationBell />
          <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} size="small" aria-label="Account menu" sx={{ flexShrink: 0 }}>
            {profile.avatar_url ? (
              <Avatar src={profile.avatar_url} sx={{ width: 34, height: 34 }} />
            ) : (
              <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main', color: '#17276a', fontSize: 13, fontWeight: 800 }}>{initials}</Avatar>
            )}
          </IconButton>
        </Toolbar>
        <Toolbar component="nav" aria-label="Main navigation" data-navigation-mode={view === 'fan' && drawerOpen ? 'icons' : 'labels'} sx={{ gap: 0.5, px: 2, minHeight: 44, overflowX: view === 'fan' ? 'visible' : 'auto', color: 'inherit' }}>
          {items.map((item) => {
            const active = navigationItemActive(location.pathname, item.to);
            const Icon = NAV_ICONS[item.to];
            const compact = view === 'fan' && Boolean(Icon) && drawerOpen;
            const content = compact
              ? <Icon data-navigation-icon={item.to} aria-hidden="true" sx={{ fontSize: 22 }} />
              : <Box component="span" data-navigation-label sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 22 }}>{item.label}</Box>;
            return (
              <ButtonBase
                key={item.to}
                component={RouterLink}
                to={item.to}
                title={item.label}
                aria-current={active ? 'page' : undefined}
                aria-label={item.to === '/social' && unreadMsgs > 0 ? `Pa-Stand, ${unreadMsgs} unread messages` : item.label}
                sx={{
                  flex: view === 'fan' ? 1 : '0 0 auto',
                  minWidth: 0,
                  minHeight: 36,
                  px: { xs: 1, sm: 1.5 },
                  py: 0.5,
                  borderRadius: 2,
                  fontSize: { xs: 12.5, sm: 14 },
                  fontWeight: active ? 800 : 600,
                  color: 'primary.main',
                  bgcolor: active
                    ? mode === 'dark'
                      ? 'rgba(74,222,128,0.22)'
                      : 'rgba(118,165,46,0.20)'
                    : 'transparent',
                  whiteSpace: 'nowrap',
                  '&:hover': {
                    bgcolor: mode === 'dark' ? 'rgba(74,222,128,0.14)' : 'rgba(118,165,46,0.10)',
                  },
                }}
              >
                {item.to === '/social' && unreadMsgs > 0 ? (
                  <Badge
                    badgeContent={unreadMsgs}
                    max={99}
                    sx={{
                      '& .MuiBadge-badge': {
                        bgcolor: 'primary.main',
                        color: '#17276a',
                        fontWeight: 800,
                        fontSize: 11,
                        minWidth: 18,
                        height: 18,
                        border: '1.5px solid rgba(255,255,255,0.85)',
                      },
                    }}
                  >
                    {content}
                  </Badge>
                ) : content}
              </ButtonBase>
            );
          })}
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ pt: 3, pb: isKumaStand ? 30 : shortcut ? 19 : 3, flexGrow: 1 }}>
        <Outlet />
      </Container>

      {shortcutsApplicable && !composerOpen && (
        <Box
          data-football-drawer
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setDrawerOpen(false);
              document.getElementById('shortcut-tray-toggle')?.focus();
            }
          }}
          sx={{
            position: 'fixed',
            right: 'env(safe-area-inset-right, 0px)',
            bottom: DRAWER_BOTTOM,
            width: 64,
            height: 48,
            zIndex: 1200,
            pointerEvents: 'none',
          }}
        >
          <Box id="shortcut-tray" aria-hidden={!shortcutTrayVisible} sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {isKumaStand && (
              <Fab
                aria-label="Create post"
                title="Create post"
                aria-hidden={!shortcutTrayVisible}
                tabIndex={shortcutTrayVisible ? 0 : -1}
                data-create-post-shortcut="true"
                onClick={() => window.dispatchEvent(new Event('open-social-composer'))}
                sx={shortcutStyle(shortcutTrayVisible, 0)}
              >
                <AddRounded />
              </Fab>
            )}
            {shortcut && (
              <Fab component={RouterLink} to={shortcut.to}
                aria-label={`Open ${shortcut.label}`} title={shortcut.label}
                aria-hidden={!shortcutTrayVisible} tabIndex={shortcutTrayVisible ? 0 : -1}
                data-community-shortcut="true"
                sx={shortcutStyle(shortcutTrayVisible, isKumaStand ? 1 : 0)}>
                <Badge badgeContent={unreadMsgs} max={99} sx={{ '& .MuiBadge-badge': {
                  bgcolor: 'primary.main', color: '#17276a', fontWeight: 800, border: '1.5px solid #17276a',
                } }}>
                  {shortcut.to === '/messages' ? <ChatRounded fontSize="small" /> : <StadiumRounded fontSize="small" />}
                </Badge>
              </Fab>
            )}
            {showBetting && (
              <Fab
                component={RouterLink}
                to="/fan/betting"
                aria-label="Betting board"
                title="Betting board (virtual points)"
                aria-hidden={!shortcutTrayVisible} tabIndex={shortcutTrayVisible ? 0 : -1}
                data-betting-shortcut="true"
                sx={shortcutStyle(shortcutTrayVisible, isKumaStand ? 2 : shortcut ? 1 : 0)}
              >
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" fill="currentColor" />
                  {[0, 60, 120, 180, 240, 300].map((a) => (
                    <rect key={a} x="10.7" y="0.3" width="2.6" height="5.4"
                      fill={mode === 'dark' ? '#a3d15e' : '#76a52e'} transform={`rotate(${a} 12 12)`} />
                  ))}
                  <circle cx="12" cy="12" r="7.4" fill={mode === 'dark' ? '#a3d15e' : '#76a52e'} />
                  <circle cx="12" cy="12" r="5.6" fill="currentColor" />
                  <path
                    d="M12 8.6 L12.88 10.79 L15.23 10.95 L13.43 12.46 L14 14.75 L12 13.5 L10 14.75 L10.57 12.46 L8.77 10.95 L11.12 10.79 Z"
                    fill={mode === 'dark' ? '#a3d15e' : '#76a52e'}
                  />
                </svg>
              </Fab>
            )}
          </Box>
          <IconButton
            id="shortcut-tray-toggle"
            aria-label={shortcutTrayVisible ? 'Hide shortcuts' : 'Show shortcuts'}
            aria-expanded={shortcutTrayVisible}
            aria-controls="shortcut-tray"
            title={shortcutTrayVisible ? 'Hide shortcuts' : 'Show shortcuts'}
            onClick={() => setDrawerOpen((open) => !open)}
            sx={{
              position: 'absolute',
              right: 0,
              top: 0,
              pointerEvents: 'auto',
              zIndex: 1201,
              width: 52,
              height: 48,
              borderRadius: '12px 0 0 12px',
              bgcolor: 'primary.main',
              color: '#17276a',
              boxShadow: '0 4px 16px rgba(5,15,40,.35)',
              border: '1px solid rgba(255,255,255,.35)',
              gap: 0.25,
              '&:focus-visible': { outline: '3px solid #fff', outlineOffset: 3 },
              '&:hover': { bgcolor: 'primary.main', filter: 'brightness(1.06)' },
              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}
          >
            <SportsSoccerRounded aria-hidden="true" sx={{ fontSize: 17 }} />
            {shortcutTrayVisible ? <ChevronRightRounded sx={{ fontSize: 20 }} /> : <ChevronLeftRounded sx={{ fontSize: 20 }} />}
          </IconButton>
        </Box>
      )}

      <Box
        component="footer"
        sx={{ py: 3, textAlign: 'center', borderTop: '1px solid', borderColor: 'cardBorder', color: 'text.secondary', fontSize: 13 }}
      >
        {leagueName}
        {season ? ` • ${season}` : ''}
      </Box>

      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)}>
        <Box sx={{ px: 2, py: 1, minWidth: 220, cursor: 'pointer' }} onClick={openProfile}>
          <Typography variant="subtitle2">{name}</Typography>
          <Typography variant="body2" color="text.secondary">
            {profile.email}
          </Typography>
        </Box>
        <MenuItem onClick={openProfile}>
          <PersonRounded sx={{ mr: 1, fontSize: 18 }} /> Edit my profile
        </MenuItem>
        <MenuItem onClick={handleSignOut}>
          <LogoutRounded sx={{ mr: 1, fontSize: 18 }} /> Sign out
        </MenuItem>
      </Menu>

      {/* my profile: profile photo + display name (nickname) */}
      <Dialog open={profileOpen} onClose={() => !profileBusy && setProfileOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 900 }}>My profile</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            {profilePhoto ? (
              <Avatar src={profilePhoto} sx={{ width: 72, height: 72 }} />
            ) : (
              <Avatar sx={{ width: 72, height: 72, bgcolor: 'primary.main', fontSize: 26, fontWeight: 800 }}>
                {initials}
              </Avatar>
            )}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
              <Button
                size="small"
                variant="outlined"
                component="label"
                startIcon={<AddPhotoAlternateRounded />}
                disabled={profileBusy || uploadingPhoto}
              >
                {profilePhoto ? 'Change photo' : 'Add photo'}
                <input hidden type="file" accept="image/*" onChange={onPhotoFile} />
              </Button>
              {profilePhoto && (
                <Button size="small" color="error" disabled={profileBusy} onClick={() => setAvatarNext(null)}>
                  Remove photo
                </Button>
              )}
            </Box>
          </Box>
          <TextField
            label="Fan name"
            value={nick}
            onChange={(e) => setNick(e.target.value.slice(0, 40))}
            helperText={`This is the name other members see. Your real name (${profile.full_name || '—'}) stays as it is.`}
            sx={{ mt: 2.5, width: '100%' }}
            disabled={profileBusy}
          />
          {uploadingPhoto && (
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
              Uploading photo…
            </Typography>
          )}
          {profileMsg && (
            <Alert severity={profileMsg.severity} sx={{ mt: 2 }}>
              {profileMsg.text}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setProfileOpen(false)} disabled={profileBusy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={saveProfile} disabled={profileBusy || uploadingPhoto}>
            {profileBusy ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={verifyOpen} onClose={() => !verifyBusy && setVerifyOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Verify your new role</DialogTitle>
        <DialogContent>
          {pendingChange && (
            <Typography>
              The league admin granted you the <b>{ROLE_LABEL[pendingChange.new_role] || pendingChange.new_role}</b> role.
              Enter the 6-digit code sent to <b>your email address</b> to activate it.
            </Typography>
          )}
          {verifyMsg && (
            <Alert severity={verifyMsg.severity} sx={{ mt: 2 }}>
              {verifyMsg.text}
            </Alert>
          )}
          <TextField
            label="6-digit code"
            value={verifyCode}
            onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            sx={{ mt: 2, width: '100%' }}
            inputProps={{ inputMode: 'numeric', 'aria-label': 'Verification code' }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setVerifyOpen(false)} disabled={verifyBusy}>Cancel</Button>
          <Button onClick={submitVerify} variant="contained" disabled={verifyBusy || verifyCode.length !== 6}>
            {verifyBusy ? 'Checking…' : 'Verify'}
          </Button>
        </DialogActions>
      </Dialog>

      <UpdateBar />

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={6000}
        onClose={() => setToast(null)}
        onClick={() => {
          if (toast?.link) navigate(toast.link);
        }}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        sx={{ zIndex: 2000, top: 120 }}
      >
        <Alert
          onClose={() => setToast(null)}
          variant="filled"
          severity="success"
          sx={{ width: '100%' }}
        >
          <Box component="span" sx={{ fontWeight: 800 }}>
            {toast?.title}
          </Box>
          {toast?.body && (
            <Box component="span" sx={{ fontSize: 13 }}>
              {toast.body}
            </Box>
          )}
        </Alert>
      </Snackbar>
    </Box>
  );
}


function UpdateBar() {
  const [newer, setNewer] = useState(null);
  useEffect(() => {
    const mine = document.querySelector('script[src*="main."]')?.src.split('main.')[1]?.split('.js')[0];
    if (!mine) return undefined;
    let stop = false;
    const check = async () => {
      try {
        const res = await fetch('/', { cache: 'no-store' });
        const html = await res.text();
        const m = html.match(/static\/js\/main\.[a-z0-9]+\.js/);
        const live = m && m[0].split('main.')[1].split('.js')[0];
        if (!stop && live && live !== mine) setNewer(live);
      } catch {
        /* offline — ignore */
      }
    };
    const t = setTimeout(check, 5000);
    const id = setInterval(check, 60000);
    return () => {
      stop = true;
      clearTimeout(t);
      clearInterval(id);
    };
  }, []);
  if (!newer) return null;
  return (
    <Box
      sx={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 2100,
        bgcolor: '#17276a',
        borderTop: '2px solid #8fc244',
        px: 2,
        py: 0.75,
        display: 'flex',
        alignItems: 'center',
        gap: 1,
      }}
    >
      <Typography variant="caption" sx={{ flex: 1, color: '#fff', fontWeight: 700 }}>
        A new version of the app is ready.
      </Typography>
      <Button
        size="small"
        variant="contained"
        onClick={() => window.location.reload()}
        sx={{ fontWeight: 800, bgcolor: '#8fc244', color: '#17276a', '&:hover': { bgcolor: '#a5d15f' } }}
      >
        Update now
      </Button>
    </Box>
  );
}
