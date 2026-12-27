import { useEffect, useState } from 'react';
import { Loader2, CheckCircle, XCircle, Trash2 } from 'lucide-react';
import {
  formatRelativeDate,
  type ContentReport,
  type Idea,
  type Language,
  type UserProfile,
} from '../lib/types';
import { t } from '../lib/i18n';
import {
  adminSetIdeaStatus,
  fetchAllProfiles,
  fetchAllReports,
  updateReportStatus,
} from '../services/ideasService';

interface AdminPanelProps {
  ideas: Idea[];
  language: Language;
  onIdeasMutated: () => void;
  onNotify: (msg: string) => void;
}

export function AdminPanel({ ideas, language, onIdeasMutated, onNotify }: AdminPanelProps) {
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rpts, profs] = await Promise.all([fetchAllReports(), fetchAllProfiles()]);
      setReports(rpts);
      setMembers(profs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load moderation queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReportAction = async (report: ContentReport, status: ContentReport['status']) => {
    await updateReportStatus(report.id, status);
    setReports((prev) => prev.map((r) => (r.id === report.id ? { ...r, status } : r)));
    onNotify(`Report marked as ${status}.`);
  };

  const handleRemoveIdea = async (report: ContentReport) => {
    if (report.targetType !== 'idea') return;
    await adminSetIdeaStatus(report.targetId, 'removed');
    await updateReportStatus(report.id, 'resolved');
    setReports((prev) => prev.map((r) => (r.id === report.id ? { ...r, status: 'resolved' } : r)));
    onIdeasMutated();
    onNotify('Idea removed from public feed and report resolved.');
  };

  if (loading) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading moderation data…
      </div>
    );
  }

  const openReports = reports.filter((r) => r.status === 'open').length;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {t(language, 'adminTitle')}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Restricted to verified administrators.
        </p>
      </div>

      {/* Real KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border-y border-slate-200 dark:border-slate-800 py-5">
        <div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {ideas.length}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Active Public Ideas</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {members.length}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Registered Members</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {openReports}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Open Reports</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {reports.length}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Total Reports</div>
        </div>
      </div>

      {/* Reports Queue */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Reported Content Queue
        </h3>
        {reports.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
            No reports submitted.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#111827]">
            {reports.map((report) => (
              <div key={report.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{report.targetType}</span>
                    <span className="mx-1.5">·</span>
                    <span>{report.reason}</span>
                    <span className="mx-1.5">·</span>
                    <span>Status: {report.status}</span>
                    <span className="mx-1.5">·</span>
                    <span>{formatRelativeDate(report.createdAt)}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {report.targetTitle}
                  </div>
                  {report.details && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">{report.details}</p>
                  )}
                  <div className="text-[11px] text-slate-400">
                    Reported by @{report.reporterUsername}
                  </div>
                </div>

                {report.status === 'open' && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReportAction(report, 'resolved')}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReportAction(report, 'dismissed')}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Dismiss
                    </button>
                    {report.targetType === 'idea' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveIdea(report)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove Idea
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Member Directory */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Community Members
        </h3>
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#111827]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Username</th>
                <th className="px-4 py-3 font-medium text-right">Ideas</th>
                <th className="px-4 py-3 font-medium text-right">Followers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {members.map((m) => (
                <tr key={m.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{m.fullName}</td>
                  <td className="px-4 py-3 text-slate-500">@{m.username}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">{m.ideasCount}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">{m.followersCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
