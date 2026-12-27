"use client";
import Link from 'next/link';
import { useState, useEffect, useCallback, memo } from 'react';

import api, { type ApiError } from '../api/axios';
import { Settings, Tag, Users, Bike, CheckCircle, XCircle, Plus, Trash2, FolderOpen, UserPlus, Clock, Shield, AlertTriangle, DollarSign, X, Timer, Wrench, BarChart3, FileText, Palette, Megaphone, MessageSquare, HelpCircle, Inbox, Send, Activity, Download, Database, MapPin, Terminal, ChevronDown } from 'lucide-react';
import { useToast } from '../components/useToast';
import TabErrorBoundary from '../components/TabErrorBoundary';
import { SkeletonTable } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import FleetOverview from '../components/FleetOverview';
import MaintenanceSchedule from '../components/MaintenanceSchedule';
import VehicleHealthCard from '../components/VehicleHealthCard';
import MaintenanceLogForm from '../components/MaintenanceLogForm';
import MaintenanceHistory from '../components/MaintenanceHistory';
import CommandCenter from '../components/admin/CommandCenter';
import ContentEditor from '../components/admin/ContentEditor';
import BrandingTab from '../components/admin/BrandingTab';
import AnnouncementManager from '../components/admin/AnnouncementManager';
import TemplateManager from '../components/admin/TemplateManager';
import FAQManager from '../components/admin/FAQManager';
import MessageInbox from '../components/admin/MessageInbox';
import CampaignManager from '../components/admin/CampaignManager';
import DisputeManager from '../components/admin/DisputeManager';
import SystemHealthTab from '../components/admin/SystemHealthTab';
import LogsViewer from '../components/admin/LogsViewer';
import CacheManager from '../components/admin/CacheManager';
import RateLimitManager from '../components/admin/RateLimitManager';
import ReportsTab from '../components/admin/ReportsTab';
import dynamic from 'next/dynamic';
const LiveFleetMap = dynamic(() => import('../components/LiveFleetMap'), {
  ssr: false,
  loading: () => <div className="skeleton rounded-2xl" style={{ height: 400 }} />,
});

import type { CSSProperties, FormEvent, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { Bike as BikeType, BikeCategory, BikePackage, Coupon, StoredUser, AdminFinance, AdminSettings } from '@/types';
import { maskIp } from '../lib/maskIp';

const TabButton = ({ active, onClick, icon: Icon, children }: { active: boolean; onClick: () => void; icon: LucideIcon; children: ReactNode }) => (
  <button onClick={onClick}
    className={`flex items-center px-4 py-3 min-h-11 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap snap-start ${
      active ? 'gradient-primary shadow-lg shadow-amber-500/25' : 'bg-[var(--accent-bg)] border border-[var(--accent-border)]'
    }`}
    style={active ? { color: 'black' } : { color: 'var(--accent-text)' }}
    aria-label={`Switch to ${children} tab`}
    aria-pressed={active}
    onMouseEnter={!active ? e => { e.currentTarget.style.background = 'var(--accent-bg)'; e.currentTarget.style.color = 'var(--accent-text)'; } : undefined}
    onMouseLeave={!active ? e => { e.currentTarget.style.background = ''; e.currentTarget.style.color = ''; } : undefined}>
    <Icon className="mr-2" size={16} /> {children}
  </button>
);

const StatCard = ({ label, value, colorStyle }: { label: string; value: ReactNode; colorStyle?: CSSProperties }) => (
  <div className="glass rounded-2xl p-5 border" style={{ borderColor: 'var(--border-base)' }}>
    <p className="text-xs uppercase tracking-wide mb-1" style={{ color: 'var(--text-muted)' }}>{label}</p>
    <p className="text-2xl font-bold" style={colorStyle}>{value}</p>
  </div>
);

/** Tabs hidden behind the Advanced toggle: server internals, not daily business. */
const ADVANCED_TABS = ['health', 'logs', 'cache', 'ratelimit'];

const AdminDashboard = () => {
  const { addToast } = useToast();
  const [settings, setSettings] = useState<AdminSettings>({ basePricePerHour: 200, packages: [] });
  const [bikes, setBikes] = useState<BikeType[]>([]);
  const [users, setUsers] = useState<StoredUser[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [categories, setCategories] = useState<BikeCategory[]>([]);
  const [activeTab, setActiveTab] = useState('dashboard');
  // Technical tabs live behind this toggle so the everyday owner never trips over them.
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loading, setLoading] = useState(true);
  const [newCoupon, setNewCoupon] = useState({ code: '', discountPercent: 10, maxUses: 0, expiresAt: '' });
  const [newCategory, setNewCategory] = useState('');
  const [fetchError, setFetchError] = useState('');
  const [walkIn, setWalkIn] = useState({ bikeId: '', startTime: '', endTime: '', customerName: '', customerPhone: '', customerNid: '', destination: '' });
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);
  const [finance, setFinance] = useState<AdminFinance | null>(null);
  const [financeLoading, setFinanceLoading] = useState(false);
  const [editingBike, setEditingBike] = useState<BikeType | null>(null);
  const [editPackages, setEditPackages] = useState<BikePackage[]>([]);
  const [editSaving, setEditSaving] = useState(false);
  const [selectedBikeId, setSelectedBikeId] = useState<string | null>(null);

  const fetchDashboard = useCallback(() => {
    setLoading(true);
    setFetchError('');
    Promise.allSettled([
      api.get('/dashboard/settings'),
      api.get('/dashboard/admin/bikes'),
      api.get('/dashboard/admin/users'),
      api.get('/coupons'),
      api.get('/dashboard/admin/categories'),
    ]).then(([settingsRes, bikesRes, usersRes, couponsRes, categoriesRes]) => {
      if (settingsRes.status === 'fulfilled') setSettings(settingsRes.value.data);
      if (bikesRes.status === 'fulfilled') {
        const d = bikesRes.value.data;
        setBikes(Array.isArray(d) ? d : (d?.bikes || []));
      }
      if (usersRes.status === 'fulfilled') {
        const d = usersRes.value.data;
        setUsers(Array.isArray(d) ? d : (d?.users || []));
      }
      if (couponsRes.status === 'fulfilled') setCoupons(couponsRes.value.data);
      if (categoriesRes.status === 'fulfilled') setCategories(categoriesRes.value.data);
      const failedCount = [settingsRes, bikesRes, usersRes, couponsRes, categoriesRes].filter(r => r.status === 'rejected').length;
      if (failedCount > 0) {
        addToast(`Failed to load ${failedCount} of 6 data sources`, 'error');
        if (failedCount >= 6) setFetchError('Failed to load dashboard data. Please try again.');
      }
    }).catch(() => {
      addToast('Failed to fetch data', 'error');
      setFetchError('Failed to load dashboard data. Please try again.');
    })
      .finally(() => setLoading(false));
  }, [addToast]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchDashboard(); }, [fetchDashboard]);

  const fetchFinance = useCallback(async () => {
    setFinanceLoading(true);
    try {
      const [overviewRes, fraudRes] = await Promise.allSettled([
        api.get('/financial/admin/overview'),
        api.get('/financial/admin/fraud-events?limit=10'),
      ]);
      setFinance({
        overview: overviewRes.status === 'fulfilled' ? overviewRes.value.data : null,
        fraudEvents: fraudRes.status === 'fulfilled' ? fraudRes.value.data : null,
      });
    } catch {
      addToast('Failed to load financial data', 'error');
    } finally {
      setFinanceLoading(false);
    }
  }, [addToast]);

  const handleUnlockBreaker = useCallback(async () => {
    try {
      await api.post('/financial/admin/circuit-breaker/unlock');
      addToast('Circuit breaker unlocked', 'success');
      fetchFinance();
    } catch { addToast('Failed to unlock', 'error'); }
  }, [addToast, fetchFinance]);

  const handleUpdateSettings = useCallback(async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    try {
      await api.put('/dashboard/admin/settings', settings);
      addToast('Settings updated!', 'success');
    } catch { addToast('Failed to update settings', 'error'); }
  }, [settings, addToast]);

  const toggleBikeVerification = useCallback(async (bikeId: string): Promise<void> => {
    const bike = bikes.find(b => b._id === bikeId);
    const action = bike?.isVerified ? 'unverify' : 'verify';
    if (!window.confirm(`${action === 'verify' ? 'Verify' : 'Unverify'} "${bike?.model ?? 'this bike'}"? ${action === 'unverify' ? 'It will disappear from the storefront.' : 'It will appear on the storefront.'}`)) return;
    try {
      await api.put(`/dashboard/admin/bikes/${bikeId}/verify`);
      setBikes(prev => prev.map(b => b._id === bikeId ? { ...b, isVerified: !b.isVerified } : b));
      addToast('Bike updated', 'success');
    } catch { addToast('Failed', 'error'); }
  }, [addToast, bikes]);

  const openEditPackages = useCallback((bike: BikeType): void => {
    setEditingBike(bike);
    setEditPackages(bike.packages ? bike.packages.map(p => ({ ...p })) : []);
  }, []);

  const saveEditPackages = useCallback(async () => {
    if (!editingBike) return;
    setEditSaving(true);
    try {
      const res = await api.put(`/dashboard/admin/bikes/${editingBike._id}`, {
        packages: editPackages
      });
      setBikes(prev => prev.map(b => b._id === editingBike._id ? res.data : b));
      setEditingBike(null);
      addToast('Pricing tiers updated', 'success');
    } catch { addToast('Failed to update tiers', 'error'); }
    finally { setEditSaving(false); }
  }, [editingBike, editPackages, addToast]);

  const addEditPackage = () => {
    setEditPackages(prev => [...prev, { label: '', minHours: 1, maxHours: null, hourlyRate: 0 }]);
  };
  const updateEditPackage = (index: number, field: string, value: string | number | null): void => {
    setEditPackages(prev => prev.map((p, i) => i === index ? { ...p, [field]: value } : p));
  };
  const removeEditPackage = (index: number): void => {
    setEditPackages(prev => prev.filter((_, i) => i !== index));
  };

  const toggleUserVerification = useCallback(async (userId: string): Promise<void> => {
    const user = users.find(u => (u._id ?? '') === userId);
    const action = user?.isVerified ? 'unverify' : 'verify';
    if (!window.confirm(`${action === 'verify' ? 'Verify' : 'Unverify'} "${user?.name || user?.email || 'this user'}"?`)) return;
    try {
      await api.put(`/dashboard/admin/users/${userId}/verify`);
      setUsers(prev => prev.map(u => u._id === userId ? { ...u, isVerified: !u.isVerified } : u));
      addToast('User updated', 'success');
    } catch { addToast('Failed', 'error'); }
  }, [addToast, users]);

  const handleCreateCoupon = useCallback(async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    try {
      const res = await api.post('/coupons', newCoupon);
      setCoupons(prev => [res.data, ...prev]);
      setNewCoupon({ code: '', discountPercent: 10, maxUses: 0, expiresAt: '' });
      addToast('Coupon created!', 'success');
    } catch (err) { const data = (err as ApiError).response?.data as { message?: string } | undefined; addToast(data?.message || 'Failed', 'error'); }
  }, [newCoupon, addToast]);

  const handleDeleteCoupon = useCallback(async (id: string): Promise<void> => {
    if (!window.confirm('Delete this coupon?')) return;
    try {
      await api.delete(`/coupons/${id}`);
      setCoupons(prev => prev.filter(c => c._id !== id));
      addToast('Deleted', 'success');
    } catch { addToast('Failed', 'error'); }
  }, [addToast]);

  const toggleCouponActive = useCallback(async (id: string, isActive?: boolean): Promise<void> => {
    try {
      await api.put(`/coupons/${id}`, { isActive: !isActive });
      setCoupons(prev => prev.map(c => c._id === id ? { ...c, isActive: !isActive } : c));
      addToast('Updated', 'success');
    } catch { addToast('Failed', 'error'); }
  }, [addToast]);

  const handleCreateCategory = useCallback(async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    try {
      const res = await api.post('/dashboard/admin/categories', { name: newCategory });
      setCategories(prev => [...prev, res.data]);
      setNewCategory('');
      addToast('Category added!', 'success');
    } catch (err) { const data = (err as ApiError).response?.data as { message?: string } | undefined; addToast(data?.message || 'Failed', 'error'); }
  }, [newCategory, addToast]);

  const handleDeleteCategory = useCallback(async (id: string): Promise<void> => {
    if (!window.confirm('Delete?')) return;
    try {
      await api.delete(`/dashboard/admin/categories/${id}`);
      setCategories(prev => prev.filter(c => c._id !== id));
      addToast('Deleted', 'success');
    } catch (err) { const data = (err as ApiError).response?.data as { message?: string } | undefined; addToast(data?.message || 'Failed', 'error'); }
  }, [addToast]);

  const toggleCategoryActive = useCallback(async (id: string, isActive?: boolean): Promise<void> => {
    try {
      const res = await api.put(`/dashboard/admin/categories/${id}`, { isActive: !isActive });
      setCategories(prev => prev.map(c => c._id === id ? res.data : c));
      addToast('Updated', 'success');
    } catch { addToast('Failed', 'error'); }
  }, [addToast]);

  const handleWalkIn = useCallback(async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setWalkInSubmitting(true);
    try {
      await api.post('/booking/walk-in', walkIn);
      addToast('Walk-in booking created!', 'success');
      setWalkIn({ bikeId: '', startTime: '', endTime: '', customerName: '', customerPhone: '', customerNid: '', destination: '' });
    } catch (err) {
      const data = (err as ApiError).response?.data as { message?: string } | undefined;
      addToast(data?.message || 'Failed to create walk-in booking', 'error');
    } finally {
      setWalkInSubmitting(false);
    }
  }, [walkIn, addToast]);

  if (loading) return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="skeleton h-8 rounded-lg w-48" />
      <div className="skeleton h-4 rounded-lg w-full max-w-96" />
      <SkeletonTable rows={4} cols={5} />
    </div>
  );

  if (fetchError) return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="text-center glass rounded-2xl p-8 max-w-md mx-auto">
        <p className="text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>{fetchError}</p>
        <button onClick={() => fetchDashboard()} className="btn-primary" aria-label="Retry loading dashboard">Try Again</button>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-1" style={{ color: 'var(--text-primary)' }}>Admin Dashboard</h1>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Manage your rental platform</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        <StatCard label="Total Vehicles" value={bikes.length} colorStyle={{ color: 'var(--info-text)' }} />
        <StatCard label="Users" value={users.length} colorStyle={{ color: 'var(--success-text)' }} />
        <StatCard label="Coupons" value={coupons.length} colorStyle={{ color: 'var(--warning-text)' }} />
        <StatCard label="Categories" value={categories.length} colorStyle={{ color: 'var(--purple-text)' }} />
      </div>

      <div className="flex gap-2 mb-8 overflow-x-auto pb-2 scrollbar-thin flex-nowrap snap-x">
        <TabButton active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={BarChart3}>Command Center</TabButton>
        <TabButton active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} icon={Settings}>Settings</TabButton>
        <TabButton active={activeTab === 'bikes'} onClick={() => setActiveTab('bikes')} icon={Bike}>Bikes</TabButton>
        <TabButton active={activeTab === 'users'} onClick={() => setActiveTab('users')} icon={Users}>Users</TabButton>
        <TabButton active={activeTab === 'coupons'} onClick={() => setActiveTab('coupons')} icon={Tag}>Coupons</TabButton>
        <TabButton active={activeTab === 'categories'} onClick={() => setActiveTab('categories')} icon={FolderOpen}>Categories</TabButton>
        <TabButton active={activeTab === 'walkin'} onClick={() => setActiveTab('walkin')} icon={UserPlus}>Walk-in</TabButton>
        <TabButton active={activeTab === 'finance'} onClick={() => { setActiveTab('finance'); if (!finance) fetchFinance(); }} icon={Shield}>Finance</TabButton>
        <TabButton active={activeTab === 'maintenance'} onClick={() => setActiveTab('maintenance')} icon={Wrench}>Maintenance</TabButton>
        <TabButton active={activeTab === 'content'} onClick={() => setActiveTab('content')} icon={FileText}>Content</TabButton>
        <TabButton active={activeTab === 'branding'} onClick={() => setActiveTab('branding')} icon={Palette}>Branding</TabButton>
        <TabButton active={activeTab === 'announcements'} onClick={() => setActiveTab('announcements')} icon={Megaphone}>Announcements</TabButton>
        <TabButton active={activeTab === 'templates'} onClick={() => setActiveTab('templates')} icon={MessageSquare}>Templates</TabButton>
        <TabButton active={activeTab === 'faq'} onClick={() => setActiveTab('faq')} icon={HelpCircle}>FAQ</TabButton>
        <TabButton active={activeTab === 'messages'} onClick={() => setActiveTab('messages')} icon={Inbox}>Messages</TabButton>
        <TabButton active={activeTab === 'campaigns'} onClick={() => setActiveTab('campaigns')} icon={Send}>Campaigns</TabButton>
        <TabButton active={activeTab === 'disputes'} onClick={() => setActiveTab('disputes')} icon={AlertTriangle}>Disputes</TabButton>
        <button onClick={() => setShowAdvanced(v => !v)}
          className="flex items-center px-4 py-3 min-h-11 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap snap-start border border-dashed"
          style={{
            color: ADVANCED_TABS.includes(activeTab) ? 'white' : 'var(--text-secondary)',
            borderColor: 'var(--border-base)',
            background: ADVANCED_TABS.includes(activeTab) ? 'var(--accent-bg)' : 'transparent',
          }}
          aria-label="Toggle advanced technical tabs" aria-expanded={showAdvanced}>
          <Terminal className="mr-2" size={16} /> Advanced
          <ChevronDown className="ml-1 transition-transform" size={14} style={{ transform: showAdvanced ? 'rotate(180deg)' : 'none' }} />
        </button>
        {showAdvanced && (<>
          <TabButton active={activeTab === 'health'} onClick={() => setActiveTab('health')} icon={Activity}>System</TabButton>
          <TabButton active={activeTab === 'logs'} onClick={() => setActiveTab('logs')} icon={FileText}>Logs</TabButton>
          <TabButton active={activeTab === 'cache'} onClick={() => setActiveTab('cache')} icon={Database}>Cache</TabButton>
          <TabButton active={activeTab === 'ratelimit'} onClick={() => setActiveTab('ratelimit')} icon={Shield}>Rate Limits</TabButton>
        </>)}
        <TabButton active={activeTab === 'tracking'} onClick={() => setActiveTab('tracking')} icon={MapPin}>Tracking</TabButton>
        <TabButton active={activeTab === 'reports'} onClick={() => setActiveTab('reports')} icon={Download}>Reports</TabButton>
      </div>

      {activeTab === 'dashboard' && (
        <CommandCenter onNavigate={(tab) => { if (ADVANCED_TABS.includes(tab)) setShowAdvanced(true); setActiveTab(tab); }} stats={{ bikes: bikes.length, users: users.length, coupons: coupons.length, categories: categories.length }} />
      )}

      {activeTab === 'settings' && (
        <div className="space-y-6 max-w-2xl">
          <div className="glass p-6 rounded-2xl">
            <h2 className="text-lg font-bold mb-4" style={{ color: 'var(--text-primary)' }}>Global Pricing</h2>
            <form onSubmit={handleUpdateSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5 uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>Base Price Per Hour (TK)</label>
                <input type="number" min="1" value={settings.basePricePerHour} onChange={e => setSettings({...settings, basePricePerHour: Math.max(1, Number(e.target.value) || 1)})} className="input-dark" aria-label="Base Price Per Hour (TK)" />
              </div>
              <button type="submit" className="btn-primary" aria-label="Save settings">Save Changes</button>
            </form>
          </div>

          <div className="glass p-6 rounded-2xl">
            <h3 className="font-bold mb-4" style={{ color: 'var(--text-primary)' }}>Business Rules</h3>
            <div className="space-y-4 text-sm">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide mb-2" style={{ color: 'var(--text-secondary)' }}>Booking Rules</p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded-lg" style={{ background: 'var(--bg-tertiary)' }}>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Min Hours</span>
                    <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{settings.businessRules?.booking?.minHours || 1}</p>
                  </div>
                  <div className="p-2 rounded-lg" style={{ background: 'var(--bg-tertiary)' }}>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Max Hours</span>
                    <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{settings.businessRules?.booking?.maxHours || 720}</p>
                  </div>
                  <div className="p-2 rounded-lg" style={{ background: 'var(--bg-tertiary)' }}>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Buffer (min)</span>
                    <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{settings.businessRules?.booking?.bufferMinutes || 30}</p>
                  </div>
                  <div className="p-2 rounded-lg" style={{ background: 'var(--bg-tertiary)' }}>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Min Start (min)</span>
                    <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{settings.businessRules?.booking?.minStartMinutes || 10}</p>
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium uppercase tracking-wide mb-2" style={{ color: 'var(--text-secondary)' }}>Payment Rules</p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded-lg" style={{ background: 'var(--bg-tertiary)' }}>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Advance ≤24h</span>
                    <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{settings.businessRules?.payment?.advancePercentShort || 50}%</p>
                  </div>
                  <div className="p-2 rounded-lg" style={{ background: 'var(--bg-tertiary)' }}>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Advance &gt;24h</span>
                    <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{settings.businessRules?.payment?.advancePercentLong || 30}%</p>
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium uppercase tracking-wide mb-2" style={{ color: 'var(--text-secondary)' }}>Cancellation Refunds</p>
                <div className="space-y-1">
                  {[
                    { label: '24h+', val: settings.businessRules?.cancellation?.fullRefundHours || 24 },
                    { label: '12-24h', val: settings.businessRules?.cancellation?.partialRefundPercent || 50 },
                    { label: '&lt;12h', val: settings.businessRules?.cancellation?.noRefundHours || 12 },
                  ].map(r => (
                    <div key={r.label} className="flex justify-between px-2 py-1 rounded-lg text-xs" style={{ background: 'var(--bg-tertiary)' }}>
                      <span style={{ color: 'var(--text-muted)' }}>{r.label}</span>
                      <span style={{ color: 'var(--text-primary)' }}>{r.val}{r.label === '24h+' ? 'h for full refund' : '% refund'}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium uppercase tracking-wide mb-2" style={{ color: 'var(--text-secondary)' }}>Fines</p>
                <div className="space-y-1">
                  {(settings.businessRules?.fines || []).map((fine, i) => (
                    <div key={i} className="flex justify-between px-2 py-1 rounded-lg text-xs" style={{ background: 'var(--bg-tertiary)' }}>
                      <span style={{ color: 'var(--text-primary)' }}>{fine.name}</span>
                      <span style={{ color: 'var(--warning-text)' }}>{fine.amount} TK</span>
                    </div>
                  ))}
                  {(!settings.businessRules?.fines || settings.businessRules.fines.length === 0) && (
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>No fines configured</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'bikes' && (
        bikes.length === 0 ? (
          <EmptyState
            icon={Bike}
            title="No vehicles yet"
            description="No vehicles have been added to the platform yet."
          />
        ) : (
          <>
            <div className="md:hidden space-y-3 p-4">
              {bikes.map(bike => (
                <div key={bike._id} className="glass rounded-xl p-4 space-y-2">
                  <div className="flex justify-between items-start">
                    <span className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>{bike.model}</span>
                    <span className="px-2.5 py-1 rounded-lg text-xs font-medium border"
                      style={{
                        background: bike.availability ? 'var(--success-bg)' : 'var(--danger-bg)',
                        color: bike.availability ? 'var(--success-text)' : 'var(--danger-text)',
                        borderColor: bike.availability ? 'var(--success-border)' : 'var(--danger-border)',
                      }}>
                      {bike.availability ? 'Active' : 'Booked'}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm" style={{ color: 'var(--text-secondary)' }}>
                    <span>{(typeof bike.category === 'string' ? undefined : bike.category?.name) || 'N/A'}</span>
                    <span className="font-medium" style={{ color: 'var(--text-primary)' }}>{bike.pricePerHour} TK</span>
                  </div>
                  <div className="pt-1">
                    <button onClick={() => toggleBikeVerification(bike._id)}
                      className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs font-medium border transition-all"
                      style={{
                        background: bike.isVerified ? 'var(--warning-bg)' : 'var(--success-bg)',
                        color: bike.isVerified ? 'var(--warning-text)' : 'var(--success-text)',
                        borderColor: bike.isVerified ? 'var(--warning-border)' : 'var(--success-border)',
                      }} aria-label="Toggle bike verification">
                      {bike.isVerified ? 'Unverify' : 'Verify'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden md:block glass rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b" style={{ borderColor: 'var(--border-base)' }}>
                  <tr>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Vehicle</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Category</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Renter</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Price</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Status</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {bikes.map(bike => (
                    <tr key={bike._id} className="border-b transition-colors"
                      style={{ borderColor: 'var(--border-base)' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'var(--hover-bg)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = ''; }}>
                      <td className="p-4 font-medium" style={{ color: 'var(--text-primary)' }}>{bike.model}</td>
                      <td className="p-4" style={{ color: 'var(--text-secondary)' }}>{(typeof bike.category === 'string' ? undefined : bike.category?.name) || 'N/A'}</td>
                      <td className="p-4" style={{ color: 'var(--text-secondary)' }}>{typeof bike.renter === 'string' ? undefined : bike.renter?.name}</td>
                      <td className="p-4 font-medium" style={{ color: 'var(--text-primary)' }}>{bike.pricePerHour} TK</td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-medium border"
                          style={{
                            background: bike.availability ? 'var(--success-bg)' : 'var(--danger-bg)',
                            color: bike.availability ? 'var(--success-text)' : 'var(--danger-text)',
                            borderColor: bike.availability ? 'var(--success-border)' : 'var(--danger-border)',
                          }}>
                          {bike.availability ? 'Active' : 'Booked'}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex gap-2">
                          <button onClick={() => openEditPackages(bike)}
                            className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs font-medium border transition-all"
                            style={{ background: 'var(--accent-bg)', color: 'var(--accent-text)', borderColor: 'var(--accent-border)' }}
                            aria-label="Edit pricing tiers">
                            <Timer size={12} />
                          </button>
                          <button onClick={() => toggleBikeVerification(bike._id)}
                            className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs font-medium border transition-all"
                            style={{
                              background: bike.isVerified ? 'var(--warning-bg)' : 'var(--success-bg)',
                              color: bike.isVerified ? 'var(--warning-text)' : 'var(--success-text)',
                              borderColor: bike.isVerified ? 'var(--warning-border)' : 'var(--success-border)',
                            }} aria-label="Toggle bike verification">
                            {bike.isVerified ? 'Unverify' : 'Verify'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      )}

      {activeTab === 'users' && (
        users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No users yet"
            description="No users have registered yet."
          />
        ) : (
          <>
            <div className="md:hidden space-y-3 p-4">
              {users.map(user => (
                <div key={user._id} className="glass rounded-xl p-4 space-y-2">
                  <div className="flex justify-between items-start">
                    <span className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>{user.name}</span>
                    <span
                      className="px-2.5 py-1 rounded-lg text-xs font-medium border"
                      style={{
                        background: user.role === 'Admin' ? 'var(--purple-bg)' : user.role === 'Renter' ? 'var(--info-bg)' : 'var(--hover-bg)',
                        color: user.role === 'Admin' ? 'var(--purple-text)' : user.role === 'Renter' ? 'var(--info-text)' : 'var(--text-secondary)',
                        borderColor: user.role === 'Admin' ? 'var(--purple-border)' : user.role === 'Renter' ? 'var(--info-border)' : 'var(--border-base)',
                      }}>
                      {user.role}
                    </span>
                  </div>
                  <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>{user.email}</div>
                  <div className="flex justify-between items-center pt-1">
                    <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>{user.phoneNumber}</span>
                    <button onClick={() => toggleUserVerification(user._id ?? '')}
                      className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs font-medium border transition-all"
                      style={{
                        background: user.isVerified ? 'var(--warning-bg)' : 'var(--success-bg)',
                        color: user.isVerified ? 'var(--warning-text)' : 'var(--success-text)',
                        borderColor: user.isVerified ? 'var(--warning-border)' : 'var(--success-border)',
                      }} aria-label="Toggle user verification">
                      {user.isVerified ? <><XCircle size={14} className="inline mr-1" />Unverify</> : <><CheckCircle size={14} className="inline mr-1" />Verify</>}
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden md:block glass rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b" style={{ borderColor: 'var(--border-base)' }}>
                  <tr>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Name</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Email</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Role</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Phone</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(user => (
                    <tr key={user._id} className="border-b transition-colors"
                      style={{ borderColor: 'var(--border-base)' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'var(--hover-bg)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = ''; }}>
                      <td className="p-4 font-medium" style={{ color: 'var(--text-primary)' }}>{user.name}</td>
                      <td className="p-4" style={{ color: 'var(--text-secondary)' }}>{user.email}</td>
                      <td className="p-4">
                        <span
                          className="px-2.5 py-1 rounded-lg text-xs font-medium border"
                          style={{
                            background: user.role === 'Admin' ? 'var(--purple-bg)' : user.role === 'Renter' ? 'var(--info-bg)' : 'var(--hover-bg)',
                            color: user.role === 'Admin' ? 'var(--purple-text)' : user.role === 'Renter' ? 'var(--info-text)' : 'var(--text-secondary)',
                            borderColor: user.role === 'Admin' ? 'var(--purple-border)' : user.role === 'Renter' ? 'var(--info-border)' : 'var(--border-base)',
                          }}>
                          {user.role}
                        </span>
                      </td>
                      <td className="p-4" style={{ color: 'var(--text-secondary)' }}>{user.phoneNumber}</td>
                      <td className="p-4">
                        <button onClick={() => toggleUserVerification(user._id ?? '')}
                          className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs font-medium border transition-all"
                          style={{
                            background: user.isVerified ? 'var(--warning-bg)' : 'var(--success-bg)',
                            color: user.isVerified ? 'var(--warning-text)' : 'var(--success-text)',
                            borderColor: user.isVerified ? 'var(--warning-border)' : 'var(--success-border)',
                          }} aria-label="Toggle user verification">
                          {user.isVerified ? <><XCircle size={14} className="inline mr-1" />Unverify</> : <><CheckCircle size={14} className="inline mr-1" />Verify</>}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      )}

      {activeTab === 'coupons' && (
        <div className="space-y-6">
          <div className="glass p-6 rounded-2xl max-w-xl">
            <h2 className="text-lg font-bold mb-4" style={{ color: 'var(--text-primary)' }}>Create Coupon</h2>
            <form onSubmit={handleCreateCoupon} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="text" value={newCoupon.code} onChange={e => setNewCoupon({...newCoupon, code: e.target.value.toUpperCase()})} placeholder="CODE" className="input-dark text-sm" required aria-label="Coupon code" />
                <input type="number" value={newCoupon.discountPercent} onChange={e => setNewCoupon({...newCoupon, discountPercent: parseInt(e.target.value, 10) || 0})} min="1" max="100" placeholder="Discount %" className="input-dark text-sm" required aria-label="Discount percentage" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="number" value={newCoupon.maxUses} onChange={e => setNewCoupon({...newCoupon, maxUses: parseInt(e.target.value, 10) || 0})} min="0" placeholder="Max uses (0=unlimited)" className="input-dark text-sm" aria-label="Maximum coupon uses" />
                <input type="datetime-local" value={newCoupon.expiresAt} onChange={e => setNewCoupon({...newCoupon, expiresAt: e.target.value})} className="input-dark text-sm" aria-label="Coupon expiration date" />
              </div>
              <button type="submit" className="btn-primary !py-2.5 text-sm" aria-label="Create coupon"><Plus size={16} className="inline mr-1" /> Create</button>
            </form>
          </div>
          <>
          {coupons.length === 0 ? (
            <EmptyState
              icon={Tag}
              title="No coupons yet"
              description="Create your first coupon to offer discounts."
            />
          ) : (
            <>
            <div className="md:hidden space-y-3 p-4">
              {coupons.map(c => (
                <div key={c._id} className="glass rounded-xl p-4 space-y-2">
                  <div className="flex justify-between items-start">
                    <span className="font-mono font-bold" style={{ color: 'var(--text-primary)' }}>{c.code}</span>
                    <span className="px-2.5 py-1 rounded-lg text-xs font-medium border"
                      style={{
                        background: c.isActive ? 'var(--success-bg)' : 'var(--danger-bg)',
                        color: c.isActive ? 'var(--success-text)' : 'var(--danger-text)',
                        borderColor: c.isActive ? 'var(--success-border)' : 'var(--danger-border)',
                      }}>
                      {c.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm" style={{ color: 'var(--text-secondary)' }}>
                    <span>{c.discountPercent}% off</span>
                    <span>{c.usedCount}{(c.maxUses ?? 0) > 0 ? `/${c.maxUses}` : ''} uses</span>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button onClick={() => toggleCouponActive(c._id ?? '', c.isActive)}
                      className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs font-medium border"
                      style={{
                        background: c.isActive ? 'var(--warning-bg)' : 'var(--success-bg)',
                        color: c.isActive ? 'var(--warning-text)' : 'var(--success-text)',
                        borderColor: c.isActive ? 'var(--warning-border)' : 'var(--success-border)',
                      }} aria-label="Toggle coupon active status">
                      {c.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button onClick={() => handleDeleteCoupon(c._id)}
                      className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs border"
                      style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', borderColor: 'var(--danger-border)' }} aria-label="Delete coupon">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden md:block glass rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b" style={{ borderColor: 'var(--border-base)' }}>
                  <tr>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Code</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Discount</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Uses</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Status</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Expires</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {coupons.map(c => (
                    <tr key={c._id} className="border-b transition-colors"
                      style={{ borderColor: 'var(--border-base)' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'var(--hover-bg)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = ''; }}>
                      <td className="p-4 font-mono font-bold" style={{ color: 'var(--text-primary)' }}>{c.code}</td>
                      <td className="p-4" style={{ color: 'var(--text-secondary)' }}>{c.discountPercent}%</td>
                      <td className="p-4" style={{ color: 'var(--text-secondary)' }}>{c.usedCount}{(c.maxUses ?? 0) > 0 ? `/${c.maxUses}` : ''}</td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-medium border"
                          style={{
                            background: c.isActive ? 'var(--success-bg)' : 'var(--danger-bg)',
                            color: c.isActive ? 'var(--success-text)' : 'var(--danger-text)',
                            borderColor: c.isActive ? 'var(--success-border)' : 'var(--danger-border)',
                          }}>
                          {c.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="p-4" style={{ color: 'var(--text-muted)' }}>{c.expiresAt ? new Date(c.expiresAt).toLocaleDateString() : 'Never'}</td>
                      <td className="p-4 space-x-2">
                        <button onClick={() => toggleCouponActive(c._id ?? '', c.isActive)}
                          className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs font-medium border"
                          style={{
                            background: c.isActive ? 'var(--warning-bg)' : 'var(--success-bg)',
                            color: c.isActive ? 'var(--warning-text)' : 'var(--success-text)',
                            borderColor: c.isActive ? 'var(--warning-border)' : 'var(--success-border)',
                          }} aria-label="Toggle coupon active status">
                          {c.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        <button onClick={() => handleDeleteCoupon(c._id)}
                          className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs border"
                          style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', borderColor: 'var(--danger-border)' }} aria-label="Delete coupon">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
          </>
        </div>
      )}

      {activeTab === 'categories' && (
        <div className="space-y-6">
          <div className="glass p-6 rounded-2xl max-w-xl">
            <h2 className="text-lg font-bold mb-4" style={{ color: 'var(--text-primary)' }}>Add Category</h2>
            <form onSubmit={handleCreateCategory} className="flex gap-3">
              <input type="text" value={newCategory} onChange={e => setNewCategory(e.target.value)} placeholder="e.g. Microbus" className="input-dark flex-1 text-sm" required aria-label="e.g. Microbus" />
              <button type="submit" className="btn-primary !py-2.5 text-sm"><Plus size={16} className="inline mr-1" /> Add</button>
            </form>
          </div>
          <>
          {categories.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="No categories yet"
              description="Add categories to organize your vehicles."
            />
          ) : (
            <>
            <div className="md:hidden space-y-3 p-4">
              {categories.map(cat => (
                <div key={cat._id} className="glass rounded-xl p-4 space-y-2">
                  <div className="flex justify-between items-start">
                    <span className="font-medium" style={{ color: 'var(--text-primary)' }}>{cat.name}</span>
                    <span className="px-2.5 py-1 rounded-lg text-xs font-medium border"
                      style={{
                        background: cat.isActive ? 'var(--success-bg)' : 'var(--danger-bg)',
                        color: cat.isActive ? 'var(--success-text)' : 'var(--danger-text)',
                        borderColor: cat.isActive ? 'var(--success-border)' : 'var(--danger-border)',
                      }}>
                      {cat.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="text-sm" style={{ color: 'var(--text-muted)' }}>{cat.slug}</div>
                  <div className="flex gap-2 pt-1">
                    <button onClick={() => toggleCategoryActive(cat._id ?? '', cat.isActive)}
                      className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs font-medium border"
                      style={{
                        background: cat.isActive ? 'var(--warning-bg)' : 'var(--success-bg)',
                        color: cat.isActive ? 'var(--warning-text)' : 'var(--success-text)',
                        borderColor: cat.isActive ? 'var(--warning-border)' : 'var(--success-border)',
                      }} aria-label="Toggle category active status">
                      {cat.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button onClick={() => handleDeleteCategory(cat._id ?? '')}
                      className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs border"
                      style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', borderColor: 'var(--danger-border)' }} aria-label="Delete category">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden md:block glass rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b" style={{ borderColor: 'var(--border-base)' }}>
                  <tr>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Name</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Slug</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Status</th>
                    <th className="p-4 font-medium" style={{ color: 'var(--text-secondary)' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map(cat => (
                    <tr key={cat._id} className="border-b transition-colors"
                      style={{ borderColor: 'var(--border-base)' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'var(--hover-bg)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = ''; }}>
                      <td className="p-4 font-medium" style={{ color: 'var(--text-primary)' }}>{cat.name}</td>
                      <td className="p-4" style={{ color: 'var(--text-muted)' }}>{cat.slug}</td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-medium border"
                          style={{
                            background: cat.isActive ? 'var(--success-bg)' : 'var(--danger-bg)',
                            color: cat.isActive ? 'var(--success-text)' : 'var(--danger-text)',
                            borderColor: cat.isActive ? 'var(--success-border)' : 'var(--danger-border)',
                          }}>
                          {cat.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="p-4 space-x-2">
                        <button onClick={() => toggleCategoryActive(cat._id ?? '', cat.isActive)}
                          className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs font-medium border"
                          style={{
                            background: cat.isActive ? 'var(--warning-bg)' : 'var(--success-bg)',
                            color: cat.isActive ? 'var(--warning-text)' : 'var(--success-text)',
                            borderColor: cat.isActive ? 'var(--warning-border)' : 'var(--success-border)',
                          }} aria-label="Toggle category active status">
                          {cat.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        <button onClick={() => handleDeleteCategory(cat._id ?? '')}
                          className="px-3 py-2.5 min-h-11 min-w-11 flex items-center justify-center rounded-lg text-xs border"
                          style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', borderColor: 'var(--danger-border)' }} aria-label="Delete category">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
          </>
        </div>
      )}

      {activeTab === 'walkin' && (
        <div className="glass p-6 rounded-2xl max-w-xl">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <UserPlus size={20} /> Walk-in Booking
          </h2>
          <p className="text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>Create a booking for a walk-in customer. Payment is collected in cash at the counter.</p>
          <form onSubmit={handleWalkIn} className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1.5 uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>Vehicle</label>
              <select value={walkIn.bikeId} onChange={e => setWalkIn({...walkIn, bikeId: e.target.value})} className="input-dark text-sm" required aria-label="Vehicle">
                <option value="">Select a vehicle</option>
                {bikes.filter(b => b.availability).map(bike => (
                  <option key={bike._id} value={bike._id} style={{ background: 'var(--bg-surface)' }}>{bike.model} ({bike.brand}) — {bike.pricePerHour} TK/hr</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1.5 uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
                  <Clock size={12} className="inline mr-1" /> Start Time
                </label>
                <input type="datetime-local" value={walkIn.startTime} onChange={e => setWalkIn({...walkIn, startTime: e.target.value})} className="input-dark text-sm" required aria-label="Enter name" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5 uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
                  <Clock size={12} className="inline mr-1" /> End Time
                </label>
                <input type="datetime-local" value={walkIn.endTime} onChange={e => setWalkIn({...walkIn, endTime: e.target.value})} className="input-dark text-sm" required aria-label="Enter name" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5 uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>Customer Name</label>
              <input type="text" value={walkIn.customerName} onChange={e => setWalkIn({...walkIn, customerName: e.target.value})} placeholder="Full name" className="input-dark text-sm" required aria-label="Full name" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1.5 uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>Phone</label>
                <input type="tel" value={walkIn.customerPhone} onChange={e => setWalkIn({...walkIn, customerPhone: e.target.value})} placeholder="01XXXXXXXXX" className="input-dark text-sm" required aria-label="01XXXXXXXXX" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5 uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>NID Number</label>
                <input type="text" value={walkIn.customerNid} onChange={e => setWalkIn({...walkIn, customerNid: e.target.value})} placeholder="National ID" className="input-dark text-sm" required aria-label="National ID" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5 uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>Destination</label>
              <input type="text" value={walkIn.destination} onChange={e => setWalkIn({...walkIn, destination: e.target.value})} placeholder="e.g. Cox's Bazar Beach" className="input-dark text-sm" aria-label="e.g. Cox's Bazar Beach" />
            </div>
            <button type="submit" disabled={walkInSubmitting || !walkIn.bikeId} className="btn-primary flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed">
              {walkInSubmitting ? <><Clock size={16} className="mr-2 animate-spin" /> Creating...</> : <><UserPlus size={16} className="mr-2" /> Create Walk-in Booking</>}
            </button>
          </form>
        </div>
      )}

      {activeTab === 'finance' && (
        financeLoading ? (
          <div className="space-y-4">
            <SkeletonTable rows={3} cols={4} />
          </div>
        ) : finance?.overview ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Today Revenue" value={`${finance.overview.today.revenue.toLocaleString()} TK`} colorStyle={{ color: 'var(--success-text)' }} />
              <StatCard label="Today Bookings" value={finance.overview.today.bookings} colorStyle={{ color: 'var(--text-primary)' }} />
              <StatCard label="Week Revenue" value={`${finance.overview.week.revenue.toLocaleString()} TK`} colorStyle={{ color: 'var(--info-text)' }} />
              <StatCard label="Fraud Events" value={finance.overview.fraudEventsToday} colorStyle={{ color: finance.overview.fraudEventsToday > 0 ? 'var(--danger-text)' : 'var(--text-secondary)' }} />
            </div>

            <Link href="/analytics" className="flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-all glass hover:opacity-80" style={{ color: 'var(--accent-text)' }}>
              <BarChart3 size={16} /> View Full Analytics Dashboard →
            </Link>

            <div className="glass p-6 rounded-2xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <AlertTriangle size={18} className="text-amber-500" /> Refund Safety Switch
                </h3>
                {finance.overview.circuitBreaker.isTripped && (
                  <button onClick={handleUnlockBreaker} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors" aria-label="Reset refund safety switch" >
                    Reset Safety Switch
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs uppercase">Status</p>
                  <p className="font-semibold" style={{ color: finance.overview.circuitBreaker.isTripped ? 'var(--danger-text)' : 'var(--success-text)' }}>
                    {finance.overview.circuitBreaker.isTripped ? 'Paused' : 'On'}
                  </p>
                </div>
                <div>
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs uppercase">Today Refunded</p>
                  <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{finance.overview.circuitBreaker.totalRefunded.toLocaleString()} TK</p>
                </div>
                <div>
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs uppercase">Refund Limit Left</p>
                  <p className="font-semibold" style={{ color: finance.overview.circuitBreaker.remaining < 10000 ? 'var(--warning-text)' : 'var(--text-primary)' }}>{finance.overview.circuitBreaker.remaining.toLocaleString()} TK</p>
                </div>
                <div>
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs uppercase">Refund Count</p>
                  <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{finance.overview.circuitBreaker.refundCount}</p>
                </div>
              </div>
            </div>

            {(finance.fraudEvents?.events?.length ?? 0) > 0 && (
              <div className="glass p-6 rounded-2xl">
                <h3 className="font-bold mb-4 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <AlertTriangle size={18} className="text-red-400" /> Recent Fraud Events
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-base)' }}>
                        <th className="text-left py-2 px-3 text-xs uppercase" style={{ color: 'var(--text-muted)' }}>Time</th>
                        <th className="text-left py-2 px-3 text-xs uppercase" style={{ color: 'var(--text-muted)' }}>Type</th>
                        <th className="text-left py-2 px-3 text-xs uppercase" style={{ color: 'var(--text-muted)' }}>IP</th>
                        <th className="text-left py-2 px-3 text-xs uppercase" style={{ color: 'var(--text-muted)' }}>Severity</th>
                        <th className="text-left py-2 px-3 text-xs uppercase" style={{ color: 'var(--text-muted)' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(finance.fraudEvents?.events ?? []).map(ev => (
                        <tr key={ev._id} style={{ borderBottom: '1px solid var(--border-base)' }}>
                          <td className="py-2 px-3" style={{ color: 'var(--text-secondary)' }}>{new Date(ev.createdAt ?? '').toLocaleString()}</td>
                          <td className="py-2 px-3" style={{ color: 'var(--text-primary)' }}>{String(ev.eventType ?? '').replace(/_/g, ' ')}</td>
                          <td className="py-2 px-3 font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>{maskIp(ev.ip)}</td>
                          <td className="py-2 px-3">
                            <span className="px-2 py-0.5 rounded text-xs font-medium" style={{
                              background: ev.severity === 'critical' ? 'var(--danger-bg)' : ev.severity === 'high' ? 'var(--warning-bg)' : 'var(--info-bg)',
                              color: ev.severity === 'critical' ? 'var(--danger-text)' : ev.severity === 'high' ? 'var(--warning-text)' : 'var(--info-text)',
                            }}>{ev.severity}</span>
                          </td>
                          <td className="py-2 px-3" style={{ color: 'var(--text-secondary)' }}>{ev.actionTaken}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <EmptyState icon={DollarSign} title="No financial data" description="Financial overview will appear after the first booking." />
        )
      )}

      {editingBike && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4" onClick={() => setEditingBike(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative glass rounded-2xl p-6 w-full max-w-lg max-h-[85dvh] overflow-y-auto animate-slideIn" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>Edit Pricing Tiers — {editingBike.model}</h3>
              <button onClick={() => setEditingBike(null)} className="p-2 rounded-lg hover:opacity-80" style={{ color: 'var(--text-muted)' }} aria-label="Close pricing tiers modal">
                <X size={18} />
              </button>
            </div>

            <p className="text-xs mb-4" style={{ color: 'var(--text-muted)' }}>
              Define pricing tiers by hour range. Min floor: 150 TK/hr.
            </p>

            <div className="space-y-3 mb-5">
              {editPackages.map((tier, i) => (
                <div key={i} className="flex gap-2 items-start p-3 rounded-xl border" style={{ borderColor: 'var(--border-base)', background: 'var(--card-bg)' }}>
                  <input type="text" placeholder="Label (e.g. 1-2 Hours)" value={tier.label}
                    onChange={e => updateEditPackage(i, 'label', e.target.value)}
                    className="input-dark !py-1.5 !px-2.5 text-xs flex-1"  aria-label="Label (e.g. 1-2 Hours)"/>
                  <input type="number" placeholder="Min H" min="1" value={tier.minHours}
                    onChange={e => updateEditPackage(i, 'minHours', Number(e.target.value) || 1)}
                    className="input-dark !py-1.5 !px-2.5 text-xs w-16"  aria-label="Min H"/>
                  <input type="number" placeholder="Max H" min="0" value={tier.maxHours ?? ''}
                    onChange={e => updateEditPackage(i, 'maxHours', e.target.value === '' ? null : Number(e.target.value))}
                    className="input-dark !py-1.5 !px-2.5 text-xs w-16"  aria-label="Max H"/>
                  <input type="number" placeholder="Rate" min="0" value={tier.hourlyRate}
                    onChange={e => updateEditPackage(i, 'hourlyRate', Number(e.target.value) || 0)}
                    className="input-dark !py-1.5 !px-2.5 text-xs w-20"  aria-label="Rate"/>
                   <button type="button" onClick={() => removeEditPackage(i)}
                    className="p-1.5 rounded-lg hover:opacity-80" style={{ color: 'var(--danger-text)' }}
                    aria-label="Remove pricing tier">
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>

            <button type="button" onClick={addEditPackage}
              className="w-full py-2.5 rounded-xl border-2 border-dashed text-xs font-medium mb-4 transition-all hover:opacity-80"
              style={{ borderColor: 'var(--border-base)', color: 'var(--text-muted)' }}
              aria-label="Add pricing tier">
              + Add Tier
            </button>

            <div className="flex gap-3">
              <button onClick={() => setEditingBike(null)} className="flex-1 py-3 rounded-xl text-sm font-medium border transition-all" style={{ borderColor: 'var(--border-base)', color: 'var(--text-secondary)' }}
                aria-label="Cancel editing pricing tiers">
                Cancel
              </button>
              <button onClick={saveEditPackages} disabled={editSaving} className="flex-1 btn-primary flex items-center justify-center"
                aria-label="Save pricing tiers">
                {editSaving ? 'Saving...' : 'Save Tiers'}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'maintenance' && (
        <div className="space-y-6">
          <FleetOverview bikes={bikes} />
          <MaintenanceSchedule bikes={bikes} />

          <div className="glass rounded-2xl p-6 border" style={{ borderColor: 'var(--border-base)' }}>
            <h3 className="font-bold mb-4" style={{ color: 'var(--text-primary)' }}>All Vehicle Health</h3>
            {bikes.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No vehicles to display health status</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {bikes.map(bike => (
                  <VehicleHealthCard key={bike._id} bike={bike} />
                ))}
              </div>
            )}
          </div>

          {bikes.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <label className="text-xs font-medium uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>Select Vehicle for Maintenance Log</label>
                <select value={selectedBikeId || ''} onChange={e => setSelectedBikeId(e.target.value)} className="input-dark !py-1.5 !px-2.5 text-xs" aria-label="Vehicle for Maintenance Log">
                  <option value="">Choose a vehicle...</option>
                  {bikes.map(bike => (
                    <option key={bike._id} value={bike._id}>{bike.brand} {bike.model}</option>
                  ))}
                </select>
              </div>

              {selectedBikeId && (
                <>
                  <MaintenanceLogForm bikeId={selectedBikeId} onCreated={() => {
                    api.get('/dashboard/admin/bikes').then(res => setBikes(res.data));
                  }} />
                  <MaintenanceHistory bikeId={selectedBikeId} />
                </>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'content' && <TabErrorBoundary name="Content Editor"><ContentEditor /></TabErrorBoundary>}
      {activeTab === 'branding' && <TabErrorBoundary name="Branding"><BrandingTab /></TabErrorBoundary>}
      {activeTab === 'announcements' && <TabErrorBoundary name="Announcements"><AnnouncementManager /></TabErrorBoundary>}
      {activeTab === 'templates' && <TabErrorBoundary name="Templates"><TemplateManager /></TabErrorBoundary>}
      {activeTab === 'faq' && <TabErrorBoundary name="FAQ"><FAQManager /></TabErrorBoundary>}
      {activeTab === 'messages' && <TabErrorBoundary name="Messages"><MessageInbox /></TabErrorBoundary>}
      {activeTab === 'campaigns' && <TabErrorBoundary name="Campaigns"><CampaignManager /></TabErrorBoundary>}
      {activeTab === 'disputes' && <TabErrorBoundary name="Disputes"><DisputeManager /></TabErrorBoundary>}
      {activeTab === 'health' && <TabErrorBoundary name="System Health"><SystemHealthTab /></TabErrorBoundary>}
      {activeTab === 'logs' && <TabErrorBoundary name="Logs"><LogsViewer /></TabErrorBoundary>}
      {activeTab === 'cache' && <TabErrorBoundary name="Cache"><CacheManager /></TabErrorBoundary>}
      {activeTab === 'ratelimit' && <TabErrorBoundary name="Rate Limits"><RateLimitManager /></TabErrorBoundary>}
      {activeTab === 'tracking' && <LiveFleetMap height="600px" />}
      {activeTab === 'reports' && <TabErrorBoundary name="Reports"><ReportsTab /></TabErrorBoundary>}
    </div>
  );
};

export default memo(AdminDashboard);
