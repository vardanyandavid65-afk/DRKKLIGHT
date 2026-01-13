import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

const ArticlesPage = () => {
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth(); // Import useAuth
  const [likedArticlesIds, setLikedArticlesIds] = useState([]);
  
  // Initialize from URL param
  const initialCategory = new URLSearchParams(window.location.search).get('filter') === 'liked' ? 'Liked' : 'All';
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [categories, setCategories] = useState(['All']);

  useEffect(() => {
    // Fetch initial data
    axios.get(`${import.meta.env.VITE_API_URL}/api/articles`)
      .then(res => {
        setArticles(res.data);
        const cats = ['All', ...new Set(res.data.map(a => a.category))];
        setCategories(cats);
        setLoading(false);
      })
      .catch(err => setLoading(false));
      
    // Fetch user liked IDs if user exists
    if (user) {
        axios.get(`${import.meta.env.VITE_API_URL}/api/articles/user-likes/${user.id}`)
             .then(res => setLikedArticlesIds(res.data.map(item => item.article_id)))
             .catch(console.error);
    }
  }, [user]);

  // Filter derivation
  const filteredArticles = selectedCategory === 'All' 
    ? articles
    : selectedCategory === 'Liked'
        ? articles.filter(a => likedArticlesIds.includes(a.id))
        : articles.filter(a => a.category === selectedCategory);

  if (loading) return <div className="text-center text-sec" style={{ marginTop: '2rem' }}>Loading articles...</div>;

  return (
    <div>
      <div className="flex-between mb-4" style={{ alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Learning Articles</h2>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {categories.map(cat => (
                <button 
                  key={cat} 
                  className={`btn ${selectedCategory === cat ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setSelectedCategory(cat)}
                  style={{ padding: '0.25rem 0.75rem', fontSize: '0.85rem' }}
                >
                  {cat}
                </button>
            ))}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
        {filteredArticles.map(article => (
          <div key={article.id} className="article-row" style={{ 
              padding: '1.5rem 0', 
              borderBottom: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.4rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                 <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{article.category}</span>
                 <span>•</span>
                 <span>{article.time_to_read || 1} min read</span>
                 <span>•</span>
                 <span>{article.views} views</span>
                 <span>•</span>
                 <span>{article.likes || 0} likes</span>
            </div>
            
            <Link to={`/articles/${article.id}`} style={{ textDecoration: 'none' }}>
                <h3 className="article-title" style={{ 
                    fontSize: '1.4rem', 
                    margin: 0, 
                    color: 'var(--primary-color)',
                    fontWeight: 600,
                    lineHeight: 1.3
                }}>
                    {article.title}
                </h3>
            </Link>
            
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: 1.5, maxWidth: '800px' }}>
                {article.description || (article.content ? article.content.substring(0, 150) : '') + '...'}
            </p>
          </div>
        ))}
        {filteredArticles.length === 0 && (
            <div className="text-center text-sec" style={{ padding: '3rem' }}>
                No articles found.
            </div>
        )}
      </div>
    </div>
  );
};

export default ArticlesPage;
