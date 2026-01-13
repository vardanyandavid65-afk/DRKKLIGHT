import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import Editor from '@monaco-editor/react';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-hot-toast';

const ChallengeTakingPage = () => {
    const { id } = useParams();
    const { user, refreshUser } = useAuth(); 
    const [challenge, setChallenge] = useState(null);
    const [code, setCode] = useState('');
    const [output, setOutput] = useState('');
    const [passed, setPassed] = useState(false);

    useEffect(() => {
        axios.get(`${import.meta.env.VITE_API_URL}/api/challenges/${id}`)
            .then(res => {
                setChallenge(res.data);
                setCode(res.data.starter_code);
            })
            .catch(err => console.error(err));
    }, [id]);

    const handleSubmit = async () => {
        if (!user) return toast.error('Please login to submit');
        setOutput('Running tests...');
        setPassed(false);
        try {
            const res = await axios.post(`${import.meta.env.VITE_API_URL}/api/challenges/${id}/submit`, {
                code,
                userId: user.id
            });
            
            setOutput(res.data.output);
            if (res.data.passed) {
                toast.success(`Challenge Passed! +${res.data.xp_gained} XP`);
                setPassed(true);
                refreshUser(); 
            } else {
                toast.error('Tests Failed. Check output.');
            }
        } catch (err) {
            console.error(err);
            toast.error('Execution Failed');
            setOutput('Error executing code.');
        }
    };

    if (!challenge) return <div>Loading...</div>;

    return (
        <div className="fade-in" style={{ height: 'calc(100vh - 100px)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                     <Link to="/challenges" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem' }}>&larr; Back to Challenges</Link>
                     <h2 style={{ margin: '0.5rem 0' }}>{challenge.title} <span style={{ fontSize: '1rem', color: 'var(--primary-color)' }}>(+{challenge.xp_reward} XP)</span></h2>
                </div>
                 <button onClick={handleSubmit} className="btn btn-primary" style={{ padding: '0.8rem 2rem' }}>
                    Run & Submit
                </button>
            </div>
            
            <p style={{ color: 'var(--text-secondary)' }}>{challenge.description}</p>

            <div style={{ display: 'flex', gap: '1rem', flex: 1, minHeight: 0 }}>
                <div style={{ flex: 1, border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden' }}>
                    <Editor
                        height="100%"
                        defaultLanguage="javascript" // Hardcoded as per MVP
                        theme="vs-dark" // Could link to ThemeContext
                        value={code}
                        onChange={(val) => setCode(val)}
                        options={{ minimap: { enabled: false }, fontSize: 14 }}
                    />
                </div>
                <div style={{ width: '30%', backgroundColor: '#1e1e1e', color: '#fff', padding: '1rem', borderRadius: '12px', fontFamily: 'monospace', whiteSpace: 'pre-wrap', overflowY: 'auto' }}>
                    <div style={{ borderBottom: '1px solid #333', paddingBottom: '0.5rem', marginBottom: '0.5rem', fontWeight: 'bold' }}>Test Output</div>
                     {passed && <div style={{ color: '#4ade80', marginBottom: '1rem' }}>✨ Passed!</div>}
                     {output}
                </div>
            </div>
        </div>
    );
};

export default ChallengeTakingPage;
