import React from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { store } from './store';
import App from './App';
import { AuthProvider } from './auth/AuthProvider';
import './styles.css';
createRoot(document.getElementById('root')).render(<React.StrictMode><BrowserRouter basename={import.meta.env.BASE_URL}><Provider store={store}><AuthProvider><App /></AuthProvider></Provider></BrowserRouter></React.StrictMode>);
