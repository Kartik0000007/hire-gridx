import React, { useState, useEffect, useCallback } from "react";
import { api } from "../../lib/api";
import { Check, X, RefreshCw } from "lucide-react";
import { showToast } from "../common/Toast";

/**
 * FUNC-005: Access Requests admin console (pure REST/PostgreSQL).
 * Approval is handled atomically by PUT /api/access-requests/:id, which grants
 * the requested entitlement inside a transaction.
 */
export function AdminAccessRequestsTab() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [processingId, setProcessingId] = useState(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/access-requests", { bypassCache: true });
      setRequests(Array.isArray(res?.requests) ? res.requests : []);
    } catch {
      setError(err?.message || "Failed to load access requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleAction = async (request, status) => {
    setProcessingId(request.id);
    try {
      await api.put(`/access-requests/${request.id}`, { status });
      showToast(
        status === "approved" ? "Access granted successfully." : "Request rejected.",
        "success"
      );
      await fetchRequests();
    } catch {
      console.error("Access Request Process Failed", err);
      showToast(err?.message || "Unable to process request.", "error");
    } finally {
      setProcessingId(null);
    }
  };

  if (loading) return <div className="p-6 text-slate-500">Loading access requests...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white">
            Access Requests
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Approve or reject student requests for restricted content.
          </p>
        </div>
        <button
          onClick={fetchRequests}
          className="px-3 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-sm">
          {error}
        </div>
      )}

      <div className="grid gap-4">
        {requests.map((req) => (
          <div
            key={req.id}
            className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-4 sm:gap-0 justify-between sm:items-center"
          >
            <div>
              <p className="font-bold text-lg dark:text-white">
                {req.userName || "Student"}{" "}
                <span className="text-sm font-normal text-slate-500">
                  ({req.userEmail || "—"})
                </span>
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Requested access to {req.itemType || "item"}:{" "}
                <span className="font-semibold">{req.itemName || req.itemId || "—"}</span>
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {req.createdAt ? new Date(req.createdAt).toLocaleString() : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {req.status === "pending" ? (
                <>
                  <button
                    disabled={processingId === req.id}
                    onClick={() => handleAction(req, "approved")}
                    className="px-3 py-1.5 bg-emerald-100 text-emerald-700 rounded-lg flex items-center hover:bg-emerald-200 disabled:opacity-50"
                  >
                    <Check className="w-4 h-4 mr-1" /> Approve
                  </button>
                  <button
                    disabled={processingId === req.id}
                    onClick={() => handleAction(req, "rejected")}
                    className="px-3 py-1.5 bg-rose-100 text-rose-700 rounded-lg flex items-center hover:bg-rose-200 disabled:opacity-50"
                  >
                    <X className="w-4 h-4 mr-1" /> Reject
                  </button>
                </>
              ) : (
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${req.status === "approved" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}
                >
                  {req.status}
                </span>
              )}
            </div>
          </div>
        ))}
        {requests.length === 0 && (
          <p className="text-slate-500">No requests found.</p>
        )}
      </div>
    </div>
  );
}


