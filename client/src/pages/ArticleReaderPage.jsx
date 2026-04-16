import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github-dark.css';

const ArticleReaderPage = () => {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const { user } = useAuth();
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [liked, setLiked] = useState(false);

  useEffect(() => {
    axios.post(`${import.meta.env.VITE_API_URL}/api/articles/${id}/view`).catch(console.error);

    const fetchArticle = async () => {
      try {
        const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/articles/${id}`);
        setArticle(res.data);

        if (user && user.id) {
          try {
            const likeRes = await axios.get(`${import.meta.env.VITE_API_URL}/api/articles/${id}/like-status?userId=${user.id}`);
            setLiked(likeRes.data.liked);
          } catch (e) {
            console.error('Failed to check like status', e);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    fetchArticle();
  }, [id, user, i18n.resolvedLanguage]);

  const handleLike = async () => {
    if (!user) {
      toast.error(t('please_login_to_like'));
      return;
    }

    try {
      const res = await axios.post(`${import.meta.env.VITE_API_URL}/api/articles/${id}/like`, { userId: user.id });
      setLiked(res.data.liked);

      if (res.data.liked) {
        toast.success(t('added_to_favorites'));
      } else {
        toast(t('removed_from_favorites'), { icon: '💔' });
      }

      setArticle((prev) => ({ ...prev, likes: res.data.liked ? prev.likes + 1 : prev.likes - 1 }));
    } catch (e) {
      console.error(e);
      toast.error(t('failed_to_update_like'));
    }
  };

  if (loading) return <div>{t('loading')}</div>;
  if (!article) return <div>{t('article_not_found')}</div>;

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto' }}>
      <Link to="/articles" style={{ display: 'inline-flex', alignItems: 'center', marginBottom: '1.5rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
        {t('back_to_articles')}
      </Link>
      <article className="card">
        {article.video_id && (
          <div
            style={{
              position: 'relative',
              width: '100%',
              paddingTop: '56.25%',
              marginBottom: '1.75rem',
              borderRadius: '12px',
              overflow: 'hidden',
              border: '1px solid var(--border-color)',
              backgroundColor: '#000',
            }}
          >
            <iframe
              src={`https://www.youtube.com/embed/${article.video_id}`}
              title={article.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                border: 0,
              }}
            />
          </div>
        )}
        <h1 style={{ marginBottom: '0.5rem', fontSize: '2.5rem', lineHeight: 1.2 }}>{article.title}</h1>
        <div className="text-sec" style={{ marginBottom: '2rem', fontSize: '0.9rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="badge" style={{ verticalAlign: 'middle', marginRight: '0.5rem' }}>{article.category}</span>
            <span>{article.time_to_read || 1} {t('min_read')} • {article.views} {t('views')}</span>
          </div>
          <button
            onClick={handleLike}
            className={`btn ${liked ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            {liked ? t('liked') : t('like')} <span>{article.likes}</span>
          </button>
        </div>
        <div className="markdown-body" style={{ lineHeight: '1.8', fontSize: '1.1rem' }}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight]}
          >
            {article.content}
          </ReactMarkdown>
        </div>
      </article>
    </div>
  );
};

export default ArticleReaderPage;
