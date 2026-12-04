import { useEffect, useMemo, useState } from "react";
import { CalendarClock, FileJson, FileSpreadsheet, Image as ImageIcon, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/store/MeContext";
import { smartbiteApi } from "@/services/api";
import {
  DAY_NAMES,
  formatClock12,
  getFreeWindowsForDay,
  normalizeTimetable,
  parseTimetableCSV,
  parseTimetableJSON,
  resolveTimetable,
  timetableToCSV,
  WEEKLY_TIMETABLE,
} from "@/lib/timetable";
import { Card, PageHeader, Pill } from "@/components/common";

const SAMPLE_CSV = `day,start,end,name
Monday,09:00,11:50,Morning Lecture
Monday,12:40,16:00,Afternoon Lab
Tuesday,09:00,11:00,Core Lecture
Tuesday,11:50,12:40,Tutorial
Friday,10:10,11:50,Systems Lecture
Friday,11:50,13:05,Design Studio
Friday,13:05,14:20,Project Lab`;

export default function Timetable() {
  const me = useMe();
  const hasSaved = Boolean(me?.timetable);
  const [draft, setDraft] = useState(() => normalizeTimetable(resolveTimetable(me?.timetable)));
  const [selectedDay, setSelectedDay] = useState("1");
  const [uploadMode, setUploadMode] = useState("csv");
  const [textInput, setTextInput] = useState("");
  const [parseError, setParseError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);

  useEffect(() => {
    setDraft(normalizeTimetable(resolveTimetable(me?.timetable)));
  }, [me?.timetable]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const activeDay = draft[selectedDay] || { day: DAY_NAMES[Number(selectedDay)], classes: [] };

  const freeWindowsByDay = useMemo(() => {
    const out = {};
    for (let i = 0; i < 7; i++) {
      out[String(i)] = getFreeWindowsForDay(i, draft);
    }
    return out;
  }, [draft]);

  const handleImportText = (raw = textInput, mode = uploadMode) => {
    setParseError("");
    try {
      const parsed = mode === "csv" ? parseTimetableCSV(raw) : parseTimetableJSON(raw);
      setDraft(parsed);
      toast.success(`Loaded ${mode.toUpperCase()} schedule into editor. Click Save to apply.`);
    } catch (err) {
      setParseError(err?.message || "Could not parse timetable.");
    }
  };

  const handleFileChange = (e, mode) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError("");
    if (mode === "image") {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(file));
      toast("Image preview loaded. Add or edit your classes below, then Save.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      setTextInput(content);
      handleImportText(content, mode);
    };
    reader.readAsText(file);
  };

  const updateClassRow = (idx, field, value) => {
    setParseError("");
    setDraft((prev) => {
      const dayEntry = prev[selectedDay];
      const nextClasses = dayEntry.classes.map((c, i) => (i === idx ? { ...c, [field]: value } : c));
      return { ...prev, [selectedDay]: { ...dayEntry, classes: nextClasses } };
    });
  };

  const addClassRow = () => {
    setParseError("");
    setDraft((prev) => {
      const dayEntry = prev[selectedDay];
      const nextClasses = [
        ...dayEntry.classes,
        { id: `d${selectedDay}-${Date.now()}`, name: "New Class", start: "09:00", end: "10:00" },
      ];
      return { ...prev, [selectedDay]: { ...dayEntry, classes: nextClasses } };
    });
  };

  const deleteClassRow = (idx) => {
    setParseError("");
    setDraft((prev) => {
      const dayEntry = prev[selectedDay];
      const nextClasses = dayEntry.classes.filter((_, i) => i !== idx);
      return { ...prev, [selectedDay]: { ...dayEntry, classes: nextClasses } };
    });
  };

  const handleSave = async () => {
    setParseError("");
    let normalized;
    try {
      normalized = normalizeTimetable(draft);
    } catch (err) {
      setParseError(err?.message || "Fix invalid class rows before saving.");
      return;
    }
    setSaving(true);
    try {
      const res = await smartbiteApi.saveTimetable(normalized, await me.authed());
      const saved = res?.timetable || normalized;
      setDraft(saved);
      me.setTimetable?.(saved);
      setSavedAt(new Date());
      toast.success("Timetable saved! Break countdown and pickup slots updated.");
    } catch (err) {
      const msg = err?.response?.data?.detail || "Could not save timetable.";
      setParseError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    setParseError("");
    setDraft(normalizeTimetable(WEEKLY_TIMETABLE));
    toast("Loaded default campus timetable into editor. Click Save to apply.");
  };

  const handleDownloadCSV = () => {
    const csv = timetableToCSV(draft);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "smartbite-timetable.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div data-testid="timetable-page">
      <PageHeader
        title="My Timetable"
        subtitle="Upload or edit your weekly classes so SmartBite computes safe pickup windows and leave times."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={hasSaved ? "success" : "neutral"} data-testid="timetable-source-pill">
              {hasSaved ? "Saved timetable active" : "Using default timetable"}
            </Pill>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              data-testid="save-timetable-btn"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden />
              {saving ? "Saving..." : "Save timetable"}
            </button>
          </div>
        }
      />

      {parseError && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" data-testid="timetable-error">
          {parseError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <Card className="p-5" data-tour="student-timetable">
            <h2 className="text-base font-bold">Upload Timetable</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Import via CSV, JSON, or attach a timetable photo for side-by-side manual entry.
            </p>

            <div className="mt-4 flex gap-2">
              {[
                { id: "csv", label: "CSV", icon: FileSpreadsheet },
                { id: "json", label: "JSON", icon: FileJson },
                { id: "image", label: "Photo", icon: ImageIcon },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => { setUploadMode(tab.id); setParseError(""); }}
                  data-testid={`upload-tab-${tab.id}`}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
                    uploadMode === tab.id ? "border-brand bg-brand-soft text-brand-ink" : "hover:bg-secondary"
                  }`}
                >
                  <tab.icon className="h-3.5 w-3.5" aria-hidden />
                  {tab.label}
                </button>
              ))}
            </div>

            {uploadMode === "image" ? (
              <div className="mt-4 space-y-3">
                <label className="block text-xs font-medium text-muted-foreground">
                  Upload timetable photo (preview only — enter or edit classes on the right)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileChange(e, "image")}
                  data-testid="timetable-image-input"
                  className="block w-full text-xs file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                />
                {previewUrl && (
                  <div className="overflow-hidden rounded-lg border bg-secondary/40 p-2">
                    <img
                      src={previewUrl}
                      alt="Uploaded timetable preview"
                      className="max-h-72 w-full rounded object-contain"
                      data-testid="timetable-image-preview"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <input
                  type="file"
                  accept={uploadMode === "csv" ? ".csv,text/csv" : ".json,application/json"}
                  onChange={(e) => handleFileChange(e, uploadMode)}
                  data-testid={`timetable-${uploadMode}-file`}
                  className="block w-full text-xs file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                />
                <textarea
                  rows={6}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={
                    uploadMode === "csv"
                      ? "day,start,end,name\nMonday,09:00,11:50,Morning Lecture"
                      : '[{"day":"Monday","start":"09:00","end":"11:50","name":"Morning Lecture"}]'
                  }
                  data-testid="timetable-text-input"
                  className="w-full rounded-lg border bg-white p-2.5 font-mono text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleImportText(textInput, uploadMode)}
                    data-testid="parse-timetable-btn"
                    className="rounded-md bg-secondary px-3 py-1.5 text-xs font-semibold hover:bg-secondary/80"
                  >
                    Load {uploadMode.toUpperCase()}
                  </button>
                  {uploadMode === "csv" && (
                    <button
                      type="button"
                      onClick={() => { setTextInput(SAMPLE_CSV); handleImportText(SAMPLE_CSV, "csv"); }}
                      className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-secondary"
                    >
                      Load sample CSV
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadCSV}
                    className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-secondary"
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDefault}
                    className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-secondary"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden /> Reset default
                  </button>
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5" data-testid="free-windows-preview">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-base font-bold">
                <CalendarClock className="h-4 w-4 text-brand" aria-hidden />
                Computed Free Windows
              </h2>
              {savedAt && <span className="text-[11px] text-emerald-700">Saved</span>}
            </div>
            <div className="mt-3 space-y-2.5 text-xs">
              {[1, 2, 3, 4, 5, 6, 0].map((dIdx) => {
                const key = String(dIdx);
                const wins = freeWindowsByDay[key] || [];
                const between = wins.filter((w) => !w.afterAllClasses);
                const after = wins.find((w) => w.afterAllClasses);
                const hasClasses = (draft[key]?.classes || []).length > 0;
                return (
                  <div key={key} className="flex items-start justify-between gap-3 border-b pb-2 last:border-b-0 last:pb-0">
                    <span className="w-20 shrink-0 font-semibold">{DAY_NAMES[dIdx]}</span>
                    <div className="text-right text-muted-foreground">
                      {!hasClasses ? (
                        <span>No classes (free all day)</span>
                      ) : between.length > 0 ? (
                        <span>
                          {between.map((w) => `${formatClock12(w.start)}–${formatClock12(w.end)}`).join(", ")}
                          {after ? ` · after ${formatClock12(after.start)}` : ""}
                        </span>
                      ) : (
                        <span className="font-medium text-amber-700">
                          Back-to-back (no midday gap){after ? ` · after ${formatClock12(after.start)}` : ""}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <Card className="p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">Edit Classes by Day</h2>
            <button
              type="button"
              onClick={addClassRow}
              data-testid="add-class-btn"
              className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-secondary"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden /> Add class
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6, 0].map((dIdx) => {
              const key = String(dIdx);
              const count = (draft[key]?.classes || []).length;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDay(key)}
                  data-testid={`day-tab-${key}`}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                    selectedDay === key ? "bg-brand text-white" : "bg-secondary text-foreground hover:bg-secondary/80"
                  }`}
                >
                  {DAY_NAMES[dIdx].slice(0, 3)} ({count})
                </button>
              );
            })}
          </div>

          <div className="mt-4 space-y-3" data-testid="day-classes-list">
            {activeDay.classes.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No classes scheduled for {activeDay.day}. Click "Add class" to add one.
              </p>
            ) : (
              activeDay.classes.map((cls, idx) => (
                <div
                  key={cls.id || idx}
                  className="grid grid-cols-1 gap-2 rounded-lg border p-3 sm:grid-cols-12 sm:items-center"
                  data-testid={`class-row-${idx}`}
                >
                  <input
                    type="text"
                    value={cls.name}
                    onChange={(e) => updateClassRow(idx, "name", e.target.value)}
                    placeholder="Class name"
                    className="rounded-md border px-2.5 py-1.5 text-sm sm:col-span-5"
                  />
                  <input
                    type="time"
                    value={cls.start}
                    onChange={(e) => updateClassRow(idx, "start", e.target.value)}
                    className="rounded-md border px-2 py-1.5 text-sm sm:col-span-3"
                  />
                  <input
                    type="time"
                    value={cls.end}
                    onChange={(e) => updateClassRow(idx, "end", e.target.value)}
                    className="rounded-md border px-2 py-1.5 text-sm sm:col-span-3"
                  />
                  <button
                    type="button"
                    onClick={() => deleteClassRow(idx)}
                    aria-label="Delete class"
                    className="inline-flex h-9 items-center justify-center rounded-md border text-red-600 hover:bg-red-50 sm:col-span-1"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
