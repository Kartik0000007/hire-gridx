import React, { useState } from "react";
import {
  Trophy,
  Target,
  BarChart3,
  Star,
  Play,
  RotateCcw,
  BookOpen,
  ArrowRight,
  Check,
  Building2,
  Calendar,
  Crown,
  Layers,
} from "lucide-react";

export function StudentDashboardView({
  user,
  stats,
  medalInfo,
  modules = [],
  moduleScores = {},
  companies = [],
  _activeBranches = [],
  placementMissions = [],
  leaderboard = [],
  plans = [],
  onTabChange,
  onStartModule,
}) {
  // ── Today's Goal ──
  // Use provided goals or fall back to an empty state (no imposed defaults)
  const [todayGoals, setTodayGoals] = useState(
    user?.preferredGoals
      ? user.preferredGoals.map((g) => ({ id: g.id, text: g.text, completed: g.initialCompleted || false }))
      : []
  );

  const toggleGoal = (id) => {
    setTodayGoals((prev) =>
      prev.map((g) => (g.id === id ? { ...g, completed: !g.completed } : g))
    );
  };

  const completedGoalsCount = todayGoals.filter((g) => g.completed).length;
  const goalProgress = todayGoals.length > 0 ? Math.round((completedGoalsCount / todayGoals.length) * 100) : 0;

  // ── Dynamic user metrics ──
  const testsAttempted = Object.keys(moduleScores).length || (stats?.testsTaken ?? 0);
  const scoreValues = Object.values(moduleScores);
  const averageScore = scoreValues.length > 0
    ? Math.round(scoreValues.reduce((sum, s) => sum + s, 0) / scoreValues.length)
    : stats?.avgScore ?? 0;

  const xpEarned = stats?.xp ?? user?.xp ?? 0;

  // ── Rank calculation ──
  const userRankEntry = leaderboard.find(
    (item) => item.userId === user?.id || item.userEmail === user?.email
  );
  const userRank = userRankEntry ? `#${userRankEntry.rank}` : (stats?.globalRank ? `#${stats.globalRank}` : null);

  // ── Core Subjects ──
  // Derive subjects from the modules prop; fall back to an empty set (no hardcoded CS-only list)
  const allModules = modules || [];
  const subjectAreas = [
    ...new Set(
      allModules
        .filter((m) => m.subject)
        .map((m) => ({
          id: m.subject.toLowerCase().replace(/\s+/g, "") || "general",
          name: m.subject || "General",
          modules: allModules.filter((m) => m.subject === m.subject).length,
          progress: allModules.length > 0 ? Math.round((allModules.filter((m) => m.subject === allModules[0].subject).length / allModules.length) * 100) : 0,
          icon: Layers,
        }))
    ),
  ];

  // ── Upcoming Exams ──
  const upcomingExams = allModules
    .filter(
      (m) => m.moduleType === "exam" || m.moduleType === "company" || (m.category && m.category === "exam")
    )
    .slice(0, 3);

  const examsToDisplay = upcomingExams.length > 0 ? upcomingExams : [];

  // ── Recent Test Performance ──
  const recentPerformance = Object.entries(moduleScores)
    .slice(0, 3).map(([modId, score], index) => {
      const mod = allModules.find((m) => m.id === modId);
      return {
        id: modId,
        name: mod?.title || `Module ${index + 1}`,
        score: score != null ? `${Math.round(score)}%` : "0%",
        rank: `#${index + 1}`,
        mod,
      };
    });

  // ── Active Plan ──
  const activePlan = plans.find((p) => p.id === user?.activePlanId);
  const _planTitle = activePlan?.name || (user?.hasFullPremium ? "Premium Full Access" : "All-Access Pass");
  const planExpiry = activePlan?.validTill ? `Valid till ${new Date(activePlan.validTill).toLocaleDateString()}` : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* ── 1. Top Section: 4 Stat Cards & Today's Goal Card ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column (8 cols): 4 Stat Cards */}
        <div className="lg:col-span-8 flex flex-col justify-center">
          {/* 4 Clean Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {/* Card 1: Tests Taken */}
            <div className="bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] rounded-2xl p-4 shadow-2xs">
              <div className="w-7 h-7 text-[#D6C7A1] dark:text-[#C5B48A] mb-2 flex items-center justify-center">
                <Trophy className="w-5 h-5 text-amber-600 dark:text-amber-500" />
              </div>
              <div className="text-2xl font-bold text-[#374151] dark:text-[#F3F4F6]">{testsAttempted}</div>
              <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 font-medium">Tests Taken</div>
            </div>

            {/* Card 2: Average Score */}
            <div className="bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] rounded-2xl p-4 shadow-2xs">
              <div className="w-7 h-7 text-[#B91C1C] dark:text-[#F87171] mb-2 flex items-center justify-center">
                <Target className="w-5 h-5 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="text-2xl font-bold text-[#374151] dark:text-[#F3F4F6]">{averageScore}%</div>
              <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 font-medium">Average Score</div>
            </div>

            {/* Card 3: Global Rank */}
            <div className="bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] rounded-2xl p-4 shadow-2xs">
              <div className="w-7 h-7 text-[#14532D] dark:text-[#22C55E] mb-2 flex items-center justify-center">
                <BarChart3 className="w-5 h-5 text-[#14532D] dark:text-[#22C55E]" />
              </div>
              <div className="text-2xl font-bold text-[#374151] dark:text-[#F3F4F6]">{userRank || "—"}</div>
              <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 font-medium">Global Rank</div>
            </div>

            {/* Card 4: XP Points */}
            <div className="bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] rounded-2xl p-4 shadow-2xs">
              <div className="w-7 h-7 text-[#6B7280] dark:text-[#9CA3AF] mb-2 flex items-center justify-center">
                <Star className="w-5 h-5 text-indigo-500 dark:text-indigo-400" />
              </div>
              <div className="text-2xl font-bold text-[#374151] dark:text-[#F3F4F6]">{xpEarned}</div>
              <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 font-medium">XP Points</div>
            </div>
          </div>
        </div>

        {/* Right Column (4 cols): Today's Goal Card */}
        <div className="lg:col-span-4 bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-bold text-[#374151] dark:text-[#F3F4F6]">Today's Goal</h3>
              <span className="text-xs font-bold text-[#14532D] dark:text-[#22C55E]">
                {completedGoalsCount}/{todayGoals.length} Completed
              </span>
            </div>

            {/* Progress bar */}
            <div className="w-full bg-[#E7E1D5] dark:bg-[#374151] h-1.5 rounded-full overflow-hidden mb-4">
              <div
                className="bg-[#14532D] dark:bg-[#22C55E] h-full rounded-full transition-all duration-300"
                style={{ width: `${goalProgress}%` }}
              />
            </div>

            {/* Goal Checklist */}
            <div className="space-y-2.5">
              {todayGoals.length === 0 ? (
                <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF] p-4 rounded-2xl border border-dashed border-[#9CA3AF] dark:border-[#6B7280] text-center">
                  Add preferred goals in settings to see them here.
                </p>
              ) : (
                todayGoals.map((goal) => (
                  <button
                    key={goal.id}
                    onClick={() => toggleGoal(goal.id)}
                    className="w-full flex items-center gap-2.5 text-left text-xs group cursor-pointer"
                  >
                    <div
                      className={`w-3 h-3 rounded-full flex items-center justify-center transition-all shrink-0 ${goal.completed ? "bg-[#14532D]" : "border border-[#9CA3AF] dark:border-[#6B7280]"}`}
                    >
                      {goal.completed && <Check className="w-1.5 h-1.5 stroke-[2]" />}
                    </div>
                    <span className={goal.completed ? "truncate transition-colors text-[#374151]" : "truncate transition-colors text-[#6B7280]"}>
                      {goal.text}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. Quick Access Cards Row (4 cards) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Continue Learning */}
        <div
          onClick={() => onTabChange("general")}
          className="p-3.5 rounded-2xl bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] hover:border-[#14532D]/40 shadow-2xs flex items-center justify-between group cursor-pointer transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E8F3EC] dark:bg-[#193B2A] text-[#14532D] dark:text-[#22C55E] flex items-center justify-center shrink-0">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-[#374151] dark:text-[#F3F4F6] block">Continue Learning</span>
              <h4 className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">Your Current Topic</h4>
              <p className="text-[11px] text-[#15803D] dark:text-[#22C55E] font-medium mt-0.5">Progress tracked</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#14532D] dark:group-hover:text-[#22C55E] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
        </div>

        {/* Card 2: Daily Revision */}
        <div
          onClick={() => onTabChange("general")}
          className="p-3.5 rounded-2xl bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] hover:border-[#14532D]/40 shadow-2xs flex items-center justify-between group cursor-pointer transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E8F3EC] dark:bg-[#193B2A] text-[#14532D] dark:text-[#22C55E] flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-[#374151] dark:text-[#F3F4F6] block">Daily Revision</span>
              <h4 className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">Upcoming Revision Test</h4>
              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-medium mt-0.5">Schedule: Day 1, 3, 7</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#14532D] dark:group-hover:text-[#22C55E] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
        </div>

        {/* Card 3: Upcoming Mission */}
        <div
          onClick={() => onTabChange("placement-mission")}
          className="p-3.5 rounded-2xl bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] hover:border-[#14532D]/40 shadow-2xs flex items-center justify-between group cursor-pointer transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E8F3EC] dark:bg-[#193B2A] text-[#B45309] dark:text-[#FBBF24] flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-[#374151] dark:text-[#F3F4F6] block">Upcoming Mission</span>
              <h4 className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">Placement Missions</h4>
              <p className="text-[11px] text-[#15803D] dark:text-[#22C55E] font-medium mt-0.5">{placementMissions.length > 0 ? `${placementMissions[0]?.name || "Active"}` : "No active missions"}</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#14532D] dark:group-hover:text-[#22C55E] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
        </div>

        {/* Card 4: Recommended */}
        <div
          onClick={() => onTabChange("general")}
          className="p-3.5 rounded-2xl bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] hover:border-[#14532D]/40 shadow-2xs flex items-center justify-between group cursor-pointer transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E8F3EC] dark:bg-[#193B2A] text-[#14532D] dark:text-[#22C55E] flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-[#374151] dark:text-[#F3F4F6] block">Recommended</span>
              <h4 className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">Your Progress</h4>
              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-medium mt-0.5">Track your learning</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#14532D] dark:group-hover:text-[#22C55E] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
        </div>
      </div>

      {/* ── 3. Middle Grid: Subjects & Practice (5 cols) + Upcoming Exams (3 cols) + Live Placement Missions (4 cols) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Subjects & Practice (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#374151] dark:text-[#F3F4F6]">Subjects & Practice</h3>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Track progress by core subject</p>
            </div>
            <button
              onClick={() => onTabChange("general")}
              className="text-xs font-bold text-[#14532D] dark:text-[#22C55E] hover:underline flex items-center gap-1 cursor-pointer"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            {subjectAreas.length > 0 ? (
              subjectAreas.map((sub) => {
                const Icon = sub.icon;
                return (
                  <div
                    key={sub.id}
                    onClick={() => onTabChange("general")}
                    className="flex items-center justify-between gap-4 p-2 rounded-xl hover:bg-[#FAF7F0] dark:hover:bg-[#111827] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-[140px]">
                      <div className="w-8 h-8 rounded-lg bg-[#FAF7F0] dark:bg-[#111827] border border-[#E7E1D5] dark:border-[#374151] flex items-center justify-center text-[#14532D] dark:text-[#22C55E] shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-[#374151] dark:text-[#F3F4F6]">{sub.name}</h4>
                        <p className="text-[10px] text-[#6B7280] dark:text-[#9CA3AF]">{sub.modules} modules</p>
                      </div>
                    </div>

                    {/* Horizontal Progress Bar */}
                    <div className="flex-1 max-w-[120px] sm:max-w-[160px] flex items-center gap-3">
                      <div className="flex-1 bg-[#E7E1D5] dark:bg-[#374151] h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-[#14532D] dark:bg-[#22C55E] h-full rounded-full transition-all duration-300"
                          style={{ width: `${sub.progress}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-[#374151] dark:text-[#F3F4F6] w-8 text-right">
                        {sub.progress}%
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF] text-center py-8">
                No subjects tracked yet. Start a course to see progress here.
              </p>
            )}
          </div>
        </div>

        {/* Upcoming Exams (3 cols) */}
        <div className="lg:col-span-3 bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-[#374151] dark:text-[#F3F4F6]">Upcoming Exams</h3>
              <button
                onClick={() => onTabChange("companies")}
                className="text-xs font-bold text-[#14532D] dark:text-[#22C55E] hover:underline flex items-center gap-1 cursor-pointer"
              >
                View All <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-4">
              {examsToDisplay.length > 0 ? (
                examsToDisplay.map((exam, idx) => {
                  const mod = allModules.find((m) => m.id === exam.id);
                  return (
                    <div key={exam.id || idx} className="flex items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Calendar className="w-4 h-4 text-[#14532D] dark:text-[#22C55E] shrink-0 mt-0.5" />
                        <div>
                          <h4 className="text-xs font-bold text-[#374151] dark:text-[#F3F4F6] line-clamp-1">
                            {mod?.title || exam.title || `Exam ${idx + 1}`}
                          </h4>
                          <p className="text-[10px] text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                            {mod?.duration || exam.duration || "90 min"} | {mod?.totalQuestions || exam.questions || "100 Questions"}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          if (onStartModule && mod?.moduleType) {
                            onStartModule(mod, "general");
                          } else {
                            onTabChange("companies");
                          }
                        }}
                        className="px-3 py-1.5 bg-[#14532D] hover:bg-[#0F4224] text-white dark:bg-[#22C55E] dark:text-[#111827] rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0"
                      >
                        Start Test
                      </button>
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF] text-center py-8">
                  No upcoming exams. Add exam modules to see them here.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Live Placement Missions (4 cols) */}
        <div className="lg:col-span-4 bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-[#374151] dark:text-[#F3F4F6]">Live Placement Missions</h3>
              <button
                onClick={() => onTabChange("placement-mission")}
                className="text-xs font-bold text-[#14532D] dark:text-[#22C55E] hover:underline flex items-center gap-1 cursor-pointer"
              >
                View All <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Mission banner */}
            {placementMissions.length > 0 ? (
              <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-[#E7E1D5] dark:border-[#374151]">
                <div className="flex items-start gap-2.5">
                  <Building2 className="w-4 h-4 text-[#14532D] dark:text-[#22C55E] shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-[#374151] dark:text-[#F3F4F6]">
                      {placementMissions[0]?.name || "Placement Mission"}
                    </h4>
                    <p className="text-[10px] text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                      {placementMissions[0]?.startDate ? `Starts ${placementMissions[0].startDate}` : "Active this week"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => onTabChange("placement-mission")}
                  className="px-3 py-1.5 bg-[#14532D] hover:bg-[#0F4224] text-white dark:bg-[#22C55E] dark:text-[#111827] rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0"
                >
                  Join Now
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between pb-3 mb-3">
                <span className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">No active missions</span>
                <button
                  onClick={() => onTabChange("placement-mission")}
                  className="px-3 py-1.5 bg-[#14532D] hover:bg-[#0F4224] text-white dark:bg-[#22C55E] dark:text-[#111827] rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0">
                  Browse Missions
                </button>
              </div>
            )}

            {/* Mini Leaderboard */}
            <div className="space-y-2">
              {leaderboard.length > 0 ? (
                leaderboard.slice(0, 4).map((lb, idx) => {
                  const isYou = lb.userId === user?.id || lb.userEmail === user?.email;
                  return (
                    <div
                      key={lb.rank}
                      className={`flex items-center justify-between py-1 px-1.5 rounded-lg text-xs ${isYou ? "text-[#15803D] dark:text-[#22C55E] font-bold" : "text-[#374151] dark:text-[#F3F4F6]"}`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-[#6B7280] dark:text-[#9CA3AF]">#{lb.rank}</span>
                        <span className="truncate">{lb.userName || lb.name || `Student ${idx + 1}`}</span>
                      </div>
                      <span className="font-bold">{lb.score || "0%"}</span>
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] text-center">No leaderboard data</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 4. Bottom Grid: My Plan & Access (4 cols) + Recent Test Performance (4 cols) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* My Plan & Access (4 cols) */}
        <div className="lg:col-span-4 bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-[#374151] dark:text-[#F3F4F6]">My Plan & Access</h3>
            <button
              onClick={() => onTabChange("plans")}
              className="text-xs font-bold text-[#14532D] dark:text-[#22C55E] hover:underline flex items-center gap-1 cursor-pointer"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-4 rounded-xl bg-[#E8F3EC] dark:bg-[#193B2A] border border-[#14532D]/15 dark:border-[#22C55E]/20">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#14532D] dark:text-[#22C55E]">
                  {activePlan ? activePlan.name : "No Active Plan"}
                </span>
              </div>
            </div>

            {!planExpiry ? null : (
              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] mt-1">{planExpiry}</p>
            )}

            <div className="mt-3 space-y-1.5 text-xs text-[#374151] dark:text-[#F3F4F6]">
              {companies.length > 0 ? (
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#14532D] dark:text-[#22C55E]" /> All Company Tests Included
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#9CA3AF]" /> No company entitlement
                </div>
              )}

              {stats?.unlimitedPractice !== false ? (
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#14532D] dark:text-[#22C55E]" /> Unlimited Practice Tests
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#9CA3AF]" /> Limited Practice
                </div>
              )}

              {medalInfo?.hasDetailedSolutions !== false ? (
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#14532D] dark:text-[#22C55E]" /> Detailed Solutions & Explanations
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#9CA3AF]" /> No detailed solutions
                </div>
              )}
            </div>

            <button
              onClick={() => onTabChange("plans")}
              className="mt-4 px-4 py-1.5 bg-[#14532D] hover:bg-[#0F4224] text-white dark:bg-[#22C55E] dark:text-[#111827] rounded-lg text-xs font-semibold transition-all cursor-pointer"
            >
              Manage Plan
            </button>
          </div>
        </div>

        {/* Recent Test Performance (4 cols) */}
        <div className="lg:col-span-4 bg-white dark:bg-[#1F2937] border border-[#E7E1D5] dark:border-[#374151] rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-[#374151] dark:text-[#F3F4F6]">Recent Test Performance</h3>
            <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF] font-medium">
              {recentPerformance.length} Attempts
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E1D5] dark:border-[#374151] text-[#6B7280] dark:text-[#9CA3AF] uppercase text-[10px] font-semibold">
                  <th className="pb-2">TEST NAME</th>
                  <th className="pb-2 text-center">SCORE</th>
                  <th className="pb-2 text-center">RANK</th>
                  <th className="pb-2 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D5]/60 dark:divide-[#374151]/60">
                {recentPerformance.map((t) => (
                  <tr key={t.id} className="hover:bg-[#FAF7F0] dark:hover:bg-[#111827] transition-colors">
                    <td className="py-2.5 font-bold text-[#374151] dark:text-[#F3F4F6] truncate max-w-[120px]">{t.name}</td>
                    <td className="py-2.5 text-center text-[#15803D] dark:text-[#22C55E] font-bold">{t.score}</td>
                    <td className="py-2.5 text-center text-[#6B7280] dark:text-[#9CA3AF] font-mono">{t.rank}</td>
                    <td className="py-2.5 text-right">
                      <button
                        onClick={() => {
                          if (t.mod && onStartModule) {
                            onStartModule(t.mod, "general");
                          } else {
                            onTabChange("companies");
                          }
                        }}
                        className="text-xs text-[#14532D] dark:text-[#22C55E] font-semibold hover:underline cursor-pointer"
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
export default StudentDashboardView;
