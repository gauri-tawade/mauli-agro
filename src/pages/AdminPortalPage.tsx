import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  Boxes,
  CheckCircle2,
  Eye,
  FileDown,
  Globe2,
  GripVertical,
  History,
  ImagePlus,
  Images,
  LayoutDashboard,
  Link2,
  LogOut,
  MessageSquare,
  Package,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Send,
  Settings,
  Shield,
  Tag,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { PageTopBar } from '../components/PageTopBar.tsx';
import { MediaLibraryTab } from '../components/MediaLibraryTab.tsx';
import { AddProductForm } from '../components/AddProductForm.tsx';
import { AdminQRTab } from '../components/AdminQRTab.tsx';
import { AdminAnalyticsTab } from '../components/AdminAnalyticsTab.tsx';
import {
  formatUnitShort,
  type BusinessInfo,
  type CRMActivity,
  type CRMLead,
  type CRMSavedFilter,
  type MediaItem,
  type OrderRecord,
  type Product,
  type ProductGalleryPhoto,
  type Quotation,
  type SearchAnalytics,
  type SettingsVersion,
  type URLRedirect,
  type UserProfile,
} from '../types.ts';
import { compressImageToWebP } from '../utils/imageCompress.ts';

type AdminTab = 'overview' | 'rates' | 'products' | 'media' | 'qr' | 'analytics' | 'crm' | 'orders' | 'cms' | 'settings' | 'search' | 'users' | 'guide';

const STAGES: CRMLead['stage'][] = ['New', 'Contacted', 'Quotation Sent', 'Negotiation', 'Won', 'Lost'];

export const AdminPortalPage: React.FC = () => {
  const {
    user,
    token,
    business,
    previewSettings,
    setPreviewSettings,
    registerModalBackHandler,
    setReturnUrl,
    navigate,
    setAuthSession,
    logout,
    rates,
    products,
    cmsRows,
    seoMeta,
    blogPosts,
    galleryItems,
    apiFetch,
    refreshBootstrap,
  } = useApp();

  // Auth Gate State
  const [adminStatus, setAdminStatus] = useState<{ hasEnvOverride: boolean; isClaimed: boolean; adminUsername: string } | null>(null);
  const [claimUser, setClaimUser] = useState('babarao');
  const [claimPass, setClaimPass] = useState('');
  const [claimName, setClaimName] = useState('Babarao Kadam');
  const [claimMobile, setClaimMobile] = useState('9822558922');

  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [needs2FA, setNeeds2FA] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [demoOtp, setDemoOtp] = useState<string | undefined>(undefined);
  const [authErr, setAuthErr] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Workspace State
  const [tab, setTab] = useState<AdminTab>('overview');
  const [statusMsg, setStatusMsg] = useState('');

  // Overview + Audit
  const [overview, setOverview] = useState<{
    todayLeads: number;
    totalCustomers: number;
    pendingQuotes: number;
    totalOrders: number;
    topProducts: Array<{ id: number; title_en: string; variety: string; rate_inr: number; quote_count: number }>;
    auditLogs: Array<{ id: number; actor_name: string; actor_role: string; action: string; entity_type: string; summary: string; created_at: string }>;
  } | null>(null);

  // Rates Editor State
  const [rateDrafts, setRateDrafts] = useState<Record<number, string>>({});
  const [schedPid, setSchedPid] = useState<number>(1);
  const [schedRate, setSchedRate] = useState<string>('');
  const [schedDate, setSchedDate] = useState<string>('');

  // Product Independent Editors State
  const [editingTitlePid, setEditingTitlePid] = useState<number | null>(null);
  const [titleDraft, setTitleDraft] = useState({ title_mr: '', title_hi: '', title_en: '' });

  const [editingImagePid, setEditingImagePid] = useState<number | null>(null);
  const [imageDraft, setImageDraft] = useState({ image_url: '', video_url: '' });
  const [uploadingImg, setUploadingImg] = useState(false);

  const [editingPricePid, setEditingPricePid] = useState<number | null>(null);
  const [priceDraft, setPriceDraft] = useState('');

  const [editingMetaPid, setEditingMetaPid] = useState<number | null>(null);
  const [metaDraft, setMetaDraft] = useState<Partial<Product>>({});

  // Product Multi-Image Gallery Manager
  const [editingGalleryPid, setEditingGalleryPid] = useState<number | null>(null);
  const [galleryDraft, setGalleryDraft] = useState<ProductGalleryPhoto[]>([]);
  const [galleryCoverUrl, setGalleryCoverUrl] = useState('');
  const [dragGalleryIdx, setDragGalleryIdx] = useState<number | null>(null);
  const [libraryPickerItems, setLibraryPickerItems] = useState<MediaItem[]>([]);

  const [showAddProd, setShowAddProd] = useState(false);
  const [addProdDirty, setAddProdDirty] = useState(false);
  const [pendingTabSwitch, setPendingTabSwitch] = useState<AdminTab | null>(null);

  // CRM State + Search + Saved Filters
  const [leads, setLeads] = useState<CRMLead[]>([]);
  const [activities, setActivities] = useState<CRMActivity[]>([]);
  const [staffList, setStaffList] = useState<Array<{ id: number; name: string; username: string }>>([]);
  const [crmView, setCrmView] = useState<'pipeline' | 'reports' | 'broadcast'>('pipeline');
  const [selectedLead, setSelectedLead] = useState<CRMLead | null>(null);
  const [newActivityText, setNewActivityText] = useState('');
  const [newActivityType, setNewActivityType] = useState('call');
  const [showNewLeadForm, setShowNewLeadForm] = useState(false);
  const [crmSearchQ, setCrmSearchQ] = useState('');
  const [crmStageFilter, setCrmStageFilter] = useState('All');
  const [crmTagFilter, setCrmTagFilter] = useState('');
  const [crmStaffFilter, setCrmStaffFilter] = useState('All');
  const [crmFollowFrom, setCrmFollowFrom] = useState('');
  const [crmFollowTo, setCrmFollowTo] = useState('');
  const [crmLastContactFrom, setCrmLastContactFrom] = useState('');
  const [crmLastContactTo, setCrmLastContactTo] = useState('');
  const [savedFilters, setSavedFilters] = useState<CRMSavedFilter[]>([]);
  const [newFilterName, setNewFilterName] = useState('');
  const [newLead, setNewLead] = useState({
    name: '',
    mobile: '',
    company: '',
    district: 'Hingoli',
    business_type: 'Trader',
    source: 'phone_call',
    product_interest: 'Waigaon Turmeric Fingers',
    quantity_kg: '1000',
    tags: 'Call Log',
    follow_up_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    notes: '',
  });
  const [crmReports, setCrmReports] = useState<{
    stageCounts: Array<{ stage: string; count: number; value: number }>;
    byDistrict: Array<{ district: string; count: number; total_kg: number; value: number }>;
    topBuyers: Array<{ name: string; company: string; district: string; quantity_kg: number; estimated_value_inr: number; stage: string }>;
    conversionRate: number;
    totalLeads: number;
    wonLeads: number;
    totalVolumeKg: number;
  } | null>(null);
  const [broadcastSeg, setBroadcastSeg] = useState('All');
  const [broadcastChan, setBroadcastChan] = useState<'whatsapp' | 'sms'>('whatsapp');
  const [broadcastMsg, setBroadcastMsg] = useState('');

  // Orders & Quotations State
  const [allQuotes, setAllQuotes] = useState<Quotation[]>([]);
  const [allOrders, setAllOrders] = useState<OrderRecord[]>([]);

  // CMS & SEO State
  const [cmsSearch, setCmsSearch] = useState('');
  const [cmsEdits, setCmsEdits] = useState<Record<string, string>>({});
  const [seoForm, setSeoForm] = useState({ page_key: 'home', lang: 'mr', title: '', description: '', keywords: '', h1: '' });
  const [newBlog, setNewBlog] = useState({ title_mr: '', title_hi: '', title_en: '', excerpt_mr: '', excerpt_en: '', category: 'APMC Market News' });
  const [newGallery, setNewGallery] = useState({ category: 'Processing', image_url: '/assets/aistudio/processing_3e5f2e2d.png', caption_mr: '', caption_hi: '', caption_en: '' });

  // Users State
  const [usersList, setUsersList] = useState<Array<{ id: number; name: string; username: string; role: string; mobile: string; is_active: number; district: string; permissions_json?: string }>>([]);
  const [newUserForm, setNewUserForm] = useState({ name: '', username: '', password: '', mobile: '', role: 'staff', mediaUpload: true });

  // Admin Global Search & Search Analytics State
  const [adminSearchQ, setAdminSearchQ] = useState('');
  const [adminSearchType, setAdminSearchType] = useState('all');
  const [adminSearchFrom, setAdminSearchFrom] = useState('');
  const [adminSearchTo, setAdminSearchTo] = useState('');
  const [adminSearchHits, setAdminSearchHits] = useState<Array<{ entityType: string; id: string | number; title: string; subtitle: string; meta: string; createdAt: string }>>([]);
  const [adminSearchBusy, setAdminSearchBusy] = useState(false);
  const [searchAnalytics, setSearchAnalytics] = useState<SearchAnalytics | null>(null);

  // Global Settings, Versioning & 301 Redirects State
  const [settingsDraft, setSettingsDraft] = useState<BusinessInfo>(business);
  const [settingsVersions, setSettingsVersions] = useState<SettingsVersion[]>([]);
  const [urlRedirects, setUrlRedirects] = useState<URLRedirect[]>([]);
  const [changeNote, setChangeNote] = useState('');
  const [newRedirect, setNewRedirect] = useState({ from_path: '', to_path: '' });
  const [uploadingGlobalAsset, setUploadingGlobalAsset] = useState<string | null>(null);

  const isPrivileged = user && (user.role === 'admin' || user.role === 'staff');
  const isAdmin = user?.role === 'admin';
  const canUploadMedia = Boolean(isAdmin || user?.permissions?.media_upload);

  useEffect(() => {
    fetch('/api/auth/admin/status')
      .then((r) => r.json())
      .then((d) => {
        setAdminStatus(d);
        if (d.adminUsername && !loginUser) setLoginUser(d.adminUsername);
      })
      .catch(() => {});
  }, [loginUser]);

  useEffect(() => {
    const drafts: Record<number, string> = {};
    rates.forEach((r) => {
      drafts[r.product_id] = String(r.rate_inr);
    });
    setRateDrafts(drafts);
    if (rates[0] && !schedPid) setSchedPid(rates[0].product_id);
  }, [rates, schedPid]);

  const loadWorkspaceData = useCallback(async () => {
    if (!token || !isPrivileged) return;
    try {
      const [crmRes, repRes, oqRes, sfRes] = await Promise.all([
        apiFetch<{ leads: CRMLead[]; activities: CRMActivity[]; staff: Array<{ id: number; name: string; username: string }> }>('/api/crm/leads'),
        apiFetch<typeof crmReports>('/api/crm/reports'),
        apiFetch<{ quotations: Quotation[]; orders: OrderRecord[] }>('/api/crm/orders-quotes'),
        apiFetch<{ filters: CRMSavedFilter[] }>('/api/crm/saved-filters'),
      ]);
      setLeads(crmRes.leads);
      setActivities(crmRes.activities);
      setStaffList(crmRes.staff);
      setCrmReports(repRes);
      setAllQuotes(oqRes.quotations);
      setAllOrders(oqRes.orders);
      setSavedFilters(sfRes.filters);

      if (user?.role === 'admin') {
        const [ov, uRes, setRes, saRes] = await Promise.all([
          apiFetch<typeof overview>('/api/admin/overview'),
          apiFetch<{ users: typeof usersList }>('/api/admin/users'),
          apiFetch<{ settings: BusinessInfo; versions: SettingsVersion[]; redirects: URLRedirect[] }>('/api/admin/settings'),
          apiFetch<SearchAnalytics>('/api/admin/search-analytics'),
        ]);
        setOverview(ov);
        setUsersList(uRes.users);
        setSettingsDraft(setRes.settings);
        setSettingsVersions(setRes.versions);
        setUrlRedirects(setRes.redirects);
        setSearchAnalytics(saRes);
      } else {
        setTab('crm');
      }
    } catch {
      // ignore
    }
  }, [token, isPrivileged, user?.role, apiFetch]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  // Register Back-button handlers for open Product/CRM modals so browser Back closes the active modal cleanly
  useEffect(() => {
    if (editingTitlePid !== null) return registerModalBackHandler(() => setEditingTitlePid(null));
  }, [editingTitlePid, registerModalBackHandler]);

  useEffect(() => {
    if (editingImagePid !== null) return registerModalBackHandler(() => setEditingImagePid(null));
  }, [editingImagePid, registerModalBackHandler]);

  useEffect(() => {
    if (editingPricePid !== null) return registerModalBackHandler(() => setEditingPricePid(null));
  }, [editingPricePid, registerModalBackHandler]);

  useEffect(() => {
    if (editingMetaPid !== null) return registerModalBackHandler(() => setEditingMetaPid(null));
  }, [editingMetaPid, registerModalBackHandler]);

  useEffect(() => {
    if (editingGalleryPid !== null) return registerModalBackHandler(() => setEditingGalleryPid(null));
  }, [editingGalleryPid, registerModalBackHandler]);

  useEffect(() => {
    if (selectedLead !== null) return registerModalBackHandler(() => setSelectedLead(null));
  }, [selectedLead, registerModalBackHandler]);

  const filteredLeads = useMemo(() => {
    const q = crmSearchQ.trim().toLowerCase();
    const tq = crmTagFilter.trim().toLowerCase();
    return leads.filter((l) => {
      if (crmStageFilter !== 'All' && l.stage !== crmStageFilter) return false;
      if (crmStaffFilter !== 'All' && String(l.assigned_staff_id || '') !== crmStaffFilter) return false;
      if (tq && !(l.tags || '').toLowerCase().includes(tq)) return false;
      if (crmFollowFrom && (!l.follow_up_date || l.follow_up_date < crmFollowFrom)) return false;
      if (crmFollowTo && (!l.follow_up_date || l.follow_up_date > crmFollowTo)) return false;
      const lastContactDay = (l.last_contact_at || l.updated_at || '').slice(0, 10);
      if (crmLastContactFrom && (!lastContactDay || lastContactDay < crmLastContactFrom)) return false;
      if (crmLastContactTo && (!lastContactDay || lastContactDay > crmLastContactTo)) return false;
      if (q) {
        const hay = `${l.name} ${l.mobile} ${l.company} ${l.district} ${l.product_interest} ${l.tags} ${l.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, crmSearchQ, crmStageFilter, crmTagFilter, crmStaffFilter, crmFollowFrom, crmFollowTo, crmLastContactFrom, crmLastContactTo]);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 4000);
  };

  // ── AUTH HANDLERS ────────────────────────────────────────────────────────
  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ username: claimUser, password: claimPass, name: claimName, mobile: claimMobile }),
      });
      setAuthSession(res.token, res.user);
      setReturnUrl(null);
    } catch (err) {
      setAuthErr((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStep1Login = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ requires2FA: boolean; token?: string; user?: UserProfile; username?: string; demoOtp?: string }>(
        '/api/auth/admin/step1',
        {
          method: 'POST',
          body: JSON.stringify({ username: loginUser, password: loginPass }),
        }
      );
      if (!res.requires2FA && res.token && res.user) {
        setAuthSession(res.token, res.user);
        setReturnUrl(null);
        if (res.user.role === 'staff') setTab('crm');
      } else {
        setNeeds2FA(true);
        setDemoOtp(res.demoOtp);
      }
    } catch (err) {
      setAuthErr((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStep2Verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/admin/step2', {
        method: 'POST',
        body: JSON.stringify({ username: loginUser, otp: otpCode }),
      });
      setAuthSession(res.token, res.user);
      setReturnUrl(null);
      if (res.user.role === 'staff') setTab('crm');
    } catch (err) {
      setAuthErr((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };

  // ── RATE MANAGEMENT HANDLERS ─────────────────────────────────────────────
  const publishSingleRate = async (productId: number, val: number) => {
    const res = await apiFetch<{ triggeredAlerts?: number }>(`/api/admin/rates/${productId}`, {
      method: 'PUT',
      body: JSON.stringify({ rate_inr: val }),
    });
    await refreshBootstrap();
    flash(`Published ₹${val.toLocaleString('en-IN')}/qtl live! (${res.triggeredAlerts || 0} alerts matched)`);
  };

  const publishBulkRates = async () => {
    const updates = Object.entries(rateDrafts).map(([pid, val]) => ({ product_id: Number(pid), rate_inr: Number(val) }));
    await apiFetch('/api/admin/rates-bulk', {
      method: 'PUT',
      body: JSON.stringify({ updates }),
    });
    await refreshBootstrap();
    flash(`All ${updates.length} mandi rates published live via WebSocket!`);
  };

  const scheduleRate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/admin/rates/${schedPid}`, {
      method: 'PUT',
      body: JSON.stringify({ scheduled_rate_inr: Number(schedRate), scheduled_at: schedDate.replace('T', ' ') }),
    });
    await refreshBootstrap();
    flash('Scheduled rate update saved.');
    setSchedRate('');
  };

  // ── INDEPENDENT PRODUCT EDITORS ──────────────────────────────────────────
  const saveTitleOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTitlePid) return;
    await apiFetch(`/api/admin/products/${editingTitlePid}/title`, {
      method: 'PATCH',
      body: JSON.stringify(titleDraft),
    });
    setEditingTitlePid(null);
    await refreshBootstrap();
    flash('Product titles updated independently (image & price untouched).');
  };

  const handleImageFileUpload = async (file: File) => {
    setUploadingImg(true);
    try {
      const dataUrl = await compressImageToWebP(file);
      const res = await apiFetch<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, filename: file.name }),
      });
      setImageDraft((prev) => ({ ...prev, image_url: res.url }));
    } finally {
      setUploadingImg(false);
    }
  };

  const saveImageOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingImagePid) return;
    await apiFetch(`/api/admin/products/${editingImagePid}/image`, {
      method: 'PATCH',
      body: JSON.stringify(imageDraft),
    });
    setEditingImagePid(null);
    await refreshBootstrap();
    flash('Product media updated independently (titles & price untouched).');
  };

  const savePriceOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPricePid) return;
    await publishSingleRate(editingPricePid, Number(priceDraft));
    setEditingPricePid(null);
  };

  const saveProductMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMetaPid) return;
    await apiFetch(`/api/admin/products/${editingMetaPid}`, {
      method: 'PATCH',
      body: JSON.stringify(metaDraft),
    });
    setEditingMetaPid(null);
    await refreshBootstrap();
    flash('Product specifications, stock & SEO updated.');
  };

  const publishDraftProduct = async (p: Product) => {
    try {
      await apiFetch(`/api/admin/products/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'published', is_visible: 1 }),
      });
      await Promise.all([refreshBootstrap(), loadWorkspaceData()]);
      flash(`Published "${p.title_en}" live!`);
    } catch (err) {
      flash(`Publish blocked: ${(err as Error).message}`);
    }
  };

  const handleDeleteProduct = async (id: number) => {
    await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
    await refreshBootstrap();
    flash('Product deleted.');
  };

  const openProductGalleryManager = async (p: Product) => {
    setEditingGalleryPid(p.id);
    setGalleryCoverUrl(p.image_url);
    let arr: ProductGalleryPhoto[] = [];
    try {
      const parsed = JSON.parse(p.gallery_images_json || '[]');
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      arr = [];
    }
    if (!arr.some((x) => x.url === p.image_url)) {
      arr = [{ url: p.image_url, alt_en: p.title_en, alt_mr: p.title_mr, alt_hi: p.title_hi }, ...arr];
    }
    setGalleryDraft(arr);
    try {
      const res = await apiFetch<{ items: MediaItem[] }>('/api/admin/media');
      setLibraryPickerItems(res.items.filter((m) => !m.mime_type.startsWith('video/')));
    } catch {
      setLibraryPickerItems([]);
    }
  };

  const saveProductGallery = async () => {
    if (!editingGalleryPid) return;
    await apiFetch(`/api/admin/products/${editingGalleryPid}/gallery`, {
      method: 'PATCH',
      body: JSON.stringify({ gallery_images: galleryDraft, cover_url: galleryCoverUrl }),
    });
    setEditingGalleryPid(null);
    await refreshBootstrap();
    flash('Product gallery photos, sequence & cover image saved live!');
  };

  // ── CRM HANDLERS ─────────────────────────────────────────────────────────
  const handleLeadUpdate = async (id: number, patch: Partial<CRMLead>) => {
    await apiFetch(`/api/crm/leads/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    await loadWorkspaceData();
    if (selectedLead?.id === id) {
      setSelectedLead((prev) => (prev ? { ...prev, ...patch } : null));
    }
  };

  const handleAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/crm/leads', { method: 'POST', body: JSON.stringify(newLead) });
    setShowNewLeadForm(false);
    await loadWorkspaceData();
    flash('Lead logged into CRM.');
  };

  const handleLogActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead) return;
    await apiFetch(`/api/crm/leads/${selectedLead.id}/activities`, {
      method: 'POST',
      body: JSON.stringify({ activity_type: newActivityType, summary: newActivityText }),
    });
    setNewActivityText('');
    await loadWorkspaceData();
  };

  const handleSaveCrmFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFilterName.trim()) return;
    await apiFetch('/api/crm/saved-filters', {
      method: 'POST',
      body: JSON.stringify({
        name: newFilterName.trim(),
        filter: {
          q: crmSearchQ,
          stage: crmStageFilter,
          tag: crmTagFilter,
          staff: crmStaffFilter,
          followFrom: crmFollowFrom,
          followTo: crmFollowTo,
          lastContactFrom: crmLastContactFrom,
          lastContactTo: crmLastContactTo,
        },
      }),
    });
    setNewFilterName('');
    await loadWorkspaceData();
    flash('CRM Saved Filter stored.');
  };

  const applyCrmSavedFilter = (f: CRMSavedFilter) => {
    try {
      const parsed = JSON.parse(f.filter_json) as Record<string, string>;
      setCrmSearchQ(parsed.q || '');
      setCrmStageFilter(parsed.stage || 'All');
      setCrmTagFilter(parsed.tag || '');
      setCrmStaffFilter(parsed.staff || 'All');
      setCrmFollowFrom(parsed.followFrom || '');
      setCrmFollowTo(parsed.followTo || '');
      setCrmLastContactFrom(parsed.lastContactFrom || '');
      setCrmLastContactTo(parsed.lastContactTo || '');
      flash(`Applied saved filter: ${f.name}`);
    } catch {
      // ignore invalid json
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ recipientCount: number }>('/api/crm/broadcast', {
      method: 'POST',
      body: JSON.stringify({ segment: broadcastSeg, channel: broadcastChan, message: broadcastMsg }),
    });
    setBroadcastMsg('');
    await loadWorkspaceData();
    flash(`Broadcast logged & dispatched to ${res.recipientCount} buyers via ${broadcastChan.toUpperCase()}.`);
  };

  // ── ADMIN SEARCH & CSV DOWNLOAD WITH AUTH ────────────────────────────────
  const runAdminSearch = useCallback(async () => {
    if (!token || !isAdmin) return;
    setAdminSearchBusy(true);
    try {
      const params = new URLSearchParams();
      params.set('q', adminSearchQ.trim());
      params.set('type', adminSearchType);
      if (adminSearchFrom) params.set('from', adminSearchFrom);
      if (adminSearchTo) params.set('to', adminSearchTo);
      const res = await apiFetch<{ results: typeof adminSearchHits }>(`/api/admin/search?${params.toString()}`);
      setAdminSearchHits(res.results);
    } finally {
      setAdminSearchBusy(false);
    }
  }, [token, isAdmin, adminSearchQ, adminSearchType, adminSearchFrom, adminSearchTo, apiFetch]);

  useEffect(() => {
    if (tab === 'search' && isAdmin) {
      runAdminSearch();
    }
  }, [tab, isAdmin, runAdminSearch]);

  const exportAdminSearchCsv = async () => {
    const params = new URLSearchParams();
    params.set('q', adminSearchQ.trim());
    params.set('type', adminSearchType);
    if (adminSearchFrom) params.set('from', adminSearchFrom);
    if (adminSearchTo) params.set('to', adminSearchTo);
    const res = await fetch(`/api/admin/search/export?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mauli-agro-admin-search.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadCsv = async (type: 'leads' | 'rates' | 'quotations' | 'orders') => {
    const res = await fetch(`/api/admin/export/${type}`, { headers: { Authorization: `Bearer ${token}` } });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mauli-agro-${type}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── GLOBAL SETTINGS & 301 REDIRECTS HANDLERS ─────────────────────────────
  const handleSettingsUpload = async (file: File, field: 'logo_url' | 'hero_image_url' | 'about_image_url') => {
    setUploadingGlobalAsset(field);
    try {
      const dataUrl = await compressImageToWebP(file);
      const res = await apiFetch<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, filename: file.name }),
      });
      setSettingsDraft((prev) => ({ ...prev, [field]: res.url }));
      flash('Asset uploaded & converted to WebP. Preview or Publish to apply everywhere.');
    } finally {
      setUploadingGlobalAsset(null);
    }
  };

  const handlePublishGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ ...settingsDraft, change_note: changeNote || 'Updated global branding & settings' }),
    });
    setPreviewSettings(null);
    setChangeNote('');
    await Promise.all([refreshBootstrap(), loadWorkspaceData()]);
    flash('Global Settings published live everywhere! Server & edge caches cleared.');
  };

  const handleRollbackSettings = async (versionId: number, versionNumber: number) => {
    const res = await apiFetch<{ settings: BusinessInfo }>(`/api/admin/settings/rollback/${versionId}`, { method: 'POST' });
    setPreviewSettings(null);
    setSettingsDraft(res.settings);
    await Promise.all([refreshBootstrap(), loadWorkspaceData()]);
    flash(`Rolled back Global Settings to v${versionNumber} live everywhere.`);
  };

  const handleAddRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/redirects', {
      method: 'POST',
      body: JSON.stringify(newRedirect),
    });
    setNewRedirect({ from_path: '', to_path: '' });
    await Promise.all([refreshBootstrap(), loadWorkspaceData()]);
    flash('301 SEO Redirect rule added & active.');
  };

  const handleDeleteRedirect = async (id: number) => {
    await apiFetch(`/api/admin/redirects/${id}`, { method: 'DELETE' });
    await Promise.all([refreshBootstrap(), loadWorkspaceData()]);
    flash('301 Redirect removed.');
  };

  // ── LOGIN SCREEN ─────────────────────────────────────────────────────────
  if (!isPrivileged) {
    return (
      <div className="bg-[#FDFBF7] py-10 min-h-[78vh]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <PageTopBar crumbs={[{ label: 'Admin & CRM Login' }]} />
        </div>
        <div className="mx-auto max-w-md px-4">
          <div className="rounded-2xl border border-[#E6DEC8] bg-white p-6 sm:p-8 shadow-sm space-y-5">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">Owner & Staff Portal</div>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#3E2723]">Mauli Agro Admin & CRM</h1>
            </div>

            {adminStatus && !adminStatus.isClaimed ? (
              <form onSubmit={handleClaimAdmin} className="space-y-3.5">
                <div className="rounded-lg border border-[#EAA221]/40 bg-[#FDFBF7] p-3 text-xs text-[#5D4037]">
                  First-run Owner Setup: Claim the primary Admin account for Mauli Agro.
                </div>
                <input type="text" required value={claimName} onChange={(e) => setClaimName(e.target.value)} placeholder="Owner Name" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm" />
                <input type="text" required value={claimUser} onChange={(e) => setClaimUser(e.target.value)} placeholder="Admin Username" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm" />
                <input type="tel" required value={claimMobile} onChange={(e) => setClaimMobile(e.target.value)} placeholder="Mobile (for 2FA OTP)" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-sm" />
                <input type="password" required minLength={8} value={claimPass} onChange={(e) => setClaimPass(e.target.value)} placeholder="Set Password (min 8 chars)" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm" />
                {authErr && <p className="text-xs text-[#C62828]">{authErr}</p>}
                <button type="submit" disabled={authBusy} className="w-full rounded-lg bg-[#3E2723] py-2.5 text-sm font-semibold text-white cursor-pointer">
                  {authBusy ? 'Initializing...' : 'Initialize Owner Admin Account'}
                </button>
              </form>
            ) : !needs2FA ? (
              <form onSubmit={handleStep1Login} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Username</label>
                  <input type="text" required value={loginUser} onChange={(e) => setLoginUser(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Password</label>
                  <input type="password" required value={loginPass} onChange={(e) => setLoginPass(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm" />
                </div>
                {authErr && <p className="text-xs text-[#C62828]">{authErr}</p>}
                <button type="submit" disabled={authBusy} className="w-full rounded-lg bg-[#3E2723] py-2.5 text-sm font-semibold text-white hover:bg-[#2A1A17] cursor-pointer">
                  {authBusy ? 'Checking...' : 'Continue to 2FA Verification'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleStep2Verify} className="space-y-4">
                {demoOtp && (
                  <div className="rounded-lg border border-[#2E7D32]/30 bg-[#2E7D32]/5 p-3 text-xs text-[#2E7D32]">
                    2FA Security Code (Sandbox): <strong className="font-mono-num text-sm">{demoOtp}</strong>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">6-Digit 2FA OTP</label>
                  <input type="text" required maxLength={6} value={otpCode} onChange={(e) => setOtpCode(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 font-mono-num text-sm" />
                </div>
                {authErr && <p className="text-xs text-[#C62828]">{authErr}</p>}
                <button type="submit" disabled={authBusy} className="w-full rounded-lg bg-[#2E7D32] py-2.5 text-sm font-semibold text-white cursor-pointer">
                  {authBusy ? 'Verifying 2FA...' : 'Verify 2FA & Sign In'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── AUTHENTICATED ADMIN & CRM WORKSPACE ──────────────────────────────────
  const navTabs: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
    requiresUpload?: boolean;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, adminOnly: true },
    { id: 'rates', label: 'Live Rates', icon: TrendingUp, adminOnly: true },
    { id: 'products', label: 'Products (3-Part Edit)', icon: Boxes, adminOnly: true },
    { id: 'media', label: 'Media Library', icon: Images, requiresUpload: true },
    { id: 'qr', label: 'QR Codes & Scanner', icon: QrCode },
    { id: 'analytics', label: 'Analytics', icon: BarChart3, adminOnly: true },
    { id: 'crm', label: 'CRM & Leads', icon: MessageSquare },
    { id: 'orders', label: 'Orders & Quotes', icon: Package },
    { id: 'cms', label: 'CMS, SEO & Blog', icon: Globe2, adminOnly: true },
    { id: 'settings', label: 'Global Settings & 301', icon: Settings, adminOnly: true },
    { id: 'search', label: 'Search & Analytics', icon: Search, adminOnly: true },
    { id: 'users', label: 'Staff & Audit Log', icon: Users, adminOnly: true },
    { id: 'guide', label: 'Google SEO Checklist', icon: BookOpen, adminOnly: true },
  ];

  const visibleTabs = navTabs.filter((item) => (!item.adminOnly || isAdmin) && (!item.requiresUpload || canUploadMedia));

  return (
    <div className="bg-[#FDFBF7] min-h-[84vh] py-6">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <PageTopBar crumbs={[{ label: isAdmin ? 'Owner Admin & CRM' : 'Sales Staff CRM' }]} />
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6DEC8] bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <Shield className="h-6 w-6 text-[#2E7D32]" />
            <div>
              <h1 className="font-display text-xl font-bold text-[#3E2723]">
                Mauli Agro {isAdmin ? 'Owner Admin & CRM' : 'Sales Staff CRM'}
              </h1>
              <div className="text-xs text-[#6D4C41]">
                Signed in as <strong>{user.name}</strong> ({user.role.toUpperCase()})
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {statusMsg && (
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E7D32]/10 px-3 py-1.5 text-xs font-semibold text-[#2E7D32]">
                <CheckCircle2 className="h-4 w-4" />
                <span>{statusMsg}</span>
              </div>
            )}
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {visibleTabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (tab === 'products' && showAddProd && addProdDirty && item.id !== 'products') {
                    setPendingTabSwitch(item.id);
                    return;
                  }
                  setTab(item.id);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  tab === item.id ? 'bg-[#3E2723] text-white' : 'border border-[#E6DEC8] bg-white text-[#5D4037] hover:bg-[#FAF6EE]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {pendingTabSwitch && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4">
              <h3 className="font-display text-lg font-bold text-[#3E2723]">Unsaved Product Form Changes</h3>
              <p className="text-xs text-[#5D4037]">
                You have unsaved fields or uploaded photos in the Add Product form. Discard them and switch tabs?
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingTabSwitch(null)}
                  className="rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer"
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = pendingTabSwitch;
                    setPendingTabSwitch(null);
                    setShowAddProd(false);
                    setAddProdDirty(false);
                    setTab(target);
                  }}
                  className="rounded-lg bg-[#C62828] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Discard &amp; Switch Tab
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── 1. OVERVIEW ───────────────────────────────────────────────── */}
        {tab === 'overview' && isAdmin && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                <div className="text-xs text-[#6D4C41]">Today&apos;s Leads</div>
                <div className="mt-1 font-mono-num text-3xl font-bold text-[#3E2723]">{overview.todayLeads}</div>
              </div>
              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                <div className="text-xs text-[#6D4C41]">Registered Buyers</div>
                <div className="mt-1 font-mono-num text-3xl font-bold text-[#2E7D32]">{overview.totalCustomers}</div>
              </div>
              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                <div className="text-xs text-[#6D4C41]">Active Quotations</div>
                <div className="mt-1 font-mono-num text-3xl font-bold text-[#EAA221]">{overview.pendingQuotes}</div>
              </div>
              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                <div className="text-xs text-[#6D4C41]">Total Orders</div>
                <div className="mt-1 font-mono-num text-3xl font-bold text-[#3E2723]">{overview.totalOrders}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                <h2 className="font-display text-lg font-bold text-[#3E2723] mb-3">Top Demanded Varieties</h2>
                <div className="divide-y divide-[#F5EFE2] text-sm">
                  {overview.topProducts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <div className="font-semibold text-[#3E2723]">{p.title_en}</div>
                        <div className="text-xs text-[#6D4C41]">{p.variety}</div>
                      </div>
                      <div className="text-right font-mono-num">
                        <div className="font-bold text-[#3E2723]">₹{p.rate_inr?.toLocaleString('en-IN')}/qtl</div>
                        <div className="text-xs text-[#2E7D32]">{p.quote_count} quotes</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                <h2 className="font-display text-lg font-bold text-[#3E2723] mb-3">Quick Exports</h2>
                <div className="grid grid-cols-2 gap-3">
                  {(['leads', 'rates', 'quotations', 'orders'] as const).map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => downloadCsv(ex)}
                      className="flex items-center justify-center gap-2 rounded-xl border border-[#E6DEC8] bg-[#FDFBF7] py-3 text-xs font-semibold text-[#3E2723] hover:bg-[#F4C430] cursor-pointer"
                    >
                      <FileDown className="h-4 w-4" />
                      <span className="capitalize">Export {ex} (Excel/CSV)</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── 2. LIVE RATES MANAGER ─────────────────────────────────────── */}
        {tab === 'rates' && isAdmin && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#3E2723]">Daily Live Rate Control (Instant WebSocket Publish)</h2>
                  <p className="text-xs text-[#6D4C41]">Updating any rate immediately pushes to all live website tickers & rate boards without reload.</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => downloadCsv('rates')} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                    Export CSV
                  </button>
                  <button type="button" onClick={publishBulkRates} className="rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#236327] cursor-pointer">
                    Publish All Modified Rates Live
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#EFE7D6] bg-[#FDFBF7] text-xs uppercase text-[#6D4C41]">
                    <tr>
                      <th className="px-4 py-3">Variety</th>
                      <th className="px-4 py-3">Current Rate</th>
                      <th className="px-4 py-3">One-Click Adjust</th>
                      <th className="px-4 py-3">New Rate Input</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5EFE2]">
                    {rates.map((r) => (
                      <tr key={r.product_id}>
                        <td className="px-4 py-3 font-semibold text-[#3E2723]">
                          {r.title_en}
                          <div className="text-xs font-normal text-[#6D4C41]">{r.title_mr}</div>
                        </td>
                        <td className="px-4 py-3 font-mono-num font-bold text-[#3E2723]">
                          ₹{r.rate_inr.toLocaleString('en-IN')}
                          <span className="ml-1 text-xs font-normal text-[#6D4C41]">{formatUnitShort(r.unit)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => publishSingleRate(r.product_id, r.rate_inr - 100)}
                              className="rounded border border-[#D7CCB8] px-2 py-1 font-mono-num text-xs text-[#C62828] cursor-pointer"
                            >
                              -₹100
                            </button>
                            <button
                              type="button"
                              onClick={() => publishSingleRate(r.product_id, r.rate_inr + 100)}
                              className="rounded border border-[#D7CCB8] px-2 py-1 font-mono-num text-xs text-[#2E7D32] cursor-pointer"
                            >
                              +₹100
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            value={rateDrafts[r.product_id] ?? r.rate_inr}
                            onChange={(e) => setRateDrafts((prev) => ({ ...prev, [r.product_id]: e.target.value }))}
                            className="w-32 rounded-lg border border-[#D7CCB8] px-3 py-1.5 font-mono-num text-sm"
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => publishSingleRate(r.product_id, Number(rateDrafts[r.product_id] || r.rate_inr))}
                            className="rounded-lg bg-[#F4C430] px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EAA221] cursor-pointer"
                          >
                            Publish Now
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Scheduled Rate Publisher */}
            <form onSubmit={scheduleRate} className="rounded-2xl border border-[#E6DEC8] bg-white p-5 flex flex-wrap items-end gap-4">
              <div>
                <div className="text-xs font-semibold text-[#5D4037] mb-1">Schedule Future Rate</div>
                <select value={schedPid} onChange={(e) => setSchedPid(Number(e.target.value))} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm">
                  {rates.map((r) => (
                    <option key={r.product_id} value={r.product_id}>{r.title_en}</option>
                  ))}
                </select>
              </div>
              <div>
                <div className="text-xs font-semibold text-[#5D4037] mb-1">Scheduled Rate (₹/qtl)</div>
                <input type="number" required value={schedRate} onChange={(e) => setSchedRate(e.target.value)} className="rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-sm w-36" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#5D4037] mb-1">Publish At (UTC)</div>
                <input type="datetime-local" required value={schedDate} onChange={(e) => setSchedDate(e.target.value)} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Schedule Rate
              </button>
            </form>
          </div>
        )}

        {/* ── 3. PRODUCT MANAGEMENT (SINGLE-FORM CREATE + 3-PART EDIT) ─── */}
        {tab === 'products' && isAdmin && (
          <div className="space-y-6">
            {!showAddProd ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#3E2723]">Product Catalog — Manage &amp; Add Products</h2>
                    <p className="text-xs text-[#6D4C41]">Add new wholesale turmeric varieties in one form, or edit Title, Image/Video, and Price independently.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddProd(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E7D32] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#236327] whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>+ Add New Product</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  {products.map((p) => {
                    const r = rates.find((x) => x.product_id === p.id);
                    const isDraft = p.status === 'draft';
                    return (
                      <div key={p.id} className="rounded-2xl border border-[#E6DEC8] bg-white p-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div className="flex items-center gap-4">
                          <img src={p.image_url} alt={p.title_en} referrerPolicy="no-referrer" className="h-20 w-24 rounded-xl border border-[#E6DEC8] object-cover shrink-0 bg-[#FAF6EE]" />
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                              <span className={isDraft ? 'text-[#B45309]' : 'text-[#2E7D32]'}>
                                {isDraft ? 'DRAFT' : 'Published'} · {p.variety} · {p.stock_status} · {p.is_visible ? 'Visible' : 'Hidden'}
                              </span>
                              {p.product_code && (
                                <span className="font-mono-num text-[11px] text-[#6D4C41]">· {p.product_code}</span>
                              )}
                              {Number(p.is_featured) === 1 && (
                                <span className="text-[11px] text-[#EAA221]">★ Home Featured</span>
                              )}
                              {p.scheduled_publish_at && (
                                <span className="font-mono-num text-[11px] text-[#6D4C41]">· Scheduled {p.scheduled_publish_at}</span>
                              )}
                            </div>
                            <div className="font-display text-lg font-bold text-[#3E2723]">{p.title_en}</div>
                            <div className="text-xs text-[#6D4C41]">{p.title_mr} · {p.title_hi}</div>
                            <div className="mt-1 font-mono-num text-sm font-bold text-[#3E2723]">
                              ₹{(r?.rate_inr || 0).toLocaleString('en-IN')}/{formatUnitShort(r?.unit)}
                            </div>
                          </div>
                        </div>

                        {/* 3 Separate Independent Edit Controls + Full Meta + Publish Draft + Delete */}
                        <div className="flex flex-wrap gap-2">
                          {isDraft && (
                            <button
                              type="button"
                              onClick={() => void publishDraftProduct(p)}
                              className="rounded-lg bg-[#2E7D32] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#236327] cursor-pointer"
                            >
                              Publish Now
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTitlePid(p.id);
                              setTitleDraft({ title_mr: p.title_mr, title_hi: p.title_hi, title_en: p.title_en });
                            }}
                            className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                          >
                            1. Edit Title Only
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingImagePid(p.id);
                              setImageDraft({ image_url: p.image_url, video_url: p.video_url || '' });
                            }}
                            className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                          >
                            2. Edit Image/Video Only
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPricePid(p.id);
                              setPriceDraft(String(r?.rate_inr || 16000));
                            }}
                            className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#2E7D32] hover:bg-[#EFE7D6] cursor-pointer"
                          >
                            3. Edit Price Only
                          </button>
                          <button
                            type="button"
                            onClick={() => openProductGalleryManager(p)}
                            className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                          >
                            Gallery Photos
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMetaPid(p.id);
                              setMetaDraft(p);
                            }}
                            className="rounded-lg border border-[#3E2723] px-3 py-1.5 text-xs font-semibold text-[#3E2723] cursor-pointer"
                          >
                            Specs / Stock / SEO
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id)}
                            className="rounded-lg border border-[#C62828]/30 p-1.5 text-[#C62828] cursor-pointer"
                            aria-label="Delete product"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <AddProductForm
                onCancel={() => {
                  setShowAddProd(false);
                  setAddProdDirty(false);
                }}
                onSaved={async (created) => {
                  setAddProdDirty(false);
                  await Promise.all([refreshBootstrap(), loadWorkspaceData()]);
                  flash(`Saved "${created.title_en}" (${created.status}).`);
                }}
                onDirtyChange={setAddProdDirty}
              />
            )}

            {/* Independent Modals */}
            {editingTitlePid !== null && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
                <form onSubmit={saveTitleOnly} className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4">
                  <h3 className="font-display text-lg font-bold text-[#3E2723]">Edit Title Only (MR / HI / EN)</h3>
                  <input type="text" required value={titleDraft.title_mr} onChange={(e) => setTitleDraft({ ...titleDraft, title_mr: e.target.value })} placeholder="Marathi Title" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm" />
                  <input type="text" required value={titleDraft.title_hi} onChange={(e) => setTitleDraft({ ...titleDraft, title_hi: e.target.value })} placeholder="Hindi Title" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm" />
                  <input type="text" required value={titleDraft.title_en} onChange={(e) => setTitleDraft({ ...titleDraft, title_en: e.target.value })} placeholder="English Title" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm" />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setEditingTitlePid(null)} className="rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs">Cancel</button>
                    <button type="submit" className="rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Save Titles</button>
                  </div>
                </form>
              </div>
            )}

            {editingImagePid !== null && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
                <form onSubmit={saveImageOnly} className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4">
                  <h3 className="font-display text-lg font-bold text-[#3E2723]">Edit Product Image / Video Only</h3>
                  <img src={imageDraft.image_url} alt="Preview" className="h-40 w-full rounded-xl object-cover border border-[#E6DEC8]" />
                  <label className="inline-flex items-center gap-2 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-4 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                    <ImagePlus className="h-4 w-4 text-[#2E7D32]" />
                    <span>{uploadingImg ? 'Compressing to WebP...' : 'Upload New Photo (Auto-WebP)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImageFileUpload(f);
                      }}
                    />
                  </label>
                  <input type="text" value={imageDraft.image_url} onChange={(e) => setImageDraft({ ...imageDraft, image_url: e.target.value })} placeholder="/assets/... or /uploads/..." className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs font-mono-num" />
                  <input type="text" value={imageDraft.video_url} onChange={(e) => setImageDraft({ ...imageDraft, video_url: e.target.value })} placeholder="Video URL (optional)" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setEditingImagePid(null)} className="rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs">Cancel</button>
                    <button type="submit" className="rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Save Media</button>
                  </div>
                </form>
              </div>
            )}

            {editingPricePid !== null && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
                <form onSubmit={savePriceOnly} className="w-full max-w-sm rounded-2xl bg-white p-6 space-y-4">
                  <h3 className="font-display text-lg font-bold text-[#3E2723]">Edit Price Only (₹ / Quintal)</h3>
                  <input type="number" required value={priceDraft} onChange={(e) => setPriceDraft(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2.5 font-mono-num text-lg font-bold" />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setEditingPricePid(null)} className="rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs">Cancel</button>
                    <button type="submit" className="rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Publish Rate Live</button>
                  </div>
                </form>
              </div>
            )}

            {editingMetaPid !== null && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
                <form onSubmit={saveProductMeta} className="w-full max-w-2xl rounded-2xl bg-white p-6 space-y-3 my-8">
                  <h3 className="font-display text-lg font-bold text-[#3E2723]">Edit Specs, Stock Status, Visibility &amp; SEO</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <select value={metaDraft.stock_status || 'In Stock'} onChange={(e) => setMetaDraft({ ...metaDraft, stock_status: e.target.value as Product['stock_status'] })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs">
                      <option value="In Stock">In Stock</option>
                      <option value="Limited Stock">Limited Stock</option>
                      <option value="Seasonal Pre-Order">Seasonal Pre-Order</option>
                      <option value="Out of Stock">Out of Stock</option>
                    </select>
                    <select value={metaDraft.status || 'published'} onChange={(e) => setMetaDraft({ ...metaDraft, status: e.target.value as 'draft' | 'published' })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs">
                      <option value="published">Status: Published</option>
                      <option value="draft">Status: Draft</option>
                    </select>
                    <select value={metaDraft.is_visible ?? 1} onChange={(e) => setMetaDraft({ ...metaDraft, is_visible: Number(e.target.value) })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs">
                      <option value={1}>Visible on Website</option>
                      <option value={0}>Hidden</option>
                    </select>
                    <input type="text" value={metaDraft.product_code || ''} onChange={(e) => setMetaDraft({ ...metaDraft, product_code: e.target.value })} placeholder="Product Code" className="rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs" />
                    <input type="text" value={metaDraft.curcumin_pct || ''} onChange={(e) => setMetaDraft({ ...metaDraft, curcumin_pct: e.target.value })} placeholder="Curcumin %" className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                    <input type="text" value={metaDraft.moisture_pct || ''} onChange={(e) => setMetaDraft({ ...metaDraft, moisture_pct: e.target.value })} placeholder="Moisture %" className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Number(metaDraft.is_featured) === 1}
                      onChange={(e) => setMetaDraft({ ...metaDraft, is_featured: e.target.checked ? 1 : 0 })}
                      className="h-4 w-4 accent-[#EAA221]"
                    />
                    <span>Show in Home page featured products</span>
                  </label>
                  <textarea rows={2} value={metaDraft.desc_mr || ''} onChange={(e) => setMetaDraft({ ...metaDraft, desc_mr: e.target.value })} placeholder="Marathi Description" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                  <textarea rows={2} value={metaDraft.desc_hi || ''} onChange={(e) => setMetaDraft({ ...metaDraft, desc_hi: e.target.value })} placeholder="Hindi Description" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                  <textarea rows={2} value={metaDraft.desc_en || ''} onChange={(e) => setMetaDraft({ ...metaDraft, desc_en: e.target.value })} placeholder="English Description" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                  <input type="text" value={metaDraft.seo_title_en || ''} onChange={(e) => setMetaDraft({ ...metaDraft, seo_title_en: e.target.value })} placeholder="SEO Title (EN)" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                  <input type="text" value={metaDraft.seo_keywords_en || ''} onChange={(e) => setMetaDraft({ ...metaDraft, seo_keywords_en: e.target.value })} placeholder="SEO Keywords (EN)" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setEditingMetaPid(null)} className="rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs">Cancel</button>
                    <button type="submit" className="rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Save All Details</button>
                  </div>
                </form>
              </div>
            )}

            {/* Multi-Image Product Gallery & Cover Picker Modal */}
            {editingGalleryPid !== null && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
                <div className="w-full max-w-2xl rounded-2xl bg-white p-6 space-y-4 my-8 text-xs">
                  <div className="flex items-center justify-between border-b border-[#EFE7D6] pb-3">
                    <h3 className="font-display text-lg font-bold text-[#3E2723]">Product Gallery Photos &amp; Cover Image</h3>
                    <button type="button" onClick={() => setEditingGalleryPid(null)} className="text-[#5D4037] font-semibold cursor-pointer">Close ✕</button>
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {galleryDraft.map((item, idx) => (
                      <div
                        key={`${item.url}-${idx}`}
                        draggable
                        onDragStart={() => setDragGalleryIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragGalleryIdx === null || dragGalleryIdx === idx) return;
                          const next = [...galleryDraft];
                          const [moved] = next.splice(dragGalleryIdx, 1);
                          next.splice(idx, 0, moved);
                          setGalleryDraft(next);
                          setDragGalleryIdx(null);
                        }}
                        onDragEnd={() => setDragGalleryIdx(null)}
                        className={`flex items-center justify-between gap-3 rounded-xl border bg-[#FDFBF7] p-2.5 cursor-grab ${
                          dragGalleryIdx === idx ? 'border-[#2E7D32] opacity-70' : 'border-[#EFE7D6]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GripVertical className="h-4 w-4 text-[#8D7B68] shrink-0" />
                          <img src={item.url} alt={item.alt_en || 'Gallery'} className="h-12 w-14 rounded-lg object-cover border border-[#E6DEC8]" />
                          <div className="min-w-0">
                            <div className="font-mono-num truncate text-[11px] text-[#3E2723]">{item.url}</div>
                            {galleryCoverUrl === item.url && (
                              <span className="text-[10px] font-bold text-[#2E7D32]">PRIMARY COVER IMAGE</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setGalleryCoverUrl(item.url)}
                            className={`rounded px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                              galleryCoverUrl === item.url ? 'bg-[#2E7D32] text-white' : 'border border-[#D7CCB8] bg-white'
                            }`}
                          >
                            {galleryCoverUrl === item.url ? 'Cover' : 'Set Cover'}
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              const next = [...galleryDraft];
                              const [m] = next.splice(idx, 1);
                              next.splice(idx - 1, 0, m);
                              setGalleryDraft(next);
                            }}
                            className="rounded border border-[#D7CCB8] bg-white p-1 disabled:opacity-40 cursor-pointer"
                            aria-label="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === galleryDraft.length - 1}
                            onClick={() => {
                              const next = [...galleryDraft];
                              const [m] = next.splice(idx, 1);
                              next.splice(idx + 1, 0, m);
                              setGalleryDraft(next);
                            }}
                            className="rounded border border-[#D7CCB8] bg-white p-1 disabled:opacity-40 cursor-pointer"
                            aria-label="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setGalleryDraft((prev) => prev.filter((_, i) => i !== idx))}
                            className="rounded border border-[#C62828]/30 bg-white p-1 text-[#C62828] cursor-pointer"
                            aria-label="Remove photo"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-[#EFE7D6] pt-3 space-y-2">
                    <div className="font-semibold text-[#3E2723]">Add Photo from Media Library</div>
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-36 overflow-y-auto">
                      {libraryPickerItems.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (!galleryDraft.some((g) => g.url === m.url)) {
                              setGalleryDraft((prev) => [...prev, { url: m.url, alt_mr: m.alt_mr, alt_hi: m.alt_hi, alt_en: m.alt_en }]);
                            }
                          }}
                          className="overflow-hidden rounded-lg border border-[#E6DEC8] hover:border-[#2E7D32] cursor-pointer"
                          title={m.title_en}
                        >
                          <img src={m.thumb_url || m.url} alt={m.title_en} className="h-14 w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setEditingGalleryPid(null)} className="rounded-lg border border-[#D7CCB8] px-4 py-2 font-semibold cursor-pointer">
                      Cancel
                    </button>
                    <button type="button" onClick={saveProductGallery} className="rounded-lg bg-[#2E7D32] px-5 py-2 font-semibold text-white cursor-pointer">
                      Save Product Gallery
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── 3B. MEDIA LIBRARY TAB (ADMIN + AUTHORIZED STAFF) ────────── */}
        {tab === 'media' && canUploadMedia && (
          <MediaLibraryTab
            isAdmin={Boolean(isAdmin)}
            canUpload={canUploadMedia}
            onNotify={flash}
            onWorkspaceRefresh={loadWorkspaceData}
          />
        )}

        {/* ── 4. BUILT-IN CRM (PIPELINE / REPORTS / BROADCAST) ──────────── */}
        {tab === 'crm' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                <button type="button" onClick={() => setCrmView('pipeline')} className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${crmView === 'pipeline' ? 'bg-[#3E2723] text-white' : 'bg-white border border-[#E6DEC8]'}`}>
                  Lead Pipeline ({leads.length})
                </button>
                <button type="button" onClick={() => setCrmView('reports')} className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${crmView === 'reports' ? 'bg-[#3E2723] text-white' : 'bg-white border border-[#E6DEC8]'}`}>
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>Sales Reports</span>
                </button>
                <button type="button" onClick={() => setCrmView('broadcast')} className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${crmView === 'broadcast' ? 'bg-[#3E2723] text-white' : 'bg-white border border-[#E6DEC8]'}`}>
                  <Send className="h-3.5 w-3.5" />
                  <span>Bulk WhatsApp/SMS Broadcast</span>
                </button>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => downloadCsv('leads')} className="rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                  Export Leads CSV
                </button>
                <button type="button" onClick={() => setShowNewLeadForm((v) => !v)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4C430] px-3.5 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Log Manual Call / Lead</span>
                </button>
              </div>
            </div>

            {showNewLeadForm && (
              <form onSubmit={handleAddLead} className="rounded-2xl border border-[#E6DEC8] bg-white p-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input type="text" required placeholder="Contact Name *" value={newLead.name} onChange={(e) => setNewLead({ ...newLead, name: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <input type="tel" required placeholder="Mobile *" value={newLead.mobile} onChange={(e) => setNewLead({ ...newLead, mobile: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs" />
                <input type="text" placeholder="Company" value={newLead.company} onChange={(e) => setNewLead({ ...newLead, company: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <input type="text" placeholder="District" value={newLead.district} onChange={(e) => setNewLead({ ...newLead, district: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <input type="text" placeholder="Tags (e.g. Hingoli traders)" value={newLead.tags} onChange={(e) => setNewLead({ ...newLead, tags: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <input type="date" value={newLead.follow_up_date} onChange={(e) => setNewLead({ ...newLead, follow_up_date: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <input type="text" placeholder="Call notes & quantity..." value={newLead.notes} onChange={(e) => setNewLead({ ...newLead, notes: e.target.value })} className="sm:col-span-2 rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <button type="submit" className="rounded-lg bg-[#3E2723] py-2 text-xs font-semibold text-white cursor-pointer">Save Call Lead</button>
              </form>
            )}

            {crmView === 'pipeline' && (
              <div className="space-y-4">
                {/* CRM Search & Saved Filters Bar */}
                <div className="rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
                    <div className="relative sm:col-span-2">
                      <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D4C41]" />
                      <input
                        type="text"
                        value={crmSearchQ}
                        onChange={(e) => setCrmSearchQ(e.target.value)}
                        placeholder="Search name, mobile, district, product..."
                        className="w-full rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] pl-8 pr-3 py-1.5"
                      />
                    </div>
                    <select value={crmStageFilter} onChange={(e) => setCrmStageFilter(e.target.value)} className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-1.5">
                      <option value="All">All Stages</option>
                      {STAGES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={crmTagFilter}
                      onChange={(e) => setCrmTagFilter(e.target.value)}
                      placeholder="Filter by tag..."
                      className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-1.5"
                    />
                    <select value={crmStaffFilter} onChange={(e) => setCrmStaffFilter(e.target.value)} className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-1.5">
                      <option value="All">All Staff</option>
                      {staffList.map((s) => (
                        <option key={s.id} value={String(s.id)}>{s.name}</option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1">
                      <input type="date" title="Follow-up From" value={crmFollowFrom} onChange={(e) => setCrmFollowFrom(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2 py-1.5 font-mono-num" />
                      <input type="date" title="Follow-up To" value={crmFollowTo} onChange={(e) => setCrmFollowTo(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2 py-1.5 font-mono-num" />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-semibold text-[#6D4C41]">Last Contact Date:</span>
                    <input type="date" title="Last Contact From" value={crmLastContactFrom} onChange={(e) => setCrmLastContactFrom(e.target.value)} className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2 py-1 font-mono-num" />
                    <span className="text-[#8D7B68]">to</span>
                    <input type="date" title="Last Contact To" value={crmLastContactTo} onChange={(e) => setCrmLastContactTo(e.target.value)} className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2 py-1 font-mono-num" />
                  </div>

                  {/* Saved Filters + Save New Filter */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5EFE2] pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#6D4C41]">Saved Filters:</span>
                      {savedFilters.map((sf) => (
                        <span key={sf.id} className="inline-flex items-center gap-1 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-2.5 py-1">
                          <button type="button" onClick={() => applyCrmSavedFilter(sf)} className="font-semibold text-[#3E2723] hover:text-[#2E7D32] cursor-pointer">
                            {sf.name}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/crm/saved-filters/${sf.id}`, { method: 'DELETE' });
                              loadWorkspaceData();
                            }}
                            className="text-[#8D7B68] hover:text-[#C62828] cursor-pointer"
                            aria-label="Delete saved filter"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      {(crmSearchQ || crmStageFilter !== 'All' || crmTagFilter || crmStaffFilter !== 'All' || crmFollowFrom || crmFollowTo || crmLastContactFrom || crmLastContactTo) && (
                        <button
                          type="button"
                          onClick={() => {
                            setCrmSearchQ('');
                            setCrmStageFilter('All');
                            setCrmTagFilter('');
                            setCrmStaffFilter('All');
                            setCrmFollowFrom('');
                            setCrmFollowTo('');
                            setCrmLastContactFrom('');
                            setCrmLastContactTo('');
                          }}
                          className="text-[11px] font-semibold text-[#C62828] underline cursor-pointer ml-1"
                        >
                          Clear Filters ({filteredLeads.length}/{leads.length})
                        </button>
                      )}
                    </div>

                    <form onSubmit={handleSaveCrmFilter} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Filter name..."
                        value={newFilterName}
                        onChange={(e) => setNewFilterName(e.target.value)}
                        className="w-40 rounded-lg border border-[#D7CCB8] px-2.5 py-1"
                      />
                      <button type="submit" className="rounded-lg bg-[#3E2723] px-3 py-1 font-semibold text-white cursor-pointer">
                        Save Filter
                      </button>
                    </form>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-6">
                  {STAGES.map((stage) => {
                    const stageLeads = filteredLeads.filter((l) => l.stage === stage);
                    return (
                      <div key={stage} className="rounded-2xl border border-[#E6DEC8] bg-white p-3 space-y-3">
                        <div className="flex items-center justify-between border-b border-[#F5EFE2] pb-2">
                          <span className="text-xs font-bold text-[#3E2723]">{stage}</span>
                          <span className="font-mono-num text-xs font-semibold text-[#6D4C41]">{stageLeads.length}</span>
                        </div>
                        <div className="space-y-2.5">
                          {stageLeads.map((l) => (
                            <div
                              key={l.id}
                              onClick={() => setSelectedLead(l)}
                              className="rounded-xl border border-[#EFE7D6] bg-[#FDFBF7] p-3 text-xs space-y-1.5 cursor-pointer hover:border-[#EAA221]"
                            >
                              <div className="font-bold text-[#3E2723]">{l.name}</div>
                              <div className="text-[#6D4C41]">{l.company || l.business_type} · {l.district}</div>
                              <div className="font-mono-num font-semibold text-[#2E7D32]">
                                {l.quantity_kg.toLocaleString('en-IN')} kg · ₹{l.estimated_value_inr.toLocaleString('en-IN')}
                              </div>
                              {l.follow_up_date && (
                                <div className="text-[10px] text-[#6D4C41]">Follow-up: {l.follow_up_date}</div>
                              )}
                              <div className="text-[10px] text-[#8D7B68] font-mono-num">
                                Last contact: {(l.last_contact_at || l.updated_at || '').slice(0, 10)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {crmView === 'reports' && crmReports && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                    <div className="text-xs text-[#6D4C41]">Conversion Rate</div>
                    <div className="mt-1 font-mono-num text-2xl font-bold text-[#2E7D32]">{crmReports.conversionRate}%</div>
                  </div>
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                    <div className="text-xs text-[#6D4C41]">Total Pipeline Volume</div>
                    <div className="mt-1 font-mono-num text-2xl font-bold text-[#3E2723]">{(crmReports.totalVolumeKg / 1000).toFixed(1)} MT</div>
                  </div>
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                    <div className="text-xs text-[#6D4C41]">Total Leads</div>
                    <div className="mt-1 font-mono-num text-2xl font-bold text-[#3E2723]">{crmReports.totalLeads}</div>
                  </div>
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                    <div className="text-xs text-[#6D4C41]">Deals Won</div>
                    <div className="mt-1 font-mono-num text-2xl font-bold text-[#2E7D32]">{crmReports.wonLeads}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                    <h3 className="font-display text-lg font-bold text-[#3E2723] mb-3">Leads by District</h3>
                    <div className="space-y-2.5 text-sm">
                      {crmReports.byDistrict.map((d) => (
                        <div key={d.district} className="flex items-center justify-between border-b border-[#F5EFE2] pb-2">
                          <span className="font-medium text-[#3E2723]">{d.district}</span>
                          <span className="font-mono-num text-xs text-[#5D4037]">
                            {d.count} leads · {(d.total_kg / 1000).toFixed(1)} MT · ₹{d.value.toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                    <h3 className="font-display text-lg font-bold text-[#3E2723] mb-3">Top Buyers by Order Value</h3>
                    <div className="space-y-2.5 text-sm">
                      {crmReports.topBuyers.map((b, i) => (
                        <div key={i} className="flex items-center justify-between border-b border-[#F5EFE2] pb-2">
                          <div>
                            <div className="font-semibold text-[#3E2723]">{b.name}</div>
                            <div className="text-xs text-[#6D4C41]">{b.company} · {b.district}</div>
                          </div>
                          <div className="text-right font-mono-num text-xs font-bold text-[#2E7D32]">
                            ₹{b.estimated_value_inr.toLocaleString('en-IN')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {crmView === 'broadcast' && (
              <form onSubmit={handleSendBroadcast} className="max-w-2xl rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#3E2723]">Bulk WhatsApp / SMS Rate Broadcast</h3>
                <div className="grid grid-cols-2 gap-3">
                  <select value={broadcastSeg} onChange={(e) => setBroadcastSeg(e.target.value)} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm">
                    <option value="All">All Leads & Buyers ({leads.length})</option>
                    <option value="Hingoli">Segment: Hingoli Traders</option>
                    <option value="Bulk">Segment: Bulk &gt;5 Tonnes</option>
                    <option value="Exporter">Segment: Exporters</option>
                  </select>
                  <select value={broadcastChan} onChange={(e) => setBroadcastChan(e.target.value as 'whatsapp' | 'sms')} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm">
                    <option value="whatsapp">WhatsApp Business Broadcast</option>
                    <option value="sms">Transactional SMS</option>
                  </select>
                </div>
                <textarea
                  rows={4}
                  required
                  value={broadcastMsg}
                  onChange={(e) => setBroadcastMsg(e.target.value)}
                  placeholder="Today Vasmat Mandi Rate update: Waigaon Fingers ₹16,800/qtl, Rajapuri ₹15,400/qtl..."
                  className="w-full rounded-lg border border-[#D7CCB8] p-3 text-sm"
                />
                <button type="submit" className="rounded-lg bg-[#2E7D32] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer">
                  Send Broadcast Now
                </button>
              </form>
            )}

            {/* Lead Inspector Drawer / Modal */}
            {selectedLead && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
                <div className="w-full max-w-2xl rounded-2xl bg-white p-6 space-y-4 my-8">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-display text-xl font-bold text-[#3E2723]">{selectedLead.name}</h3>
                      <div className="text-xs text-[#6D4C41] font-mono-num">
                        +91 {selectedLead.mobile} · {selectedLead.company} · {selectedLead.district}
                      </div>
                    </div>
                    <button type="button" onClick={() => setSelectedLead(null)} className="text-xs font-semibold text-[#5D4037] cursor-pointer">
                      Close ✕
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#6D4C41] mb-1">Pipeline Stage</label>
                      <select
                        value={selectedLead.stage}
                        onChange={(e) => handleLeadUpdate(selectedLead.id, { stage: e.target.value as CRMLead['stage'] })}
                        className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-2 text-xs"
                      >
                        {STAGES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#6D4C41] mb-1">Assign Sales Staff</label>
                      <select
                        value={selectedLead.assigned_staff_id || ''}
                        onChange={(e) => handleLeadUpdate(selectedLead.id, { assigned_staff_id: e.target.value ? Number(e.target.value) : null })}
                        className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-2 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {staffList.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#6D4C41] mb-1">Follow-up Reminder Date</label>
                      <input
                        type="date"
                        value={selectedLead.follow_up_date || ''}
                        onChange={(e) => handleLeadUpdate(selectedLead.id, { follow_up_date: e.target.value })}
                        className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Tag className="h-3.5 w-3.5 text-[#6D4C41]" />
                    <input
                      type="text"
                      defaultValue={selectedLead.tags}
                      onBlur={(e) => handleLeadUpdate(selectedLead.id, { tags: e.target.value })}
                      placeholder="Tags (comma-separated)"
                      className="flex-1 rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs"
                    />
                  </div>

                  <div className="border-t border-[#EFE7D6] pt-3">
                    <div className="text-xs font-bold text-[#3E2723] mb-2">Customer Activity Timeline</div>
                    <form onSubmit={handleLogActivity} className="flex gap-2 mb-3">
                      <select value={newActivityType} onChange={(e) => setNewActivityType(e.target.value)} className="rounded-lg border border-[#D7CCB8] px-2 py-1.5 text-xs">
                        <option value="call">Call</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="note">Note</option>
                      </select>
                      <input type="text" required value={newActivityText} onChange={(e) => setNewActivityText(e.target.value)} placeholder="Log call outcome or follow-up note..." className="flex-1 rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs" />
                      <button type="submit" className="rounded-lg bg-[#3E2723] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">Add</button>
                    </form>
                    <div className="max-h-44 overflow-y-auto space-y-2 text-xs">
                      {activities
                        .filter((a) => a.lead_id === selectedLead.id)
                        .map((a) => (
                          <div key={a.id} className="rounded-lg bg-[#FDFBF7] p-2.5 border border-[#EFE7D6]">
                            <span className="font-semibold text-[#2E7D32] uppercase">{a.activity_type}</span> ·{' '}
                            <span className="text-[#3E2723]">{a.summary}</span>
                            <div className="text-[10px] text-[#6D4C41] mt-0.5">{a.actor_name} · {a.created_at}</div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── 5. ORDERS & QUOTATIONS MANAGER ────────────────────────────── */}
        {tab === 'orders' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#3E2723]">Orders & Dispatch Tracking</h2>
                <button type="button" onClick={() => downloadCsv('orders')} className="rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs font-semibold cursor-pointer">
                  Export Orders
                </button>
              </div>
              <div className="space-y-2.5">
                {allOrders.map((o) => (
                  <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE7D6] bg-[#FDFBF7] p-4 text-sm">
                    <div>
                      <div className="font-mono-num text-xs font-bold text-[#2E7D32]">{o.order_number}</div>
                      <div className="font-semibold text-[#3E2723]">{o.product_name} ({o.quantity_kg} kg)</div>
                      <div className="text-xs text-[#6D4C41]">{o.tracking_note}</div>
                    </div>
                    <select
                      value={o.status}
                      onChange={async (e) => {
                        await apiFetch(`/api/crm/orders/${o.id}`, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) });
                        loadWorkspaceData();
                        flash(`Order ${o.order_number} moved to ${e.target.value}`);
                      }}
                      className="rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      {['Pending', 'Confirmed', 'Dispatched', 'Delivered'].map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#3E2723]">Generated PDF Quotations ({allQuotes.length})</h2>
                <button type="button" onClick={() => downloadCsv('quotations')} className="rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs font-semibold cursor-pointer">
                  Export Quotes
                </button>
              </div>
              <div className="overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-[#EFE7D6] text-[#6D4C41] uppercase">
                    <tr>
                      <th className="py-2 pr-3">Quote #</th>
                      <th className="py-2 pr-3">Buyer</th>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3 text-right">Qty</th>
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5EFE2]">
                    {allQuotes.map((q) => (
                      <tr key={q.id}>
                        <td className="py-2.5 pr-3 font-mono-num font-bold text-[#2E7D32]">{q.quote_number}</td>
                        <td className="py-2.5 pr-3">{q.customer_name} ({q.company_name || q.district})</td>
                        <td className="py-2.5 pr-3">{q.product_name}</td>
                        <td className="py-2.5 pr-3 text-right font-mono-num">{q.quantity_kg} kg</td>
                        <td className="py-2.5 text-right font-mono-num font-bold">₹{q.total_inr.toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ── 6. TRILINGUAL CMS, SEO, BLOG & GALLERY EDITOR ─────────────── */}
        {tab === 'cms' && isAdmin && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-[#3E2723]">Live Trilingual CMS Text Editor (MR / HI / EN)</h2>
                <input
                  type="text"
                  value={cmsSearch}
                  onChange={(e) => setCmsSearch(e.target.value)}
                  placeholder="Filter keys (hero, nav, about)..."
                  className="rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs w-64"
                />
              </div>

              <div className="max-h-96 overflow-y-auto divide-y divide-[#F5EFE2] text-xs">
                {cmsRows
                  .filter((r) => !cmsSearch || r.key.includes(cmsSearch) || r.value.toLowerCase().includes(cmsSearch.toLowerCase()))
                  .map((r) => {
                    const idKey = `${r.key}:${r.lang}`;
                    return (
                      <div key={idKey} className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                        <div className="w-48 shrink-0 font-mono-num font-semibold text-[#2E7D32]">
                          {r.key} [{r.lang.toUpperCase()}]
                        </div>
                        <input
                          type="text"
                          value={cmsEdits[idKey] ?? r.value}
                          onChange={(e) => setCmsEdits((prev) => ({ ...prev, [idKey]: e.target.value }))}
                          className="flex-1 rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch('/api/admin/cms', {
                              method: 'PUT',
                              body: JSON.stringify({ items: [{ key: r.key, lang: r.lang, value: cmsEdits[idKey] ?? r.value, section: r.section }] }),
                            });
                            await refreshBootstrap();
                            flash(`Saved ${r.key} [${r.lang.toUpperCase()}] live!`);
                          }}
                          className="rounded-lg bg-[#3E2723] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* SEO Meta Editor */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/admin/seo', { method: 'PUT', body: JSON.stringify(seoForm) });
                await refreshBootstrap();
                flash('SEO Meta Tags updated live.');
              }}
              className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3"
            >
              <h2 className="font-display text-lg font-bold text-[#3E2723]">Google SEO Title, Description & Keywords Editor</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <select value={seoForm.page_key} onChange={(e) => setSeoForm({ ...seoForm, page_key: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs">
                  {['home', 'rates', 'products', 'about', 'quality', 'gallery', 'blog', 'contact'].map((pk) => (
                    <option key={pk} value={pk}>Page: {pk}</option>
                  ))}
                </select>
                <select value={seoForm.lang} onChange={(e) => setSeoForm({ ...seoForm, lang: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs">
                  <option value="mr">Marathi (mr)</option>
                  <option value="hi">Hindi (hi)</option>
                  <option value="en">English (en)</option>
                </select>
                <input type="text" required placeholder="SEO Meta Title *" value={seoForm.title} onChange={(e) => setSeoForm({ ...seoForm, title: e.target.value })} className="sm:col-span-2 rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
              </div>
              <input type="text" placeholder="Meta Description" value={seoForm.description} onChange={(e) => setSeoForm({ ...seoForm, description: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
              <input type="text" placeholder="Target Keywords (comma separated)" value={seoForm.keywords} onChange={(e) => setSeoForm({ ...seoForm, keywords: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#6D4C41]">Currently configured SEO profiles: {seoMeta.length}</span>
                <button type="submit" className="rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Save SEO Meta</button>
              </div>
            </form>

            {/* Quick Blog & Gallery Publishers */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch('/api/admin/blog', { method: 'POST', body: JSON.stringify(newBlog) });
                  setNewBlog({ title_mr: '', title_hi: '', title_en: '', excerpt_mr: '', excerpt_en: '', category: 'APMC Market News' });
                  await refreshBootstrap();
                  flash('Blog post published.');
                }}
                className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3"
              >
                <h3 className="font-display text-base font-bold text-[#3E2723]">Publish Mandi Blog Article ({blogPosts.length})</h3>
                <input type="text" required placeholder="Title (EN) *" value={newBlog.title_en} onChange={(e) => setNewBlog({ ...newBlog, title_en: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <input type="text" required placeholder="Title (MR) *" value={newBlog.title_mr} onChange={(e) => setNewBlog({ ...newBlog, title_mr: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <input type="text" placeholder="Summary (EN)" value={newBlog.excerpt_en} onChange={(e) => setNewBlog({ ...newBlog, excerpt_en: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <button type="submit" className="rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Publish Article</button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch('/api/admin/gallery', { method: 'POST', body: JSON.stringify(newGallery) });
                  await refreshBootstrap();
                  flash('Gallery item added.');
                }}
                className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3"
              >
                <h3 className="font-display text-base font-bold text-[#3E2723]">Add Photo to Facility Gallery ({galleryItems.length})</h3>
                <input type="text" required placeholder="Image URL (/assets/... or /uploads/...)" value={newGallery.image_url} onChange={(e) => setNewGallery({ ...newGallery, image_url: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs font-mono-num" />
                <input type="text" required placeholder="Caption (EN)" value={newGallery.caption_en} onChange={(e) => setNewGallery({ ...newGallery, caption_en: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <input type="text" placeholder="Caption (MR)" value={newGallery.caption_mr} onChange={(e) => setNewGallery({ ...newGallery, caption_mr: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <button type="submit" className="rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Add to Gallery</button>
              </form>
            </div>
          </div>
        )}

        {/* ── 6B. GLOBAL SETTINGS, PREVIEW, ROLLBACK & 301 REDIRECTS ───── */}
        {tab === 'settings' && isAdmin && (
          <div className="space-y-6">
            <form onSubmit={handlePublishGlobalSettings} className="rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE7D6] pb-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#3E2723]">
                    Global Site-Wide Branding, Contacts, Colors &amp; Navigation (Single Source of Truth)
                  </h2>
                  <p className="text-xs text-[#6D4C41]">
                    Change once here to update Header, Footer, Home, Contact, PDFs, and JSON-LD Schema everywhere instantly. Active Version: v{settingsDraft.version_number || 1}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewSettings(settingsDraft);
                      flash('Preview mode ON — inspect any page site-wide before publishing.');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Preview Here</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewSettings(settingsDraft);
                      navigate('/');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAA221] bg-[#FDFBF7] px-3.5 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#EAA221]" />
                    <span>Preview on Home Page</span>
                  </button>
                  {previewSettings && (
                    <button
                      type="button"
                      onClick={() => setPreviewSettings(null)}
                      className="rounded-lg border border-[#C62828]/40 px-3 py-2 text-xs font-semibold text-[#C62828] cursor-pointer"
                    >
                      Discard Preview
                    </button>
                  )}
                  <button
                    type="submit"
                    className="rounded-lg bg-[#2E7D32] px-5 py-2 text-xs font-semibold text-white hover:bg-[#236327] cursor-pointer"
                  >
                    Publish Live Everywhere
                  </button>
                </div>
              </div>

              {/* Business & Owner Names */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Business Name (MR)</label>
                  <input type="text" value={settingsDraft.business_name_mr || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, business_name_mr: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Business Name (HI)</label>
                  <input type="text" value={settingsDraft.business_name_hi || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, business_name_hi: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Business Name (EN)</label>
                  <input type="text" value={settingsDraft.business_name_en || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, business_name_en: e.target.value, name: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Owner Name (MR)</label>
                  <input type="text" value={settingsDraft.owner_name_mr || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, owner_name_mr: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Owner Name (HI)</label>
                  <input type="text" value={settingsDraft.owner_name_hi || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, owner_name_hi: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Owner Name (EN)</label>
                  <input type="text" value={settingsDraft.owner_name_en || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, owner_name_en: e.target.value, owner: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
              </div>

              {/* Global Media Assets (Logo, Hero Banner, About Image) */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 border-t border-[#EFE7D6] pt-4">
                {(
                  [
                    { field: 'logo_url', label: 'Brand Logo' },
                    { field: 'hero_image_url', label: 'Home Hero Banner' },
                    { field: 'about_image_url', label: 'About / Farm Story Photo' },
                  ] as const
                ).map((item) => (
                  <div key={item.field} className="rounded-xl border border-[#EFE7D6] bg-[#FDFBF7] p-3 space-y-2">
                    <div className="text-xs font-bold text-[#3E2723]">{item.label}</div>
                    <img src={settingsDraft[item.field] || ''} alt={item.label} className="h-24 w-full rounded-lg object-cover border border-[#E6DEC8] bg-white" />
                    <input
                      type="text"
                      value={settingsDraft[item.field] || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, [item.field]: e.target.value })}
                      className="w-full rounded-lg border border-[#D7CCB8] bg-white px-2.5 py-1.5 font-mono-num text-[11px]"
                    />
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#3E2723] cursor-pointer">
                      <ImagePlus className="h-3.5 w-3.5 text-[#2E7D32]" />
                      <span>{uploadingGlobalAsset === item.field ? 'Compressing WebP...' : 'Upload WebP'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleSettingsUpload(f, item.field);
                        }}
                      />
                    </label>
                  </div>
                ))}
              </div>

              {/* Phones, WhatsApp, Addresses & Licences */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 border-t border-[#EFE7D6] pt-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Primary Phone</label>
                  <input
                    type="text"
                    value={settingsDraft.phone1 || ''}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        phone1: e.target.value,
                        phones: [e.target.value, settingsDraft.phone2 || '+91 7447239908'],
                      })
                    }
                    className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Secondary Phone</label>
                  <input
                    type="text"
                    value={settingsDraft.phone2 || ''}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        phone2: e.target.value,
                        phones: [settingsDraft.phone1 || '+91 9822558922', e.target.value],
                      })
                    }
                    className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">WhatsApp Number (91...)</label>
                  <input type="text" value={settingsDraft.whatsapp || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, whatsapp: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Business Email</label>
                  <input type="email" value={settingsDraft.email || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, email: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Address (MR)</label>
                  <input type="text" value={settingsDraft.address_mr || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, address_mr: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Address (HI)</label>
                  <input type="text" value={settingsDraft.address_hi || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, address_hi: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Address (EN)</label>
                  <input type="text" value={settingsDraft.address_en || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, address_en: e.target.value, address: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">FSSAI Licence</label>
                  <input type="text" value={settingsDraft.fssai || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, fssai: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">APMC Licence</label>
                  <input type="text" value={settingsDraft.apmc || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, apmc: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">GSTIN</label>
                  <input type="text" value={settingsDraft.gst || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, gst: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs" />
                </div>
              </div>

              {/* Social Links, Theme Colors & Language Names */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 border-t border-[#EFE7D6] pt-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Facebook URL</label>
                  <input type="url" value={settingsDraft.social_facebook || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, social_facebook: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Instagram URL</label>
                  <input type="url" value={settingsDraft.social_instagram || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, social_instagram: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">YouTube URL</label>
                  <input type="url" value={settingsDraft.social_youtube || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, social_youtube: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-7">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Turmeric Accent</label>
                  <input type="color" value={settingsDraft.accent_color || '#F4C430'} onChange={(e) => setSettingsDraft({ ...settingsDraft, accent_color: e.target.value })} className="h-9 w-full rounded border border-[#D7CCB8] cursor-pointer" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Deep Amber</label>
                  <input type="color" value={settingsDraft.secondary_color || '#EAA221'} onChange={(e) => setSettingsDraft({ ...settingsDraft, secondary_color: e.target.value })} className="h-9 w-full rounded border border-[#D7CCB8] cursor-pointer" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Leaf Green</label>
                  <input type="color" value={settingsDraft.green_color || '#2E7D32'} onChange={(e) => setSettingsDraft({ ...settingsDraft, green_color: e.target.value })} className="h-9 w-full rounded border border-[#D7CCB8] cursor-pointer" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Brown Text</label>
                  <input type="color" value={settingsDraft.text_color || '#3E2723'} onChange={(e) => setSettingsDraft({ ...settingsDraft, text_color: e.target.value })} className="h-9 w-full rounded border border-[#D7CCB8] cursor-pointer" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Lang Label (MR)</label>
                  <input type="text" value={settingsDraft.lang_label_mr || 'मराठी'} onChange={(e) => setSettingsDraft({ ...settingsDraft, lang_label_mr: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Lang Label (HI)</label>
                  <input type="text" value={settingsDraft.lang_label_hi || 'हिंदी'} onChange={(e) => setSettingsDraft({ ...settingsDraft, lang_label_hi: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Lang Label (EN)</label>
                  <input type="text" value={settingsDraft.lang_label_en || 'English'} onChange={(e) => setSettingsDraft({ ...settingsDraft, lang_label_en: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-2 text-xs" />
                </div>
              </div>

              {/* Default SEO & Header Nav Visibility */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#EFE7D6] pt-4">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Default SEO Title Fallback</label>
                  <input type="text" value={settingsDraft.default_seo_title || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, default_seo_title: e.target.value })} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Version Change Note (for Rollback Log)</label>
                  <input type="text" placeholder="e.g. Updated seasonal WhatsApp number & festive banner" value={changeNote} onChange={(e) => setChangeNote(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                </div>
              </div>

              {/* QR Scanner, Mobile OTP Feature Flag & Developer Credit Controls */}
              <div className="border-t border-[#EFE7D6] pt-4 space-y-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsDraft.scanner_enabled !== false}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, scanner_enabled: e.target.checked })}
                    />
                    <span>Enable Website Camera QR Scanner</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsDraft.mobile_otp_enabled)}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, mobile_otp_enabled: e.target.checked })}
                    />
                    <span>Enable Paid SMS/WhatsApp Mobile OTP Login (Feature Flag)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsDraft.developer_credit_enabled !== false}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, developer_credit_enabled: e.target.checked })}
                    />
                    <span>Show Footer Developer Credit</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Developer Credit (MR)</label>
                    <input
                      type="text"
                      value={settingsDraft.developer_credit_mr ?? 'वेबसाइट निर्मिती: गौरी तावडे'}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, developer_credit_mr: e.target.value })}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Developer Credit (HI)</label>
                    <input
                      type="text"
                      value={settingsDraft.developer_credit_hi ?? 'वेबसाइट निर्माण: गौरी तावडे'}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, developer_credit_hi: e.target.value })}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Developer Credit (EN)</label>
                    <input
                      type="text"
                      value={settingsDraft.developer_credit_en ?? 'Website built by Gauri Tawade'}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, developer_credit_en: e.target.value })}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Developer Portfolio / LinkedIn URL</label>
                    <input
                      type="url"
                      placeholder="https://linkedin.com/in/..."
                      value={settingsDraft.developer_url || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, developer_url: e.target.value })}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Header Navigation Items */}
              {Array.isArray(settingsDraft.header_nav) && settingsDraft.header_nav.length > 0 && (
                <div className="border-t border-[#EFE7D6] pt-4 space-y-2">
                  <div className="text-xs font-bold text-[#3E2723]">Header Menu Items (Toggle Visibility)</div>
                  <div className="flex flex-wrap gap-2">
                    {settingsDraft.header_nav.map((item, idx) => (
                      <label key={item.path} className="inline-flex items-center gap-2 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-3 py-1.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.visible !== false}
                          onChange={(e) => {
                            const updated = [...(settingsDraft.header_nav || [])];
                            updated[idx] = { ...item, visible: e.target.checked };
                            setSettingsDraft({ ...settingsDraft, header_nav: updated });
                          }}
                        />
                        <span>{item.fallback || item.path}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Trust Badges Editor */}
              {Array.isArray(settingsDraft.trust_badges) && settingsDraft.trust_badges.length > 0 && (
                <div className="border-t border-[#EFE7D6] pt-4 space-y-2">
                  <div className="text-xs font-bold text-[#3E2723]">Site-Wide Trust Badges</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {settingsDraft.trust_badges.map((badge, idx) => (
                      <div key={badge.id} className="rounded-lg border border-[#EFE7D6] bg-[#FDFBF7] p-2.5 grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={badge.label_mr}
                          onChange={(e) => {
                            const next = [...(settingsDraft.trust_badges || [])];
                            next[idx] = { ...badge, label_mr: e.target.value };
                            setSettingsDraft({ ...settingsDraft, trust_badges: next });
                          }}
                          placeholder="MR"
                          className="rounded border border-[#D7CCB8] bg-white px-2 py-1 text-[11px]"
                        />
                        <input
                          type="text"
                          value={badge.label_hi}
                          onChange={(e) => {
                            const next = [...(settingsDraft.trust_badges || [])];
                            next[idx] = { ...badge, label_hi: e.target.value };
                            setSettingsDraft({ ...settingsDraft, trust_badges: next });
                          }}
                          placeholder="HI"
                          className="rounded border border-[#D7CCB8] bg-white px-2 py-1 text-[11px]"
                        />
                        <input
                          type="text"
                          value={badge.label_en}
                          onChange={(e) => {
                            const next = [...(settingsDraft.trust_badges || [])];
                            next[idx] = { ...badge, label_en: e.target.value };
                            setSettingsDraft({ ...settingsDraft, trust_badges: next });
                          }}
                          placeholder="EN"
                          className="rounded border border-[#D7CCB8] bg-white px-2 py-1 text-[11px]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>

            {/* Version History & Rollback + 301 SEO Redirects */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
                <div className="flex items-center gap-2 font-display text-lg font-bold text-[#3E2723]">
                  <History className="h-5 w-5 text-[#2E7D32]" />
                  <span>Version History &amp; Instant Rollback</span>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#F5EFE2] text-xs">
                  {settingsVersions.map((v) => (
                    <div key={v.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div>
                        <div className="font-bold text-[#3E2723]">
                          v{v.version_number} · <span className="font-normal text-[#5D4037]">{v.change_note}</span>
                        </div>
                        <div className="text-[11px] text-[#6D4C41] font-mono-num">
                          By {v.published_by} · {v.created_at}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRollbackSettings(v.id, v.version_number)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-1.5 text-[11px] font-semibold text-[#3E2723] hover:bg-[#F4C430] cursor-pointer shrink-0"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Rollback</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-4">
                <div className="flex items-center gap-2 font-display text-lg font-bold text-[#3E2723]">
                  <Link2 className="h-5 w-5 text-[#2E7D32]" />
                  <span>SEO 301 Permanent Redirects</span>
                </div>
                <form onSubmit={handleAddRedirect} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Old URL (e.g. /old-rate)"
                    value={newRedirect.from_path}
                    onChange={(e) => setNewRedirect({ ...newRedirect, from_path: e.target.value })}
                    className="flex-1 min-w-[130px] rounded-lg border border-[#D7CCB8] px-3 py-1.5 font-mono-num text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Target URL (e.g. /mr/rates)"
                    value={newRedirect.to_path}
                    onChange={(e) => setNewRedirect({ ...newRedirect, to_path: e.target.value })}
                    className="flex-1 min-w-[130px] rounded-lg border border-[#D7CCB8] px-3 py-1.5 font-mono-num text-xs"
                  />
                  <button type="submit" className="rounded-lg bg-[#3E2723] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer">
                    Add 301
                  </button>
                </form>

                <div className="max-h-56 overflow-y-auto divide-y divide-[#F5EFE2] text-xs font-mono-num">
                  {urlRedirects.map((r) => (
                    <div key={r.id || r.from_path} className="flex items-center justify-between py-2 gap-2">
                      <span className="truncate">
                        <strong className="text-[#3E2723]">{r.from_path}</strong> → <span className="text-[#2E7D32]">{r.to_path}</span>{' '}
                        <span className="text-[10px] text-[#6D4C41]">({r.hits || 0} hits)</span>
                      </span>
                      {r.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRedirect(r.id!)}
                          className="text-[#C62828] p-1 cursor-pointer"
                          aria-label="Delete redirect"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── 6C. ADMIN GLOBAL SEARCH & SEARCH ANALYTICS ────────────────── */}
        {tab === 'search' && isAdmin && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#3E2723]">
                    Admin Global Search Across All Modules
                  </h2>
                  <p className="text-xs text-[#6D4C41]">
                    Search Products, Customers, CRM Leads, Orders, Quotations, Media Photos &amp; CMS Texts with type/date filters and CSV export.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportAdminSearchCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#F4C430] cursor-pointer"
                >
                  <FileDown className="h-4 w-4" />
                  <span>Export Results CSV ({adminSearchHits.length})</span>
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAdminSearch();
                }}
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-6 text-xs"
              >
                <div className="relative sm:col-span-2">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#EAA221]" />
                  <input
                    type="text"
                    value={adminSearchQ}
                    onChange={(e) => setAdminSearchQ(e.target.value)}
                    placeholder="Search GST, phone, quote #, variety, media..."
                    className="w-full rounded-lg border border-[#D7CCB8] pl-9 pr-3 py-2"
                  />
                </div>
                <select value={adminSearchType} onChange={(e) => setAdminSearchType(e.target.value)} className="rounded-lg border border-[#D7CCB8] px-3 py-2">
                  <option value="all">All Modules</option>
                  <option value="products">Products</option>
                  <option value="customers">Customers</option>
                  <option value="leads">CRM Leads</option>
                  <option value="orders">Orders</option>
                  <option value="quotations">Quotations</option>
                  <option value="media">Media Photos</option>
                  <option value="cms">CMS, Blog &amp; SEO Pages</option>
                </select>
                <input type="date" value={adminSearchFrom} onChange={(e) => setAdminSearchFrom(e.target.value)} className="rounded-lg border border-[#D7CCB8] px-2.5 py-2 font-mono-num" />
                <input type="date" value={adminSearchTo} onChange={(e) => setAdminSearchTo(e.target.value)} className="rounded-lg border border-[#D7CCB8] px-2.5 py-2 font-mono-num" />
                <button type="submit" disabled={adminSearchBusy} className="rounded-lg bg-[#3E2723] px-4 py-2 font-semibold text-white cursor-pointer">
                  {adminSearchBusy ? 'Searching...' : 'Search All'}
                </button>
              </form>

              <div className="max-h-96 overflow-y-auto divide-y divide-[#F5EFE2] text-xs">
                {adminSearchHits.length === 0 ? (
                  <div className="py-8 text-center text-[#6D4C41]">No matching records found for this query/filter.</div>
                ) : (
                  adminSearchHits.slice(0, 60).map((hit, idx) => {
                    const targetTab: AdminTab =
                      hit.entityType === 'Product'
                        ? 'products'
                        : hit.entityType === 'CRM Lead'
                        ? 'crm'
                        : hit.entityType === 'Order' || hit.entityType === 'Quotation'
                        ? 'orders'
                        : hit.entityType === 'Media Photo'
                        ? 'media'
                        : hit.entityType === 'Customer'
                        ? 'users'
                        : 'cms';
                    return (
                      <button
                        key={`${hit.entityType}-${hit.id}-${idx}`}
                        type="button"
                        onClick={() => {
                          if (hit.entityType === 'CRM Lead') {
                            const matchedLead = leads.find((l) => l.id === Number(hit.id));
                            if (matchedLead) setSelectedLead(matchedLead);
                          }
                          setTab(targetTab);
                        }}
                        className="flex w-full flex-wrap items-center justify-between gap-3 py-2.5 px-2 rounded-lg text-left hover:bg-[#FDFBF7] transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#3E2723]">
                            <span className="text-[#2E7D32] uppercase mr-2">{hit.entityType}</span>
                            {hit.title}
                          </div>
                          <div className="text-[#6D4C41] truncate">{hit.subtitle}</div>
                        </div>
                        <div className="text-right font-mono-num shrink-0">
                          <div className="font-semibold text-[#3E2723]">{hit.meta}</div>
                          <div className="text-[10px] text-[#8D7B68]">{hit.createdAt.slice(0, 10)} · Open →</div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Search Analytics Dashboard */}
            {searchAnalytics && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold text-[#3E2723]">Top Customer Search Queries</h3>
                    <span className="font-mono-num text-xs font-bold text-[#2E7D32]">{searchAnalytics.totalSearches} total</span>
                  </div>
                  <div className="divide-y divide-[#F5EFE2] text-xs">
                    {searchAnalytics.topQueries.length === 0 ? (
                      <div className="py-4 text-[#6D4C41]">No public search queries logged yet.</div>
                    ) : (
                      searchAnalytics.topQueries.map((tq) => (
                        <div key={tq.query} className="flex items-center justify-between py-2">
                          <span className="font-semibold text-[#3E2723]">{tq.query}</span>
                          <span className="font-mono-num text-[#6D4C41]">
                            {tq.count}× · avg {tq.avg_results} hits
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold text-[#3E2723]">Trending Terms (Last 7 Days)</h3>
                    <TrendingUp className="h-4 w-4 text-[#EAA221]" />
                  </div>
                  <div className="divide-y divide-[#F5EFE2] text-xs">
                    {!searchAnalytics.trendingQueries || searchAnalytics.trendingQueries.length === 0 ? (
                      <div className="py-4 text-[#6D4C41]">No recent 7-day search trends yet.</div>
                    ) : (
                      searchAnalytics.trendingQueries.map((tq) => (
                        <div key={tq.query} className="flex items-center justify-between py-2">
                          <span className="font-semibold text-[#3E2723]">{tq.query}</span>
                          <span className="font-mono-num text-[#2E7D32] font-semibold">
                            {tq.recent_7d_count}× in 7d · {tq.total_count} total
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
                  <h3 className="font-display text-lg font-bold text-[#3E2723]">Zero-Result Gaps &amp; Recent Searches</h3>
                  <div className="divide-y divide-[#F5EFE2] text-xs">
                    {searchAnalytics.zeroResultQueries.length > 0 && (
                      <div className="pb-2 space-y-1">
                        <div className="font-semibold text-[#C62828]">Zero-Result Queries (Content/Stock Opportunities)</div>
                        {searchAnalytics.zeroResultQueries.map((zq) => (
                          <div key={zq.query} className="flex items-center justify-between">
                            <span>{zq.query}</span>
                            <span className="font-mono-num text-[#C62828]">{zq.count}×</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {searchAnalytics.recentQueries.slice(0, 8).map((rq) => (
                      <div key={rq.id} className="flex items-center justify-between py-2">
                        <span>
                          <strong>{rq.query}</strong> <span className="uppercase text-[#6D4C41]">[{rq.lang}]</span>
                        </span>
                        <span className="font-mono-num text-[#2E7D32]">{rq.result_count} hits</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── 7. USERS & AUDIT LOG ──────────────────────────────────────── */}
        {tab === 'users' && isAdmin && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/admin/users', {
                  method: 'POST',
                  body: JSON.stringify({
                    name: newUserForm.name,
                    username: newUserForm.username,
                    password: newUserForm.password,
                    mobile: newUserForm.mobile,
                    role: newUserForm.role,
                    permissions:
                      newUserForm.role === 'admin'
                        ? { crm: true, rates: true, cms: true, products: true, users: true, media_upload: true }
                        : { crm: true, rates: false, cms: false, products: false, users: false, media_upload: newUserForm.mediaUpload },
                  }),
                });
                setNewUserForm({ name: '', username: '', password: '', mobile: '', role: 'staff', mediaUpload: true });
                await loadWorkspaceData();
                flash('Staff / Admin user created.');
              }}
              className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3"
            >
              <div className="flex items-center gap-2 font-display text-lg font-bold text-[#3E2723]">
                <UserPlus className="h-5 w-5 text-[#2E7D32]" />
                <span>Create Sales Staff or Co-Admin Account</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                <input type="text" required placeholder="Full Name" value={newUserForm.name} onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <input type="text" required placeholder="Username" value={newUserForm.username} onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <input type="password" required minLength={6} placeholder="Password (6+ chars)" value={newUserForm.password} onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
                <select value={newUserForm.role} onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs">
                  <option value="staff">Staff (CRM &amp; Orders)</option>
                  <option value="admin">Admin (Full Access)</option>
                </select>
                <button type="submit" className="rounded-lg bg-[#2E7D32] py-2 text-xs font-semibold text-white cursor-pointer">Create User</button>
              </div>
              {newUserForm.role === 'staff' && (
                <label className="inline-flex items-center gap-2 text-xs text-[#3E2723] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newUserForm.mediaUpload}
                    onChange={(e) => setNewUserForm({ ...newUserForm, mediaUpload: e.target.checked })}
                  />
                  <span>Allow Staff to Upload Photos to Media Library (Upload Only)</span>
                </label>
              )}
            </form>

            <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
              <h3 className="font-display text-lg font-bold text-[#3E2723] mb-3">Registered Accounts ({usersList.length})</h3>
              <div className="divide-y divide-[#F5EFE2] text-xs">
                {usersList.map((u) => {
                  let perms: Record<string, boolean> = {};
                  try {
                    perms = JSON.parse(u.permissions_json || '{}');
                  } catch {
                    perms = {};
                  }
                  return (
                    <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <span className="font-bold text-[#3E2723]">{u.name}</span> · <span className="uppercase text-[#2E7D32] font-semibold">{u.role}</span> ·{' '}
                        <span className="font-mono-num text-[#6D4C41]">{u.username || u.mobile}</span>
                      </div>
                      {u.role !== 'customer' && (
                        <div className="flex items-center gap-2">
                          {u.role === 'staff' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const nextPerms = { ...perms, crm: true, media_upload: !perms.media_upload };
                                await apiFetch(`/api/admin/users/${u.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ permissions_json: JSON.stringify(nextPerms) }),
                                });
                                loadWorkspaceData();
                                flash(`Updated Media Upload permission for ${u.name}.`);
                              }}
                              className={`rounded border px-2.5 py-1 font-semibold cursor-pointer ${
                                perms.media_upload ? 'border-[#2E7D32] bg-[#2E7D32]/10 text-[#2E7D32]' : 'border-[#D7CCB8] text-[#6D4C41]'
                              }`}
                            >
                              {perms.media_upload ? 'Media Upload: ON' : 'Media Upload: OFF'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ is_active: u.is_active ? 0 : 1 }) });
                              loadWorkspaceData();
                            }}
                            className="rounded border border-[#D7CCB8] px-2.5 py-1 font-semibold cursor-pointer"
                          >
                            {u.is_active ? 'Active (Disable)' : 'Disabled (Enable)'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {overview && (
              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                <h3 className="font-display text-lg font-bold text-[#3E2723] mb-3">Immutable Admin & Staff Audit Log</h3>
                <div className="max-h-64 overflow-y-auto divide-y divide-[#F5EFE2] text-xs font-mono-num">
                  {overview.auditLogs.map((log) => (
                    <div key={log.id} className="py-2 flex flex-wrap justify-between gap-2">
                      <span>
                        <strong className="text-[#2E7D32]">{log.action}</strong> · {log.actor_name} ({log.actor_role}) — {log.summary}
                      </span>
                      <span className="text-[#6D4C41]">{log.created_at}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── 6D. QR CODES, SCANNER CONTROL & ANALYTICS ───────────────── */}
        {tab === 'qr' && <AdminQRTab isAdmin={Boolean(isAdmin)} onFlash={flash} />}

        {/* ── 6E. RECHARTS TRAFFIC & SOURCE ANALYTICS ──────────────────── */}
        {tab === 'analytics' && isAdmin && <AdminAnalyticsTab />}

        {/* ── 8. GOOGLE SEO DEPLOYMENT CHECKLIST ──────────────────────── */}
        {tab === 'guide' && isAdmin && overview && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-3 text-sm text-[#3E2723]">
              <h3 className="font-display text-lg font-bold">Google Search Console, Local SEO & Launch Checklist</h3>
              <ul className="list-disc pl-5 space-y-1.5 text-xs text-[#5D4037] leading-relaxed">
                <li>Submit <code className="font-mono-num">/sitemap.xml</code> (already dynamically serving <code>/mr/</code>, <code>/hi/</code>, <code>/en/</code> URLs with <code>hreflang</code> alternates) inside Google Search Console.</li>
                <li>Verify Google Business Profile at <strong>Gat No. 44, Nanded Road, Malvata, Tq. Vasmat, Dist. Hingoli 431512</strong> with primary categories: Spice Wholesaler & Agricultural Product Wholesaler.</li>
                <li>Connect Meta WhatsApp Cloud API / MSG91 keys in server environment variables (<code className="font-mono-num">WHATSAPP_API_TOKEN</code>, <code className="font-mono-num">SMS_GATEWAY_KEY</code>) to route OTPs & Rate Alerts live.</li>
                <li>Set <code className="font-mono-num">SESSION_SECRET</code> and <code className="font-mono-num">ADMIN_PASSWORD</code> in production secrets before deploying with <code className="font-mono-num">npm run build &amp;&amp; npm start</code>.</li>
              </ul>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/credits')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Open Full Client Handover, UAT &amp; Backup Page
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Admin Footer Credit & Handover Link */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6DEC8] pt-4 text-xs text-[#6D4C41]">
          {business.developer_credit_enabled !== false ? (
            <span>{business.developer_credit_en || 'Website built by Gauri Tawade'}</span>
          ) : (
            <span />
          )}
          <button type="button" onClick={() => navigate('/credits')} className="font-semibold text-[#2E7D32] hover:underline cursor-pointer">
            Client Handover Docs, Admin Guide &amp; Backup →
          </button>
        </div>
      </div>
    </div>
  );
};
