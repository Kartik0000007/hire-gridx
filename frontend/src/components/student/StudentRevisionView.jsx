import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { showToast } from "../common/Toast";
import { Brain, Clock, CheckCircle2, PlayCircle, RefreshCw, ArrowLeft, Trophy } from "lucide-react";

const STAGE_LABELS = { day1: "Day 1", day3: "Day 3", day7: "Day 7" };

function formatDate(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString();
  } catch {} {
    return String(value);
  }
}

function optionText(opt) {
  if (opt === null || opt === undefined) return "";
  if (typeof opt === "string" || typeof opt === "number") return String(opt);
  return opt.text ?? opt.label ?? opt.value ?? JSON.stringify(opt);
}

function stageFromInterval(interval) {
  const s = String(interval || "").toLowerCase().replace(/\s+/g, "");
  if (s === "day3") return "day3";
  if (s === "day7") return "day7";
  return "day1";
}

/**
 * FUNC-007: Web student Spaced-Repetition Revision view.
 * Lists due/upcoming/completed schedules from /api/revisions/schedules and runs
 * server-graded revision tests through /api/revisions/start + /api/revisions/submit.
 */
export function StudentRevisionView({ _currentUser }) {
  const [schedules, setSchedules] = useState({ todayDue: [], upcoming: [], completed: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [test, setTest] = useState(null); // { attemptId, title, topicId, questions, startedAt }
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const startedAtRef = useRef(null);

  const fetchSchedules = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/revisions/schedules", { bypassCache: true });
      const s = res?.schedules || {};
      setSchedules({
        todayDue: Array.isArray(s.todayDue) ? s.todayDue : [],
        upcoming: Array.isArray(s.upcoming) ? s.upcoming : [],
        completed: Array.isArray(s.completed) ? s.completed : [],
      });
    } catch {
      setError(err?.message || "Failed to load revision schedules.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules]);

  const startRevision = async (item) => {
    const topicId = item.topicId || item.moduleId || item.revisionModuleId;
    if (!topicId) {
      showToast("This revision has no linked topic.", "error");
      return;
    }
    try {
      const stage = stageFromInterval(item.activeInterval || item.stage || "day1");
      const res = await api.post(`/revisions/start/${encodeURIComponent(topicId)}`, { stage }, { bypassCache: true });
      const questions = Array.isArray(res?.questions) ? res.questions : [];
      if (!res?.attemptId || questions.length === 0) {
        showToast("No revision questions are available for this topic yet.", "error");
        return;
      }
      setResult(null);
      setAnswers({});
      startedAtRef.current = Date.now();
      setTest({
        attemptId: res.attemptId,
        topicId,
        revisionModuleId: res.revisionModuleId,
        title: res.testTitle || `${item.topicName || "Topic"} Revision`,
        questions,
        timeLeft: res.timeLeft || res.durationSeconds || 1800,
      });
    } catch {
      showToast(err?.message || "Unable to start revision test.", "error");
    }
  };

  const submitRevision = async () => {
    if (!test || submitting) return;
    setSubmitting(true);
    try {
      const timeTaken = Math.max(1, Math.round((Date.now() - (startedAtRef.current || Date.now())) / 1000));
      const res = await api.post(
        "/revisions/submit",
        {
          attemptId: test.attemptId,
          answers,
          timeTaken,
        },
        { bypassCache: true }
      );
      setResult({
        score: Number(res?.score || 0),
        correctCount: Number(res?.correctCount || 0),
        totalQuestions: Number(res?.totalQuestions || test.questions.length),
        xpEarned: Number(res?.xpEarned || 0),
        correctAnswers: res?.correctAnswers || {},
        userAnswers: { ...answers },
      });
      setTest(null);
      fetchSchedules();
    } catch {
      showToast(err?.message || "Unable to submit revision test.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const totalDue = schedules.todayDue.length;

  const renderCard = (item, kind) => {
    const stage = stageFromInterval(item.activeInterval || item.stage || "day1");
    const key = `${kind}-${item.id || item.topicId}`;
    const isDue = kind === "due";
    return (
      <div
        key={key}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                stage === "day7"
                  ? "bg-purple-100 text-purple-700"
                  : stage === "day3"
                  ? "bg-sky-100 text-sky-700"
                  : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {STAGE_LABELS[stage]}
            </span>
            <p className="font-bold text-slate-800 dark:text-white truncate">
              {item.topicName || item.title || "Topic Revision"}
            </p>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {item.subjectName || "Subject"}
            {item.branchName ? ` · ${item.branchName}` : ""}
            {isDue && item.activeInterval ? ` · Due now (${item.activeInterval})` : ""}
            {kind === "upcoming" && item.nextDueAt ? ` · Next due ${formatDate(item.nextDueAt)}` : ""}
            {kind === "completed" ? ` · Completed` : ""}
          </p>
        </div>
        <button
          onClick={() => startRevision(item)}
          className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shrink-0 cursor-pointer ${
            isDue
              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
              : "border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          }`}
        >
          <PlayCircle className="w-4 h-4" />
          {isDue ? "Start Revision Test" : "Practice"}
        </button>
      </div>
    );
  };

  if (test) {
    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-700">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{test.title}</h2>
            <p className="text-sm text-slate-500 mt-1">
              {test.questions.length} questions · answers are graded on the server after submission
            </p>
          </div>
          <button
            onClick={() => {
              setTest(null);
              setAnswers({});
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Exit
          </button>
        </div>

        <div className="space-y-4">
          {test.questions.map((q, idx) => {
            const opts = Array.isArray(q.options) ? q.options : [];
            const selected = answers[q.id];
            return (
              <div key={q.id || idx} className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-700">
                <p className="font-semibold text-slate-800 dark:text-white mb-3">
                  {idx + 1}. {q.question || q.questionText || "Question"}
                </p>
                <div className="grid gap-2">
                  {opts.map((opt, optIdx) => (
                    <label
                      key={optIdx}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer text-sm ${
                        String(selected) === String(optIdx)
                          ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-200"
                          : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`rev-q-${q.id || idx}`}
                        className="accent-emerald-600"
                        checked={String(selected) === String(optIdx)}
                        onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: String(optIdx) }))}
                      />
                      <span>{optionText(opt)}</span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="sticky bottom-4 flex justify-end">
          <button
            onClick={submitRevision}
            disabled={submitting}
            className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold shadow-lg"
          >
            {submitting ? "Submitting..." : "Submit Revision"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-700">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Brain className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Daily Revision</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Spaced-repetition recall tests scheduled for Day 1, Day 3 and Day 7.
            </p>
          </div>
        </div>
        <button
          onClick={fetchSchedules}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {result && (
        <div className="p-5 rounded-2xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-900/20 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-8 h-8 text-emerald-600" />
            <div>
              <p className="font-bold text-emerald-800 dark:text-emerald-200">Revision submitted</p>
              <p className="text-sm text-emerald-700 dark:text-emerald-300">
                Score: {result.score}% · {result.correctCount}/{result.totalQuestions} correct · +{result.xpEarned} XP
              </p>
            </div>
          </div>
          <button
            onClick={() => setResult(null)}
            className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 self-start sm:self-auto"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 text-sm">{error}</div>
      )}

      {loading ? (
        <div className="p-8 text-center text-slate-500">Loading revision schedules...</div>
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-emerald-600" />
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                Due Today {totalDue > 0 ? `(${totalDue})` : ""}
              </h3>
            </div>
            {schedules.todayDue.length === 0 ? (
              <p className="text-sm text-slate-500 p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                No revisions due today. Keep completing topics to build your schedule.
              </p>
            ) : (
              schedules.todayDue.map((item) => renderCard(item, "due"))
            )}
          </section>

          <section className="space-y-3">
            <h3 className="text-lg font-bold text-slate-800 dark:text-white">Upcoming</h3>
            {schedules.upcoming.length === 0 ? (
              <p className="text-sm text-slate-500 p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                Nothing upcoming right now.
              </p>
            ) : (
              schedules.upcoming.map((item) => renderCard(item, "upcoming"))
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">Completed</h3>
            </div>
            {schedules.completed.length === 0 ? (
              <p className="text-sm text-slate-500 p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                Completed revision cycles will appear here.
              </p>
            ) : (
              schedules.completed.map((item) => renderCard(item, "completed"))
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default StudentRevisionView;


