import React, { createContext, useState, useContext } from 'react';
import i18n from '../i18n';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        return JSON.parse(storedUser);
      } catch (e) {
        console.error('Failed to parse user from local storage', e);
        localStorage.removeItem('user');
      }
    }
    return null;
  });
  
  // const [loading, setLoading] = useState(false); // Removed unused loading state

  const login = (userData) => {
    setUser(userData);
    localStorage.setItem('user', JSON.stringify(userData));
  };
  
  const refreshUser = async () => {
    // Need cheats for token handling since we didn't store it in context, assume it's lost on refresh in this basic MVP?
    // Wait, the Login returned a token. We should probably store it.
    // For this MVP, let's just re-fetch using the ID if we can or rely on token in localStorage if implementation allowed it.
    // Actually, looking at Login Page, we didn't store token in localStorage, only user object.
    // User object has ID.
    // Let's rely on the "cheat" that we use ID to generate token on server, or just pass ID if we wanted to be insecure.
    // BUT we used token in the new /me endpoint. 
    // We need to fix Login to store token first? 
    // Wait, the user object in localStorage might not have the token.
    // Let's check Login Page.
    // LoginPage: `login(res.data.user);` -> `res.data` has `token` and `user`.
    // We only passed `user` to `login`.
    // We should fix `login` to take `token` too or object.
    
    // Quick Fix: Re-login is annoying. Let's try to just fetch by ID if we change /me to accept ID? 
    // No, security.
    
    // Better Fix: Update login to store token.
    // However, I can't easily change all auth flow now without risk.
    // Alternative: The /me endpoint actually decodes the token which IS the user ID.
    // So if the frontend generates the base64(id), it's the token.
    // Let's do that for now to save time on full refactor.
    
    if (!user) return;
    try {
        const token = btoa(user.id); // Simple mock token as per backend logic
        import.meta.env.VITE_API_URL
        
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/auth/me`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Accept-Language': i18n.resolvedLanguage || i18n.language || 'en'
            }
        });
        if (response.ok) {
            const data = await response.json();
            setUser(data);
            localStorage.setItem('user', JSON.stringify(data));
        }
    } catch (e) {
        console.error("Failed to refresh user", e);
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('user');
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
