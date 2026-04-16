import React from 'react';
import { LayoutGrid, List } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const STORAGE_PREFIX = 'viewMode:';

export const useViewMode = (key, defaultMode = 'grid') => {
  const storageKey = STORAGE_PREFIX + key;
  const [mode, setMode] = React.useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved === 'list' || saved === 'grid' ? saved : defaultMode;
    } catch {
      return defaultMode;
    }
  });

  React.useEffect(() => {
    try {
      localStorage.setItem(storageKey, mode);
    } catch {
      /* ignore */
    }
  }, [mode, storageKey]);

  return [mode, setMode];
};

const ViewToggle = ({ mode, onChange }) => {
  const { t } = useTranslation();

  const btn = (active) => ({
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '36px',
    height: '36px',
    borderRadius: '999px',
    border: `1px solid ${active ? 'var(--primary-color)' : 'var(--border-color)'}`,
    backgroundColor: active ? 'color-mix(in srgb, var(--primary-color) 10%, transparent)' : 'transparent',
    color: active ? 'var(--primary-color)' : 'var(--text-color)',
    cursor: 'pointer',
    transition: 'all 0.18s ease',
    padding: 0,
  });

  return (
    <div style={{ display: 'inline-flex', gap: '0.4rem' }} role="group" aria-label={t('view_mode')}>
      <button
        type="button"
        aria-pressed={mode === 'grid'}
        aria-label={t('grid_view')}
        title={t('grid_view')}
        onClick={() => onChange('grid')}
        style={btn(mode === 'grid')}
      >
        <LayoutGrid size={16} strokeWidth={2} aria-hidden />
      </button>
      <button
        type="button"
        aria-pressed={mode === 'list'}
        aria-label={t('list_view')}
        title={t('list_view')}
        onClick={() => onChange('list')}
        style={btn(mode === 'list')}
      >
        <List size={16} strokeWidth={2} aria-hidden />
      </button>
    </div>
  );
};

export default ViewToggle;
