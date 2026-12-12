import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  History,
  Eye,
  Info,
  Save
} from "lucide-react";
import { api } from "../lib/api.js";
import { useAdminData } from "../lib/admin.js";
import {
  normalizeAuditIssue,
  normalizeImportPreview,
  settingsToInput,
  todayLocal,
  type AuditIssueView,
  type ImportPreviewView
} from "../lib/model.js";
import { useSite, useToast } from "../lib/store.js";
import { AdminNav } from "../components/layout.js";
import { ConfirmDialog, EmptyState, ErrorState, LoadingState, Segmented, Toggle } from "../components/ui.js";

function AdminHead({ title, lede }: { title: string; lede?: string }) {
  return (
    <>
      <header className="page-head">
        <h1>{title}</h1>
        {lede && <p className="page-lede">{lede}</p>}
      </header>
      <AdminNav />
    </>
  );
}

/* ---------------- import / export ------------------------------------ */

export function AdminImportPage() {
  const toast = useToast();
  const { data: adminData, reload: reloadAdmin } = useAdminData();
  const [confirmReplace, setConfirmReplace] = useState(false);
  const replaceConfirmed = useRef(false);
  const { reload } = useSite();
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [content, setContent] = useState("");
  const [preview, setPreview] = useState<ImportPreviewView | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<"preview" | "import" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const run = async (dryRun: boolean) => {
    if (!content.trim()) {
      replaceConfirmed.current = false;
      setError("请先粘贴内容或选择文件。");
      return;
    }
    if (!dryRun && format === "json" && mode === "replace" && !replaceConfirmed.current) {
      setConfirmReplace(true);
      return;
    }
    replaceConfirmed.current = false;
    setBusy(dryRun ? "preview" : "import");
    setError(undefined);
    try {
      const result = await api.importData({ format, content, mode: format === "csv" ? "append" : mode, dryRun, skipDuplicates });
      const normalized = normalizeImportPreview(result);
      setPreview(normalized);
      if (!dryRun) {
        setPreview(null);
        void reloadAdmin();
        toast(
          normalized.importedCount !== undefined
            ? `导入完成，新增 ${normalized.importedCount} 位`
            : "导入完成"
        );
        reload();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "导入失败");
    } finally {
      setBusy(null);
    }
  };

  const onFile = async (file: File) => {
    setContent(await file.text());
    setFormat(file.name.toLowerCase().endsWith(".csv") ? "csv" : "json");
    setPreview(null);
  };

  return (
    <div className="page-stack">
      <AdminHead title="导入导出" />

      <section className="panel">
        <h3>导出备份</h3>
        <p>导出全部记录（含隐藏），JSON 适合再导入，CSV 适合表格查看。</p>
        <div className="panel-actions">
          <a className="btn btn-primary" href={api.exportUrl("json")} download>
            <Download size={15} /> 导出 JSON
          </a>
          <a className="btn btn-ghost" href={api.exportUrl("csv")} download>
            <Download size={15} /> 导出 CSV
          </a>
        </div>
      </section>

      <section className="panel">
        <h3>导入生日</h3>
        <fieldset disabled={busy !== null} className="import-fieldset">
        <div className="filter-row import-controls">
          <Segmented
            label="导入格式"
            value={format}
            onChange={(value) => {
              setFormat(value);
              setPreview(null);
            }}
            options={[
              { value: "json", label: "JSON" },
              { value: "csv", label: "CSV" }
            ]}
          />
          {format === "json" && (
            <Segmented
              label="导入方式"
              value={mode}
              onChange={(value) => { setMode(value); setPreview(null); }}
              options={[
                { value: "append", label: "追加" },
                { value: "replace", label: "替换全部" }
              ]}
            />
          )}
          <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
            <FileUp size={15} /> 选择文件
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.csv,text/csv,application/json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onFile(file);
              e.target.value = "";
            }}
          />
        </div>

        <label className="field">
          <span>{format === "json" ? "JSON 内容" : "CSV 内容"}</span>
          <textarea
            className="code-area"
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              setPreview(null);
            }}
            rows={9}
            spellCheck={false}
            placeholder={
              format === "json"
                ? '[{"name":"小星","calendarType":"lunar","month":8,"day":15}]'
                : "name,calendarType,month,day\n小星,lunar,8,15"
            }
          />
        </label>

        <Toggle
          label="跳过重复记录"
          hint="与现有记录同名同日期的行不导入"
          checked={skipDuplicates}
          onChange={(value) => { setSkipDuplicates(value); setPreview(null); }}
        />

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="panel-actions">
          <button type="button" className="btn btn-ghost" disabled={busy !== null} onClick={() => void run(true)}>
            {busy === "preview" ? "预览中…" : "预览导入"}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy !== null || !preview || preview.importableCount === 0 || preview.invalidCount > 0}
            onClick={() => void run(false)}
          >
            {busy === "import" ? "导入中…" : preview && preview.invalidCount > 0 ? `先修正 ${preview.invalidCount} 条有误记录` : preview ? `确认导入 ${preview.importableCount} 位` : "确认导入"}
          </button>
        </div>

        </fieldset>
        {confirmReplace && (
          <ConfirmDialog
            title="替换全部记录？"
            body={`将清空现有 ${adminData?.people.length ?? 0} 条记录，再导入预览中的 ${preview?.importableCount ?? 0} 位。此操作不可恢复，建议先导出备份。`}
            confirmLabel="清空并导入"
            danger
            busy={busy === "import"}
            onClose={() => setConfirmReplace(false)}
            onConfirm={() => {
              replaceConfirmed.current = true;
              setConfirmReplace(false);
              void run(false);
            }}
          />
        )}
        {preview && (
          <div className="preview-box">
            <div className="preview-stats">
              <span>
                <strong>{preview.importableCount}</strong> 可导入
              </span>
              <span>
                <strong>{preview.invalidCount}</strong> 有误
              </span>
              <span>
                <strong>{preview.duplicateCount}</strong> 重复
              </span>
              <span>
                <strong>{preview.rows.length}</strong> 总行数
              </span>
            </div>
            {preview.rows.length > 0 && (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>行</th>
                      <th>姓名</th>
                      <th>日期</th>
                      <th>状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(0, 100).map((row) => (
                      <tr key={row.rowNumber} className={row.errors.length ? "is-bad" : ""}>
                        <td>{row.rowNumber}</td>
                        <td>{row.name}</td>
                        <td>{row.summary || "—"}</td>
                        <td>
                          {row.errors.length
                            ? row.errors.join("；")
                            : row.skipped
                              ? "跳过（重复）"
                              : row.duplicate
                                ? "与现有记录重复"
                                : "可导入"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.rows.length > 100 && <p className="table-note">仅显示前 100 行，共 {preview.rows.length} 行。</p>}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/* ---------------- audit ---------------------------------------------- */

const SEVERITY = {
  bad: { label: "需处理", icon: AlertTriangle },
  warn: { label: "请留意", icon: Eye },
  info: { label: "提示", icon: Info }
} as const;

export function AdminAuditPage() {
  const [issues, setIssues] = useState<AuditIssueView[] | null>(null);
  const [error, setError] = useState<string>();

  const load = () => {
    setError(undefined);
    api
      .audit()
      .then((body) => {
        const list = Array.isArray(body.issues) ? body.issues : [];
        setIssues(list.map((issue) => normalizeAuditIssue(issue, todayLocal())));
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "检查失败"));
  };

  useEffect(load, []);

  return (
    <div className="page-stack">
      <AdminHead title="数据检查" />
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : issues === null ? (
        <LoadingState label="正在检查数据…" />
      ) : (
        <>
          {issues.every((issue) => issue.severity === "info") && (
            <div className="state-box audit-clean">
              <span className="state-icon is-ok" aria-hidden>
                <CheckCircle2 size={22} strokeWidth={1.6} />
              </span>
              <p className="state-title">数据很干净</p>
              <p className="state-hint">
                {issues.length === 0
                  ? "没有发现需要处理的问题。"
                  : "没有需要处理的问题，下面只是正常情况的参考提示。"}
              </p>
            </div>
          )}
          {issues.length > 0 && (
        <ul className="audit-list">
          {issues.map((issue, index) => {
            const meta = SEVERITY[issue.severity];
            return (
              <li key={`${issue.id}-${index}`} className={`audit-card is-${issue.severity}`}>
                <div className="audit-head">
                  <span className="audit-badge">
                    <meta.icon size={13} /> {meta.label}
                  </span>
                  <h3>{issue.title}</h3>
                  {issue.people.length > 0 && <span className="audit-count">{issue.people.length} 位</span>}
                </div>
                {issue.description && <p className="audit-desc">{issue.description}</p>}
                {issue.people.length > 0 && (
                  <p className="audit-people">
                    {issue.people.map((person) => (
                      <span key={person.id || person.name} className="person-tag">
                        {person.name}{person.originalText ? ` · ${person.originalText}` : ""}
                      </span>
                    ))}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
          )}
        </>
      )}
    </div>
  );
}

function formatLogTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

/* ---------------- logs ----------------------------------------------- */

const LOG_LABELS: Record<string, string> = {
  create_person: "新增生日", update_person: "编辑生日", delete_person: "删除生日",
  import_replace: "替换导入", import_append: "追加导入", update_settings: "更新设置",
  batch_show: "批量公开", batch_hide: "批量隐藏", batch_delete: "批量删除",
  batch_addTags: "批量加标签", batch_removeTags: "批量删标签", batch_clearTags: "批量清标签",
  batch_clearGroup: "批量清分组", batch_setGroup: "批量设分组"
};
export function AdminLogsPage() {
  const { data, error, loading, reload } = useAdminData();
  const logs = data?.logs ?? [];

  return (
    <div className="page-stack">
      <AdminHead title="操作记录" lede={logs.length ? `最近 ${logs.length} 条` : undefined} />
      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : logs.length === 0 ? (
        <EmptyState title="暂无操作记录" hint="新增、编辑、导入等操作会出现在这里。" />
      ) : (
        <ol className="log-list">
          {logs.map((log) => (
            <li key={log.id} className="log-row">
              <span className="log-icon" aria-hidden>
                <History size={15} />
              </span>
              <div className="log-main">
                <p>
                  <strong>{LOG_LABELS[log.action] ?? log.action}</strong>
                  {log.entityName && <span> · {log.entityName}</span>}
                </p>
                {log.detail && <p className="log-detail">{log.detail}</p>}
              </div>
              <time className="log-time" dateTime={log.createdAt}>
                {log.createdAt ? formatLogTime(log.createdAt) : ""}
              </time>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* ---------------- settings ------------------------------------------- */

export function AdminSettingsPage() {
  const { data, error, loading, reload } = useAdminData();
  const { reload: reloadSite } = useSite();
  const toast = useToast();
  const [siteName, setSiteName] = useState("");
  const [correctionContact, setCorrectionContact] = useState("");
  const [upcomingDays, setUpcomingDays] = useState(30);
  const [templates, setTemplates] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string>();

  const dirtyRef = useRef(false);
  const markDirty = () => { dirtyRef.current = true; };
  useEffect(() => {
    if (!data || dirtyRef.current) return;
    setSiteName(data.settings.siteName);
    setCorrectionContact(data.settings.correctionContact);
    setUpcomingDays(data.settings.upcomingDays);
    setTemplates(data.settings.greetingTemplates.join("\n"));
  }, [data]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const list = templates.split("\n").map((t) => t.trim()).filter(Boolean);
    if (list.length === 0) { setFormError("祝福模板至少保留一条。"); return; }
    if (list.length > 30) { setFormError(`祝福模板最多 30 条，现在 ${list.length} 条。`); return; }
    const tooLong = list.findIndex((t) => t.length > 180);
    if (tooLong >= 0) { setFormError(`第 ${tooLong + 1} 条祝福模板超过 180 字。`); return; }
    if (!siteName.trim()) {
      setFormError("站点名不能为空。");
      return;
    }
    if (upcomingDays < 1 || upcomingDays > 366) {
      setFormError("近期天数请填写 1–366。");
      return;
    }
    setBusy(true);
    setFormError(undefined);
    try {
      await api.updateSettings(
        settingsToInput({
          siteName: siteName.trim(),
          correctionContact: correctionContact.trim(),
          upcomingDays,
          greetingTemplates: list
        })
      );
      dirtyRef.current = false;
      toast("设置已保存");
      reloadSite();
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-stack">
      <AdminHead title="站点设置" />
      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : (
        <form className="panel settings-form" onSubmit={submit}>
          <label className="field">
            <span>站点名</span>
            <input value={siteName} onChange={(e) => { markDirty(); setSiteName(e.target.value); }} maxLength={40} required />
          </label>
          <label className="field">
            <span>纠错说明</span>
            <textarea value={correctionContact} onChange={(e) => { markDirty(); setCorrectionContact(e.target.value); }} rows={2} maxLength={160} />
          </label>
          <label className="field field-narrow">
            <span>首页「接下来」天数</span>
            <input
              type="number"
              min={1}
              max={366}
              value={upcomingDays || ""}
              onChange={(e) => { markDirty(); setUpcomingDays(e.target.value === "" ? 0 : Number(e.target.value)); }}
            />
          </label>
          <label className="field">
            <span>祝福模板（每行一句）</span>
            <textarea
              value={templates}
              onChange={(e) => { markDirty(); setTemplates(e.target.value); }}
              rows={10}
              placeholder={"祝{names}生日快乐！\n今天把最亮的一颗星留给{names}。"}
            />
          </label>
          <p className="field-hint">
            可用占位符：<code>{"{names}"}</code> 寿星姓名、<code>{"{subject}"}</code> 你 / 你们、
            <code>{"{count}"}</code> 今日人数。当前 {templates.split("\n").map((t) => t.trim()).filter(Boolean).length} / 30 条。
          </p>
          {templates.split("\n").map((t) => t.trim()).filter(Boolean)[0] && (
            <p className="form-preview">
              预览：{templates.split("\n").map((t) => t.trim()).filter(Boolean)[0]
                .replaceAll("{names}", "小星").replaceAll("{name}", "小星")
                .replaceAll("{subject}", "你").replaceAll("{count}", "1")}
            </p>
          )}
          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}
          <div className="panel-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Save size={15} /> {busy ? "保存中…" : "保存设置"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
