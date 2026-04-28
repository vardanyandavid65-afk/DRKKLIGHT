import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { Heart, Play, Clock, Eye, ChevronRight, Sparkles } from 'lucide-react';
import ViewToggle, { useViewMode } from '../components/ViewToggle';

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
  const [viewMode, setViewMode] = useViewMode('articles');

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

  const featuredArticles = useMemo(
    () =>
      articles
        .filter((article) => article.is_featured)
        .sort((a, b) => (a.featured_order ?? 999) - (b.featured_order ?? 999)),
    [articles]
  );

  const showFeaturedSection =
    !favoritesOnly &&
    !videoOnly &&
    selectedCategory === CATEGORY_ALL &&
    featuredArticles.length > 0;

  const regularVisibleArticles = useMemo(
    () =>
      showFeaturedSection
        ? visibleArticles.filter((article) => !article.is_featured)
        : visibleArticles,
    [showFeaturedSection, visibleArticles]
  );

  if (loading) {
    return <div className="text-center text-sec" style={{ marginTop: '4rem' }}>{t('loading_articles')}</div>;
  }

  const toggleStyle = (active, accent = 'var(--primary-color)') => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    padding: '0.5rem 0.9rem',
    borderRadius: '999px',
    border: `1px solid ${active ? accent : 'var(--border-color)'}`,
    backgroundColor: active ? `color-mix(in srgb, ${accent} 10%, transparent)` : 'transparent',
    color: active ? accent : 'var(--text-color)',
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
          <button type="button" style={toggleStyle(favoritesOnly, '#ec4899')} onClick={() => setFavoritesOnly((v) => !v)}>
            <Heart size={14} strokeWidth={2.2} fill={favoritesOnly ? 'currentColor' : 'none'} aria-hidden />
            {t('favorites')}
          </button>
          <button type="button" style={toggleStyle(videoOnly)} onClick={() => setVideoOnly((v) => !v)}>
            <Play size={14} strokeWidth={2.2} fill="currentColor" aria-hidden />
            {t('with_video')}
          </button>
          <ViewToggle mode={viewMode} onChange={setViewMode} />
        </div>
      </div>

      {showFeaturedSection && (
        <section
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            padding: '1.4rem',
            borderRadius: '24px',
            border: '1px solid color-mix(in srgb, var(--primary-color) 18%, var(--border-color))',
            background:
              'linear-gradient(135deg, color-mix(in srgb, var(--primary-color) 10%, transparent), color-mix(in srgb, #f59e0b 7%, transparent), var(--card-bg))',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                alignSelf: 'flex-start',
                padding: '0.35rem 0.7rem',
                borderRadius: '999px',
                background: 'color-mix(in srgb, var(--primary-color) 14%, transparent)',
                color: 'var(--primary-color)',
                fontSize: '0.78rem',
                fontWeight: 700,
                letterSpacing: '0.02em',
              }}
            >
              <Sparkles size={14} strokeWidth={2.2} aria-hidden />
              {t('featured_articles')}
            </span>
            <p style={{ margin: 0, color: 'var(--text-secondary)', maxWidth: '760px', lineHeight: 1.6 }}>
              {t('featured_articles_subtitle')}
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '1rem',
            }}
          >
            {featuredArticles.map((article) => {
              const accent = accentFor(article.category);
              return (
                <Link
                  key={article.id}
                  to={`/articles/${article.id}`}
                  style={{
                    textDecoration: 'none',
                    color: 'inherit',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.85rem',
                    minHeight: '100%',
                    padding: '1.25rem',
                    borderRadius: '20px',
                    border: `1px solid color-mix(in srgb, ${accent} 32%, var(--border-color))`,
                    backgroundColor: 'var(--card-bg)',
                    boxShadow: '0 18px 32px -24px rgba(15, 23, 42, 0.35)',
                    transition: 'transform 0.18s ease, box-shadow 0.18s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = '0 22px 40px -24px rgba(15, 23, 42, 0.45)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 18px 32px -24px rgba(15, 23, 42, 0.35)';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: accent,
                      }}
                    >
                      <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: accent }} />
                      {article.category}
                    </span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>
                      {article.time_to_read || 1} {t('min_read')}
                    </span>
                  </div>

                  <h2 style={{ margin: 0, fontSize: '1.2rem', lineHeight: 1.35, fontWeight: 700, letterSpacing: '-0.02em' }}>
                    {article.title}
                  </h2>

                  <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6, flex: 1 }}>
                    {article.description}
                  </p>

                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      color: accent,
                      fontWeight: 700,
                      fontSize: '0.9rem',
                    }}
                  >
                    {t('hub_browse_articles')}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Results */}
      {regularVisibleArticles.length === 0 ? (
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
      ) : viewMode === 'grid' ? (
        <>
          {showFeaturedSection && (
            <div>
              <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                {t('more_articles')}
              </h2>
            </div>
          )}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
              gap: '1.25rem',
            }}
          >
          {regularVisibleArticles.map((article) => {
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
                    <Play size={11} strokeWidth={2.2} fill="currentColor" aria-hidden /> {t('video')}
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
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Clock size={13} strokeWidth={2} aria-hidden /> {article.time_to_read || 1} {t('min_read')}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Eye size={13} strokeWidth={2} aria-hidden /> {article.views || 0}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Heart size={13} strokeWidth={2} fill="currentColor" aria-hidden /> {article.likes || 0}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
          </div>
        </>
      ) : (
        <>
          {showFeaturedSection && (
            <div>
              <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                {t('more_articles')}
              </h2>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {regularVisibleArticles.map((article) => {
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
                  alignItems: 'center',
                  gap: '1rem',
                  padding: '0.85rem 1rem',
                  backgroundColor: 'var(--card-bg)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '16px',
                  transition: 'border-color 0.18s ease, background-color 0.18s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--text-color) 18%, transparent)';
                  e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--text-color) 3%, var(--card-bg))';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border-color)';
                  e.currentTarget.style.backgroundColor = 'var(--card-bg)';
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    backgroundColor: `${accent}1f`,
                    color: accent,
                    flexShrink: 0,
                    position: 'relative',
                  }}
                >
                  {showVideo ? <Play size={16} strokeWidth={2.2} fill="currentColor" aria-hidden /> : <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'currentColor' }} />}
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                  <span style={{ fontSize: '0.98rem', fontWeight: 600, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {article.title}
                  </span>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {article.description || ((article.content ? article.content.substring(0, 120) : '') + '...')}
                  </span>
                </div>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: accent,
                    flexShrink: 0,
                  }}
                >
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: accent }} />
                  {article.category}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)', flexShrink: 0 }}>
                  <Clock size={13} strokeWidth={2} aria-hidden /> {article.time_to_read || 1}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)', flexShrink: 0 }}>
                  <Eye size={13} strokeWidth={2} aria-hidden /> {article.views || 0}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)', flexShrink: 0 }}>
                  <Heart size={13} strokeWidth={2} fill="currentColor" aria-hidden /> {article.likes || 0}
                </span>
                <ChevronRight size={16} strokeWidth={2} aria-hidden style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
              </Link>
            );
          })}
          </div>
        </>
      )}
    </div>
  );
};

export default ArticlesPage;
