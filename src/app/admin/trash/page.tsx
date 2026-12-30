'use client';

import { useCallback, useEffect, useState } from 'react';

import { RotateCcw, Trash2 } from 'lucide-react';

import { AdminShell } from '@/components/AdminShell';
import { AdminLoading } from '@/components/admin/AdminLoading';
import type { AdminSessionUser } from '@/features/cms/adminTypes';
import type { RestoredTrashItem, TrashListItem } from '@/features/cms/contentTrash';
import { csrfFetch } from '@/lib/clientCsrf';

type TrashPayload = {
  items: TrashListItem[];
  meta: { total: number; page: number; pageSize: number };
};

const typeLabels = { blog_post: 'Post', portfolio_project: 'Project' } as const;

async function errorText(response: Response, fallback: string) {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error || fallback;
}

function TrashList({ user }: { user: AdminSessionUser }) {
  const canDelete = user.permissions.includes('content:delete');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TrashPayload | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    const response = await csrfFetch(`/api/admin/trash?page=${page}`).catch(() => null);
    if (!response?.ok) {
      setError(response ? await errorText(response, 'Failed to load the Trash.') : 'Failed to load the Trash.');
      return;
    }
    const payload = (await response.json()) as TrashPayload;
    // The last page can disappear after its items were restored or deleted.
    if (payload.items.length === 0 && page > 1) {
      setPage(page - 1);
      return;
    }
    setData(payload);
  }, [page]);

  useEffect(() => {
    if (canDelete) void load();
  }, [canDelete, load]);

  const run = async (url: string, method: string, done: (response: Response) => Promise<string>, fallback: string) => {
    setPending(true);
    setNotice('');
    setError('');
    const response = await csrfFetch(url, { method }).catch(() => null);
    const message = response?.ok ? await done(response) : '';
    const failure = response?.ok ? '' : response ? await errorText(response, fallback) : fallback;
    await load();
    setPending(false);
    setNotice(message);
    if (failure) setError(failure);
  };

  const restore = (item: TrashListItem) =>
    run(
      `/api/admin/trash/${item.id}/restore`,
      'POST',
      async (response) => {
        const { item: restored } = (await response.json()) as { item: RestoredTrashItem };
        const moved =
          restored.slug === restored.previousSlug
            ? ''
            : ` The address "${restored.previousSlug}" was taken, so it is now "${restored.slug}".`;
        return `Restored "${restored.title}" as a draft.${moved}`;
      },
      'Failed to restore.'
    );

  const deleteForever = (item: TrashListItem) => {
    if (!window.confirm(`Delete "${item.title}" forever? This cannot be undone.`)) return;
    void run(`/api/admin/trash/${item.id}`, 'DELETE', async () => `Deleted "${item.title}" forever.`, 'Failed to delete.');
  };

  const empty = () => {
    if (!data || !window.confirm(`Delete all ${data.meta.total} item(s) in the Trash forever? This cannot be undone.`)) return;
    void run('/api/admin/trash', 'DELETE', async () => 'The Trash is empty.', 'Failed to empty the Trash.');
  };

  if (!canDelete) {
    return (
      <section className="admin-card">
        <p className="admin-subtle">Your role does not include deleting content.</p>
      </section>
    );
  }
  if (!data) return error ? <p className="error">{error}</p> : <AdminLoading label="Loading Trash..." />;

  const totalPages = Math.max(1, Math.ceil(data.meta.total / data.meta.pageSize));

  return (
    <div className="admin-form-wrap">
      <section className="admin-card">
        {notice ? <p className="admin-subtle text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg mb-3">{notice}</p> : null}
        {error ? <p className="error text-sm text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-lg mb-3">{error}</p> : null}

        {data.meta.total === 0 ? (
          <div className="admin-empty-state">
            <h2>The Trash is empty</h2>
            <p className="admin-subtle">Deleted posts and projects stay here for 30 days.</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <span className="admin-subtle text-xs">Items are removed for good after 30 days. Restored items come back as drafts.</span>
              <button
                type="button"
                disabled={pending}
                onClick={empty}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Empty Trash</span>
              </button>
            </div>

            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Type</th>
                    <th>Deleted by</th>
                    <th>Deleted</th>
                    <th>Days left</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong className="text-slate-900">{item.title || 'Untitled'}</strong>
                      </td>
                      <td data-label="Type" className="text-slate-600 text-sm">{typeLabels[item.type]}</td>
                      <td data-label="Deleted by" className="text-slate-600 text-sm">{item.deletedBy}</td>
                      <td data-label="Deleted" className="text-slate-600 text-sm">{new Date(item.deletedAt).toLocaleString()}</td>
                      <td data-label="Days left" className="text-slate-600 text-sm">{item.daysLeft}</td>
                      <td data-actions="" className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => void restore(item)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => deleteForever(item)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete forever</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="admin-table-pagination">
              <p>{data.meta.total} {data.meta.total === 1 ? 'item' : 'items'}</p>
              <div className="admin-pagination-controls">
                <button type="button" disabled={page <= 1 || pending} onClick={() => setPage(page - 1)}>
                  Prev
                </button>
                <span>
                  Page {page} / {totalPages}
                </span>
                <button type="button" disabled={page >= totalPages || pending} onClick={() => setPage(page + 1)}>
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default function AdminTrashPage() {
  return (
    <AdminShell title="Trash" description="Restore deleted posts and projects, or remove them for good.">
      {(user) => <TrashList user={user} />}
    </AdminShell>
  );
}
