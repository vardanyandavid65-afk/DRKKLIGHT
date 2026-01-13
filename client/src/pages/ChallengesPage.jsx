import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const ChallengesPage = () => {
    const [challenges, setChallenges] = useState([]);
    const { t } = useTranslation();

    useEffect(() => {
        axios.get(`${import.meta.env.VITE_API_URL}/api/challenges`)
            .then(res => setChallenges(res.data))
            .catch(err => console.error(err));
    }, []);

    return (
        <div className="fade-in">
            <h2 className="gradient-text" style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>Solo Learn Challenges</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>Master JavaScript with automated coding challenges.</p>

            <div style={{ display: 'grid', gap: '1.5rem', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
                {challenges.map(c => (
                    <div key={c.id} className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                            <span style={{ 
                                backgroundColor: c.difficulty === 'easy' ? '#10b98120' : '#f59e0b20', 
                                color: c.difficulty === 'easy' ? '#10b981' : '#f59e0b',
                                padding: '0.2rem 0.6rem', borderRadius: '12px', fontSize: '0.8rem', fontWeight: 600
                            }}>
                                {c.difficulty.toUpperCase()}
                            </span>
                            <span style={{ fontSize: '0.9rem', color: 'var(--primary-color)', fontWeight: 600 }}>+{c.xp_reward} XP</span>
                        </div>
                        <h3 style={{ margin: 0 }}>{c.title}</h3>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', flex: 1 }}>{c.description}</p>
                        <Link to={`/challenges/${c.id}`} className="btn btn-primary" style={{ textAlign: 'center' }}>
                            Start Challenge
                        </Link>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default ChallengesPage;
