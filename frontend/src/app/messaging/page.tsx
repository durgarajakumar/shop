'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Send,
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  MessageSquare,
  Smartphone,
  ShieldCheck,
  Eye,
  XCircle,
  Loader2,
  ExternalLink,
  CheckCheck,
  Layers,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function BulkMessagingPage() {
  const { user } = useAuth();
  const canSend = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [eligibility, setEligibility] = useState<any>(null);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<any>(null);
  const [selectedRecipients, setSelectedRecipients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Composer State
  const [title, setTitle] = useState('Glorry Bibbles Festival Greeting');
  const [channel, setChannel] = useState<'WHATSAPP_WEB' | 'WHATSAPP' | 'SMS' | 'BOTH'>('WHATSAPP_WEB');
  const [batchSize, setBatchSize] = useState<number>(3);
  const [whatsappMode, setWhatsappMode] = useState<'TEMPLATE' | 'TEXT'>('TEMPLATE');
  const [templateName, setTemplateName] = useState('shop_announcement');
  const [templateLanguage, setTemplateLanguage] = useState('en');
  const [message, setMessage] = useState(
    'Warm greetings from Glorry Bibbles! Visit our store this week for new Study Bibles, Christian gifts, and special seasonal offers.',
  );

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [popupBlockedWarning, setPopupBlockedWarning] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [elig, camps] = await Promise.all([
        canSend ? apiFetch('/messaging/eligibility') : Promise.resolve(null),
        apiFetch('/messaging/campaigns'),
      ]);
      if (elig) setEligibility(elig);
      setCampaigns(camps || []);
    } finally {
      setLoading(false);
    }
  }, [canSend]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadCampaignDetail = useCallback(async (id: string) => {
    const res = await apiFetch(`/messaging/campaigns/${id}`);
    setSelectedCampaign(res.campaign);
    setSelectedRecipients(res.recipients || []);
    return res;
  }, []);

  // Poll real-time progress ONLY for background server-queued campaigns (not manual WHATSAPP_WEB)
  useEffect(() => {
    const activeServerCamp =
      selectedCampaign &&
      selectedCampaign.channel !== 'WHATSAPP_WEB' &&
      (selectedCampaign.status === 'QUEUED' || selectedCampaign.status === 'PROCESSING')
        ? selectedCampaign._id
        : campaigns.find(
            (c) =>
              c.channel !== 'WHATSAPP_WEB' &&
              (c.status === 'QUEUED' || c.status === 'PROCESSING'),
          )?._id;

    if (!activeServerCamp) return;

    const interval = setInterval(async () => {
      await loadAll();
      if (selectedCampaign?._id === activeServerCamp) {
        await loadCampaignDetail(activeServerCamp);
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [campaigns, selectedCampaign, loadAll, loadCampaignDetail]);

  const eligibleCountForChannel = (() => {
    if (!eligibility) return 0;
    if (channel === 'WHATSAPP_WEB' || channel === 'WHATSAPP') return eligibility.eligibleWhatsApp;
    if (channel === 'SMS') return eligibility.eligibleSms;
    return eligibility.eligibleAny;
  })();

  const openWaWebBatch = async (campaignId: string, targetList: any[]) => {
    if (targetList.length === 0) return;

    const openedIds: string[] = [];
    const blockedIds: string[] = [];

    for (const r of targetList) {
      if (!r.waUrl) {
        blockedIds.push(r._id);
        continue;
      }
      const win = window.open(r.waUrl, '_blank');
      if (win) {
        openedIds.push(r._id);
      } else {
        blockedIds.push(r._id);
      }
    }

    if (openedIds.length > 0) {
      await apiFetch(`/messaging/campaigns/${campaignId}/recipients/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          recipientIds: openedIds,
          status: 'OPENED',
        }),
      });
    }

    if (blockedIds.length > 0) {
      setPopupBlockedWarning(true);
      await apiFetch(`/messaging/campaigns/${campaignId}/recipients/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          recipientIds: blockedIds,
          status: 'FAILED',
          errorMessage: 'Browser pop-up blocked — allow pop-ups and click Re-open',
        }),
      });
    } else {
      setPopupBlockedWarning(false);
    }

    await loadCampaignDetail(campaignId);
    await loadAll();
  };

  const handleConfirmSend = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setPopupBlockedWarning(false);
    setSubmitting(true);
    try {
      const created = await apiFetch('/messaging/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          title,
          message,
          channel,
          whatsappMode,
          templateName: whatsappMode === 'TEMPLATE' ? templateName : undefined,
          templateLanguage,
        }),
      });

      setConfirmOpen(false);
      const detail = await loadCampaignDetail(created._id);
      await loadAll();

      if (channel === 'WHATSAPP_WEB') {
        const pendingBatch = (detail.recipients || [])
          .filter((r: any) => r.status === 'PENDING')
          .slice(0, batchSize);
        await openWaWebBatch(created._id, pendingBatch);
        setSuccessMsg(
          `WhatsApp Web batch prepared for ${created.eligibleCustomers} eligible customer(s). Review each pre-filled chat, press Send in WhatsApp Web, and manually confirm below.`,
        );
      } else {
        setSuccessMsg(
          `Campaign "${created.title}" queued for ${created.eligibleCustomers} eligible customer(s). Monitoring live provider responses...`,
        );
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create campaign');
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenNextBatch = async () => {
    if (!selectedCampaign) return;
    const nextPending = selectedRecipients
      .filter((r) => r.status === 'PENDING')
      .slice(0, batchSize);
    if (nextPending.length === 0) return;
    await openWaWebBatch(selectedCampaign._id, nextPending);
  };

  const handleOpenSingleChat = async (recipient: any) => {
    if (!selectedCampaign || recipient.status === 'SENT' || recipient.status === 'DELIVERED') return;
    await openWaWebBatch(selectedCampaign._id, [recipient]);
  };

  const handleConfirmRecipientSent = async (recipientIds: string[]) => {
    if (!selectedCampaign || recipientIds.length === 0) return;
    await apiFetch(`/messaging/campaigns/${selectedCampaign._id}/recipients/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        recipientIds,
        status: 'SENT',
      }),
    });
    await loadCampaignDetail(selectedCampaign._id);
    await loadAll();
  };

  const handleRetryFailed = async (campaignId: string) => {
    setRetrying(true);
    setErrorMsg('');
    try {
      const res = await apiFetch(`/messaging/campaigns/${campaignId}/retry-failed`, {
        method: 'POST',
      });
      setSelectedCampaign(res.campaign);
      setSelectedRecipients(res.recipients || []);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message || 'Retry failed');
    } finally {
      setRetrying(false);
    }
  };

  const statusTone = (status: string) => {
    if (status === 'DELIVERED' || status === 'COMPLETED') return 'teal';
    if (status === 'SENT') return 'teal';
    if (status === 'OPENED' || status === 'PROCESSING') return 'navy';
    if (status === 'PENDING' || status === 'QUEUED') return 'amber';
    return 'rose';
  };

  const pendingRecipients = selectedRecipients.filter((r) => r.status === 'PENDING');
  const openedRecipients = selectedRecipients.filter((r) => r.status === 'OPENED');

  return (
    <AppShell
      title="Bulk Customer Messaging"
      subtitle="WhatsApp Web Batch Mode (Normal WhatsApp) & Future-Ready Cloud API / SMS Gateway"
    >
      <div className="space-y-6">
        {/* Eligibility & Provider Status Cards */}
        {canSend && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Total Registered Customers</span>
                <Users className="w-4 h-4 text-[#0F172A]" />
              </div>
              <div className="text-2xl font-bold text-[#0F172A] mt-2">
                {eligibility?.totalRegistered ?? '—'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Fetched from MongoDB (duplicates skipped)
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Eligible Recipients</span>
                <ShieldCheck className="w-4 h-4 text-[var(--color-accent)]" />
              </div>
              <div className="text-2xl font-bold text-[var(--color-accent)] mt-2">
                {eligibleCountForChannel}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Opted-out / Invalid / Dupes skipped:{' '}
                {(eligibility?.optedOutCount || 0) +
                  (eligibility?.invalidPhoneCount || 0) +
                  (eligibility?.duplicateCount || 0)}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Normal WhatsApp Web Batch</span>
                <MessageSquare className="w-4 h-4 text-[#0D9488]" />
              </div>
              <div className="mt-2">
                <Badge tone="teal">Ready (No API Cost)</Badge>
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5">
                Controlled batch + manual Send confirmation
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Cloud API &amp; SMS Gateway</span>
                <Smartphone className="w-4 h-4 text-[#0F172A]" />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone={eligibility?.providers?.whatsappConfigured ? 'teal' : 'amber'}>
                  {eligibility?.providers?.whatsappConfigured ? 'WA Cloud Ready' : 'WA Cloud Optional'}
                </Badge>
                <Badge tone={eligibility?.providers?.smsConfigured ? 'teal' : 'amber'}>
                  {eligibility?.providers?.smsConfigured
                    ? eligibility?.providers?.smsProvider
                    : 'SMS Optional'}
                </Badge>
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5">
                Ready for future WhatsApp Cloud API upgrade
              </div>
            </Card>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {popupBlockedWarning && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-xs text-amber-900">
            <div className="font-bold flex items-center gap-2 text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Browser Blocked Some WhatsApp Web Pop-Ups</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-amber-800">
              <li>
                Look at the right side of your browser address bar for the{' '}
                <strong>Pop-up blocked</strong> icon.
              </li>
              <li>
                Select <strong>Always allow pop-ups and redirects</strong> for this site and click{' '}
                <strong>Done</strong>.
              </li>
              <li>
                Click <strong>Retry Failed Only</strong> below (or click individual{' '}
                <strong>Open Chat</strong> buttons) to open only the blocked customers without
                duplicating already-sent messages.
              </li>
            </ol>
          </div>
        )}

        {/* Common Message Composer */}
        {canSend && (
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  One-Click Common Message Composer
                </h2>
                <p className="text-xs text-slate-500">
                  Prepares the same pre-filled message for all{' '}
                  <strong>{eligibleCountForChannel}</strong> unique eligible customers. No unofficial
                  bots used.
                </p>
              </div>
              <Badge tone="navy">Anti-Duplicate &amp; Consent Enforced</Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Input
                label="Campaign Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Christmas Blessing Offer"
              />
              <Select
                label="Messaging Channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as any)}
              >
                <option value="WHATSAPP_WEB">
                  WhatsApp Web Batch (Your Normal WhatsApp Account)
                </option>
                <option value="WHATSAPP">WhatsApp Business Cloud API (Official)</option>
                <option value="SMS">Approved SMS Gateway</option>
                <option value="BOTH">Both (WhatsApp Cloud API + SMS)</option>
              </Select>

              {channel === 'WHATSAPP_WEB' ? (
                <Select
                  label="Controlled Batch Size"
                  value={String(batchSize)}
                  onChange={(e) => setBatchSize(Number(e.target.value))}
                >
                  <option value="1">1 Chat at a time (Safest)</option>
                  <option value="3">3 Chats per batch (Recommended)</option>
                  <option value="5">5 Chats per batch</option>
                </Select>
              ) : (
                (channel === 'WHATSAPP' || channel === 'BOTH') && (
                  <Select
                    label="WhatsApp Policy Mode"
                    value={whatsappMode}
                    onChange={(e) => setWhatsappMode(e.target.value as any)}
                  >
                    <option value="TEMPLATE">Approved Business Template (Recommended)</option>
                    <option value="TEXT">24h Customer Session Text</option>
                  </Select>
                )
              )}
            </div>

            {(channel === 'WHATSAPP' || channel === 'BOTH') && whatsappMode === 'TEMPLATE' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <Input
                  label="Approved WhatsApp Template Name"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="shop_announcement"
                />
                <Input
                  label="Template Language Code"
                  value={templateLanguage}
                  onChange={(e) => setTemplateLanguage(e.target.value)}
                  placeholder="en or en_US"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">
                Common Message Content (Pre-filled for every customer)
              </label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type the announcement, festival greeting, or shop offer to send to all eligible customers..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20"
              />
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Characters: {message.length}</span>
                <span>
                  {channel === 'WHATSAPP_WEB'
                    ? 'You will manually review and press Send in each opened WhatsApp Web chat.'
                    : 'Reply "STOP" webhook automatically opts customers out of future campaigns.'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="text-xs text-slate-600">
                Ready for{' '}
                <strong className="text-[#0F172A]">{eligibleCountForChannel}</strong> unique
                eligible customers.
              </div>
              <Button
                size="lg"
                disabled={!message.trim() || eligibleCountForChannel === 0 || submitting}
                onClick={() => setConfirmOpen(true)}
              >
                <Send className="w-4 h-4" />
                <span>SEND TO ALL CUSTOMERS ({eligibleCountForChannel})</span>
              </Button>
            </div>
          </Card>
        )}

        {/* Active / Selected Campaign Progress & Batch Confirmation Table */}
        {selectedCampaign && (
          <Card className="p-5 space-y-4 border-teal-200">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[#0F172A]">{selectedCampaign.title}</h2>
                  <Badge tone={statusTone(selectedCampaign.status)}>
                    {selectedCampaign.channel !== 'WHATSAPP_WEB' &&
                      (selectedCampaign.status === 'QUEUED' ||
                        selectedCampaign.status === 'PROCESSING') && (
                        <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                      )}
                    {selectedCampaign.status}
                  </Badge>
                  <Badge tone="navy">{selectedCampaign.channel}</Badge>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {new Date(selectedCampaign.createdAt).toLocaleString('en-IN')} &bull; Created by:{' '}
                  {selectedCampaign.createdByName || 'Admin'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {canSend &&
                  selectedCampaign.channel === 'WHATSAPP_WEB' &&
                  pendingRecipients.length > 0 && (
                    <Button size="sm" onClick={handleOpenNextBatch}>
                      <Layers className="w-3.5 h-3.5" />
                      <span>
                        Open Next Batch ({Math.min(batchSize, pendingRecipients.length)} of{' '}
                        {pendingRecipients.length} pending)
                      </span>
                    </Button>
                  )}

                {canSend &&
                  selectedCampaign.channel === 'WHATSAPP_WEB' &&
                  openedRecipients.length > 0 && (
                    <Button
                      size="sm"
                      variant="navy"
                      onClick={() =>
                        handleConfirmRecipientSent(openedRecipients.map((r) => r._id))
                      }
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Confirm Opened as Sent ({openedRecipients.length})</span>
                    </Button>
                  )}

                {canSend && selectedCampaign.failedCount > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleRetryFailed(selectedCampaign._id)}
                    disabled={retrying}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
                    <span>Retry Failed Only ({selectedCampaign.failedCount})</span>
                  </Button>
                )}
              </div>
            </div>

            {selectedCampaign.channel === 'WHATSAPP_WEB' && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600">
                <strong>Honest Tracking Policy:</strong> Normal WhatsApp Web confirms{' '}
                <strong>Opened</strong> when a chat opens and <strong>Sent</strong> only when you
                manually confirm sending. It never claims <em>Delivered</em> because WhatsApp Web
                does not provide delivery webhooks.
              </div>
            )}

            {/* Progress Bar */}
            {(() => {
              const total = selectedCampaign.totalJobs || 1;
              const finished =
                (selectedCampaign.sentCount || 0) +
                (selectedCampaign.deliveredCount || 0) +
                (selectedCampaign.failedCount || 0);
              const pct = Math.round((finished / total) * 100);
              return (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium text-slate-600">
                    <span>
                      Confirmed Progress: {finished} / {total} completed (
                      {selectedCampaign.openedCount || 0} opened waiting confirmation)
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{
                        width: `${pct}%`,
                        backgroundColor: 'var(--color-accent)',
                      }}
                      className="h-full transition-all duration-300"
                    />
                  </div>
                </div>
              );
            })()}

            {/* Live Status Counters */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
                <div className="text-[11px] text-amber-700 font-medium flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Pending
                </div>
                <div className="text-xl font-bold text-amber-800 mt-1">
                  {selectedCampaign.pendingCount || 0}
                </div>
              </div>
              <div className="rounded-lg bg-slate-100 border border-slate-200 p-3">
                <div className="text-[11px] text-slate-700 font-medium flex items-center gap-1">
                  <ExternalLink className="w-3.5 h-3.5" /> Opened
                </div>
                <div className="text-xl font-bold text-[#0F172A] mt-1">
                  {selectedCampaign.openedCount || 0}
                </div>
              </div>
              <div className="rounded-lg bg-teal-50 border border-teal-200 p-3">
                <div className="text-[11px] text-[#0D9488] font-medium flex items-center gap-1">
                  <Send className="w-3.5 h-3.5" /> Sent
                </div>
                <div className="text-xl font-bold text-[#0D9488] mt-1">
                  {selectedCampaign.sentCount || 0}
                </div>
              </div>
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Delivered (API)
                </div>
                <div className="text-xl font-bold text-emerald-700 mt-1">
                  {selectedCampaign.deliveredCount || 0}
                </div>
              </div>
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3">
                <div className="text-[11px] text-rose-700 font-medium flex items-center gap-1">
                  <XCircle className="w-3.5 h-3.5" /> Failed / Blocked
                </div>
                <div className="text-xl font-bold text-rose-700 mt-1">
                  {selectedCampaign.failedCount || 0}
                </div>
              </div>
            </div>

            {/* Recipient Delivery & Manual Confirmation Table */}
            <div className="overflow-x-auto max-h-80 overflow-y-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase sticky top-0">
                  <tr>
                    <th className="px-3 py-2">Customer</th>
                    <th className="px-3 py-2">Phone</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Details / Timestamp</th>
                    {canSend && selectedCampaign.channel === 'WHATSAPP_WEB' && (
                      <th className="px-3 py-2 text-right">Manual Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedRecipients.map((r) => (
                    <tr key={r._id}>
                      <td className="px-3 py-2 font-semibold text-[#0F172A]">{r.customerName}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">{r.normalizedPhone}</td>
                      <td className="px-3 py-2">
                        <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                      </td>
                      <td className="px-3 py-2 text-slate-500 max-w-xs truncate">
                        {r.errorMessage ? (
                          <span className="text-rose-600">{r.errorMessage}</span>
                        ) : r.sentAt ? (
                          `Sent confirmed ${new Date(r.sentAt).toLocaleTimeString('en-IN')}`
                        ) : r.openedAt ? (
                          `Opened ${new Date(r.openedAt).toLocaleTimeString('en-IN')} — waiting confirmation`
                        ) : (
                          r.providerMessageId || 'Waiting to open'
                        )}
                      </td>
                      {canSend && selectedCampaign.channel === 'WHATSAPP_WEB' && (
                        <td className="px-3 py-2 text-right space-x-1.5 whitespace-nowrap">
                          {(r.status === 'PENDING' || r.status === 'FAILED') && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenSingleChat(r)}
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>{r.status === 'FAILED' ? 'Re-open' : 'Open Chat'}</span>
                            </Button>
                          )}
                          {r.status === 'OPENED' && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleOpenSingleChat(r)}
                                title="Re-open WhatsApp Web chat"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => handleConfirmRecipientSent([r._id])}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Confirm Sent</span>
                              </Button>
                            </>
                          )}
                          {r.status === 'SENT' && (
                            <span className="text-[11px] font-medium text-[#0D9488]">
                              Confirmed (Locked)
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Complete Campaign History */}
        <Card className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F172A]">Message Campaign History</h2>
            <span className="text-xs text-slate-500">{campaigns.length} campaigns</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Pending</th>
                  <th className="px-4 py-3 text-right">Opened</th>
                  <th className="px-4 py-3 text-right">Sent</th>
                  <th className="px-4 py-3 text-right">Delivered</th>
                  <th className="px-4 py-3 text-right">Failed</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                      Loading campaign history...
                    </td>
                  </tr>
                ) : campaigns.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                      No bulk message campaigns yet. Compose a message above to send to all eligible
                      customers.
                    </td>
                  </tr>
                ) : (
                  campaigns.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-slate-500">
                        {new Date(c.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#0F172A]">{c.title}</div>
                        <div className="text-slate-500 truncate max-w-xs">{c.message}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone="navy">{c.channel}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right text-amber-700 font-medium">
                        {c.pendingCount || 0}
                      </td>
                      <td className="px-4 py-3 text-right font-medium">{c.openedCount || 0}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#0D9488]">
                        {c.sentCount || 0}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                        {c.deliveredCount || 0}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-rose-600">
                        {c.failedCount || 0}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => loadCampaignDetail(c._id)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Confirmation Dialog Before Sending */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm Bulk Customer Broadcast"
      >
        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
            {channel === 'WHATSAPP_WEB' ? (
              <>
                <div>
                  You are preparing pre-filled WhatsApp Web chats for{' '}
                  <strong>{eligibleCountForChannel} unique eligible customer(s)</strong>.
                </div>
                <div>
                  We will open the first controlled batch of{' '}
                  <strong>{Math.min(batchSize, eligibleCountForChannel)}</strong> chat(s). You
                  will review and manually click Send in WhatsApp Web, then confirm Sent here.
                </div>
              </>
            ) : (
              <div>
                You are about to queue a real provider broadcast to{' '}
                <strong>{eligibleCountForChannel} eligible registered customer(s)</strong> via{' '}
                <strong>{channel}</strong>. Opted-out customers are automatically excluded.
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
            <div className="font-bold text-[#0F172A]">{title}</div>
            <div className="text-slate-700 whitespace-pre-wrap">{message}</div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleConfirmSend} disabled={submitting}>
              <Send className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Preparing...'
                  : channel === 'WHATSAPP_WEB'
                  ? `Prepare & Open First Batch (${Math.min(batchSize, eligibleCountForChannel)})`
                  : 'Confirm & Send to All'}
              </span>
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
