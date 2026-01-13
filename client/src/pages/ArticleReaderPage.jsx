import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-hot-toast';

const ArticleReaderPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [liked, setLiked] = useState(false);

  useEffect(() => {
    // Increment view count
    axios.post(`${import.meta.env.VITE_API_URL}/api/articles/${id}/view`).catch(console.error);

    // Fetch Article Logic
    const fetchArticle = async () => {
        try {
            const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/articles/${id}`);
            setArticle(res.data);
            
            // Check if user liked
            if (user && user.id) {
               try {
                  const likeRes = await axios.get(`${import.meta.env.VITE_API_URL}/api/articles/${id}/like-status?userId=${user.id}`);
                  setLiked(likeRes.data.liked);
               } catch (e) {
                 console.error("Failed to check like status", e);
               }
            }
        } catch(e) { console.error(e); }
        finally { setLoading(false); }
    };
    fetchArticle();
  }, [id, user]);

  const handleLike = async () => {
    if (!user) {
        toast.error("Please login to like articles.");
        return;
    }
    try {
        const res = await axios.post(`${import.meta.env.VITE_API_URL}/api/articles/${id}/like`, { userId: user.id });
        setLiked(res.data.liked);
        if (res.data.liked) {
          toast.success("Added to favorites!");
        } else {
          toast('Removed from favorites', { icon: '💔' });
        }
        
        // Optimistically update view
        setArticle(prev => ({ ...prev, likes: res.data.liked ? (prev.likes + 1) : (prev.likes - 1) }));
    } catch(e) {
        console.error(e);
        toast.error("Failed to update like.");
    }
  };

  if (loading) return <div>Loading...</div>;
  if (!article) return <div>Article not found</div>;

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto' }}>
      <Link to="/articles" style={{ display: 'inline-flex', alignItems: 'center', marginBottom: '1.5rem', color: 'var(--text-secondary)', fontWeight: 500 }}>← Back to Articles</Link>
      <article className="card">
        <h1 style={{ marginBottom: '0.5rem', fontSize: '2.5rem', lineHeight: 1.2 }}>{article.title}</h1>
        <div className="text-sec" style={{ marginBottom: '2rem', fontSize: '0.9rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
                <span className="badge" style={{ verticalAlign: 'middle', marginRight: '0.5rem' }}>{article.category}</span>
                <span>⏱ {article.time_to_read || 1} min read • 👀 {article.views} views</span>
            </div>
            <button 
                onClick={handleLike} 
                className={`btn ${liked ? 'btn-primary' : 'btn-outline'}`}
                style={{ padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
                {liked ? '❤️ Liked' : '🤍 Like'} <span>{article.likes}</span>
            </button>
        </div>
        <div style={{ lineHeight: '1.8', whiteSpace: 'pre-wrap', fontSize: '1.1rem' }}>
          {article.content}
        </div>
      </article>
    </div>
  );
};

export default ArticleReaderPage;
