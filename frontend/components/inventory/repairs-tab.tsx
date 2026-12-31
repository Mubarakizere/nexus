'use client';

import { FormEvent, useEffect, useState } from 'react';
import { PaginationBar } from '@/components/pagination-bar';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  LocationItem,
  MaterialItem,
  PaginatedResponse,
  RepairTicketItem,
} from '@/lib/types';

interface RepairIndexResponse extends PaginatedResponse<RepairTicketItem> {
  summary: {
    open_tickets_count: number;
    units_in_repair: number;
    total_actual_cost: number;
    repaired_units: number;
  };
}

export function RepairsTab({
  canManage,
  currency,
  locations,
  materials,
  refreshSignal,
  onRepairMutated,
}: {
  canManage: boolean;
  currency: string;
  locations: LocationItem[];
  materials: MaterialItem[];
  refreshSignal: number;
  onRepairMutated: () => void;
}) {
  const toast = useToast();
  const [tickets, setTickets] = useState<RepairTicketItem[]>([]);
  const [summary, setSummary] = useState({
    open_tickets_count: 0,
    units_in_repair: 0,
    total_actual_cost: 0,
    repaired_units: 0,
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [openModal, setOpenModal] = useState(false);
  const [openForm, setOpenForm] = useState({
    material_id: '',
    location_id: '',
    source_condition: 'damaged' as 'damaged' | 'under_repair',
    quantity: '1',
    vendor_name: '',
    estimated_cost: '0',
    expected_completion_date: '',
    issue_description: '',
  });
  const [savingOpen, setSavingOpen] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  const [completeTarget, setCompleteTarget] = useState<RepairTicketItem | null>(null);
  const [completeForm, setCompleteForm] = useState({
    repaired_qty: '0',
    scrapped_qty: '0',
    actual_cost: '0',
    resolution_notes: '',
  });
  const [savingComplete, setSavingComplete] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const requestKey = `${page}|${search.trim()}|${refreshSignal}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), per_page: '15' });
    if (search.trim()) params.set('search', search.trim());

    apiRequest<RepairIndexResponse>(`/repair-tickets?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setTickets(res.data);
        setSummary(res.summary);
        setTotal(res.meta.total);
        setLastPage(res.meta.last_page);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load repair tickets.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [page, search, requestKey]);

  const handleOpenModal = () => {
    setOpenError(null);
    setOpenForm({
      material_id: materials[0] ? String(materials[0].id) : '',
      location_id: locations[0] ? String(locations[0].id) : '',
      source_condition: 'damaged',
      quantity: '1',
      vendor_name: '',
      estimated_cost: '0',
      expected_completion_date: '',
      issue_description: '',
    });
    setOpenModal(true);
  };

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    setSavingOpen(true);
    setOpenError(null);
    try {
      await apiRequest('/repair-tickets', {
        method: 'POST',
        body: {
          material_id: Number(openForm.material_id),
          location_id: Number(openForm.location_id),
          source_condition: openForm.source_condition,
          quantity: Number(openForm.quantity),
          vendor_name: openForm.vendor_name.trim() || null,
          estimated_cost: Number(openForm.estimated_cost || 0),
          expected_completion_date: openForm.expected_completion_date || null,
          issue_description: openForm.issue_description.trim(),
        },
      });
      setOpenModal(false);
      toast.success('Repair ticket opened.');
      onRepairMutated();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to open repair ticket.';
      setOpenError(msg);
      toast.error(msg);
    } finally {
      setSavingOpen(false);
    }
  };

  const handleOpenComplete = (ticket: RepairTicketItem) => {
    setCompleteError(null);
    setCompleteTarget(ticket);
    setCompleteForm({
      repaired_qty: String(ticket.remaining_qty),
      scrapped_qty: '0',
      actual_cost: String(ticket.estimated_cost || 0),
      resolution_notes: '',
    });
  };

  const handleCompleteTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    setSavingComplete(true);
    setCompleteError(null);
    try {
      await apiRequest(`/repair-tickets/${completeTarget.id}/complete`, {
        method: 'POST',
        body: {
          repaired_qty: Number(completeForm.repaired_qty || 0),
          scrapped_qty: Number(completeForm.scrapped_qty || 0),
          actual_cost: Number(completeForm.actual_cost || 0),
          resolution_notes: completeForm.resolution_notes.trim() || null,
        },
      });
      setCompleteTarget(null);
      toast.success('Repair logged and stock updated.');
      onRepairMutated();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to complete repair ticket.';
      setCompleteError(msg);
      toast.error(msg);
    } finally {
      setSavingComplete(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
            Open Tickets
          </p>
          <p className="mt-1 text-xl font-bold text-[#082e49]">
            {summary.open_tickets_count}
          </p>
        </div>
        <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
            Units Under Repair
          </p>
          <p className="mt-1 text-xl font-bold text-amber-700">
            {summary.units_in_repair}
          </p>
        </div>
        <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
            Units Restored
          </p>
          <p className="mt-1 text-xl font-bold text-[#0f766e]">
            {summary.repaired_units}
          </p>
        </div>
        <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
            Total Repair Cost
          </p>
          <p className="mt-1 text-xl font-bold text-[#082e49]">
            {summary.total_actual_cost.toLocaleString()} {currency}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search RPR-, material, vendor..."
          className="w-64 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
        />
        <div className="flex items-center gap-3">
          <span className="text-xs text-[#557a90]">{total} tickets</span>
          {canManage && (
            <button
              type="button"
              onClick={handleOpenModal}
              className="rounded-lg bg-[#14b8a6] px-3.5 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
            >
              + Open Repair Ticket
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
            <tr>
              <th className="px-4 py-3">Ticket #</th>
              <th className="px-4 py-3">Material &amp; Yard</th>
              <th className="px-4 py-3">Qty / Open</th>
              <th className="px-4 py-3">Vendor / Technician</th>
              <th className="px-4 py-3">Expected</th>
              <th className="px-4 py-3">Actual Cost</th>
              <th className="px-4 py-3">Status</th>
              {canManage && <th className="px-4 py-3 text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e1f0f8]">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-[#557a90]">
                  Loading repair tickets...
                </td>
              </tr>
            ) : tickets.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-[#557a90]">
                  No repair tickets recorded yet.
                </td>
              </tr>
            ) : (
              tickets.map((t) => (
                <tr key={t.id} className="hover:bg-[#f7fbfe]">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0a3654]">
                    {t.ticket_number}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#082e49]">
                      {t.material_name} ({t.material_code})
                    </div>
                    <div className="text-xs text-[#557a90]">
                      {t.location_name} · {t.issue_description}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#082e49]">
                    {t.quantity} {t.material_unit}
                    <div className="text-[11px] text-[#557a90]">
                      Open: {t.remaining_qty} · Repaired: {t.repaired_qty}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#3d637a]">
                    {t.vendor_name ?? 'Internal Yard'}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#557a90]">
                    {t.expected_completion_date ?? '—'}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#082e49]">
                    {t.actual_cost.toLocaleString()} {t.currency}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium uppercase ${
                        t.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : t.status === 'scrapped'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {t.status.replace('_', ' ')}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right">
                      {t.remaining_qty > 0 && (
                        <button
                          type="button"
                          onClick={() => handleOpenComplete(t)}
                          className="rounded-md bg-[#0a3654] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0d466d] cursor-pointer"
                        >
                          Log Repair
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />

      {openModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                Open Repair Ticket
              </h2>
              <button
                type="button"
                onClick={() => setOpenModal(false)}
                className="text-sm text-[#557a90] hover:text-[#082e49] cursor-pointer"
              >
                Close
              </button>
            </div>
            {openError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {openError}
              </div>
            )}
            <form onSubmit={handleCreateTicket} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Material
                  </label>
                  <select
                    required
                    value={openForm.material_id}
                    onChange={(e) =>
                      setOpenForm({ ...openForm, material_id: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  >
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} · {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Yard Location
                  </label>
                  <select
                    required
                    value={openForm.location_id}
                    onChange={(e) =>
                      setOpenForm({ ...openForm, location_id: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Source Bucket
                  </label>
                  <select
                    value={openForm.source_condition}
                    onChange={(e) =>
                      setOpenForm({
                        ...openForm,
                        source_condition: e.target.value as 'damaged' | 'under_repair',
                      })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  >
                    <option value="damaged">Damaged (moves to Under Repair)</option>
                    <option value="under_repair">Already Under Repair</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={openForm.quantity}
                    onChange={(e) =>
                      setOpenForm({ ...openForm, quantity: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Vendor / Technician
                  </label>
                  <input
                    type="text"
                    value={openForm.vendor_name}
                    onChange={(e) =>
                      setOpenForm({ ...openForm, vendor_name: e.target.value })
                    }
                    placeholder="Internal / Workshop"
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Estimated Cost
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={openForm.estimated_cost}
                    onChange={(e) =>
                      setOpenForm({ ...openForm, estimated_cost: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Expected Date
                  </label>
                  <input
                    type="date"
                    value={openForm.expected_completion_date}
                    onChange={(e) =>
                      setOpenForm({
                        ...openForm,
                        expected_completion_date: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Issue Description
                </label>
                <input
                  type="text"
                  required
                  value={openForm.issue_description}
                  onChange={(e) =>
                    setOpenForm({ ...openForm, issue_description: e.target.value })
                  }
                  placeholder="e.g., Bent base plate & missing locking pins"
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpenModal(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm font-medium text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOpen}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {savingOpen ? 'Opening...' : 'Open Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {completeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                Log Repair · {completeTarget.ticket_number}
              </h2>
              <button
                type="button"
                onClick={() => setCompleteTarget(null)}
                className="text-sm text-[#557a90] hover:text-[#082e49] cursor-pointer"
              >
                Close
              </button>
            </div>
            {completeError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {completeError}
              </div>
            )}
            <form onSubmit={handleCompleteTicket} className="space-y-4">
              <p className="text-xs text-[#3d637a]">
                Open units: <strong>{completeTarget.remaining_qty}</strong>{' '}
                {completeTarget.material_unit} of {completeTarget.material_name}
              </p>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Repaired (→ Available)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={completeTarget.remaining_qty}
                    required
                    value={completeForm.repaired_qty}
                    onChange={(e) =>
                      setCompleteForm({ ...completeForm, repaired_qty: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Scrapped (→ Lost/Write-off)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={completeTarget.remaining_qty}
                    required
                    value={completeForm.scrapped_qty}
                    onChange={(e) =>
                      setCompleteForm({ ...completeForm, scrapped_qty: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Actual Repair Cost ({completeTarget.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={completeForm.actual_cost}
                  onChange={(e) =>
                    setCompleteForm({ ...completeForm, actual_cost: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Resolution Notes
                </label>
                <textarea
                  rows={2}
                  value={completeForm.resolution_notes}
                  onChange={(e) =>
                    setCompleteForm({
                      ...completeForm,
                      resolution_notes: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCompleteTarget(null)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm font-medium text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingComplete}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {savingComplete ? 'Saving...' : 'Complete & Restore'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
