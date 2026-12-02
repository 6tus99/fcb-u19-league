import React, { useCallback, useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import supabase from '../lib/supabase';
import { parseAdverts } from '../utils/adverts';

const ROTATION_KEY = 'fcb-launch-ad-rotation';
const DISPLAY_TIME = 3000;
const SETTINGS_TIMEOUT = 5000;
const IMAGE_TIMEOUT = 8000;

export default function LaunchAdvert({ appReady, sessionReady = true }) {
  const rotationAdvanced = useRef(false);
  const dismissed = useRef(false);
  const [adverts, setAdverts] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState(null);

  const reduceMotion = useMediaQuery(
    '(prefers-reduced-motion: reduce)'
  );

  // This component should remain mounted above the routes in App.js.
  // Navigating between pages must not restart the launch advert.
  useEffect(() => {
    // Settings are authenticated-only. Wait for the session instead of
    // weakening RLS or requesting adverts before authentication settles.
    if (!sessionReady || dismissed.current) return undefined;
    let active = true;

    const timeout = window.setTimeout(() => {
      active = false;
    }, SETTINGS_TIMEOUT);

    const loadAdverts = async () => {
      try {
        // Await supports Supabase's thenable query builder.
        const { data, error } = await supabase
          .from('league_settings')
          .select('key, value');

        if (!active || error) return;

        const enabled = parseAdverts(data || []).filter(
          (advert) => advert.enabled && advert.url
        );

        if (!enabled.length) return;

        let start = 0;

        try {
          const stored = Number.parseInt(
            window.localStorage.getItem(ROTATION_KEY) || '0',
            10
          );

          const next =
            Number.isSafeInteger(stored) && stored >= 0
              ? stored
              : 0;

          start = next % enabled.length;

          if (!rotationAdvanced.current) window.localStorage.setItem(
            ROTATION_KEY,
            String(
              next < Number.MAX_SAFE_INTEGER ? next + 1 : 0
            )
          );
        } catch {
          // Storage can be unavailable in private/restricted browsers.
          // Adverts can still display without persistent rotation.
          start = 0;
        }

        if (!active) return;

        rotationAdvanced.current = true;
        setActiveIndex(start);
        setAdverts(enabled);
        setVisible(true);
      } catch {
        // A settings/network failure must never block the app.
      } finally {
        window.clearTimeout(timeout);
      }
    };

    loadAdverts();

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [sessionReady]);

  const closeAdvert = () => {
    dismissed.current = true;
    setVisible(false);
  };

  // A launch advert never becomes a permanent loading blocker.
  useEffect(() => {
    if (!visible) return undefined;
    const timeout = window.setTimeout(() => {
      dismissed.current = true;
      setVisible(false);
    }, 30000);
    return () => window.clearTimeout(timeout);
  }, [visible]);

  const advert = adverts.length
    ? adverts[activeIndex % adverts.length]
    : null;

  const imageReady = Boolean(
    advert && loadedUrl === advert.url
  );

  const removeBrokenAdvert = useCallback((id) => {
    setLoadedUrl(null);
    setActiveIndex(0);

    setAdverts((current) =>
      current.filter((item) => item.id !== id)
    );
  }, []);

  // Skip images that fail or never finish loading.
  // The Skip button remains available during image loading.
  useEffect(() => {
    if (!visible || !advert || imageReady) {
      return undefined;
    }

    const timeout = window.setTimeout(() => {
      removeBrokenAdvert(advert.id);
    }, IMAGE_TIMEOUT);

    return () => window.clearTimeout(timeout);
  }, [
    visible,
    advert,
    imageReady,
    removeBrokenAdvert,
  ]);

  // Count the initial three seconds only after a poster loads.
  useEffect(() => {
    if (!visible || !imageReady || minimumElapsed) {
      return undefined;
    }

    const timeout = window.setTimeout(() => {
      setMinimumElapsed(true);
    }, DISPLAY_TIME);

    return () => window.clearTimeout(timeout);
  }, [visible, imageReady, minimumElapsed]);

  // Once ready, do not force users to watch the whole collection.
  useEffect(() => {
    if (visible && appReady && minimumElapsed) {
      dismissed.current = true;
      setVisible(false);
    }
  }, [visible, appReady, minimumElapsed]);

  // If the app is still loading after the first three seconds,
  // advance immediately, then continue every three seconds.
  // Reduced-motion users keep a static advert.
  useEffect(() => {
    if (
      !visible ||
      !minimumElapsed ||
      appReady ||
      reduceMotion ||
      adverts.length < 2
    ) {
      return undefined;
    }

    setActiveIndex((index) => (index + 1) % adverts.length);

    const interval = window.setInterval(() => {
      setActiveIndex(
        (index) => (index + 1) % adverts.length
      );
    }, DISPLAY_TIME);

    return () => window.clearInterval(interval);
  }, [
    visible,
    minimumElapsed,
    appReady,
    reduceMotion,
    adverts.length,
  ]);

  if (!visible || !advert) return null;

  const image = (
    <Box
      key={`${advert.id}-${advert.url}`}
      component="img"
      src={advert.url}
      alt={
        advert.alt ||
        advert.title ||
        'Advertisement'
      }
      onLoad={() => setLoadedUrl(advert.url)}
      onError={() => removeBrokenAdvert(advert.id)}
      sx={{
        display: 'block',
        width: '100%',
        height: '100%',
        objectFit: 'contain',
      }}
    />
  );

  return (
    <Dialog
      open
      fullScreen
      sx={{ zIndex: 1400 }}
      aria-labelledby="launch-ad-heading"
      aria-describedby="launch-ad-description"
      onClose={(_, reason) => {
        if (reason === 'escapeKeyDown') {
          closeAdvert();
        }
      }}
      transitionDuration={reduceMotion ? 0 : undefined}
      PaperProps={{
        sx: {
          bgcolor: '#081126',
          color: '#fff',
        },
      }}
    >
      <DialogTitle
        id="launch-ad-heading"
        sx={{
          textAlign: 'center',
          fontWeight: 900,
          letterSpacing: 0.5,
          pt: 'max(16px, env(safe-area-inset-top))',
          flexShrink: 0,
        }}
      >
        Advertisement
      </DialogTitle>

      <DialogContent
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 1.5,
          minHeight: 0,
          px: { xs: 1.5, sm: 3 },
          pb: 'max(24px, env(safe-area-inset-bottom))',
        }}
      >
        <Box
          sx={{
            flex: '1 1 0',
            minHeight: 0,
            width: '100%',
            maxWidth: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {advert.link ? (
            <Box
              component="a"
              href={advert.link}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${
                advert.title || 'Advertisement'
              } (opens in a new tab)`}
              sx={{
                display: 'block',
                width: '100%',
                height: '100%',
              }}
            >
              {image}
            </Box>
          ) : (
            image
          )}
        </Box>

        <Typography
          id="launch-ad-description"
          variant="body2"
          sx={{
            fontWeight: 700,
            textAlign: 'center',
            overflowWrap: 'anywhere',
            flexShrink: 0,
          }}
        >
          {advert.title || 'Advertisement'}
        </Typography>

        <Button
          variant="contained"
          size="large"
          autoFocus
          onClick={closeAdvert}
          sx={{
            minWidth: 132,
            minHeight: 48,
            fontWeight: 900,
            flexShrink: 0,
          }}
        >
          Skip advertisement
        </Button>
      </DialogContent>
    </Dialog>
  );
}
