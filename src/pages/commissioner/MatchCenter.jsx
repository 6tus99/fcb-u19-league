import Box from '@mui/material/Box';
import { useActivityAttention } from '../../context/ActivityAttentionContext';
import { workflowAttentionStyles } from '../../utils/workflowAttentionStyles';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import PageHeader from '../../components/PageHeader';
import LiveMatchControl from './LiveMatchControl';
import MatchReports from './MatchReports';
import ManageMatches from '../admin/ManageMatches';

// Match Center — the grouped entity for all match-related commissioner
// pages: fixtures (Matches), live control and reports. Each tab is its
// own URL so it can be shared / deep-linked.
export default function MatchCenter() {
  const location = useLocation();
  const { dashboardTargets } = useActivityAttention();
  const theme = useTheme();
  const navigate = useNavigate();
  const p = location.pathname;
  const value = p.startsWith('/commissioner/match-center/live')
    ? 1
    : p.startsWith('/commissioner/match-center/reports')
      ? 2
      : 0;

  const tabs = [
    { target: 'matches', label: 'Matches', to: '/commissioner/match-center/matches', content: <ManageMatches /> },
    { target: 'matches', label: 'Live Match', to: '/commissioner/match-center/live', content: <LiveMatchControl /> },
    { target: 'reports', label: 'Reports', to: '/commissioner/match-center/reports', content: <MatchReports /> },
  ];

  return (
    <div>
      <PageHeader title="Match Center" subtitle="Fixtures, live control and reports — all in one place" />
      <Tabs
        value={value}
        onChange={(_, i) => navigate(tabs[i].to)}
        variant="fullWidth"
        sx={{
          mb: 3,
          bgcolor: 'tint',
          border: '1px solid',
          borderColor: 'cardBorder',
          borderRadius: 2.5,
          '& .MuiTab-root': { fontWeight: 700, minHeight: 44, minWidth: 0 },
        }}
      >
        {tabs.map((t) => (
          <Tab key={t.to} data-workflow-target={t.target} data-workflow-attention={(dashboardTargets || []).includes(t.target)}
            aria-label={(dashboardTargets || []).includes(t.target) ? `${t.label}, new updates` : t.label}
            label={<Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: .5 }}>{t.label}{(dashboardTargets || []).includes(t.target) && <Box component="span" aria-hidden sx={{ width: 6, height: 6, flexShrink: 0, borderRadius: '50%', bgcolor: 'primary.main' }} />}</Box>}
            sx={{ px: .5, fontSize: { xs: 12, sm: 14 }, ...((dashboardTargets || []).includes(t.target) ? { ...workflowAttentionStyles(theme), outline: 'none', border: '1px solid', borderColor: 'primary.main', borderRadius: 1.5 } : {}) }} />
        ))}
      </Tabs>
      {tabs[value].content}
    </div>
  );
}
