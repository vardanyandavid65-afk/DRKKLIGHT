import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';

const CATEGORY_ALL = 'all';

const CATEGORY_ACCENTS = {
  JavaScript: '#f59e0b',
  HTML: '#ef4444',
  CSS: '#3b82f6',
  React: '#06b6d4',
  Python: '#22c55e',
};
const accentFor = (category) => CATEGORY_ACCENTS[category] || '#8b5cf6';

const hasVideo = (article) => Boolean(article && article.video_id);

const ArticlesPage = () => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [likedArticlesIds, setLikedArticlesIds] = useState([]);

  const initialFavorites = new URLSearchParams(window.location.search).get('filter') === 'liked';
  const [favoritesOnly, setFavoritesOnly] = useState(initialFavorites);
  const [videoOnly, setVideoOnly] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(CATEGORY_ALL);
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    axios
      .get(`${import.meta.env.VITE_API_URL}/api/articles`)
      .then((res) => {
        setArticles(res.data);
        setCategories([...new Set(res.data.map((a) => a.category).filter(Boolean))]);
        setLoading(false);
      })
      .catch(() => setLoading(false));

    if (user) {
      axios
        .get(`${import.meta.env.VITE_API_URL}/api/articles/user-likes/${user.id}`)
        .then((res) => setLikedArticlesIds(res.data.map((item) => item.article_id)))
        .catch(console.error);
    }
  }, [user, i18n.resolvedLanguage]);

  const visibleArticles = useMemo(() => {
    let list = articles;
    if (favoritesOnly) list = list.filter((a) => likedArticlesIds.includes(a.id));
    if (videoOnly) list = list.filter(hasVideo);
    if (selectedCategory !== CATEGORY_ALL) list = list.filter((a) => a.category === selectedCategory);
    return list;
  }, [articles, likedArticlesIds, favoritesOnly, videoOnly, selectedCategory]);

  if (loading) {
    return <div className="text-center text-sec" style={{ marginTop: '4rem' }}>{t('loading_articles')}</div>;
  }

  const toggleStyle = (active) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    padding: '0.5rem 0.9rem',
    borderRadius: '999px',
    border: `1px solid ${active ? 'var(--primary-color)' : 'var(--border-color)'}`,
    backgroundColor: active ? 'color-mix(in srgb, var(--primary-color) 10%, transparent)' : 'transparent',
    color: active ? 'var(--primary-color)' : 'var(--text-color)',
    fontSize: '0.85rem',
    fontWeight: 500,
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'all 0.18s ease',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem', maxWidth: '1200px' }}>
      {/* Header */}
      <div>
        <h1 style={{ margin: 0, fontSize: '2.25rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
          {t('learning_articles')}
        </h1>
        <p style={{ marginTop: '0.6rem', color: 'var(--text-secondary)', fontSize: '1rem', maxWidth: '640px', lineHeight: 1.55 }}>
          {t('learning_articles_subtitle')}
        </p>
      </div>

      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            style={{
              padding: '0.5rem 0.9rem',
              borderRadius: '999px',
              border: '1px solid var(--border-color)',
              backgroundColor: 'transparent',
              color: 'var(--text-color)',
              fontSize: '0.85rem',
              fontWeight: 500,
              cursor: 'pointer',
              fontFamily: 'inherit',
              minWidth: '160px',
              outline: 'none',
            }}
          >
            <option value={CATEGORY_ALL}>{t('all_categories')}</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button type="button" style={toggleStyle(favoritesOnly)} onClick={() => setFavoritesOnly((v) => !v)}>
            <span>{favoritesOnly ? '♥' : '♡'}</span>
            {t('favorites')}
          </button>
          <button type="button" style={toggleStyle(videoOnly)} onClick={() => setVideoOnly((v) => !v)}>
            <span>▶</span>
            {t('with_video')}
          </button>
        </div>
      </div>

      {/* Results */}
      {visibleArticles.length === 0 ? (
        <div
          style={{
            padding: '4rem 2rem',
            textAlign: 'center',
            color: 'var(--text-secondary)',
            border: '1px dashed var(--border-color)',
            borderRadius: '16px',
          }}
        >
          {t('no_articles_found')}
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: '1.25rem',
          }}
        >
          {visibleArticles.map((article) => {
            const accent = accentFor(article.category);
            const showVideo = hasVideo(article);
            return (
              <Link
                key={article.id}
                to={`/articles/${article.id}`}
                style={{
                  textDecoration: 'none',
                  color: 'inherit',
                  display: 'flex',
                  flexDirection: 'column',
                  backgroundColor: 'var(--card-bg)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
                  position: 'relative',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-3px)';
                  e.currentTarget.style.boxShadow = '0 12px 24px -12px rgba(0,0,0,0.18)';
                  e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--text-color) 18%, transparent)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = 'none';
                  e.currentTarget.style.borderColor = 'var(--border-color)';
                }}
              >
                {showVideo && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '0.85rem',
                      right: '0.85rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: '0.25rem 0.55rem',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(0,0,0,0.75)',
                      color: 'white',
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      letterSpacing: '0.02em',
                      backdropFilter: 'blur(4px)',
                    }}
                  >
                    ▶ {t('video')}
                  </span>
                )}

                <div style={{ padding: '1.5rem 1.5rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.8rem', flex: 1 }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      alignSelf: 'flex-start',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: accent,
                    }}
                  >
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: accent }} />
                    {article.category}
                  </span>

                  <h3
                    style={{
                      margin: 0,
                      fontSize: '1.15rem',
                      lineHeight: 1.35,
                      fontWeight: 600,
                      color: 'var(--text-color)',
                      letterSpacing: '-0.01em',
                    }}
                  >
                    {article.title}
                  </h3>

                  <p
                    style={{
                      margin: 0,
                      color: 'var(--text-secondary)',
                      fontSize: '0.9rem',
                      lineHeight: 1.55,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {article.description || ((article.content ? article.content.substring(0, 140) : '') + '...')}
                  </p>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '1rem',
                      marginTop: 'auto',
                      paddingTop: '0.85rem',
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                      borderTop: '1px solid var(--border-color)',
                    }}
                  >
                    <span>⏱ {article.time_to_read || 1} {t('min_read')}</span>
                    <span>👁 {article.views || 0}</span>
                    <span>♥ {article.likes || 0}</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ArticlesPage;
