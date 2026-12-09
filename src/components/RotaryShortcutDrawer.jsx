import React, { useEffect, useId, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import IconButton from '@mui/material/IconButton';
import Badge from '@mui/material/Badge';

// A half-pitch disc with fixed pitch markings. Selection rotates the
// shortcuts without hiding any of the three current actions.
export default function RotaryShortcutDrawer({ open, onToggle, items, activityCount = 0 }) {
  const labelId = useId().replace(/:/g, '');
  const theme = useTheme();
  const dark = theme.palette.mode === 'dark';
  const colours = dark ? {
    grass: '#325924', grassStripe: '#3c662c', line: 'rgba(237,247,209,.8)',
    rim: '#d7efb0', rimStripe: '#6f9b31', edge: '#102147',
    shadow: '0 12px 28px rgba(0,0,0,.4), 0 0 0 4px #102147, 0 0 20px rgba(164,211,80,.15)',
    icon: '#ffffff', selected: '#102147', button: 'rgba(7,22,51,.86)', hover: '#244474',
    buttonBorder: 'rgba(255,255,255,.5)', selectedBorder: '#f4ffd8',
    panel: '#102147', panelText: '#ffffff', controls: '#b4e663', focus: '#ffffff',
    pointer: '#fff5b6', wave: '#b8ee70',
  } : {
    grass: '#426d30', grassStripe: '#507e38', line: '#e4eecf',
    rim: '#d7e8b8', rimStripe: '#789f41', edge: '#315321',
    shadow: '0 8px 22px rgba(23,45,98,.19), 0 0 0 3px #d9e6ee',
    icon: '#f3f7ff', selected: '#17276a', button: '#203959', hover: '#2d4b70',
    buttonBorder: '#c2d1d5', selectedBorder: '#b8df73',
    panel: '#203959', panelText: '#f3f7ff', controls: '#b8df73', focus: '#172d62',
    pointer: '#496f24', wave: '#5e8d29',
  };
  const [selected, setSelected] = useState(0);
  const dragStart = useRef(null);
  const dragged = useRef(false);
  const wheelRef = useRef(null);
  const itemKey = items.map((item) => item.id).join('|');
  useEffect(() => {
    const ids = itemKey.split('|');
    setSelected(Math.max(0, ids.indexOf('messages')));
  }, [itemKey]);
  const count = Math.max(items.length, 1);
  const chosen = items[selected % count];
  const move = (delta) => {
    if (!items.length) return;
    setSelected((current) => (current + delta + count) % count);
  };
  const pick = (index) => {
    setSelected(index);
  };
  const activate = () => chosen?.onActivate?.();
  const wave = {
    '&::after': {
      content: '""', position: 'absolute', inset: -3, borderRadius: 'inherit',
      pointerEvents: 'none', border: `2px solid ${colours.wave}`,
      animation: 'wheel-attention-wave 2.8s ease-out infinite',
    },
    '@keyframes wheel-attention-wave': {
      '0%': { opacity: 0, transform: 'scale(.97)' },
      '35%': { opacity: .85, boxShadow: '0 0 14px rgba(170,230,90,.5)' },
      '100%': { opacity: 0, transform: 'scale(1.18)' },
    },
    '@media (prefers-reduced-motion: reduce)': { '&::after': { animation: 'none', opacity: .7, transform: 'none' } },
  };
  return (
    <Box data-rotary-drawer data-shortcut-design="football-pitch" data-wheel-theme={dark ? 'dark' : 'light'}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault(); onToggle(false);
          document.getElementById('shortcut-tray-toggle')?.focus();
        }
      }}
      sx={{ position: 'fixed', right: 'env(safe-area-inset-right, 0px)', bottom: 'max(calc(16px + env(safe-area-inset-bottom, 0px)), calc(50dvh - 122px))', width: open ? 144 : 78, height: 244, zIndex: 1200, pointerEvents: 'none', overflow: 'hidden' }}>
      <Box id="shortcut-tray" role="region" aria-label="Shortcut wheel" aria-hidden={!open}
        sx={{ position: 'absolute', right: -134, top: 0, width: 268, height: 244,
          opacity: open ? 1 : 0, visibility: open ? 'visible' : 'hidden', pointerEvents: open ? 'auto' : 'none',
          transform: open ? 'translateX(0) scale(1)' : 'translateX(35px) scale(.8)', transformOrigin: 'right center',
          transition: 'transform 280ms ease, opacity 220ms ease, visibility 0s',
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        }}>
        <Box sx={{ position: 'absolute', top: 0, left: 12, width: 244, height: 244, borderRadius: '50%',
          background: colours.grass,
          border: `2px solid ${colours.rimStripe}`, boxShadow: dark ? '-5px 4px 20px rgba(0,0,0,.32)' : '-4px 3px 16px rgba(23,45,98,.18)',
        }}>
          <Box ref={wheelRef} role="group" aria-label="Choose a shortcut" tabIndex={open ? 0 : -1}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); move(1); }
              if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); move(-1); }
              if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) { event.preventDefault(); activate(); }
            }}
            onPointerDown={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              dragStart.current = { x: event.clientX, y: event.clientY, angle: Math.atan2(event.clientY - rect.y - rect.height / 2, event.clientX - rect.x - rect.width / 2) };
              dragged.current = false;
            }}
            onPointerUp={(event) => {
              const start = dragStart.current; dragStart.current = null;
              if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) < 24) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const end = Math.atan2(event.clientY - rect.y - rect.height / 2, event.clientX - rect.x - rect.width / 2);
              const difference = Math.atan2(Math.sin(end - start.angle), Math.cos(end - start.angle));
              if (Math.abs(difference) > .25) { dragged.current = true; move(difference > 0 ? -1 : 1); }
            }}
            onPointerCancel={() => { dragStart.current = null; }}
            sx={{ position: 'absolute', inset: 7, borderRadius: '50%', overflow: 'visible',
              bgcolor: colours.grass, touchAction: 'none',
              background: `repeating-linear-gradient(90deg, ${colours.grass} 0px 20px, ${colours.grassStripe} 20px 40px)`,
              border: `2px solid ${colours.edge}`, outline: 'none', '&:focus-visible': { outline: `3px solid ${colours.focus}`, outlineOffset: 4 },
              '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&::before': { transition: 'none' } },
            }}>
            <svg aria-hidden="true" data-pitch-markings viewBox="0 0 226 226" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
              <circle cx="113" cy="113" r="110" fill="none" stroke={colours.line} strokeWidth="1.5" />
              <path d="M113 3V223" fill="none" stroke={colours.line} strokeWidth="1.5" />
              <circle cx="113" cy="113" r="35" fill="none" stroke={colours.line} strokeWidth="1.5" />
            </svg>
            {items.map((item, index) => {
              let relative = (index - selected + count) % count;
              if (relative > count / 2) relative -= count;
              const angle = (-180 - relative * 52) * Math.PI / 180;
              const active = index === selected;
              const fullyVisible = Math.abs(relative) <= 1;
              return (
                <IconButton key={item.id} title={item.label}
                  aria-label={item.count ? `${item.label}, ${item.count} unread` : item.label}
                  aria-pressed={active} aria-hidden={!open || !fullyVisible} tabIndex={open && fullyVisible ? 0 : -1}
                  data-rotary-item={item.id}
                  data-community-shortcut={item.id === 'messages' || item.id === 'pa-stand' ? 'true' : undefined}
                  data-create-post-shortcut={item.id === 'create' ? 'true' : undefined}
                  data-betting-shortcut={item.id === 'betting' ? 'true' : undefined}
                  onClick={() => {
                    if (dragged.current) { dragged.current = false; return; }
                    pick(index); item.onActivate?.();
                  }}
                  sx={{ position: 'absolute', left: `calc(50% + ${Math.cos(angle) * 78}px - 28px)`, top: `calc(50% + ${Math.sin(angle) * 78}px - 28px)`,
                    width: 56, height: 56, pointerEvents: open && fullyVisible ? 'auto' : 'none', color: colours.icon, bgcolor: active ? colours.selected : colours.button,
                    border: active ? `2px solid ${colours.selectedBorder}` : `1px solid ${colours.buttonBorder}`,
                    boxShadow: active ? '0 0 0 3px rgba(235,255,196,.25)' : '0 2px 5px rgba(0,0,0,.2)',
                    transform: active ? 'scale(1.04)' : 'scale(1)', transition: 'left 600ms cubic-bezier(.15,.75,.15,1), top 600ms cubic-bezier(.15,.75,.15,1), transform 300ms ease, background-color 180ms ease',
                    '&:hover': { bgcolor: colours.hover }, '&:focus-visible': { outline: `3px solid ${colours.focus}`, outlineOffset: 2 },
                    ...(item.count > 0 ? wave : {}),
                    '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&::after': { animation: 'none' } },
                  }}>
                  <Badge badgeContent={item.count || 0} max={99} sx={{ transform: 'translateY(-5px)', '& > svg': { width: 21, height: 21 }, '& .MuiBadge-badge': { bgcolor: '#b4e663', color: '#102147', border: '1px solid #102147', fontWeight: 900 } }}>{item.icon}</Badge>
                  <svg aria-hidden="true" data-shortcut-label viewBox="0 0 56 56" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
                    <defs><path id={`${labelId}-${item.id}`} d="M 7 28 A 21 21 0 0 0 49 28" /></defs>
                    <text fill={colours.icon} fontSize="7.5" fontWeight="700" fontFamily="Arial, sans-serif" letterSpacing=".15">
                      <textPath href={`#${labelId}-${item.id}`} startOffset="50%" textAnchor="middle">{item.id === 'betting' ? 'Bet' : item.label}</textPath>
                    </text>
                  </svg>
                </IconButton>
              );
            })}
          </Box>

        </Box>

      </Box>
      <Box sx={{ position: 'absolute', right: 0, top: open ? 98 : 77, pointerEvents: 'none' }}>
        <IconButton disableRipple id="shortcut-tray-toggle" aria-label={open ? 'Hide shortcuts' : 'Show shortcuts'} aria-expanded={open} aria-controls="shortcut-tray" onClick={() => onToggle(!open)}
          title={activityCount > 0 ? `${activityCount} unread messages / betting updates — ${open ? 'hide' : 'show'} shortcuts` : undefined}
          sx={{ width: open ? 44 : 78, height: open ? 48 : 90, p: 0, pointerEvents: 'auto', clipPath: open ? 'none' : 'inset(0 0 0 24px)', bgcolor: 'transparent', color: dark ? '#e4f6bd' : '#b4ed00', border: 0, boxShadow: 'none',
            '&:hover, &:active, &.Mui-focusVisible': { bgcolor: 'transparent' },
            '&:focus-visible': { outline: `2px solid ${dark ? '#b4e663' : '#17276a'}`, outlineOffset: -4 },
            '& > svg': { width: open ? 30 : 72, height: open ? 36 : 84, filter: activityCount > 0 ? 'drop-shadow(0 0 4px #8fc244)' : 'none',
              animation: activityCount > 0 ? 'drawer-chevron-glow 2.8s ease-in-out infinite' : 'none' },
            '@keyframes drawer-chevron-glow': { '0%, 100%': { opacity: 1 }, '50%': { opacity: .65, filter: 'drop-shadow(0 0 7px #b4e663)' } },
            '@media (prefers-reduced-motion: reduce)': { '& > svg': { animation: 'none' } },
          }}>
          {open ? (
            <svg data-open-drawer-arrow aria-hidden="true" viewBox="0 0 30 36" fill="none">
              <path d="M11 9L20 18L11 27" stroke="#07172e" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M11 9L20 18L11 27" stroke="#e4f6bd" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
          <svg data-crescent-handle aria-hidden="true" viewBox="0 0 36 48" fill="none" style={{ overflow: 'visible' }}>
            {/* Approved inward-bowing crescent. Both strokes trace the same
                arc: the narrow navy under-stroke provides contrast only. */}
            <path d="M27 4Q2 24 27 44" stroke="#07172e" strokeWidth="6" strokeLinecap="round" />
            <path d="M27 4Q2 24 27 44" stroke="#b4ed00" strokeWidth="3.5" strokeLinecap="round" />
            {activityCount > 0 && (
              <g data-crescent-count-ball>
                <circle cx="24" cy="24" r="8" fill="#b4ed00" stroke="#07172e" strokeWidth="1" />
                <text data-crescent-count x="24" y="24" textAnchor="middle" dominantBaseline="central"
                  fill="#102139"
                  fontSize={activityCount > 99 ? 6.5 : 9} fontWeight="900" fontFamily="Arial, sans-serif">
                  {activityCount > 99 ? '99+' : activityCount}
                </text>
              </g>
            )}
          </svg>
          )}
          </IconButton>
      </Box>
    </Box>
  );
}
