"use client";
import Image from 'next/image';
import { useState, useEffect, useCallback, memo } from 'react';
import api from '../api/axios';
import {
  CalendarCheck, Search, RefreshCw, Phone, Mail, User, MapPin, Clock, CreditCard,
  Bike as BikeIcon, X, ChevronLeft, ChevronRight, CheckCircle2, XCircle, AlertTriangle,
  Timer, FileText, Wallet,
} from 'lucide-react';
import EmptyState from './ui/EmptyState';
import type { ReactNode } from 'react';
import type { Booking, RenterBookingStats, RenterBookingsResponse } from '@/types';

type StatusKey = keyof Omit<RenterBookingStats, 'total'>;

const STATUS_STYLES: Record<string, { bg: string; color: string; border: string }> = {
  Pending: { bg: 'var(--warning-bg)', color: 'var(--warning-text)', border: 'var(--warning-border)' },
  Confirmed: { bg: 'var(--success-bg)', color: 'var(--success-text)', border: 'var(--success-border)' },
  Completed: { bg: 'var(--info-bg)', color: 'var(--info-text)', border: 'var(--info-border)' },
  Cancelled: { bg: 'var(--danger-bg)', color: 'var(--danger-text)', border: 'var(--danger-border)' },
  Expired: { bg: 'var(--hover-bg)', color: 'var(--text-muted)', border: 'var(--border-base)' },
};

const PAYMENT_STYLES: Record<string, { bg: string; color: string }> = {
  Paid: { bg: 'var(--success-bg)', color: 'var(--success-text)' },
  Partial: { bg: 'var(--warning-bg)', color: 'var(--warning-text)' },
  Unpaid: { bg: 'var(--info-bg)', color: 'var(--info-text)' },
  Refunded: { bg: 'var(--danger-bg)', color: 'var(--danger-text)' },
};

const EMPTY_STATS: RenterBookingStats = { total: 0, Pending: 0, Confirmed: 0, Completed: 0, Cancelled: 0, Expired: 0 };

const STAT_CARDS: { key: '' | StatusKey; label: string; icon: typeof CalendarCheck; color: string }[] = [
  { key: '', label: 'Total Bookings', icon: CalendarCheck, color: 'var(--accent-text)' },
  { key: 'Confirmed', label: 'Confirmed', icon: CheckCircle2, color: 'var(--success-text)' },
  { key: 'Pending', label: 'Pending', icon: Timer, color: 'var(--warning-text)' },
  { key: 'Completed', label: 'Completed', icon: FileText, color: 'var(--info-text)' },
  { key: 'Cancelled', label: 'Cancelled', icon: XCircle, color: 'var(--danger-text)' },
];

const formatDateTime = (value?: string): string => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-BD', { dateStyle: 'medium', timeStyle: 'short' });
};

const formatDate = (value?: string): string => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-BD', { dateStyle: 'medium' });
};

const formatAmount = (value?: number): string =>
  `${Number(value ?? 0).toLocaleString()} TK`;

const getBikeTitle = (booking: Booking): string => {
  const brand = booking.bike?.brand?.trim() || '';
  const model = booking.bike?.model?.trim() || '';
  if (!brand && !model) return 'Unknown Vehicle';
  if (brand && model.toLowerCase().startsWith(brand.toLowerCase())) return model;
  return [brand, model].filter(Boolean).join(' ');
};

const getCustomer = (booking: Booking) => {
  const isWalkIn = Boolean(booking.isWalkIn || booking.customerName);
  const name = (isWalkIn ? booking.customerName : booking.user?.name)
    || booking.customerName
    || booking.user?.name
    || 'Customer';
  const phone = (isWalkIn ? booking.customerPhone : booking.user?.phoneNumber)
    || booking.customerPhone
    || booking.user?.phoneNumber
    || '';
  const email = isWalkIn ? '' : (booking.user?.email || '');
  return { isWalkIn, name, phone, email };
};

const durationLabel = (booking: Booking): string => {
  if (!booking.startTime || !booking.endTime) return '—';
  const start = new Date(booking.startTime).getTime();
  const end = new Date(booking.endTime).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return '—';
  const hours = Math.round(((end - start) / (1000 * 60 * 60)) * 10) / 10;
  return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
};

const StatusBadge = ({ status }: { status?: string }) => {
  const style = STATUS_STYLES[status || ''] || STATUS_STYLES.Expired;
  return (
    <span
      className="px-2.5 py-1 rounded-lg text-xs font-bold border whitespace-nowrap"
      style={{ background: style.bg, color: style.color, borderColor: style.border }}
    >
      {status || 'Pending'}
    </span>
  );
};

const PaymentBadge = ({ status }: { status?: string }) => {
  if (!status) return null;
  const style = PAYMENT_STYLES[status] || PAYMENT_STYLES.Unpaid;
  return (
    <span
      className="px-2 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap"
      style={{ background: style.bg, color: style.color }}
    >
      {status === 'Unpaid' ? 'Payment Unpaid' : `Payment ${status}`}
    </span>
  );
};

const InfoRow = ({ icon: Icon, label, children }: { icon: typeof Clock; label: string; children: ReactNode }) => (
  <div className="flex items-start gap-2 min-w-0">
    <Icon size={14} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
    <div className="min-w-0">
      <p className="text-[11px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>{label}</p>
      <div className="text-sm break-words" style={{ color: 'var(--text-primary)' }}>{children}</div>
    </div>
  </div>
);

const RenterBookings = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [stats, setStats] = useState<RenterBookingStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<Booking | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setFetchError('');
    const params = new URLSearchParams({ page: String(page), limit: '10', sort: sortBy });
    if (statusFilter) params.set('status', statusFilter);
    if (search) params.set('search', search);
    api.get<RenterBookingsResponse>(`/booking/renter-bookings?${params}`)
      .then(res => {
        if (cancelled) return;
        const data = res.data;
        setBookings(Array.isArray(data.bookings) ? data.bookings : []);
        setTotal(data.total || 0);
        setTotalPages(Math.max(1, data.pages || 1));
        if (data.stats) setStats({ ...EMPTY_STATS, ...data.stats });
      })
      .catch(() => {
        if (cancelled) return;
        setFetchError('Failed to load bookings for your vehicles.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [page, statusFilter, sortBy, search, reloadKey]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const handleRefresh = useCallback(() => setReloadKey(k => k + 1), []);

  const clearFilters = useCallback(() => {
    setSearchInput('');
    setSearch('');
    setStatusFilter('');
    setSortBy('newest');
    setPage(1);
  }, []);

  const hasFilters = Boolean(search || statusFilter || sortBy !== 'newest');

  const selectedCustomer = selected ? getCustomer(selected) : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <CalendarCheck size={18} style={{ color: 'var(--accent-text)' }} /> Bookings on Your Vehicles
          </h2>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            See who booked your bikes, when, and how much they paid.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-11 rounded-xl text-xs font-medium border self-start sm:self-auto disabled:opacity-60"
          style={{ borderColor: 'var(--border-base)', color: 'var(--text-secondary)', background: 'var(--hover-bg)' }}
          aria-label="Refresh bookings"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3">
        {STAT_CARDS.map(card => {
          const active = statusFilter === card.key;
          const Icon = card.icon;
          const value = card.key === '' ? stats.total : stats[card.key];
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => { setStatusFilter(card.key); setPage(1); }}
              aria-pressed={active}
              aria-label={`Filter by ${card.label}`}
              className="glass rounded-xl p-3 sm:p-4 border text-left transition-all hover:opacity-90 min-w-0"
              style={{
                borderColor: active ? 'var(--accent-border)' : 'var(--border-base)',
                background: active ? 'var(--accent-bg)' : undefined,
              }}
            >
              <div className="flex items-center gap-1.5 mb-1 min-w-0">
                <Icon size={14} className="flex-shrink-0" style={{ color: card.color }} />
                <p className="text-[11px] sm:text-xs truncate" style={{ color: 'var(--text-muted)' }}>{card.label}</p>
              </div>
              <p className="text-lg sm:text-xl font-bold" style={{ color: card.color }}>{value ?? 0}</p>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="glass rounded-2xl p-3 sm:p-4 border" style={{ borderColor: 'var(--border-base)' }}>
        <div className="flex flex-col md:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-muted)' }} />
            <input
              type="search"
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder="Search customer, phone, invoice, destination..."
              className="input-dark w-full !pl-9 text-sm"
              aria-label="Search bookings"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 md:flex md:items-center">
            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
              className="input-dark text-sm !py-2 min-w-0"
              aria-label="Filter by booking status"
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Expired">Expired</option>
            </select>
            <select
              value={sortBy}
              onChange={e => { setSortBy(e.target.value); setPage(1); }}
              className="input-dark text-sm !py-2 min-w-0"
              aria-label="Sort bookings"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="start">Start Time</option>
              <option value="highest">Highest Price</option>
              <option value="lowest">Lowest Price</option>
            </select>
          </div>
        </div>
        {hasFilters && (
          <div className="flex items-center justify-between gap-2 mt-3 flex-wrap">
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {loading ? 'Loading...' : `${total} booking${total === 1 ? '' : 's'} found`}
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg border"
              style={{ color: 'var(--accent-text)', borderColor: 'var(--accent-border)', background: 'var(--accent-bg)' }}
              aria-label="Clear booking filters"
            >
              Clear Filters
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading bookings">
          {[0, 1, 2].map(i => (
            <div key={i} className="glass rounded-2xl p-4 sm:p-5 border space-y-3" style={{ borderColor: 'var(--border-base)' }}>
              <div className="flex items-center gap-3">
                <div className="skeleton w-14 h-14 rounded-xl flex-shrink-0" />
                <div className="flex-1 space-y-2 min-w-0">
                  <div className="skeleton h-4 w-1/2 rounded" />
                  <div className="skeleton h-3 w-1/3 rounded" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="skeleton h-20 rounded-xl" />
                <div className="skeleton h-20 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : fetchError ? (
        <div className="glass rounded-2xl p-8 border text-center" style={{ borderColor: 'var(--border-base)' }}>
          <AlertTriangle size={30} className="mx-auto mb-3" style={{ color: 'var(--danger-text)' }} />
          <p className="text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>{fetchError}</p>
          <button type="button" onClick={handleRefresh} className="btn-primary inline-flex items-center gap-2 text-sm" aria-label="Retry loading bookings">
            <RefreshCw size={14} /> Try Again
          </button>
        </div>
      ) : bookings.length === 0 ? (
        <div className="glass rounded-2xl border" style={{ borderColor: 'var(--border-base)' }}>
          <EmptyState
            icon={CalendarCheck}
            title={hasFilters ? 'No bookings match your filters' : 'No bookings yet'}
            description={hasFilters
              ? 'Try a different search term or status filter.'
              : 'When a customer books one of your vehicles, the booking and customer details will appear here.'}
            action={hasFilters ? (
              <button type="button" onClick={clearFilters} className="btn-primary text-sm" aria-label="Clear filters">
                Clear Filters
              </button>
            ) : undefined}
          />
        </div>
      ) : (
        <>
          <div className="space-y-4">
            {bookings.map(booking => {
              const customer = getCustomer(booking);
              const image = booking.bike?.images?.[0];
              return (
                <article
                  key={booking._id}
                  className="glass rounded-2xl p-4 sm:p-5 border"
                  style={{ borderColor: 'var(--border-base)' }}
                >
                  {/* Bike + status */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {image ? (
                        <Image
                          src={image}
                          alt={getBikeTitle(booking)}
                          width={56}
                          height={56}
                          className="rounded-xl object-cover flex-shrink-0"
                          onError={(e) => { (e.target as HTMLImageElement).src = 'https://placehold.co/100x100/1a1a2e/666?text=N/A'; }}
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'var(--hover-bg)', color: 'var(--text-muted)' }}>
                          <BikeIcon size={22} />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm sm:text-base truncate" style={{ color: 'var(--text-primary)' }}>
                          {getBikeTitle(booking)}
                        </h3>
                        <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                          {booking.packageName || 'Hourly rental'}
                          {booking.bike?.pricePerHour ? ` · ${booking.bike.pricePerHour} TK/hr` : ''}
                        </p>
                        {(booking.invoiceNumber || booking.bookingCode) && (
                          <p className="text-[11px] font-mono truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {booking.invoiceNumber ? `Invoice ${booking.invoiceNumber}` : `Booking ${booking.bookingCode}`}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      <StatusBadge status={booking.status} />
                      <PaymentBadge status={booking.paymentStatus} />
                    </div>
                  </div>

                  {/* Customer + schedule */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                    <div className="rounded-xl p-3 min-w-0" style={{ background: 'var(--hover-bg)' }}>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: 'var(--text-muted)' }}>
                          Booked By
                        </p>
                        {customer.isWalkIn && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold" style={{ background: 'var(--purple-bg, var(--info-bg))', color: 'var(--purple-text, var(--info-text))' }}>
                            Walk-in
                          </span>
                        )}
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <User size={14} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
                          <p className="text-sm font-semibold break-words min-w-0" style={{ color: 'var(--text-primary)' }}>{customer.name}</p>
                        </div>
                        {customer.phone ? (
                          <a
                            href={`tel:${customer.phone}`}
                            className="flex items-center gap-2 text-sm hover:underline min-w-0"
                            style={{ color: 'var(--accent-text)' }}
                            aria-label={`Call ${customer.name} at ${customer.phone}`}
                          >
                            <Phone size={14} className="flex-shrink-0" />
                            <span className="break-all">{customer.phone}</span>
                          </a>
                        ) : (
                          <p className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                            <Phone size={14} className="flex-shrink-0" /> No phone number
                          </p>
                        )}
                        {customer.email && (
                          <a
                            href={`mailto:${customer.email}`}
                            className="flex items-start gap-2 text-sm hover:underline min-w-0"
                            style={{ color: 'var(--accent-text)' }}
                            aria-label={`Email ${customer.name} at ${customer.email}`}
                          >
                            <Mail size={14} className="mt-0.5 flex-shrink-0" />
                            <span className="break-all min-w-0">{customer.email}</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl p-3 min-w-0" style={{ background: 'var(--hover-bg)' }}>
                      <p className="text-[11px] uppercase tracking-wide font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>
                        Schedule
                      </p>
                      <div className="space-y-2">
                        <InfoRow icon={CalendarCheck} label="Pickup">
                          {formatDateTime(booking.startTime)}
                        </InfoRow>
                        <InfoRow icon={Clock} label="Return">
                          {formatDateTime(booking.endTime)}
                        </InfoRow>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          Duration: <span style={{ color: 'var(--text-primary)' }}>{durationLabel(booking)}</span>
                        </p>
                        {(booking.pickupLocation || booking.destination) && (
                          <div className="flex items-start gap-2 text-xs min-w-0" style={{ color: 'var(--text-secondary)' }}>
                            <MapPin size={14} className="mt-0.5 flex-shrink-0" />
                            <span className="break-words min-w-0">
                              {[booking.pickupLocation, booking.destination].filter(Boolean).join(' → ')}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Amounts */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                    <div className="rounded-xl px-3 py-2" style={{ background: 'var(--hover-bg)' }}>
                      <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Total</p>
                      <p className="text-sm font-bold" style={{ color: 'var(--accent-text)' }}>{formatAmount(booking.totalPrice)}</p>
                    </div>
                    <div className="rounded-xl px-3 py-2" style={{ background: 'var(--hover-bg)' }}>
                      <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Advance Paid</p>
                      <p className="text-sm font-semibold" style={{ color: 'var(--success-text)' }}>{formatAmount(booking.advancePaid)}</p>
                    </div>
                    <div className="rounded-xl px-3 py-2" style={{ background: 'var(--hover-bg)' }}>
                      <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Remaining</p>
                      <p className="text-sm font-semibold" style={{ color: 'var(--warning-text)' }}>
                        {formatAmount(booking.remainingBalance ?? Math.max(0, (booking.totalPrice || 0) - (booking.advancePaid || 0)))}
                      </p>
                    </div>
                    <div className="rounded-xl px-3 py-2" style={{ background: 'var(--hover-bg)' }}>
                      <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Deposit</p>
                      <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{formatAmount(booking.securityDeposit)}</p>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-base)' }}>
                    <p className="text-[11px] sm:text-xs break-all" style={{ color: 'var(--text-muted)' }}>
                      Booked on {formatDate(booking.createdAt)}
                      {booking.bookingCode ? ` · Code ${booking.bookingCode}` : ''}
                    </p>
                    <div className="flex items-center gap-2 flex-wrap">
                      {customer.phone && (
                        <a
                          href={`tel:${customer.phone}`}
                          className="flex items-center gap-1.5 px-3 py-2 min-h-10 rounded-lg text-xs font-medium border"
                          style={{ background: 'var(--success-bg)', color: 'var(--success-text)', borderColor: 'var(--success-border)' }}
                          aria-label={`Call customer ${customer.name}`}
                        >
                          <Phone size={13} /> Call
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelected(booking)}
                        className="flex items-center gap-1.5 px-3 py-2 min-h-10 rounded-lg text-xs font-medium border"
                        style={{ background: 'var(--accent-bg)', color: 'var(--accent-text)', borderColor: 'var(--accent-border)' }}
                        aria-label={`View full details for booking ${booking.invoiceNumber || booking._id}`}
                      >
                        <FileText size={13} /> View Details
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6 flex-wrap">
              <button
                type="button"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="flex items-center gap-1 px-3 py-2.5 min-h-11 rounded-xl text-xs font-medium border disabled:opacity-40"
                style={{ background: 'var(--hover-bg)', color: 'var(--text-secondary)', borderColor: 'var(--border-base)' }}
                aria-label="Previous page"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <span className="text-xs font-medium px-2" style={{ color: 'var(--text-secondary)' }} aria-live="polite">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="flex items-center gap-1 px-3 py-2.5 min-h-11 rounded-xl text-xs font-medium border disabled:opacity-40"
                style={{ background: 'var(--hover-bg)', color: 'var(--text-secondary)', borderColor: 'var(--border-base)' }}
                aria-label="Next page"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          )}
        </>
      )}

      {/* Details Modal */}
      {selected && selectedCustomer && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-label="Booking details">
          <div
            className="absolute inset-0"
            style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(2px)' }}
            onClick={() => setSelected(null)}
          />
          <div
            className="relative w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-2xl border p-4 sm:p-6 shadow-2xl"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong, var(--border-base))' }}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h3 className="font-bold text-base sm:text-lg truncate" style={{ color: 'var(--text-primary)' }}>
                  {getBikeTitle(selected)}
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  Booking details &amp; customer information
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 min-h-11 min-w-11 flex items-center justify-center rounded-xl flex-shrink-0"
                style={{ background: 'var(--hover-bg)', color: 'var(--text-secondary)' }}
                aria-label="Close booking details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap mb-4">
              <StatusBadge status={selected.status} />
              <PaymentBadge status={selected.paymentStatus} />
              {selectedCustomer.isWalkIn && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold" style={{ background: 'var(--purple-bg, var(--info-bg))', color: 'var(--purple-text, var(--info-text))' }}>
                  Walk-in Booking
                </span>
              )}
            </div>

            {/* Customer */}
            <div className="rounded-xl p-3 mb-3" style={{ background: 'var(--hover-bg)' }}>
              <p className="text-[11px] uppercase tracking-wide font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>Customer</p>
              <div className="space-y-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <User size={15} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
                  <p className="text-sm font-semibold break-words min-w-0" style={{ color: 'var(--text-primary)' }}>{selectedCustomer.name}</p>
                </div>
                <div className="flex items-start gap-2 min-w-0">
                  <Phone size={15} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
                  {selectedCustomer.phone ? (
                    <a href={`tel:${selectedCustomer.phone}`} className="text-sm break-all hover:underline min-w-0" style={{ color: 'var(--accent-text)' }}>
                      {selectedCustomer.phone}
                    </a>
                  ) : (
                    <span className="text-sm" style={{ color: 'var(--text-muted)' }}>Not provided</span>
                  )}
                </div>
                <div className="flex items-start gap-2 min-w-0">
                  <Mail size={15} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
                  {selectedCustomer.email ? (
                    <a href={`mailto:${selectedCustomer.email}`} className="text-sm break-all hover:underline min-w-0" style={{ color: 'var(--accent-text)' }}>
                      {selectedCustomer.email}
                    </a>
                  ) : (
                    <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
                      {selectedCustomer.isWalkIn ? 'Walk-in customer (no account email)' : 'Not provided'}
                    </span>
                  )}
                </div>
                {selectedCustomer.phone && (
                  <div className="flex gap-2 flex-wrap pt-1">
                    <a
                      href={`tel:${selectedCustomer.phone}`}
                      className="flex items-center gap-1.5 px-3 py-2 min-h-10 rounded-lg text-xs font-medium border"
                      style={{ background: 'var(--success-bg)', color: 'var(--success-text)', borderColor: 'var(--success-border)' }}
                      aria-label="Call customer"
                    >
                      <Phone size={13} /> Call Customer
                    </a>
                    {selectedCustomer.email && (
                      <a
                        href={`mailto:${selectedCustomer.email}`}
                        className="flex items-center gap-1.5 px-3 py-2 min-h-10 rounded-lg text-xs font-medium border"
                        style={{ background: 'var(--info-bg)', color: 'var(--info-text)', borderColor: 'var(--info-border)' }}
                        aria-label="Email customer"
                      >
                        <Mail size={13} /> Email Customer
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Schedule */}
            <div className="rounded-xl p-3 mb-3" style={{ background: 'var(--hover-bg)' }}>
              <p className="text-[11px] uppercase tracking-wide font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>Schedule</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <InfoRow icon={CalendarCheck} label="Start">{formatDateTime(selected.startTime)}</InfoRow>
                <InfoRow icon={Clock} label="End">{formatDateTime(selected.endTime)}</InfoRow>
                <InfoRow icon={Timer} label="Duration">{durationLabel(selected)}</InfoRow>
                <InfoRow icon={BikeIcon} label="Package">{selected.packageName || 'Hourly'}</InfoRow>
              </div>
              {(selected.pickupLocation || selected.destination) && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selected.pickupLocation && (
                    <InfoRow icon={MapPin} label="Pickup Location">{selected.pickupLocation}</InfoRow>
                  )}
                  {selected.destination && (
                    <InfoRow icon={MapPin} label="Destination">{selected.destination}</InfoRow>
                  )}
                </div>
              )}
            </div>

            {/* Payment */}
            <div className="rounded-xl p-3 mb-3" style={{ background: 'var(--hover-bg)' }}>
              <p className="text-[11px] uppercase tracking-wide font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>Payment</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Total Price</p>
                  <p className="text-sm font-bold" style={{ color: 'var(--accent-text)' }}>{formatAmount(selected.totalPrice)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Advance Paid</p>
                  <p className="text-sm font-semibold" style={{ color: 'var(--success-text)' }}>{formatAmount(selected.advancePaid)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Remaining Balance</p>
                  <p className="text-sm font-semibold" style={{ color: 'var(--warning-text)' }}>
                    {formatAmount(selected.remainingBalance ?? Math.max(0, (selected.totalPrice || 0) - (selected.advancePaid || 0)))}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Security Deposit</p>
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{formatAmount(selected.securityDeposit)}</p>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t space-y-1" style={{ borderColor: 'var(--border-base)' }}>
                <p className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <CreditCard size={13} /> Payment status: <span style={{ color: 'var(--text-primary)' }}>{selected.paymentStatus || 'Unpaid'}</span>
                </p>
                {selected.paymentMethod && (
                  <p className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                    <Wallet size={13} /> Method: <span style={{ color: 'var(--text-primary)' }}>{selected.paymentMethod}</span>
                  </p>
                )}
                {selected.paymentDate && (
                  <p className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                    <Clock size={13} /> Paid on: <span style={{ color: 'var(--text-primary)' }}>{formatDateTime(selected.paymentDate)}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Meta */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="flex justify-between gap-2 rounded-lg px-3 py-2" style={{ background: 'var(--hover-bg)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Invoice</span>
                <span className="font-mono break-all text-right" style={{ color: 'var(--text-primary)' }}>{selected.invoiceNumber || '—'}</span>
              </div>
              <div className="flex justify-between gap-2 rounded-lg px-3 py-2" style={{ background: 'var(--hover-bg)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Booking Code</span>
                <span className="font-mono break-all text-right" style={{ color: 'var(--text-primary)' }}>{selected.bookingCode || '—'}</span>
              </div>
              <div className="flex justify-between gap-2 rounded-lg px-3 py-2" style={{ background: 'var(--hover-bg)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Booked On</span>
                <span className="text-right" style={{ color: 'var(--text-primary)' }}>{formatDateTime(selected.createdAt)}</span>
              </div>
              <div className="flex justify-between gap-2 rounded-lg px-3 py-2" style={{ background: 'var(--hover-bg)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Booking ID</span>
                <span className="font-mono break-all text-right" style={{ color: 'var(--text-primary)' }}>#{selected._id.slice(-8)}</span>
              </div>
            </div>

            <div className="flex justify-end mt-4">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="btn-primary text-sm px-4 py-2.5 min-h-11"
                aria-label="Close booking details"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default memo(RenterBookings);
