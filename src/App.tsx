import { useState, useEffect, useRef } from "react";
import type { Session } from "@supabase/supabase-js";
import Auth from "./components/Auth";
import { supabase } from "./lib/supabaseClient";
import { jsPDF } from "jspdf";
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown,
  Copy, FileCheck2, FileText, Fingerprint, Lightbulb, LogOut, MessageCircle,
LoaderCircle, RotateCcw, ScanSearch, ShieldCheck, WandSparkles, Trash2, UserRound} 
from "lucide-react";
import { analyzeRequest, createBrief, type Analysis, type Finding, type Status } from "./engine/analyze";
import { checklists, type ProjectType } from "./data/checklists";
import { findReplySuggestions, type ReplySuggestion } from "./engine/reply";
import { detectProjectFeatures, type ProjectFeature } from "./engine/projectFeatures";
function dateAfterDays(days: number) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}
function formatExampleDate(days: number) {
  return dateAfterDays(days).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}
function dateInputAfterDays(days: number) {
  const date = dateAfterDays(days);
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
function extractProjectDate(text: string): string {
  const patterns = [
    /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i,
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(20\d{2})\b/i,
    /\b(20\d{2})-(\d{2})-(\d{2})\b/,
    /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})\b/
  ];
  const months = ["january","february","march","april","may","june","july","august","september","october","november","december"];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    let year = 0, month = 0, day = 0;
    if (pattern === patterns[0]) { day = Number(match[1]); month = months.indexOf(match[2].toLowerCase()) + 1; year = Number(match[3]); }
    else if (pattern === patterns[1]) { month = months.indexOf(match[1].toLowerCase()) + 1; day = Number(match[2]); year = Number(match[3]); }
    else if (pattern === patterns[2]) { year = Number(match[1]); month = Number(match[2]); day = Number(match[3]); }
    else { day = Number(match[1]); month = Number(match[2]); year = Number(match[3]); }
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) return `${year}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
  }
  return "";
}

function detectReplyDeadline(text: string) {
  const explicit = extractProjectDate(text);
  if (explicit) return explicit;
  const relative = text.match(/\b(?:within|in|after)\s+(\d{1,2})\s+days?\b|\b(\d{1,2})\s+days?\s+from\s+(?:today|now)\b/i);
  if (relative) return dateInputAfterDays(Number(relative[1] || relative[2]));
  const weeks = text.match(/\b(?:within|in)\s+(\d{1,2})\s+weeks?\b/i);
  if (weeks) return dateInputAfterDays(Number(weeks[1]) * 7);
  if (/\bby\s+tomorrow\b/i.test(text)) return dateInputAfterDays(1);
  if (/\bwithin\s+a\s+week\b|\bnext\s+week\b/i.test(text)) return dateInputAfterDays(7);
  if (/\bwithin\s+a\s+month\b/i.test(text)) return dateInputAfterDays(30);
  return "";
}
const examples = [
  { label: "Bakery website", type: "Website" as ProjectType, text: "We need a modern website for our bakery with five pages: Home, About, Menu, Gallery and Contact. Our team will provide the images. Please include a contact form and a mobile-friendly layout." },
  { label: "Student app", type: "App" as ProjectType, text: "Build an Android app for college students. It should have login, attendance tracking, notifications and a dashboard. Make it simple and user-friendly." },
  { label: "Brand identity", type: "Design" as ProjectType, text: "Create a modern brand identity for a small organic skincare business. We need a logo, packaging design and three Instagram post designs. Deliver the final files in PNG, SVG and PDF." },
  { label: "Online store", type: "Online store" as ProjectType, text: "We want an online store for 80 products. Customers should be able to search, add items to a cart and pay through UPI or cards. We will provide product photos and descriptions." },
  { label: "Complete website brief", type: "Website" as ProjectType, text: "We need a website for our photography studio with five pages: Home, About, Services, Gallery and Contact. Include a contact form and an image gallery. Use a bold visual style with a black-and-white colour palette. We will provide all text and images. Include 2 revisions. The acceptance criteria are: all five pages must work on desktop and mobile, the contact form must send submissions to our studio email, and all gallery images must load correctly." }
];

const statusClass: Record<Status, string> = { Confirmed: "confirmed", Unclear: "unclear", Missing: "missing" };
type Tab =
  | "overview"
  | "annotated"
  | "brief"
  | "questions"
  | "reply"
  | "deadline";
  function formalQuestion(question: string) {
  return `Could you please clarify: ${question}`;
}

function FeatureChart({ items, kind }: { items: ProjectFeature[]; kind: "cost" | "hours" }) {
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const values = items.map((item) => Number(kind === "cost" ? item.cost : item.hours) || 0);
  const max = Math.max(1, ...values) * 1.18;
  const width = Math.max(520, items.length * 118);
  const height = 340;
  const left = 58, right = 24, top = 100, bottom = 58;
  const plotW = width - left - right, plotH = height - top - bottom;
  const points = items.map((item, index) => ({ item, x: left + (items.length <= 1 ? plotW / 2 : (index * plotW) / (items.length - 1)), y: top + plotH - ((Number(kind === "cost" ? item.cost : item.hours) || 0) / max) * plotH, value: Number(kind === "cost" ? item.cost : item.hours) || 0 }));
  const format = (v: number) => kind === "cost" ? `₹${v.toLocaleString("en-IN")}` : `${v} hrs`;
  return <div className="feature-chart-card">
    <div className="feature-chart-heading"><div><span className="chart-eyebrow">LIVE FEATURE ANALYTICS</span><strong>{kind === "cost" ? "Cost distribution" : "Effort distribution"}</strong></div><span className="chart-unit">{kind === "cost" ? "₹ INR" : "Hours"}</span></div>
    <div className="feature-chart-scroll"><svg className="feature-chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${kind === "cost" ? "Feature cost" : "Feature effort"} chart`}>
      <defs><linearGradient id={`chartGradient-${kind}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#8b6be0"/><stop offset="50%" stopColor="#ed8eb5"/><stop offset="100%" stopColor="#55b9ae"/></linearGradient></defs>
      {[0, .25, .5, .75, 1].map((fraction) => { const y = top + plotH - fraction * plotH; return <g key={fraction}><line x1={left} y1={y} x2={width-right} y2={y} className="chart-gridline"/><text x={left-10} y={y+4} textAnchor="end" className="chart-axis-label">{kind === "cost" ? Math.round(max*fraction/1000*10)/10+"k" : Math.round(max*fraction)}</text></g>; })}
      <line x1={left} y1={top+plotH} x2={width-right} y2={top+plotH} className="chart-axis"/>
      {points.length > 1 && <polyline points={points.map(point => `${point.x},${point.y}`).join(" ")} className="chart-line" style={{ stroke: `url(#chartGradient-${kind})` }}/>}
           {points.map((point, index) => (
        <g
          key={point.item.id}
          className={`chart-point-group ${hoveredId === point.item.id ? "is-hovered" : ""}`}
          onMouseEnter={() => setHoveredId(point.item.id)}
          onMouseLeave={() => setHoveredId(null)}
          onFocus={() => setHoveredId(point.item.id)}
          onBlur={() => setHoveredId(null)}
          tabIndex={0}
          aria-label={`${point.item.name}: ${format(point.value)}`}
        >
          <circle cx={point.x} cy={point.y} r="17" className="chart-point-halo" />
          <circle cx={point.x} cy={point.y} r="8" className={`chart-point chart-point-${index % 5}`} />

          {hoveredId === point.item.id && (
            <text x={point.x} y={point.y + 5} textAnchor="middle" fontSize="17" aria-hidden="true">🗺️</text>
          )}

          {hoveredId === point.item.id && (
            <foreignObject
              x={Math.max(8, Math.min(width - 202, point.x - 95))}
              y={Math.max(4, point.y - 88)}
              width="194"
              height="78"
              className="chart-tooltip-foreign"
            >
              <div className="chart-hover-card">
                <span>FEATURE DETAIL</span>
                <strong>{point.item.name}</strong>
                <b>{format(point.value)}</b>
              </div>
            </foreignObject>
          )}

          <text x={point.x} y={height - 27} textAnchor="middle" className="chart-x-label">
            {point.item.name.length > 15 ? point.item.name.slice(0, 13) + "…" : point.item.name}
          </text>
        </g>
      ))}
    </svg></div>
    <p className="chart-hint">Hover over a point to see the feature name and exact {kind === "cost" ? "cost" : "effort"}.</p>
  </div>;
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const previousUserId = useRef<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setAuthLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const [request, setRequest] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [uiScale, setUiScale] = useState(1);
  const [selectedType, setSelectedType] = useState<ProjectType | "Auto">("Auto");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [clientReply, setClientReply] = useState("");
const [replySuggestions, setReplySuggestions] = useState<ReplySuggestion[]>([]);
const [replyFeatureNames, setReplyFeatureNames] = useState<string[]>([]);
const [showReplyApproved, setShowReplyApproved] = useState(false);
const [replyAnalysed, setReplyAnalysed] = useState(false);
const [budgetChecked, setBudgetChecked] = useState(false);
const [budgetUnlocked, setBudgetUnlocked] = useState(false);
const [deadlineChecked, setDeadlineChecked] = useState(false);
const [profileOpen, setProfileOpen] = useState(false);
const [projectsOpen, setProjectsOpen] = useState(false);
const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
const [deleteProjectTarget, setDeleteProjectTarget] = useState<{ id: string; title: string } | null>(null);
const [, setRejectedSuggestions] = useState<string[]>([]);
const [clientBudget, setClientBudget] = useState("");
const [projectFeatures, setProjectFeatures] = useState<ProjectFeature[]>([]);
const featureEstimates = projectFeatures;
const deadlineFeatures = projectFeatures;
const [deadline, setDeadline] = useState("");
const [dailyWorkingHours, setDailyWorkingHours] = useState("");
const [workingDaysPerWeek, setWorkingDaysPerWeek] = useState("5");
  const [tone, setTone] = useState<"Friendly" | "Formal">("Friendly");
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [brief, setBrief] = useState("");
  const [projectName, setProjectName] = useState("");
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [savedProjects, setSavedProjects] = useState<any[]>([]);
  const [copied, setCopied] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [showEvidence, setShowEvidence] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"normal" | "save">("normal");
  const [budgetChartOpen, setBudgetChartOpen] = useState(false);
  const [effortChartOpen, setEffortChartOpen] = useState(false);

  const confirmedPercent = analysis?.clarity ?? 0;

  

function runAnalysis() {
  if (request.trim().length < 12 || isAnalyzing) return;

  setIsAnalyzing(true);

  setTimeout(() => {
    setCurrentProjectId(null);
    setProjectName("");
    setClientReply("");
    setShowReplyApproved(false);
    setReplyAnalysed(false);
    setReplySuggestions([]);
    setReplyFeatureNames([]);
    setRejectedSuggestions([]);
    setProjectFeatures([]);
    setClientBudget("");
    setDeadline(extractProjectDate(request));
    setBudgetUnlocked(false);
    setBudgetChecked(false);
    setDeadlineChecked(false);

    const result = analyzeRequest(
      request,
      selectedType === "Auto" ? undefined : selectedType
    );

    setAnalysis(result);
    const matchedExample = examples.find((example) => example.text === request);
    const suggestedTitle = matchedExample?.label || `${result.projectType} Project`;
    setProjectName(suggestedTitle);
    setProjectFeatures(detectProjectFeatures(request, result.projectType));
    setBrief(createBrief(result));
    setActiveTab("overview");
    setShowAll(false);

    setIsAnalyzing(false);
    setShowSuccess(true);

setTimeout(() => {
  setShowSuccess(false);
}, 2500);
  }, 800);
}


  function showToast(message: string) {
    setToastType("normal");
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(""), 3000);
  }

  function showSaveToast(message: string) {
    setToastType("save");
    setToastMessage(message);
  }

  async function saveProject() {
  if (!session) { showToast("Please sign in before saving a project."); return; }
  if (!request.trim() || !analysis) { showToast("Paste a client request and analyse it before saving a project."); return; }
  const title = projectName.trim() || `${analysis.projectType} Project`;
  let targetProjectId = currentProjectId;
  if (!targetProjectId) {
    const existing = savedProjects.find((project) => project.title.trim().toLowerCase() === title.toLowerCase());
    if (existing) {
      const updateExisting = window.confirm(`A project named “${title}” already exists. Do you want to update it?`);
      if (!updateExisting) return;
      targetProjectId = existing.id;
    }
  }
  const projectData = {
    user_id: session.user.id,
    title,
    request_text: request,
    analysis: analysis ? {
      ...analysis,
      projectFeatures,
      budgetPlan: { clientBudget, deadline, dailyWorkingHours, workingDaysPerWeek },
    } : analysis,
    client_reply: clientReply,
    brief,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = targetProjectId
    ? await supabase.from("projects").update(projectData).eq("id", targetProjectId).select().single()
    : await supabase.from("projects").insert(projectData).select().single();
  if (error) {
    showToast("Unable to save project: " + error.message);
    return;
  }
  setCurrentProjectId(data.id);
  await loadProjects();
  setProjectsOpen(true);
  showSaveToast("Your project is saved successfully!");
}
async function loadProjects() {
  const { data, error } = await supabase
    .from("projects")
    .select("id, title, created_at, updated_at")
    .order("updated_at", { ascending: false });

  if (error) {
    setSavedProjects([]);
    showToast(error.message.includes("public.projects") || error.code === "PGRST205"
      ? "Projects table is not set up yet. Run the Supabase projects migration."
      : "Unable to load projects: " + error.message);
    return;
  }

  setSavedProjects(data || []);
}
async function openProject(projectId: string) {
  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .single();

  if (error) {
    showToast("Unable to open project: " + error.message);
    return;
  }
  if (!data.request_text?.trim() || !data.analysis) {
    showToast("This saved project has no client request yet. Paste a request and analyse it before saving or opening a project.");
    return;
  }

  setCurrentProjectId(data.id);
  setProjectName(data.title || "");
  setRequest(data.request_text || "");
  setAnalysis(data.analysis as Analysis | null);
  setProjectFeatures(data.analysis?.projectFeatures ?? (data.analysis ? detectProjectFeatures(data.request_text || "", data.analysis.projectType) : []));
  setClientBudget(data.analysis?.budgetPlan?.clientBudget || "");
  setBudgetUnlocked(Boolean(data.client_reply || data.analysis?.budgetPlan?.clientBudget));
  setDeadline(data.analysis?.budgetPlan?.deadline || detectReplyDeadline(data.client_reply || "") || extractProjectDate(data.request_text || ""));
  setDailyWorkingHours(data.analysis?.budgetPlan?.dailyWorkingHours || "");
  setWorkingDaysPerWeek(data.analysis?.budgetPlan?.workingDaysPerWeek || "5");
  setBudgetChecked(false);
  setDeadlineChecked(false);
  setClientReply(data.client_reply || "");
  setReplySuggestions([]);
  setReplyFeatureNames([]);
  setBrief(data.brief || "");
  setShowAll(false);
  setActiveTab("overview");

  setProjectsOpen(false);
  showToast(`“${data.title || "Your project"}” opened successfully.`);
}
async function deleteProject(projectId: string) {
  const { error } = await supabase
    .from("projects")
    .delete()
    .eq("id", projectId);

  if (error) {
    showToast("Unable to delete project: " + error.message);
    return;
  }

  if (currentProjectId === projectId) {
    setCurrentProjectId(null);
    setProjectName("");
    setRequest("");
    setAnalysis(null);
    setClientReply("");
    setBrief("");
  }

  setDeleteProjectTarget(null);
  await loadProjects();
  showToast("Project deleted successfully!");
}
useEffect(() => {
  const nextUserId = session?.user.id ?? null;
  const accountChanged = Boolean(nextUserId && previousUserId.current && nextUserId !== previousUserId.current);
  const signedOut = !nextUserId && Boolean(previousUserId.current);
  if (accountChanged || signedOut) {
    setCurrentProjectId(null);
    setProjectName("");
    setRequest("");
    setAnalysis(null);
    setClientReply("");
    setBrief("");
    setProjectFeatures([]);
    setClientBudget("");
    setDeadline("");
    setDailyWorkingHours("");
    setBudgetUnlocked(false);
    setBudgetChecked(false);
    setDeadlineChecked(false);
    setProjectsOpen(false);
    if (accountChanged) showToast("Account changed. Your saved project list has been refreshed.");
  }
  if (nextUserId) previousUserId.current = nextUserId;
  if (session) loadProjects();
  else setSavedProjects([]);
}, [session?.user.id]);
  function processClientReply() {
    if (!analysis || !clientReply.trim()) return;

    const unresolved = analysis.findings.filter(
      (finding) => finding.status !== "Confirmed"
    );

    const suggestions = findReplySuggestions(
      clientReply,
      unresolved,
      analysis.projectType
    );

    setReplySuggestions(suggestions);
    setReplyAnalysed(true);
    setBudgetChecked(false);
    setShowReplyApproved(false);
    const detected = detectProjectFeatures(clientReply, analysis.projectType, false);
    const existingNames = new Set(projectFeatures.map((feature) => feature.name.toLowerCase()));
    setReplyFeatureNames(detected.filter((feature) => !existingNames.has(feature.name.toLowerCase())).map((feature) => feature.name));
    setRejectedSuggestions([]);
  }
const featureEstimateTotal = featureEstimates.reduce(
  (total, feature) => total + (Number(feature.cost) || 0),
  0
);

function removeFeatureEstimate(id: number) {
  setProjectFeatures((prev) => prev.filter((feature) => feature.id !== id));
  setBudgetChecked(false);
  setDeadlineChecked(false);
}

function updateFeatureCost(id: number, cost: string) {
  setProjectFeatures((prev) => prev.map((feature) => feature.id === id ? { ...feature, cost } : feature));
  setBudgetChecked(false);
}

function updateFeatureHours(id: number, hours: string) {
  setProjectFeatures((prev) => prev.map((feature) => feature.id === id ? { ...feature, hours } : feature));
  setDeadlineChecked(false);
}

function removeDeadlineFeature(id: number) {
  removeFeatureEstimate(id);
}

const totalEffortHours = deadlineFeatures.reduce(
  (total, feature) => total + Number(feature.hours || 0),
  0
);

function getDeadlineStatus() {
  if (!deadline || deadlineFeatures.length === 0) return "Enter a delivery date and ensure the detected features are listed.";
  if (deadlineFeatures.some((feature) => !Number.isFinite(Number(feature.hours)) || Number(feature.hours) <= 0)) return "Enter a positive effort estimate for every detected feature.";
  const deadlineDate = new Date(`${deadline}T23:59:59`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const hoursPerDay = Number(dailyWorkingHours);
  if (Number.isNaN(deadlineDate.getTime()) || deadlineDate < today || !Number.isFinite(hoursPerDay) || hoursPerDay <= 0 || hoursPerDay > 24 || ![5, 6, 7].includes(Number(workingDaysPerWeek))) {
    return "Please enter a valid future delivery date and working hours (1–24 per day).";
  }
  const workingDays = Number(workingDaysPerWeek);
  let availableDays = 0;
  const currentDate = new Date(today);
  while (currentDate <= deadlineDate) {
    const day = currentDate.getDay();
    if (workingDays === 7 || (workingDays === 6 && day !== 0) || (workingDays === 5 && day !== 0 && day !== 6)) availableDays++;
    currentDate.setDate(currentDate.getDate() + 1);
  }
  const availableHours = availableDays * hoursPerDay;
  if (totalEffortHours <= availableHours * 0.65) return `Easy — the estimated ${totalEffortHours} hours fit comfortably within ${availableHours} available working hours.`;
  if (totalEffortHours <= availableHours) return `Medium — the work is possible within ${availableHours} available hours, but the schedule is tight. Allow time for testing and revisions.`;
  return `Hard — the estimate exceeds available time by ${totalEffortHours - availableHours} hours. Consider extending the deadline or reducing the feature scope.`;
}
function getBudgetStatus() {
  const budget = Number(clientBudget);
  const baseEstimate = featureEstimateTotal;
  const contingency = Math.max(2000, Math.round(baseEstimate * 0.1));
  const totalWithContingency = baseEstimate + contingency;
  if (!clientBudget.trim() || !featureEstimates.length || !Number.isFinite(budget) || budget <= 0 || featureEstimates.some((feature) => !Number.isFinite(Number(feature.cost)) || Number(feature.cost) <= 0) || !Number.isFinite(baseEstimate) || baseEstimate <= 0) return "Enter a valid client budget and review the detected feature costs.";
  const usedPercent = Math.min(100, Math.round((totalWithContingency / budget) * 100));
  if (budget < baseEstimate) return `Not possible — detected features cost ₹${baseEstimate.toLocaleString("en-IN")}, exceeding the budget by ₹${(baseEstimate - budget).toLocaleString("en-IN")}. The scope needs to be reduced or the budget increased.`;
  if (budget < totalWithContingency) return `Tight — ₹${baseEstimate.toLocaleString("en-IN")} is allocated to features. The testing and revision allowance is ₹${contingency.toLocaleString("en-IN")}; only ₹${(budget - baseEstimate).toLocaleString("en-IN")} remains, so the budget is short of the recommended total.`;
  return `Achievable — ₹${baseEstimate.toLocaleString("en-IN")} is used for ${featureEstimates.length} detected features and ₹${contingency.toLocaleString("en-IN")} is reserved for testing and revisions. Total allocation: ₹${totalWithContingency.toLocaleString("en-IN")} (${usedPercent}% of budget). Remaining: ₹${(budget - totalWithContingency).toLocaleString("en-IN")}.`;
}

function useExampleReply() {
  const selectedExample = examples.find((example) => example.text === request);
  const dayByExample: Record<string, number> = { "Bakery website": 7, "Student app": 10, "Brand identity": 5, "Online store": 15, "Complete website brief": 28 };
  const days = selectedExample ? dayByExample[selectedExample.label] : 10;
  const dueDate = formatExampleDate(days);
  const base = projectFeatures.reduce((sum, feature) => sum + (Number(feature.cost) || 0), 0);
  const contingency = Math.max(2000, Math.round(base * 0.1));
  const index = selectedExample ? examples.findIndex((item) => item.label === selectedExample.label) : 1;
  // Deliberately vary the budget pressure: one below feature cost, one tight, and the rest with modest buffers.
  const budget = index === 0 ? Math.max(5000, base - 1500) : index === 1 ? base + Math.round(contingency * 0.55) : index === 2 ? base + contingency + 1800 : index === 3 ? base + Math.round(contingency * 0.8) : base + contingency + 3200;
  const roundedBudget = Math.ceil(budget / 500) * 500;
  const replies: Record<string, string> = {
    "Bakery website": `Thanks for reviewing the brief. Please include the five pages, contact form and mobile-friendly layout. We will provide the images and text. Our budget is ₹${roundedBudget.toLocaleString("en-IN")} and the delivery deadline is ${dueDate}.`,
    "Student app": `Thanks for reviewing the requirements. Please include Android login, attendance tracking, notifications and the student dashboard. We will provide the college branding and data format. Our approved budget is ₹${roundedBudget.toLocaleString("en-IN")} and the delivery deadline is ${dueDate}.`,
    "Brand identity": `Thanks for reviewing the brief. Please create the primary logo, packaging designs and three social media posts, with final files in PNG, SVG and PDF. Our budget is ₹${roundedBudget.toLocaleString("en-IN")} and the delivery deadline is ${dueDate}.`,
    "Online store": `Thanks for reviewing the store requirements. Please include the 80-product catalogue, search, cart and UPI/card payment flow. We will provide product photos and descriptions. Our budget is ₹${roundedBudget.toLocaleString("en-IN")} and the delivery deadline is ${dueDate}.`,
    "Complete website brief": `Thanks for reviewing the website brief. Please include all five pages, the responsive gallery, working contact form and two revision rounds. We will provide the text and images. Our approved budget is ₹${roundedBudget.toLocaleString("en-IN")} and the final delivery deadline is ${dueDate}.`
  };
  setClientReply(selectedExample ? replies[selectedExample.label] : `Thanks for reviewing the requirements. Our budget is ₹${roundedBudget.toLocaleString("en-IN")} and the delivery deadline is ${dueDate}. Please confirm the scope before work begins.`);
  setReplySuggestions([]);
  setReplyFeatureNames([]);
  setReplyAnalysed(false);
  setShowReplyApproved(false);
}

function approveImprovedReply() {
  if (!analysis || !replyAnalysed || !clientReply.trim()) return;
  const findings = analysis.findings.map((finding) => {
    const suggestion = replySuggestions.find((item) => item.fieldId === finding.id);
    return suggestion ? { ...finding, status: "Confirmed" as const, quote: suggestion.evidence, reason: "Confirmed by the client's reply." } : finding;
  });
  const confirmed = findings.filter((finding) => finding.status === "Confirmed").length;
  const unclear = findings.filter((finding) => finding.status === "Unclear").length;
  const missing = findings.filter((finding) => finding.status === "Missing").length;
  const updated: Analysis = {
    ...analysis, findings, confirmed, unclear, missing,
    clarity: findings.length ? Math.round((confirmed / findings.length) * 100) : 0,
    questions: findings.filter((finding) => finding.status !== "Confirmed").slice(0, 7).map((finding) => finding.question),
  };
  setAnalysis(updated);
  setBrief(createBrief(updated));
  const replyDetected = detectProjectFeatures(clientReply, analysis.projectType, false);
  setProjectFeatures((current) => {
    const merged = [...current];
    for (const feature of replyDetected) {
      if (!merged.some((item) => item.name.toLowerCase() === feature.name.toLowerCase())) merged.push(feature);
    }
    return merged;
  });
  const budgetAnswer = replySuggestions.find((item) => item.fieldId === "budget")?.evidence || clientReply;
  const amountMatch = budgetAnswer.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i) || budgetAnswer.match(/budget\s*(?:is|of|:)?\s*([\d,]+(?:\.\d+)?)/i);
  if (amountMatch) setClientBudget(amountMatch[1].replace(/,/g, ""));
  const extractedDeadline = detectReplyDeadline(clientReply) || extractProjectDate(request);
  if (extractedDeadline) setDeadline(extractedDeadline);
  setReplySuggestions([]);
  setReplyFeatureNames([]);
  setReplyAnalysed(false);
  setBudgetChecked(false);
  setDeadlineChecked(false);
  setBudgetUnlocked(true);
  setShowReplyApproved(true);
  window.setTimeout(() => setShowReplyApproved(false), 30000);
}

  function loadExample(example: typeof examples[number]) {
    setRequest(example.text);
    setSelectedType(example.type);
    setAnalysis(null);
    setProjectFeatures([]);
    setClientBudget("");
    setDeadline("");
    setBudgetUnlocked(false);
    setClientReply("");
    setReplySuggestions([]);
    setReplyFeatureNames([]);
    setActiveTab("overview");
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(""), 1800);
    } catch {
      setCopied("manual");
    }
  }

  

async function downloadBriefPDF() {  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });
  const fontResponse = await fetch("/fonts/NotoSans-VariableFont_wdth,wght.ttf");

if (!fontResponse.ok) {
  alert("Font file not found. Please check public/fonts.");
  return;
}

const fontBuffer = await fontResponse.arrayBuffer();
const fontBytes = new Uint8Array(fontBuffer);
let fontBinary = "";

for (let i = 0; i < fontBytes.length; i++) {
  fontBinary += String.fromCharCode(fontBytes[i]);
}

const fontBase64 = btoa(fontBinary);

doc.addFileToVFS("NotoSans.ttf", fontBase64);
doc.addFont("NotoSans.ttf", "NotoSans", "normal");
doc.setFont("NotoSans", "normal");

  const margin = 18;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
const matchingExample = examples.find(
  (example) => example.text === request
);

const suggestedProjectName =
  matchingExample?.label ||
  (() => {
    const text = request.toLowerCase();

    const patterns = [
  // Healthcare
  { pattern: /hospital|clinic|doctor|patient|appointment/, name: "Hospital Appointment App" },
  { pattern: /pharmacy|medicine delivery|medical store/, name: "Pharmacy Management App" },
  { pattern: /telemedicine|online consultation|video consultation/, name: "Telemedicine App" },

  // Education
  { pattern: /college|student|attendance|classroom|school/, name: "Student Management App" },
  { pattern: /online learning|e-learning|course platform|lms/, name: "E-Learning Platform" },
  { pattern: /exam|quiz|assessment|test preparation/, name: "Online Examination System" },

  // Business and services
  { pattern: /restaurant|cafe|coffee shop|food ordering/, name: "Restaurant Website" },
  { pattern: /hotel|room booking|accommodation/, name: "Hotel Booking System" },
  { pattern: /travel|tourism|trip planner|tour package/, name: "Travel Booking App" },
  { pattern: /banking|bank account|money transfer/, name: "Banking App" },
  { pattern: /employee|payroll|human resources|hr management/, name: "Employee Management System" },
  { pattern: /inventory|stock management|warehouse/, name: "Inventory Management System" },
  { pattern: /real estate|property listing|house rental/, name: "Real Estate Platform" },

  // E-commerce
  { pattern: /bakery|baker|cake shop/, name: "Bakery Website" },
  { pattern: /online store|e-commerce|ecommerce|shopping cart/, name: "Online Store" },
  { pattern: /fashion|clothing|apparel/, name: "Fashion Store Website" },

  // Creative and design
  { pattern: /photography|photographer|photo studio/, name: "Photography Website" },
  { pattern: /skincare|skin care|organic beauty/, name: "Skincare Brand Design" },
  { pattern: /logo|brand identity|branding/, name: "Brand Identity Design" },
  { pattern: /poster|brochure|flyer/, name: "Graphic Design Project" },

  // Technology
  { pattern: /chatbot|customer support bot|virtual assistant/, name: "AI Chatbot" },
  { pattern: /portfolio|personal website|resume website/, name: "Portfolio Website" },
  { pattern: /weather forecast|weather prediction/, name: "Weather Forecast App" },
  { pattern: /electricity monitoring|energy monitoring|smart meter/, name: "Smart Energy Monitoring System" },
  { pattern: /task management|project management|to-do list/, name: "Task Management App" },
];

    const match = patterns.find(item => item.pattern.test(text));

    return match?.name || `${analysis?.projectType || "Project"} Project`;
  })();
 // Royal Indigo PDF Header
doc.setFillColor(67, 56, 120);
doc.rect(margin - 2, 10, maxWidth + 4, 25, "F");

// Main heading
doc.setFont("NotoSans", "normal");
doc.setFontSize(15);
doc.setTextColor(255, 255, 255);
doc.text("BRIEFREADY - PROJECT BRIEF", margin, 19);

// Project name
doc.setFontSize(10);
doc.setTextColor(218, 211, 248);
doc.text(
  `PROJECT NAME: ${projectName.trim() || suggestedProjectName}`,
  margin,
  28
);

// Reset body text colour
doc.setFont("NotoSans", "normal");
doc.setFontSize(10);
doc.setTextColor(48, 45, 61);

  // Royal Indigo section styling
const lines = doc.splitTextToSize(brief, maxWidth);
let y = 40;

lines.forEach((line: string) => {
  if (y > pageHeight - margin) {
    doc.addPage();
    y = margin;
  }

  const heading = line.trim().toUpperCase();

  const isSectionHeading =
    ["OVERVIEW", "CONFIRMED REQUIREMENTS", "PENDING DECISIONS", "NEXT STEP"].includes(heading) ||
    /^PROJECT BRIEF\s*[—-]/.test(heading);

  if (line.trim() === "") {
    y += 3;
    return;
  }

  if (isSectionHeading) {
    doc.setFillColor(238, 234, 249);
    doc.rect(margin - 1, y - 4.5, maxWidth + 2, 7, "F");

    doc.setFont("NotoSans", "normal");
    doc.setFontSize(10);
    doc.setTextColor(67, 56, 120);
    doc.text(line, margin, y);

    y += 8;
  } else {
    doc.setFont("NotoSans", "normal");
    doc.setFontSize(10);
    doc.setTextColor(48, 45, 61);
    doc.text(line, margin, y);

    y += 6;
  }
});

const fileName = (projectName.trim() || suggestedProjectName)
  .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
  .trim()
  .replace(/\s+/g, "-");

doc.save(`${fileName || "Project-Brief"}.pdf`);}
async function handleSignOut() {
  const { error } = await supabase.auth.signOut();

  if (error) {
    alert("Unable to sign out: " + error.message);
  }
}

async function handleDeleteAccount() {
  const { error } = await supabase.functions.invoke("delete-account", { method: "POST" });
  if (error) { alert("Unable to delete account: " + error.message); return; }
  setDeleteDialogOpen(false);
  await supabase.auth.signOut({ scope: "local" });
}
 
function reset() {
  setCurrentProjectId(null);
  setProjectName("");
  setAnalysis(null);
  setRequest("");
  setBrief("");
  setClientReply("");
  setReplySuggestions([]);
  setReplyFeatureNames([]);
  setRejectedSuggestions([]);
  setProjectFeatures([]);
  setClientBudget("");
  setDeadline("");
  setBudgetUnlocked(false);
  setBudgetChecked(false);
  setDeadlineChecked(false);
  setSelectedType("Auto");
  setActiveTab("overview");
  setShowAll(false);
}


  const questionsText = analysis?.questions.map((q, i) => `${i + 1}. ${tone === "Friendly" ? q : formalQuestion(q)}`).join("\n") ?? "";

    if (authLoading) {
    return <div className="auth-container">Loading BriefReady...</div>;
  }

  if (!session) {
    return <Auth />;
  }

  return (
    <div className="app-shell" style={{ zoom: uiScale }}>
      {toastMessage && (toastType === "save" ? <div className="save-toast-backdrop" role="presentation" onClick={() => setToastMessage("")}><div className="app-toast save-toast" role="status" onClick={(e) => e.stopPropagation()}><span className="toast-charm" aria-hidden="true">🐱</span><div><strong>Saved!</strong><span>{toastMessage}</span></div><button type="button" className="save-toast-close" aria-label="Close save message" onClick={() => setToastMessage("")}>×</button></div></div> : <div className="app-toast normal-toast" role="status"><span className="toast-check" aria-hidden="true">✓</span>{toastMessage}</div>)}
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark"><span/><span/><span/></div>
          <div><div className="brand-name">brief<span>ready</span><sup>®</sup></div><div className="brand-tag">THE CLARITY WORKSPACE</div></div>
        </div>
        <div className="side-rule" />
        <div className="workspace-label">WORKSPACE</div>
        <div className="saved-projects-section">
          <button className={`projects-dropdown-toggle ${projectsOpen ? "open" : ""}`} onClick={() => setProjectsOpen(open => !open)} aria-expanded={projectsOpen}><span><FileText size={16}/> My Projects</span><ChevronDown size={15}/></button>
          {projectsOpen && <div className="saved-projects-list">{savedProjects.length === 0 ? <p className="edit-hint">No saved projects yet.</p> : savedProjects.map(project => <div key={project.id} className="saved-project-item"><button className="side-link" onClick={() => openProject(project.id)} title={project.title}><FileText size={17}/><span>{project.title === "Untitled Project" ? "Incomplete project" : project.title}</span></button><button className="delete-project-btn" onClick={() => setDeleteProjectTarget({ id: project.id, title: project.title })} title="Delete project" aria-label={`Delete ${project.title}`}><Trash2 size={15}/></button></div>)}</div>}
        </div>
        <button className={`side-link ${activeTab === "overview" || activeTab === "annotated" ? "active" : ""}`} onClick={() => setActiveTab("overview")}><ScanSearch size={17}/> Request review <span className="side-dot"/></button>
        <button className={`side-link ${activeTab === "brief" ? "active" : ""}`} onClick={() => setActiveTab("brief")}><FileText size={17}/> Brief builder</button>
        <button className={`side-link ${activeTab === "questions" ? "active" : ""}`} onClick={() => setActiveTab("questions")}><MessageCircle size={17}/> Client questions</button>
        <div className="side-bottom"><button type="button" className="sidebar-signout" onClick={handleSignOut}><LogOut size={15}/> Sign Out</button><div className="sidebar-user-name"><span className="sidebar-user-avatar">{String(session.user.user_metadata?.full_name || (session.user.is_anonymous ? "D" : session.user.email?.split("@")[0]) || "U").charAt(0).toUpperCase()}</span><div><small>SIGNED IN AS</small><strong>{session.user.user_metadata?.full_name || (session.user.is_anonymous ? "Demo Guest" : session.user.email?.split("@")[0]) || "User"}</strong></div></div></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><b>Workspace</b></div>
          <div className="top-actions">
            <div className="text-size-controls"><button type="button" title="Decrease text size" onClick={() => setUiScale(size => Math.max(0.8, +(size - 0.1).toFixed(1)))}>A−</button><button type="button" title="Increase text size" onClick={() => setUiScale(size => Math.min(1.3, +(size + 0.1).toFixed(1)))}>A+</button></div>
            <button className="side-link save-project-btn" onClick={saveProject}><FileCheck2 size={17}/> Save Project</button>
            <div className="profile-menu-wrap"><button type="button" className="profile-trigger" title="Account profile" aria-expanded={profileOpen} onClick={() => setProfileOpen(open => !open)}><UserRound size={17}/><span>{session.user.user_metadata?.full_name || (session.user.is_anonymous ? "Demo Guest" : session.user.email?.split("@")[0]) || "Profile"}</span><ChevronDown size={14}/></button>
              {profileOpen && <div className="profile-dropdown"><div className="profile-dropdown-user"><strong>{session.user.user_metadata?.full_name || (session.user.is_anonymous ? "Demo Guest" : session.user.email?.split("@")[0]) || "Account"}</strong><small>{session.user.is_anonymous ? "Guest demo session" : session.user.email}</small></div><button type="button" className="profile-action" onClick={handleSignOut}><LogOut size={14}/> Sign Out</button>{!session.user.is_anonymous && session.user.email !== (import.meta.env.VITE_DEMO_EMAIL || "briefready.demo@gmail.com") && <button type="button" className="profile-action delete-action" onClick={() => { setProfileOpen(false); setDeleteDialogOpen(true); }}><Trash2 size={14}/> Delete Account</button>}</div>}
            </div>
          </div>
        </header>

        <div className="content-wrap">
          <section className="hero-row">
            <div>
              <div className="eyebrow"><span className="eyebrow-line"/> CLARITY BEFORE COMMITMENT</div>
              <h1>Good work starts<br/><em>with clear requirements.</em></h1>
              <p className="hero-copy">Turn a scattered client request into a brief your team can actually build from. No guesswork. No silent assumptions.</p>
            </div>

<button
  type="button"
  className="hero-stamp"
  onClick={() => setShowEvidence(!showEvidence)}
  aria-expanded={showEvidence}
>
  <div className="stamp-icon">
    <Fingerprint size={23}/>
  </div>
  <div>
    <b>Evidence-led review</b>
    <span>
      Every finding points back
      <br/>
      to the client's words.
    </span>
  </div>
  <ArrowUpRight size={18}/>
</button>
{showEvidence && (
  <div className="evidence-popup">
    <h3>How Evidence-led Review Works</h3>
    <p>
      BriefReady checks every project request against the client's
      original message.
    </p>

    <div>
      <strong className="evidence-confirmed">Confirmed</strong>
      <span>Requirements clearly stated by the client.</span>
    </div>

    <div>
      <strong className="evidence-unclear">Unclear</strong>
      <span>Details that need further clarification.</span>
    </div>

    <div>
      <strong className="evidence-missing">Missing</strong>
      <span>Important information not provided by the client.</span>
    </div>

    <button
      type="button"
      onClick={() => setShowEvidence(false)}
    >
      Close
    </button>
  </div>
)}
          </section>

          <section className="work-grid">
            <div className="input-panel panel">
              <div className="panel-heading"><div><span className="step-index">01</span><div><h2>Bring in the request</h2><p>Start with the message exactly as you received it.</p></div></div><span className="optional-tag">INPUT</span></div>
              <div className="field-label"><span>CLIENT MESSAGE</span><span className="char-count">{request.length} / 5,000</span></div>
              <textarea maxLength={5000} value={request} onChange={e => setRequest(e.target.value)} placeholder={'Paste an email, chat message or project note here...\n\nExample: “We need a website for our new studio...”'} />
              <div className="input-meta"><span><ShieldCheck size={14}/> Your text is not uploaded</span><span>{request.trim().split(/\s+/).filter(Boolean).length} words</span></div>
              <div className="input-options">
                <label htmlFor="project-type">PROJECT TYPE</label>
                <select id="project-type" value={selectedType} onChange={e => setSelectedType(e.target.value as ProjectType | "Auto")}>
                  <option value="Auto">Auto-detect project type</option>
                  {Object.keys(checklists).map(type => <option key={type} value={type}>{type}</option>)}
                </select>
              </div>
              <div className="example-head"><span>NEED A STARTING POINT?</span><span>TRY A SAMPLE <ArrowDownRight size={13}/></span></div>
              <div className="example-chips">{examples.map(example => <button key={example.label} onClick={() => loadExample(example)}>{example.label}<ArrowUpRight size={12}/></button>)}</div>
<button
  className="analyze-button"
  onClick={runAnalysis}
  disabled={request.trim().length < 12 || isAnalyzing}
>
  <span>
    {isAnalyzing ? (
      <LoaderCircle size={17} className="loading-spinner" />
    ) : (
      <WandSparkles size={17} />
    )}
  </span>
  {isAnalyzing ? "Analysing..." : "Analyse this request"}
  {!isAnalyzing && <ArrowRight size={17} />}
</button>              <div className="button-note"><span/> Runs locally · No API key required</div>
            </div>

            <div className={`results-panel panel ${analysis ? "has-results" : ""}`}>
              {showSuccess && (
  <div className="success-message">
<Check size={18} />   
 <span>Analysis Complete!</span>
  </div>
)}
              {!analysis ? <div className="empty-state">
                <div className="orbit-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit-core"><ScanSearch size={30}/></div><span className="orbit-node node-a"/><span className="orbit-node node-b"/><span className="orbit-node node-c"/></div>
                <div className="empty-kicker">YOUR REVIEW WILL APPEAR HERE</div>
                <h2>Make the unknown<br/><em>visible.</em></h2>
                <p>Analyse a request to see what is stated, what is fuzzy and what still needs a decision.</p>
                <div className="empty-legend"><span><i className="legend-green"/> Confirmed</span><span><i className="legend-amber"/> Unclear</span><span><i className="legend-red"/> Missing</span></div>
                <div className="empty-foot"><Lightbulb size={15}/> A good brief doesn't fill gaps. It makes them impossible to miss.</div>
              </div> : <div className="result-content">
                <div className="result-title-row"><div><div className="result-kicker"><span className="live-dot"/> REVIEW COMPLETE</div><h2>Here's what we <em>know.</em></h2><p>Detected as <b>{analysis.projectType}</b> · {analysis.findings.length} checklist points reviewed</p></div><button className="small-outline" onClick={reset}><RotateCcw size={14}/> New review</button></div>
                <div className="score-strip"><div className="score-main"><div className="score-number">{confirmedPercent}<small>%</small></div><div><b>Clarity score</b><span>Share of checklist fields confirmed</span></div></div><div className="score-breakdown"><div><i className="legend-green"/><b>{analysis.confirmed}</b><span>Confirmed</span></div><div><i className="legend-amber"/><b>{analysis.unclear}</b><span>Unclear</span></div><div><i className="legend-red"/><b>{analysis.missing}</b><span>Missing</span></div></div></div>
                
<div className="tabs">
  <button
    className={`tab-review ${activeTab === "overview" ? "selected" : ""}`}
    onClick={() => setActiveTab("overview")}
  >
    Review <span>{analysis.findings.length}</span><ArrowRight size={13}/>
  </button>

  <button
    className={`tab-brief ${activeTab === "brief" ? "selected" : ""}`}
    onClick={() => setActiveTab("brief")}
  >
    Data Brief <ArrowRight size={13}/>
  </button>

  <button
    className={`tab-questions ${activeTab === "questions" ? "selected" : ""}`}
    onClick={() => setActiveTab("questions")}
  >
    Questions <span>{analysis.questions.length}</span>
  </button>

  <button
    className={`tab-reply ${activeTab === "reply" ? "selected" : ""}`}
    onClick={() => setActiveTab("reply")}
  >
    Client Reply <ArrowRight size={13}/>
  </button>

  <button
    className={`tab-deadline ${activeTab === "deadline" ? "selected" : ""}`}
    onClick={() => setActiveTab("deadline")}
  >
    Deadline Check
  </button>
</div>

                {activeTab === "overview" && <div className="findings-list">
                  <div className="findings-toolbar"><span>REQUIREMENT MAP</span><button onClick={() => setShowAll(!showAll)}>{showAll ? "Show priority only" : "Show all fields"} <ChevronDown size={13}/></button></div>
                  {(showAll ? analysis.findings : analysis.findings.slice(0, 7)).map((finding, index) => <FindingCard key={finding.id} finding={finding} index={index}/>)}
                  {!showAll && analysis.findings.length > 7 && <button className="view-all" onClick={() => setShowAll(true)}>View all {analysis.findings.length} checklist fields <ArrowRight size={14}/></button>}
                </div>}
                {activeTab === "annotated" && <AnnotatedMessage request={request} findings={analysis.findings}/>}
                {activeTab === "reply" && (
  <div className="reply-panel">
    <div className="editor-head">
      <div>
        <FileCheck2 size={16}/>
        <b>Process Client Reply</b>
      </div>
      <span>REVIEW CLIENT ANSWERS</span>
    </div>

    <p className="edit-hint">
      Paste your client's response to identify answers to previously missing or unclear requirements.
    </p>

    <textarea
      aria-label="Client reply"
      value={clientReply}
      onChange={(e) => { const value = e.target.value; setClientReply(value); setReplySuggestions([]); setReplyFeatureNames([]); setReplyAnalysed(false); setShowReplyApproved(false); const detectedDeadline = detectReplyDeadline(value); if (detectedDeadline) { setDeadline(detectedDeadline); setDeadlineChecked(false); } }}
      placeholder="Paste your client's reply here..."
    />

    <div className="editor-actions">
      <button type="button" className="small-outline" onClick={useExampleReply}>Use Example Reply</button>
      <button
      className="small-solid"
      onClick={processClientReply}
      disabled={!clientReply.trim()}
    >
      <ScanSearch size={14}/> Analyse Client Reply
      </button>
    </div>

    {showReplyApproved && <div className="success-message"><Check size={16}/> Improved reply approved. Feature estimates have been updated.<button type="button" className="small-outline" onClick={() => { setShowReplyApproved(false); document.getElementById("budget-check-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Continue to Budget Check</button></div>}

    {replyAnalysed && <div className="reply-approval-summary">
      <h3>Review client reply</h3>
      <p className="edit-hint">{replySuggestions.length || replyFeatureNames.length ? "Review the detected answers and new features. Nothing is applied until approval." : "No new checklist matches were found, but the client reply can still confirm the budget and delivery deadline. Approve it to continue."}</p>
      {replyFeatureNames.length > 0 && <p><strong>New features detected:</strong> {replyFeatureNames.join(", ")}</p>}
      <button type="button" className="small-solid" onClick={approveImprovedReply}>Approve Improved Reply</button>
    </div>}

    {replySuggestions.length > 0 && (
      <div className="findings-list reply-suggestion-list">
        <h3>Detected client clarifications</h3>
        {replySuggestions.map((suggestion) => (
          <div className="finding-card" key={suggestion.fieldId}>
            <b>{suggestion.label}</b>
            <p>Client's answer: “{suggestion.evidence}”</p>
          </div>
        ))}
      </div>
    )}

    {budgetUnlocked && (
    <div className="budget-check" id="budget-check-panel">
      <div className="editor-head">
        <div>
          <FileCheck2 size={16}/>
          <b>Budget & Feature Check</b>
        </div>
        <span>PROJECT COST REVIEW</span>
      </div>

      <p className="edit-hint">
        Enter the client budget. Feature costs are prefilled from the detected requirements and can be adjusted.
      </p>

      <label htmlFor="client-budget">CLIENT BUDGET (₹)</label>
      <input
        id="client-budget"
        type="number"
        min="1"
        value={clientBudget}
        onChange={(e) => { setClientBudget(e.target.value); setBudgetChecked(false); }}
        placeholder="Example: 25000"
      />

      <label>DETECTED FEATURE COSTS (₹)</label>

<div className="feature-estimates">
  <h3>Detected Features and Costs</h3>
  <div className="detected-count">{featureEstimates.length} detected {featureEstimates.length === 1 ? "feature" : "features"}</div>
  <p className="edit-hint">Detected features are prefilled from the client request and approved reply. Adjust costs or remove a feature if it is outside the agreed scope.</p>

  <div className="chart-view-switch"><button type="button" className={!budgetChartOpen ? "active" : ""} onClick={() => { setBudgetChartOpen(false); }}>☷ Editable list</button><button type="button" className={budgetChartOpen ? "active" : ""} onClick={() => { setBudgetChartOpen(true); }}>✦ Visual chart</button></div>
  {!budgetChartOpen && featureEstimates.map((feature) => (
    <div className="feature-estimate-row" key={feature.id}>
      <span>{feature.name}</span>
      <div className="cost-input-wrap"><b aria-hidden="true">₹</b><input aria-label={`Estimated cost in Indian rupees for ${feature.name}`} type="number" min="1" value={feature.cost} onChange={(e) => updateFeatureCost(feature.id, e.target.value)} /></div>
      <button
        type="button"
        className="small-outline"
        onClick={() => removeFeatureEstimate(feature.id)}
      >
        Remove
      </button>
    </div>
  ))}
  {budgetChartOpen && <FeatureChart items={featureEstimates} kind="cost" />}

</div>

      <div className="feature-total"><span>Estimated feature total</span><strong>₹{featureEstimateTotal.toLocaleString("en-IN")}</strong></div>
      <button type="button" className="small-solid" onClick={() => setBudgetChecked(true)} disabled={!clientBudget.trim() || featureEstimates.length === 0}>Check Budget Suitability</button>
      {budgetChecked && <div className={`budget-result budget-assessment-result ${getBudgetStatus().startsWith("Achievable") ? "deadline-achievable" : getBudgetStatus().startsWith("Tight") ? "deadline-tight" : getBudgetStatus().startsWith("Not possible") ? "deadline-unrealistic" : ""}`}><b>Budget Assessment</b><p>{getBudgetStatus().startsWith("Not possible") ? <><strong className="budget-status-hard">NOT POSSIBLE</strong> — {getBudgetStatus().split(" — ").slice(1).join(" — ")}</> : getBudgetStatus().startsWith("Achievable") ? <><strong className="budget-status-achievable">ACHIEVABLE</strong> — {getBudgetStatus().split(" — ").slice(1).join(" — ")}</> : getBudgetStatus()}</p></div>}
      <button type="button" className="small-outline next-check-button" onClick={() => { setActiveTab("deadline"); setDeadlineChecked(false); }}><span>Check the Deadline<br/>Next</span> <ArrowRight size={14}/></button>
    </div>
    )}

    {replySuggestions.length === 0 && replyFeatureNames.length === 0 && clientReply.trim() && (
      <p className="edit-hint">
        No suggestions yet. Analyse the reply to check for matching answers.
      </p>
    )}
  </div>
)}

{activeTab === "deadline" && (
  <div className="reply-panel">
    <div className="editor-head">
      <div>
        <FileCheck2 size={16}/>
        <b>Deadline Feasibility Check</b>
      </div>
      <span>DELIVERY PLANNING</span>
    </div>

    <p className="edit-hint">
      Estimate feature effort and check whether your project can be completed before the deadline.
    </p>

    <label className="deadline-heading" htmlFor="project-deadline">Project Deadline</label>
    <input
      id="project-deadline"
      type="date"
      title={deadline ? `Client delivery deadline: ${deadline}` : "No deadline was detected; select the client's delivery date."}
      value={deadline}
      onChange={(e) => { setDeadline(e.target.value); setDeadlineChecked(false); }}
    />

    <label className="available-hours-label" htmlFor="daily-hours">AVAILABLE WORKING HOURS PER DAY</label>
    <input
      id="daily-hours"
      type="number"
      min="1"
      max="24"
      value={dailyWorkingHours}
      placeholder="Example: 8 hours"
      onChange={(e) => { setDailyWorkingHours(e.target.value); setDeadlineChecked(false); }}
      required
    />
<div className="working-days-label"><label htmlFor="working-days">WORKING DAYS PER WEEK</label></div>
<select
  id="working-days"
  value={workingDaysPerWeek}
  onChange={(e) => { setWorkingDaysPerWeek(e.target.value); setDeadlineChecked(false); }}
>
  <option value="5">5 days (Monday–Friday)</option>
  <option value="6">6 days (Monday–Saturday)</option>
  <option value="7">7 days (Every day)</option>
</select>
    <div className="budget-check">
      <div className="editor-head">
        <div>
          <FileCheck2 size={16}/>
          <b>Feature Effort Breakdown</b>
        </div>
        <span>EFFORT ESTIMATION</span>
      </div>

      <p className="edit-hint">Estimated effort is populated from the detected features. Adjust the hours or remove a feature that is not required.</p>

      <div className="chart-view-switch"><button type="button" className={!effortChartOpen ? "active" : ""} onClick={() => { setEffortChartOpen(false); }}>☷ Editable list</button><button type="button" className={effortChartOpen ? "active" : ""} onClick={() => { setEffortChartOpen(true); }}>✦ Visual chart</button></div>
      {!effortChartOpen && deadlineFeatures.map((feature) => (
        <div className="feature-estimate-row" key={feature.id}>
          <span>{feature.name}</span>
          <div className="hours-input-wrap"><input aria-label={`Estimated hours for ${feature.name}`} type="number" min="1" value={feature.hours} onChange={(e) => updateFeatureHours(feature.id, e.target.value)} /><b>hrs</b></div>
          <button
            type="button"
            className="small-outline"
            onClick={() => removeDeadlineFeature(feature.id)}
          >
            Remove
          </button>
        </div>
      ))}
      {effortChartOpen && <FeatureChart items={deadlineFeatures} kind="hours" />}

      <div className="feature-total"><span>Total estimated effort</span><strong>{totalEffortHours} hrs</strong></div>
    </div>

    <button type="button" className="small-solid deadline-check-button" onClick={() => setDeadlineChecked(true)} disabled={!deadline || !dailyWorkingHours.trim() || deadlineFeatures.length === 0}>Check Difficulty Level</button>
    {deadlineChecked && <div className={`budget-result deadline-result ${getDeadlineStatus().startsWith("Easy") ? "deadline-achievable" : getDeadlineStatus().startsWith("Medium") ? "deadline-tight" : getDeadlineStatus().startsWith("Hard") ? "deadline-unrealistic" : ""}`}><b>Difficulty level</b><p>{getDeadlineStatus().split(" — ")[0].startsWith("Hard") ? <><strong className="difficulty-hard">HARD</strong> — {getDeadlineStatus().split(" — ").slice(1).join(" — ")}</> : getDeadlineStatus()}</p></div>}

    {deadline && deadlineFeatures.length > 0 && (
      <p className="edit-hint">
        This estimate uses your selected working days per week and hours per day.
      </p>
    )}
  </div>
)}

                {activeTab === "brief" && <div className="brief-editor">
                  <div className="project-name-field">
  <label htmlFor="project-name">PROJECT NAME</label>
  <input
    id="project-name"
    type="text"
    value={projectName}
    onChange={(e) => setProjectName(e.target.value)}
    placeholder="Enter your project name"
  />
</div><div className="editor-head"><div><FileCheck2 size={16}/><b>Editable project brief</b></div><span>DRAFT · REVIEW BEFORE SENDING</span></div><p className="edit-hint">Click anywhere in the document below to change the wording. Your edits are included when you copy or download it.</p><textarea aria-label="Editable project brief" value={brief} onChange={e => setBrief(e.target.value)} /><div className="editor-actions"><button className="small-outline" onClick={() => copyText(brief, "brief")}>{copied === "brief" ? <Check size={14}/> : <Copy size={14}/>} {copied === "brief" ? "Copied" : "Copy brief"}</button><button className="small-solid" onClick={downloadBriefPDF}>
  <FileText size={14}/> Download PDF
</button></div></div>}
                {activeTab === "questions" && <div className="questions-view"><div className="question-intro"><div><MessageCircle size={17}/><b>Ready for the client</b></div><p>Prioritised questions based on unresolved checklist items. Review and edit the wording before sending.</p></div><div className="tone-switch"><span>MESSAGE TONE</span><button className={tone === "Friendly" ? "on" : ""} onClick={() => setTone("Friendly")}>Friendly</button><button className={tone === "Formal" ? "on" : ""} onClick={() => setTone("Formal")}>Formal</button></div><ol>{analysis.questions.map((q, i) => <li key={`${i}-${q}`}><span>{String(i + 1).padStart(2, "0")}</span><p>{tone === "Friendly" ? q : formalQuestion(q)}</p></li>)}</ol><button className="small-solid copy-questions" onClick={() => copyText(questionsText, "questions")}>{copied === "questions" ? <Check size={14}/> : <Copy size={14}/>} {copied === "questions" ? "Copied questions" : "Copy question pack"}</button></div>}
                <div className="result-footnote"><ShieldCheck size={14}/> Confirmed items are matched to the original text. Review all results before sharing.</div>
              </div>}
            </div>
          </section>

          <section className="bottom-strip">
            <div className="bottom-note"><div className="bottom-icon"><BookOpen size={17}/></div><div><b>Built to ask, not assume.</b><span>BriefReady keeps client decisions separate from suggestions.</span></div></div>
            <div className="bottom-stats"><div><strong>06</strong><span>Project types</span></div><div><strong>03</strong><span>Clarity states</span></div><div><strong>00</strong><span>Assumptions added</span></div></div>
          </section>
          <footer><span>BRIEFREADY <i>©</i> 2026 · THINK TOGETHER</span><span>READ THE REQUEST. SEE THE GAPS. ASK THE RIGHT QUESTIONS.</span></footer>
        </div>
      </main>
      {deleteProjectTarget && <div className="modal-backdrop" role="presentation" onClick={() => setDeleteProjectTarget(null)}><div className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-project-title" onClick={event => event.stopPropagation()}><div className="confirm-modal-icon"><Trash2 size={22}/></div><h2 id="delete-project-title">Delete “{deleteProjectTarget.title}”?</h2><p>Are you sure you want to delete this saved project? This action cannot be undone.</p><div className="confirm-modal-actions"><button className="small-outline" onClick={() => setDeleteProjectTarget(null)}>Cancel</button><button className="danger-confirm-button" onClick={() => deleteProject(deleteProjectTarget.id)}>Delete Project</button></div></div></div>}
      {deleteDialogOpen && <div className="modal-backdrop" role="presentation" onClick={() => setDeleteDialogOpen(false)}><div className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-account-title" onClick={event => event.stopPropagation()}><div className="confirm-modal-icon"><Trash2 size={22}/></div><h2 id="delete-account-title">Are you sure you want to permanently delete your account?</h2><p>All saved projects and associated data will be permanently deleted and cannot be retrieved.</p><div className="confirm-modal-actions"><button className="small-outline" onClick={() => setDeleteDialogOpen(false)}>Cancel</button><button className="danger-confirm-button" onClick={handleDeleteAccount}>Permanently Delete</button></div></div></div>}
    </div>
  );
}

function FindingCard({ finding, index }: { finding: Finding; index: number }) {
  return <div className={`finding-card ${statusClass[finding.status]}`}>
    <div className="finding-marker">{String(index + 1).padStart(2, "0")}</div>
    <div className="finding-main"><div className="finding-head"><b>{finding.label}</b><span className={`status-pill ${statusClass[finding.status]}`}>{finding.status}</span></div>
      {finding.quote ? <div className="quote-line">“{finding.quote}”</div> : <div className="no-quote">No matching detail found in the request</div>}
      <p>{finding.reason}</p>
    </div>
  </div>;
}

function AnnotatedMessage({ request, findings }: { request: string; findings: Finding[] }) {
  const marks = findings.flatMap(f => {
    if (!f.quote) return [];
    const start = request.toLowerCase().indexOf(f.quote.toLowerCase());
    return start < 0 ? [] : [{ start, end: start + f.quote.length, status: f.status, label: f.label }];
  }).sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const segments: { text: string; status?: Status; label?: string }[] = [];
  let cursor = 0;
  for (const mark of marks) {
    if (mark.start < cursor) continue;
    if (mark.start > cursor) segments.push({ text: request.slice(cursor, mark.start) });
    segments.push({ text: request.slice(mark.start, mark.end), status: mark.status, label: mark.label });
    cursor = mark.end;
  }
  if (cursor < request.length) segments.push({ text: request.slice(cursor) });
  return <div className="annotated-view"><div className="annotation-head"><div><Fingerprint size={17}/><b>Original message, annotated</b></div><span>HIGHLIGHTS COME FROM MATCHED WORDING</span></div><div className="annotation-legend"><span><i className="legend-green"/> Confirmed</span><span><i className="legend-amber"/> Unclear</span><span><i className="legend-red"/> Missing details appear in the review</span></div><div className="annotated-text">{segments.map((segment, i) => segment.status ? <mark key={i} className={`mark-${statusClass[segment.status]}`} title={`${segment.label}: ${segment.status}`}>{segment.text}</mark> : <span key={i}>{segment.text}</span>)}</div><p className="annotation-note">A missing item has no matching phrase to highlight. Open the Review tab to see those gaps and why they matter.</p></div>;
}

export default App;
