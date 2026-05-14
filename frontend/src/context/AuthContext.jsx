import React, { createContext, useState, useEffect } from 'react';
import axios from 'axios';

// Set global axios defaults for cross-origin requests
axios.defaults.withCredentials = true;
axios.defaults.baseURL = import.meta.env.VITE_API_URL || '';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Check if user is already authenticated on mount
        axios.get('/api/auth/me')
            .then(res => {
                setUser(res.data);
            })
            .catch(() => {
                setUser(null);
            })
            .finally(() => {
                setLoading(false);
            });
    }, []);

    const login = async (username, password) => {
        const response = await axios.post('/api/auth/login', { username, password });
        // Fetch full profile after login
        const profile = await axios.get('/api/auth/me');
        setUser(profile.data);
        return response;
    };

    const register = async (username, password, email, organization) => {
        return await axios.post('/api/auth/register', { username, password, email, organization });
    };

    const logout = async () => {
        await axios.post('/api/auth/logout');
        setUser(null);
    };

    const isAdmin = user?.role === 'ADMIN';

    return (
        <AuthContext.Provider value={{ user, login, register, logout, loading, isAdmin }}>
            {!loading && children}
        </AuthContext.Provider>
    );
};
