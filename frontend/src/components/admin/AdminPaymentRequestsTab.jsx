import React, { useState, useEffect, useCallback } from "react";
import { api } from "../../lib/api";
import { Check, X, Trash2 } from "lucide-react";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { logAudit } from "../../auditLogger";
import DataTable from "../common/DataTable";

export function AdminPaymentRequestsTab({ userName = "Admin" }) {
  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState("pending");
  const [deleteRequestId, setDeleteRequestId] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/payment-requests");
      setRequests(Array.isArray(res?.requests) ? res.requests : []);
    } catch {
      setError(err?.message || "Failed to load payment requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  // FUNC-001: Backend PUT /payment-requests/:id atomically grants entitlements,
  // inserts a purchase and emits SSE. Client no longer compensates for entitlements.
  const handleAction = async (req, action) => {
    try {
      await api.put(`/payment-requests/${req.id}`, { status: action });
      await logAudit(
        userName,
        `${action === "approved" ? "Approved" : "Rejected"} payment request for ${req.itemName} from ${req.userEmail}`
      );
      setSelectedRequest(null);
      await loadRequests();
    } catch {
      setError(err?.message || "Failed to update payment request.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteRequestId) return;
    try {
      await api.delete(`/payment-requests/${deleteRequestId}`);
    } catch {
      setError(err?.message || "Failed to delete payment request.");
    } finally {
      setDeleteRequestId(null);
      await loadRequests();
    }
  };

  const filtered = requests.filter((r) => {
    if (statusFilter === "all") return true;
    return r.status === statusFilter;
  });

  const columns = [
    {
      label: "Requested Date",
      key: "createdAt",
      sortable: true,
      render: (row) => (
        <div className="font-mono text-xs">
          <div>{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : "--"}</div>
          <div className="text-slate-400 mt-0.5">
            {row.createdAt ? new Date(row.createdAt).toLocaleTimeString() : ""}
          </div>
        </div>
      ),
    },
    {
      label: "Student",
      key: "userName",
      sortable: true,
      render: (row) => (
        <div>
          <div className="font-bold text-slate-800 dark:text-white">{row.userName || "--"}</div>
          <div className="text-xs text-slate-400 mt-0.5">{row.userEmail || "--"}</div>
        </div>
      ),
    },
    {
      label: "Plan & Duration",
      key: "itemName",
      render: (row) => (
        <div>
          <span className="font-semibold text-slate-750 dark:text-slate-200">{row.itemName || "--"}</span>
          <div className="text-[10px] uppercase font-mono tracking-wider text-slate-400 mt-1 flex items-center gap-2">
            <span className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">
              {(row.itemType || "full_premium").replace("_", " ")}
            </span>
            <span>• {row.duration ? `${row.duration} days` : "Permanent"}</span>
          </div>
        </div>
      ),
    },
    {
      label: "Payment Details",
      key: "transactionId",
      render: (row) => (
        <div>
          <div className="font-mono text-xs font-semibold">{row.transactionId || "N/A"}</div>
          {row.amount ? <div className="text-[10px] text-slate-400 mt-0.5">₹{row.amount}</div> : null}
        </div>
      ),
    },
    {
      label: "Status",
      key: "status",
      render: (row) => {
        const styles = {
          pending: "bg-amber-500/10 text-amber-500 border-amber-500/20",
          approved: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
          rejected: "bg-rose-500/10 text-rose-500 border-rose-500/20",
        };
        return (
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${styles[row.status] || styles.pending}`}>
            {(row.status || "pending").toUpperCase()}
          </span>
        );
      },
    },
    {
      label: "Action",
      key: "id",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-2">
          <button
            onClick={() => setSelectedRequest(row)}
            className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-emerald-500 dark:hover:text-emerald-400 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all"
          >
            Review
          </button>
          <button
            onClick={() => setDeleteRequestId(row.id)}
            className="p-1.5 text-slate-400 hover:text-rose-500 transition-colors"
            aria-label="Delete request"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const filterTabs = (
    <div className="flex bg-slate-100 dark:bg-slate-900/50 p-1 rounded-xl whitespace-nowrap scrollbar-none border border-slate-200/50 dark:border-slate-800">
      {["all", "pending", "approved", "rejected"].map((s) => (
        <button
          key={s}
          onClick={() => setStatusFilter(s)}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${statusFilter === s ? "bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-sm" : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"}`}
        >
          {s}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row gap-4 justify-between md:items-end">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-white">Purchase Requests</h2>
          <p className="text-sm text-slate-500 mt-1 dark:text-slate-400">
            Review student payment details, verify transaction proof, and grant premium workspace permissions.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-sm">
          {error}
        </div>
      )}

      <DataTable
        columns={columns}
        data={filtered}
        loading={loading}
        searchKey="userName"
        searchPlaceholder="Search by student name..."
        filters={filterTabs}
      />

      {/* Slide-out Review Drawer */}
      {selectedRequest && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
            onClick={() => setSelectedRequest(null)}
          />
          <div className="absolute inset-y-0 right-0 max-w-lg w-full bg-white dark:bg-slate-900 shadow-2xl border-l border-slate-200 dark:border-slate-800 p-8 flex flex-col h-full z-50 animate-in slide-in-from-right duration-250">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-900 pb-6 mb-6">
              <h3 className="text-lg font-bold text-slate-800 dark:text-white uppercase font-mono tracking-wider text-sm">
                Review Request Details
              </h3>
              <button
                onClick={() => setSelectedRequest(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-6 custom-scrollbar pr-2">
              <div className="space-y-4">
                <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400">Student Profile</h4>
                <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-900 rounded-2xl flex items-center gap-4">
                  <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 font-bold shrink-0">
                    {(selectedRequest.userName || "?").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-bold text-slate-800 dark:text-white">{selectedRequest.userName || "--"}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{selectedRequest.userEmail || "--"}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400">Items Requested</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-900 rounded-xl">
                    <p className="text-[10px] font-bold text-slate-500 dark:text-slate-500 uppercase tracking-wider">Item Type</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-white mt-1 capitalize">
                      {(selectedRequest.itemType || "full_premium").replace("_", " ")}
                    </p>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-900 rounded-xl">
                    <p className="text-[10px] font-bold text-slate-500 dark:text-slate-500 uppercase tracking-wider">Duration</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-white mt-1">
                      {selectedRequest.duration ? `${selectedRequest.duration} days` : "Permanent"}
                    </p>
                  </div>
                </div>
                <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-900 rounded-xl">
                  <p className="text-[10px] font-bold text-slate-500 dark:text-slate-500 uppercase tracking-wider">Plan Name</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-white mt-1">{selectedRequest.itemName || "--"}</p>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400">Transaction Details</h4>
                <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-900 rounded-xl font-mono text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Transaction ID:</span>
                    <span className="font-bold text-slate-800 dark:text-white">{selectedRequest.transactionId || "N/A"}</span>
                  </div>
                  {selectedRequest.amount ? (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Amount Paid:</span>
                      <span className="font-bold text-emerald-500 font-sans">₹{selectedRequest.amount}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-900 pt-6 mt-6 flex gap-4">
              {selectedRequest.status === "pending" ? (
                <>
                  <button
                    onClick={() => handleAction(selectedRequest, "rejected")}
                    className="flex-1 py-3 border border-rose-500/20 bg-rose-550/10 text-rose-500 hover:bg-rose-550/20 font-bold rounded-xl text-xs uppercase tracking-widest transition-all"
                  >
                    Reject
                  </button>
                  <button
                    onClick={() => handleAction(selectedRequest, "approved")}
                    className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs uppercase tracking-widest shadow-md transition-all flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" /> Approve Purchase
                  </button>
                </>
              ) : (
                <div className="w-full text-center py-2.5 font-bold uppercase font-mono text-xs text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-900 rounded-xl">
                  Request {selectedRequest.status}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={deleteRequestId !== null}
        title="Delete Request Record"
        message="Are you sure you want to delete this request record forever?"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteRequestId(null)}
      />
    </div>
  );
}



