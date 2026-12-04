import React, { createContext, useContext, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';

const PreviewContext = createContext(null);
const enabled = !isSupabaseConfigured && new URLSearchParams(window.location.search).get('preview') === '1';
const admin = { id: 'preview-admin', full_name: 'Preview administrator', email: 'admin@example.test', role: 'admin', is_active: true };

export function PreviewProvider({ children }) {
  const [records, setRecords] = useState({ customers: [], applications: [], products: [], orders: [], addresses: [], categories: [], banners: [], promotions: [], commissions: [], reviews: [], tickets: [] });
  const [adminName,setAdminName] = useState(admin.full_name);
  const [accountId, setAccountId] = useState(null);
  const [preferences, updatePreferences] = useState(null);
  const account = accountId === admin.id ? { ...admin, full_name:adminName } : records.customers.find(item => item.id === accountId);
  const application = records.applications.find(item => item.userId === accountId);
  const user = account && { ...account, role: application?.status === 'approved' ? 'vendor' : 'customer', is_active: application?.status !== 'suspended' };
  if (accountId === admin.id) user.role = 'admin';

  function save(collection, row) {
    const id = row.id || crypto.randomUUID();
    setRecords(current => {
      const existing = current[collection].some(item => item.id === id);
      const list = existing
        ? current[collection].map(item => item.id === id ? { ...item, ...row } : item)
        : [...current[collection], { ...row, id }];
      return { ...current, [collection]: list };
    });
    return id;
  }

  function remove(collection, id) {
    setRecords(current => ({ ...current, [collection]: current[collection].filter(item => item.id !== id) }));
  }

  function signIn(identity, password) {
    const key = identity.trim().toLowerCase();
    const match = key === admin.email && password === 'Preview123!' ? admin : records.customers.find(item =>
      (item.email.toLowerCase() === key || item.phone === key) && item.password === password);
    if (!match) return 'Check your email or mobile number and password.';
    if (match.is_active === false) return 'This preview account is blocked.';
    setAccountId(match.id);
    return '';
  }

  return <PreviewContext.Provider value={enabled ? {
    ...records, user, application, save, remove, signIn,
    signOut: () => setAccountId(null), preferences, updatePreferences, setAdminName,
  } : null}>{children}</PreviewContext.Provider>;
}

export function usePreview() {
  return useContext(PreviewContext);
}
