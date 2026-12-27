'use client';

import { useState } from 'react';
import { Download, FileSpreadsheet, FileJson, Loader2 } from 'lucide-react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

function triggerDownload(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val: unknown) {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function DataBackupCard() {
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function fetchAllUserData() {
    const supabase = getSupabaseBrowserClient();
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      throw new Error('Silakan login terlebih dahulu untuk mencadangkan data.');
    }

    const [workspacesRes, tasksRes, academicRes, orgRes, aiLogsRes] =
      await Promise.all([
        supabase.from('workspaces').select('*').eq('user_id', user.id),
        supabase.from('tasks').select('*').eq('user_id', user.id),
        supabase.from('academic_items').select('*').eq('user_id', user.id),
        supabase.from('org_items').select('*').eq('user_id', user.id),
        supabase.from('ai_logs').select('*').eq('user_id', user.id),
      ]);

    // Kumpulkan sub-tugas yang tersimpan di localStorage
    const subtasks: Record<string, unknown> = {};
    if (typeof window !== 'undefined') {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('task_subtasks_')) {
          try {
            subtasks[key] = JSON.parse(window.localStorage.getItem(key) || '[]');
          } catch {
            subtasks[key] = [];
          }
        }
      }
    }

    return {
      exported_at: new Date().toISOString(),
      email: user.email,
      workspaces: workspacesRes.data ?? [],
      tasks: tasksRes.data ?? [],
      academic_items: academicRes.data ?? [],
      org_items: orgRes.data ?? [],
      ai_logs: aiLogsRes.data ?? [],
      subtasks_local: subtasks,
    };
  }

  async function handleExportJson() {
    setExporting('json');
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const data = await fetchAllUserData();
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerDownload(
        JSON.stringify(data, null, 2),
        `personal-ai-hub-backup-${dateStr}.json`,
        'application/json'
      );
      setStatusMsg('Backup JSON lengkap berhasil diunduh!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal export JSON.');
    } finally {
      setExporting(null);
    }
  }

  async function handleExportCsv() {
    setExporting('csv');
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const data = await fetchAllUserData();
      const dateStr = new Date().toISOString().slice(0, 10);

      const headers = ['Kategori', 'Judul', 'Prioritas/Role', 'Status', 'Deadline', 'Catatan'];
      const rows: string[] = [headers.join(',')];

      for (const t of data.tasks) {
        rows.push(
          [
            'Daily Planner',
            t.title,
            t.priority,
            t.status,
            t.due_date ?? '',
            t.notes ?? '',
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      }

      for (const a of data.academic_items) {
        rows.push(
          [
            'Academic',
            a.title,
            a.category ?? '',
            a.status ?? '',
            a.due_date ?? '',
            a.notes ?? '',
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      }

      for (const o of data.org_items) {
        rows.push(
          [
            'Organization',
            o.title,
            o.role_or_pic ?? '',
            o.status ?? '',
            o.due_date ?? '',
            o.notes ?? '',
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      }

      triggerDownload(
        rows.join('\n'),
        `personal-ai-hub-tasks-${dateStr}.csv`,
        'text/csv;charset=utf-8;'
      );
      setStatusMsg('File CSV daftar tugas berhasil diunduh!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal export CSV.');
    } finally {
      setExporting(null);
    }
  }

  return (
    <div
      className="rounded-2xl p-5 space-y-4"
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      <div className="flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: 'var(--info-bg)', color: 'var(--info)' }}
        >
          <Download className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm font-extrabold">Export &amp; Backup Data</h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Unduh salinan cadangan tugas, jadwal kuliah, proyek organisasi, dan riwayat AI ke perangkatmu.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={exporting !== null}
          onClick={handleExportJson}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
          style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
        >
          {exporting === 'json' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileJson className="w-4 h-4" />
          )}
          Download Backup (.JSON)
        </button>

        <button
          type="button"
          disabled={exporting !== null}
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
          style={{
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            color: 'var(--text)',
          }}
        >
          {exporting === 'csv' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileSpreadsheet className="w-4 h-4" />
          )}
          Export Tugas (.CSV)
        </button>
      </div>

      {statusMsg && (
        <p className="text-xs font-semibold rounded-xl px-3 py-2" style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}>
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p className="text-xs font-semibold rounded-xl px-3 py-2" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
          {errorMsg}
        </p>
      )}
    </div>
  );
}