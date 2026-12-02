import React, { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';
import InputBase from '@mui/material/InputBase';
import SaveRounded from '@mui/icons-material/SaveRounded';
import DeleteRounded from '@mui/icons-material/DeleteRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';

import PageHeader from '../../components/PageHeader';
import GlassCard from '../../components/GlassCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import supabase from '../../lib/supabase';
import defaultLogo from '../../assets/bdyfc-logo.png';

import {
  ADVERTS_SETTING_KEY,
  isHttpUrl,
  parseAdverts,
  validateAdvert,
  validateAdvertImage,
} from '../../utils/adverts';

function errorMessage(error, fallback = 'Request failed.') {
  return error?.message || fallback;
}

function makeId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function LeagueSettings() {
  const [leagueName, setLeagueName] = useState('');
  const [season, setSeason] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoFile, setLogoFile] = useState(null);

  const [adverts, setAdverts] = useState([]);
  const [advertTitle, setAdvertTitle] = useState('');
  const [advertAlt, setAdvertAlt] = useState('');
  const [advertLink, setAdvertLink] = useState('');
  const [advertFile, setAdvertFile] = useState(null);
  const [advertPreview, setAdvertPreview] = useState('');

  const [busy, setBusy] = useState(false);
  const [busyAd, setBusyAd] = useState(false);
  const [savingAdverts, setSavingAdverts] = useState(false);
  const [advertsDirty, setAdvertsDirty] = useState(false);

  const [message, setMessage] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const locked = busy || busyAd || savingAdverts;

  useEffect(() => {
    let active = true;

    const loadSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('league_settings')
          .select('key, value');

        if (!active) return;
        if (error) throw error;

        const settings = new Map(
          (data || []).map(({ key, value }) => [key, value])
        );

        setLeagueName(settings.get('league_name') || '');
        setSeason(settings.get('season') || '');
        setLogoUrl(settings.get('logo_url') || '');
        setAdverts(parseAdverts(data || []));
        setLoadFailed(false);
      } catch (error) {
        if (!active) return;

        setLoadFailed(true);
        setMessage({
          severity: 'error',
          text: `Could not load league settings: ${errorMessage(error)}`,
        });
      } finally {
        if (active) setLoaded(true);
      }
    };

    loadSettings();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (advertPreview.startsWith('blob:')) {
        URL.revokeObjectURL(advertPreview);
      }
    };
  }, [advertPreview]);

  useEffect(() => {
    if (!advertsDirty) return undefined;

    const warnBeforeLeaving = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', warnBeforeLeaving);

    return () => {
      window.removeEventListener(
        'beforeunload',
        warnBeforeLeaving
      );
    };
  }, [advertsDirty]);

  const handleSave = async (event) => {
    event.preventDefault();
    if (locked || loadFailed) return;

    if (!leagueName.trim()) {
      setMessage({
        severity: 'error',
        text: 'Enter a league name.',
      });
      return;
    }

    setBusy(true);
    setMessage(null);

    try {
      const { error } = await supabase
        .from('league_settings')
        .upsert(
          [
            {
              key: 'league_name',
              value: leagueName.trim(),
            },
            {
              key: 'season',
              value: season.trim(),
            },
          ],
          { onConflict: 'key' }
        );

      if (error) throw error;

      setMessage({
        severity: 'success',
        text: 'Settings saved.',
      });
    } catch (error) {
      setMessage({
        severity: 'error',
        text: `Could not save settings: ${errorMessage(error)}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const saveLogo = async () => {
    if (locked || loadFailed || !logoFile) return;

    const fileError = validateAdvertImage(logoFile);

    if (fileError) {
      setMessage({
        severity: 'error',
        text: 'Choose a PNG, JPEG or WebP logo image.',
      });
      return;
    }

    if (logoFile.size > 1024 * 1024) {
      setMessage({
        severity: 'error',
        text: 'Logo must be 1MB or smaller.',
      });
      return;
    }

    setBusy(true);
    setMessage(null);

    try {
      const extension = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
      }[logoFile.type];

      const path = `logo_${makeId()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from('app-assets')
        .upload(path, logoFile, {
          contentType: logoFile.type,
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from('app-assets')
        .getPublicUrl(path);

      const nextUrl = publicData?.publicUrl;

      if (!isHttpUrl(nextUrl)) {
        throw new Error(
          'The logo uploaded, but its public URL could not be created.'
        );
      }

      const { error: saveError } = await supabase
        .from('league_settings')
        .upsert(
          { key: 'logo_url', value: nextUrl },
          { onConflict: 'key' }
        );

      if (saveError) throw saveError;

      // Do not delete old storage objects automatically:
      // another part of the app may still reference them.
      setLogoUrl(nextUrl);
      setLogoFile(null);

      setMessage({
        severity: 'success',
        text: 'Logo saved — it now shows across the whole app.',
      });
    } catch (error) {
      setMessage({
        severity: 'error',
        text: `Could not save logo: ${errorMessage(error)}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const removeLogo = async () => {
    if (locked || loadFailed) return;

    if (
      !window.confirm(
        'Remove the custom logo? The standard crest will be used again.'
      )
    ) {
      return;
    }

    setBusy(true);
    setMessage(null);

    try {
      const { error } = await supabase
        .from('league_settings')
        .upsert(
          { key: 'logo_url', value: '' },
          { onConflict: 'key' }
        );

      if (error) throw error;

      setLogoUrl('');
      setLogoFile(null);

      setMessage({
        severity: 'success',
        text: 'Logo removed — standard crest restored.',
      });
    } catch (error) {
      setMessage({
        severity: 'error',
        text: `Could not remove logo: ${errorMessage(error)}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const uploadAdvert = async () => {
    if (locked || loadFailed) return;

    const fileError = validateAdvertImage(advertFile);

    if (fileError) {
      setMessage({ severity: 'error', text: fileError });
      return;
    }

    if (!advertTitle.trim()) {
      setMessage({
        severity: 'error',
        text: 'Enter an advert title.',
      });
      return;
    }

    if (!advertAlt.trim()) {
      setMessage({
        severity: 'error',
        text: 'Enter an accessible image description.',
      });
      return;
    }

    const link = advertLink.trim();

    if (link && !isHttpUrl(link)) {
      setMessage({
        severity: 'error',
        text: 'Advert links must use a valid HTTP or HTTPS URL.',
      });
      return;
    }

    setBusyAd(true);
    setMessage(null);

    try {
      const extension = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
      }[advertFile.type];

      const id = `advert-${makeId()}`;
      const path = `adverts/${id}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from('app-assets')
        .upload(path, advertFile, {
          contentType: advertFile.type,
        });

      if (uploadError) {
        throw new Error(
          `Could not upload advert image: ${uploadError.message}`
        );
      }

      const { data: publicData } = supabase.storage
        .from('app-assets')
        .getPublicUrl(path);

      const url = publicData?.publicUrl;

      if (!isHttpUrl(url)) {
        throw new Error(
          'The advert image uploaded, but its public URL could not be created.'
        );
      }

      const newAdvert = {
        id,
        url,
        title: advertTitle.trim(),
        alt: advertAlt.trim(),
        link,
        enabled: true,
      };

      setAdverts((current) => [
        ...current,
        { ...newAdvert, order: current.length },
      ]);

      setAdvertsDirty(true);
      setAdvertTitle('');
      setAdvertAlt('');
      setAdvertLink('');
      setAdvertFile(null);
      setAdvertPreview('');

      setMessage({
        severity: 'success',
        text: 'Image uploaded. Save advert changes to publish it.',
      });
    } catch (error) {
      setMessage({
        severity: 'error',
        text: errorMessage(error, 'Could not upload advert image.'),
      });
    } finally {
      setBusyAd(false);
    }
  };

  const updateAdvert = (index, key, value) => {
    if (locked) return;

    setAdverts((current) =>
      current.map((advert, itemIndex) =>
        itemIndex === index
          ? { ...advert, [key]: value }
          : advert
      )
    );

    setAdvertsDirty(true);
  };

  const moveAdvert = (index, direction) => {
    if (locked) return;

    const target = index + direction;
    if (target < 0 || target >= adverts.length) return;

    setAdverts((current) => {
      const next = current.slice();

      [next[index], next[target]] = [
        next[target],
        next[index],
      ];

      return next.map((advert, order) => ({
        ...advert,
        order,
      }));
    });

    setAdvertsDirty(true);
  };

  const removeAdvert = (index) => {
    if (locked) return;

    // This updates the draft list only.
    // Save advert changes publishes the removal.
    // The stored image is retained to avoid breaking shared URLs.
    setAdverts((current) =>
      current
        .filter((_, itemIndex) => itemIndex !== index)
        .map((advert, order) => ({ ...advert, order }))
    );

    setAdvertsDirty(true);
  };

  const saveAdverts = async () => {
    if (locked || loadFailed) return;

    const normalized = adverts.map((advert, order) => ({
      ...advert,
      title: advert.title.trim(),
      alt: advert.alt.trim(),
      link: advert.link.trim(),
      order,
    }));

    const validationError = normalized
      .map(validateAdvert)
      .find(Boolean);

    if (validationError) {
      setMessage({
        severity: 'error',
        text: validationError,
      });
      return;
    }

    setSavingAdverts(true);
    setMessage(null);

    try {
      const { error } = await supabase
        .from('league_settings')
        .upsert(
          {
            key: ADVERTS_SETTING_KEY,
            value: JSON.stringify(normalized),
          },
          { onConflict: 'key' }
        );

      if (error) throw error;

      setAdverts(normalized);
      setAdvertsDirty(false);

      setMessage({
        severity: 'success',
        text: 'Advert changes saved.',
      });
    } catch (error) {
      // Keep the draft list intact so the admin can retry.
      setMessage({
        severity: 'error',
        text: `Could not save adverts: ${errorMessage(error)}`,
      });
    } finally {
      setSavingAdverts(false);
    }
  };

  if (!loaded) {
    return <LoadingSpinner message="Loading settings…" />;
  }

  return (
    <div>
      <PageHeader
        title="League Settings"
        subtitle="General information shown across the app"
      />

      {message && (
        <Alert
          severity={message.severity}
          sx={{ mb: 2, overflowWrap: 'anywhere' }}
          onClose={() => setMessage(null)}
        >
          {message.text}
        </Alert>
      )}

      {loadFailed ? (
        <GlassCard title="Settings unavailable">
          <Typography sx={{ mb: 2 }}>
            Settings could not be loaded. Editing is disabled
            to avoid overwriting existing information.
          </Typography>

          <Button
            variant="contained"
            onClick={() => window.location.reload()}
          >
            Reload settings
          </Button>
        </GlassCard>
      ) : (
        <Box
          component="fieldset"
          disabled={locked}
          aria-busy={locked}
          sx={{
            border: 0,
            p: 0,
            m: 0,
            minWidth: 0,
            width: '100%',
          }}
        >
          <GlassCard title="General">
            <Box
              component="form"
              onSubmit={handleSave}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
                maxWidth: 480,
              }}
            >
              <TextField
                label="League name"
                required
                value={leagueName}
                onChange={(event) =>
                  setLeagueName(event.target.value)
                }
                helperText="Shown in the top bar and footer"
              />

              <TextField
                label="Season"
                value={season}
                onChange={(event) =>
                  setSeason(event.target.value)
                }
                helperText="e.g. 2026 Season"
              />

              <Box>
                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<SaveRounded />}
                  disabled={locked}
                >
                  {busy ? 'Saving…' : 'Save settings'}
                </Button>
              </Box>

              <Typography
                variant="body2"
                color="text.secondary"
              >
                Role-based permissions are managed in{' '}
                <strong>Users</strong>. Team, match, news and
                official management lives on their respective
                pages.
              </Typography>
            </Box>
          </GlassCard>

          <GlassCard title="League logo" sx={{ mt: 3 }}>
            <Box
              sx={{
                display: 'flex',
                gap: 3,
                alignItems: 'center',
                flexWrap: 'wrap',
              }}
            >
              <Box
                component="img"
                src={logoUrl || defaultLogo}
                alt="League logo"
                sx={{
                  width: 96,
                  height: 96,
                  objectFit: 'contain',
                  bgcolor: '#fff',
                  borderRadius: 3,
                  border: 1,
                  borderColor: 'cardBorder',
                  flexShrink: 0,
                }}
              />

              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.5,
                  flex: '1 1 220px',
                  minWidth: 0,
                }}
              >
                <Typography
                  variant="body2"
                  color="text.secondary"
                >
                  The logo shown throughout the app. Use a
                  square PNG, JPEG or WebP image, up to 1MB.
                </Typography>

                <InputBase
                  type="file"
                  inputProps={{
                    accept: 'image/png,image/jpeg,image/webp',
                    'aria-label': 'Upload league logo',
                  }}
                  onChange={(event) =>
                    setLogoFile(
                      event.target.files?.[0] || null
                    )
                  }
                  sx={{ fontSize: 13, maxWidth: '100%' }}
                />

                <Box
                  sx={{
                    display: 'flex',
                    gap: 1,
                    flexWrap: 'wrap',
                  }}
                >
                  <Button
                    variant="contained"
                    startIcon={<SaveRounded />}
                    disabled={!logoFile || locked}
                    onClick={saveLogo}
                  >
                    Save logo
                  </Button>

                  {logoUrl && (
                    <Button
                      variant="outlined"
                      color="error"
                      startIcon={<DeleteRounded />}
                      disabled={locked}
                      onClick={removeLogo}
                    >
                      Remove
                    </Button>
                  )}
                </Box>
              </Box>
            </Box>
          </GlassCard>

          <GlassCard
            title="Advertisements"
            sx={{ mt: 3 }}
          >
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
                minWidth: 0,
              }}
            >
              <Typography
                variant="body2"
                color="text.secondary"
              >
                Upload adverts for the launch screen and fan
                home. Posters are shown fully without cropping.
                Add as many adverts as your storage allowance
                permits; there is no fixed advert-count limit.
              </Typography>

              <Typography
                variant="caption"
                color="text.secondary"
              >
                PNG, JPEG or WebP, up to 10MB per image.
                Changes take effect after you save the list.
              </Typography>

              {advertsDirty && (
                <Alert severity="warning">
                  You have unpublished advert changes.
                  Select “Save advert changes” to publish them.
                </Alert>
              )}

              {adverts.length === 0 && (
                <Box
                  sx={{
                    borderRadius: 2,
                    border: '1.5px dashed',
                    borderColor: 'divider',
                    bgcolor: 'tint',
                    p: 3,
                    textAlign: 'center',
                  }}
                >
                  <Typography color="text.secondary">
                    No adverts added yet.
                  </Typography>
                </Box>
              )}

              {adverts.map((advert, index) => (
                <Box
                  key={advert.id}
                  sx={{
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 2,
                    p: { xs: 1.5, sm: 2 },
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.5,
                    minWidth: 0,
                  }}
                >
                  {advert.id === 'legacy-ad-banner' && (
                    <Alert severity="info">
                      Existing single banner preserved.
                      Saving this list migrates its settings
                      without deleting the original image.
                    </Alert>
                  )}

                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 1.5,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Box
                      component="img"
                      src={advert.url}
                      alt={
                        advert.alt ||
                        advert.title ||
                        'Advert preview'
                      }
                      sx={{
                        width: { xs: '100%', sm: 220 },
                        maxWidth: '100%',
                        height: 140,
                        objectFit: 'contain',
                        bgcolor: '#fff',
                        borderRadius: 1.5,
                        border: 1,
                        borderColor: 'divider',
                      }}
                    />

                    <Box
                      sx={{
                        flex: '1 1 220px',
                        display: 'grid',
                        gap: 1.25,
                        minWidth: 0,
                      }}
                    >
                      <TextField
                        label="Advert title"
                        value={advert.title}
                        onChange={(event) =>
                          updateAdvert(
                            index,
                            'title',
                            event.target.value
                          )
                        }
                        required
                        fullWidth
                      />

                      <TextField
                        label="Accessible image description"
                        value={advert.alt}
                        onChange={(event) =>
                          updateAdvert(
                            index,
                            'alt',
                            event.target.value
                          )
                        }
                        required
                        fullWidth
                      />

                      <TextField
                        label="Destination link (optional)"
                        placeholder="https://…"
                        value={advert.link}
                        onChange={(event) =>
                          updateAdvert(
                            index,
                            'link',
                            event.target.value
                          )
                        }
                        error={
                          Boolean(advert.link.trim()) &&
                          !isHttpUrl(advert.link.trim())
                        }
                        helperText="Only HTTP and HTTPS links are accepted."
                        fullWidth
                      />
                    </Box>
                  </Box>

                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 1,
                    }}
                  >
                    <FormControlLabel
                      control={
                        <Switch
                          checked={advert.enabled}
                          disabled={locked}
                          onChange={(event) =>
                            updateAdvert(
                              index,
                              'enabled',
                              event.target.checked
                            )
                          }
                        />
                      }
                      label="Enabled"
                    />

                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                      <IconButton
                        aria-label={`Move ${
                          advert.title ||
                          `advert ${index + 1}`
                        } up`}
                        disabled={index === 0 || locked}
                        onClick={() => moveAdvert(index, -1)}
                        sx={{ minWidth: 44, minHeight: 44 }}
                      >
                        <ArrowUpwardRounded />
                      </IconButton>

                      <IconButton
                        aria-label={`Move ${
                          advert.title ||
                          `advert ${index + 1}`
                        } down`}
                        disabled={
                          index === adverts.length - 1 ||
                          locked
                        }
                        onClick={() => moveAdvert(index, 1)}
                        sx={{ minWidth: 44, minHeight: 44 }}
                      >
                        <ArrowDownwardRounded />
                      </IconButton>

                      <IconButton
                        aria-label={`Remove ${
                          advert.title ||
                          `advert ${index + 1}`
                        }`}
                        color="error"
                        disabled={locked}
                        onClick={() => removeAdvert(index)}
                        sx={{ minWidth: 44, minHeight: 44 }}
                      >
                        <DeleteRounded />
                      </IconButton>
                    </Box>
                  </Box>
                </Box>
              ))}

              <Divider />

              <Typography
                variant="subtitle1"
                sx={{ fontWeight: 800 }}
              >
                Add an advert
              </Typography>

              {advertPreview && (
                <Box
                  component="img"
                  src={advertPreview}
                  alt={
                    advertAlt || 'Selected advert preview'
                  }
                  sx={{
                    width: '100%',
                    maxWidth: 480,
                    height: 220,
                    objectFit: 'contain',
                    bgcolor: '#fff',
                    borderRadius: 2,
                    border: 1,
                    borderColor: 'divider',
                  }}
                />
              )}

              <InputBase
                type="file"
                inputProps={{
                  accept: 'image/png,image/jpeg,image/webp',
                  'aria-label': 'Upload advert image',
                }}
                onChange={(event) => {
                  const file =
                    event.target.files?.[0] || null;

                  event.target.value = '';

                  if (!file) return;

                  const fileError =
                    validateAdvertImage(file);

                  if (fileError) {
                    setAdvertFile(null);
                    setAdvertPreview('');
                    setMessage({
                      severity: 'error',
                      text: fileError,
                    });
                    return;
                  }

                  setAdvertFile(file);
                  setAdvertPreview(
                    URL.createObjectURL(file)
                  );
                  setMessage(null);
                }}
                sx={{ fontSize: 13, maxWidth: '100%' }}
              />

              <TextField
                label="New advert title"
                value={advertTitle}
                onChange={(event) =>
                  setAdvertTitle(event.target.value)
                }
                fullWidth
              />

              <TextField
                label="New advert accessible image description"
                value={advertAlt}
                onChange={(event) =>
                  setAdvertAlt(event.target.value)
                }
                fullWidth
              />

              <TextField
                label="New advert destination link (optional)"
                placeholder="https://…"
                value={advertLink}
                onChange={(event) =>
                  setAdvertLink(event.target.value)
                }
                error={
                  Boolean(advertLink.trim()) &&
                  !isHttpUrl(advertLink.trim())
                }
                helperText="Only HTTP and HTTPS links are accepted."
                fullWidth
              />

              <Box
                sx={{
                  display: 'flex',
                  gap: 1,
                  flexWrap: 'wrap',
                }}
              >
                <Button
                  variant="outlined"
                  startIcon={<AddRounded />}
                  disabled={!advertFile || locked}
                  onClick={uploadAdvert}
                >
                  {busyAd
                    ? 'Uploading…'
                    : 'Upload and add advert'}
                </Button>

                <Button
                  variant="contained"
                  startIcon={<SaveRounded />}
                  disabled={!advertsDirty || locked}
                  onClick={saveAdverts}
                >
                  {savingAdverts
                    ? 'Saving…'
                    : 'Save advert changes'}
                </Button>
              </Box>
            </Box>
          </GlassCard>
        </Box>
      )}
    </div>
  );
}
