import { Check, Download, Eye, EyeOff, FileUp, History, ListFilter, LogIn, Plus, RotateCcw, Save, Search, ShieldCheck, Sparkles, Tags, Trash2, Upload, Users, X } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { BirthdayBatchInput, BirthdayInput, BirthdayWriteOptions, BirthdayView, CalendarType, DataAuditIssue, ImportPreview, JsonImportMode, SiteSettings } from "../../shared/types.js";
import { DEFAULT_SITE_SETTINGS } from "../../shared/settings.js";
import { api, adminExportUrl } from "../api.js";
import { CustomSelect } from "../components/controls.js";
import { useAdminBirthdayData, useAdminDataAudit, useAdminOperationLogs, useAdminSettings } from "../data-hooks.js";
import { type AdminBatchRequest, type AdminListView, type BatchTagMode, type RangeFilter } from "../model.js";
import { useAuth } from "./contexts.js";
import { birthdayDateText, matchRange, matchBirthdayQuery } from "./public-pages.js";
import { BirthdayForm, AdminTable, ImportPreviewTable, csvTemplate } from "./admin-form.js";
import { AdminTitle, SectionTitle, AdminStatusRail, OperationLogList, SettingLine, EmptyState, InlineLoading, Notice, buildFacetRows, uniqueSortedValues, parseAdminTagInput, confirmAdminBatchRequest, adminBatchResultMessage, formatDateTime, templatesFromTextarea } from "./ui.js";

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (auth.user) {
      navigate("/admin", { replace: true });
    }
  }, [auth.user, navigate]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await auth.login(username, password);
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <form className="login-panel" onSubmit={handleSubmit}>
        <Link className="brand" to="/">
          <Sparkles size={24} aria-hidden />
          <span>星星生日墙</span>
        </Link>
        <h1>管理员登录</h1>
        <label>
          用户名
          <input
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </label>
        <label>
          密码
          <input
            autoComplete="current-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <button className="primary-button" disabled={submitting}>
          <LogIn size={18} aria-hidden />
          {submitting ? "登录中" : "登录"}
        </button>
      </form>
    </main>
  );
}

export function AdminBirthdaysPage() {
  const birthdays = useAdminBirthdayData();
  const { records, refresh, summary } = birthdays;
  const [searchParams, setSearchParams] = useSearchParams();
  const routeQuery = searchParams.get("q") ?? "";
  const [editing, setEditing] = useState<BirthdayView | undefined>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState(routeQuery);
  const [calendarFilter, setCalendarFilter] = useState<"all" | CalendarType>("all");
  const [visibilityFilter, setVisibilityFilter] = useState<"all" | "visible" | "hidden">("all");
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>("all");
  const [viewMode, setViewMode] = useState<AdminListView>("records");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [message, setMessage] = useState("");
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(routeQuery);
    if (routeQuery) {
      setViewMode("records");
    }
  }, [routeQuery]);

  useEffect(() => {
    const existingIds = new Set(records.map((item) => item.id));
    setSelectedIds((current) => {
      const next = new Set(Array.from(current).filter((id) => existingIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [records]);

  const handleSave = async (input: BirthdayInput, options: BirthdayWriteOptions = {}) => {
    setError("");
    setMessage("");
    try {
      if (editing) {
        await api.updateBirthday(editing.id, input, options);
      } else {
        await api.createBirthday(input, options);
      }
      setEditing(undefined);
      await refresh();
      setMessage(editing ? "生日记录已更新" : "生日记录已新增");
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
      throw err;
    }
  };

  const handleDelete = async (item: BirthdayView) => {
    if (!window.confirm(`确认删除 ${item.name} 吗？`)) {
      return;
    }
    setError("");
    setMessage("");
    try {
      await api.deleteBirthday(item.id);
      await refresh();
      setSelectedIds((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
      setMessage(`已删除 ${item.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败");
    }
  };

  const handleVisibility = async (item: BirthdayView) => {
    setError("");
    setMessage("");
    try {
      await api.setVisibility(item.id, !item.visible);
      await refresh();
      setMessage(`${item.name} 已${item.visible ? "隐藏" : "公开"}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "更新公开状态失败");
    }
  };

  const handleEdit = (item: BirthdayView) => {
    setEditing(item);
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const handleSelect = (id: string, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const handleSelectAll = (ids: string[], checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (checked) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return next;
    });
  };

  const handleBatch = async (request: AdminBatchRequest) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) {
      return;
    }
    if (!confirmAdminBatchRequest(request, ids.length)) {
      return;
    }
    setError("");
    setMessage("");
    try {
      const result = await api.batchBirthdays({ ids, ...request } as BirthdayBatchInput);
      await refresh();
      if (request.action === "show" || request.action === "hide" || request.action === "delete") {
        setSelectedIds(new Set());
      }
      setMessage(adminBatchResultMessage(request, result.count));
    } catch (err) {
      setError(err instanceof Error ? err.message : "批量操作失败");
    }
  };

  const resetFilters = () => {
    setQuery("");
    setCalendarFilter("all");
    setVisibilityFilter("all");
    setRangeFilter("all");
    setSearchParams({});
  };

  const filteredRecords = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return records.filter((item) => {
      const matchesQuery = matchBirthdayQuery(item, normalized);
      const matchesType =
        calendarFilter === "all" || item.calendarType === calendarFilter;
      const matchesVisibility =
        visibilityFilter === "all" ||
        (visibilityFilter === "visible" ? item.visible : !item.visible);
      const matchesRange = matchRange(item, rangeFilter);
      return (
        matchesQuery &&
        matchesType &&
        matchesVisibility &&
        matchesRange
      );
    });
  }, [
    calendarFilter,
    query,
    rangeFilter,
    records,
    visibilityFilter
  ]);
  const hasActiveAdminFilters =
    query.trim() !== "" ||
    calendarFilter !== "all" ||
    visibilityFilter !== "all" ||
    rangeFilter !== "all";
  const canResetAdminView = hasActiveAdminFilters || viewMode !== "records";
  const groupOptions = useMemo(
    () => uniqueSortedValues(records.map((item) => item.group).filter(Boolean)),
    [records]
  );
  const tagOptions = useMemo(
    () => uniqueSortedValues(records.flatMap((item) => item.tags)),
    [records]
  );

  return (
    <div className="admin-flow">
      <AdminTitle
        title="生日工作台"
        action={
          <Link className="secondary-button" to="/admin/import">
            <Upload size={17} aria-hidden />
            导入备份
          </Link>
        }
      />
      {message ? <Notice tone="success">{message}</Notice> : null}
      {error || birthdays.error ? (
        <Notice tone="danger">{error || birthdays.error}</Notice>
      ) : null}
      <AdminStatusRail
        summary={summary}
        loading={birthdays.loading}
      />
      <div className="admin-workspace">
        <section className="admin-section table-section">
          <SectionTitle
            title="记录列表"
            action={<span className="admin-record-count">当前 {filteredRecords.length} 条</span>}
          />
          <div className="admin-filter-bar">
            <label className="search-field">
              <Search size={18} aria-hidden />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索姓名、分组、标签"
              />
            </label>
            <CustomSelect
              ariaLabel="后台生日类型"
              value={calendarFilter}
              onChange={setCalendarFilter}
              options={[
                { value: "all", label: "全部类型" },
                { value: "gregorian", label: "公历" },
                { value: "lunar", label: "农历" }
              ]}
            />
            <CustomSelect
              ariaLabel="公开状态"
              value={visibilityFilter}
              onChange={setVisibilityFilter}
              options={[
                { value: "all", label: "全部状态" },
                { value: "visible", label: "仅公开" },
                { value: "hidden", label: "仅隐藏" }
              ]}
            />
            <CustomSelect
              ariaLabel="生日范围"
              value={rangeFilter}
              onChange={setRangeFilter}
              options={[
                { value: "all", label: "全部范围" },
                { value: "today", label: "今天" },
                { value: "7", label: "7天内" },
                { value: "30", label: "30天内" },
                { value: "90", label: "90天内" }
              ]}
            />
            <button
              className="secondary-button"
              disabled={!canResetAdminView}
              type="button"
              onClick={() => {
                resetFilters();
                setViewMode("records");
              }}
            >
              <ListFilter size={17} aria-hidden />
              重置
            </button>
          </div>
          <AdminBatchToolbar
            selectedCount={selectedIds.size}
            groupOptions={groupOptions}
            tagOptions={tagOptions}
            onShow={() => void handleBatch({ action: "show" })}
            onHide={() => void handleBatch({ action: "hide" })}
            onDelete={() => void handleBatch({ action: "delete" })}
            onSetGroup={(group) => void handleBatch({ action: "setGroup", group })}
            onClearGroup={() => void handleBatch({ action: "clearGroup" })}
            onAddTags={(tags) => void handleBatch({ action: "addTags", tags })}
            onRemoveTags={(tags) => void handleBatch({ action: "removeTags", tags })}
            onClearTags={() => void handleBatch({ action: "clearTags" })}
            onClear={() => setSelectedIds(new Set())}
          />
          <AdminViewTabs value={viewMode} onChange={setViewMode} />
          {viewMode === "records" ? (
            <AdminTable
              birthdays={filteredRecords}
              selectedIds={selectedIds}
              onSelect={handleSelect}
              onSelectAll={handleSelectAll}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onVisibility={handleVisibility}
            />
          ) : (
            <AdminFacetView
              records={filteredRecords}
              kind={viewMode === "groups" ? "group" : "tag"}
              onApply={(value) => {
                setQuery(value);
                setViewMode("records");
              }}
            />
          )}
        </section>
        <div className="editor-pane" ref={formRef}>
          <BirthdayForm
            key={editing?.id ?? "new"}
            editing={editing}
            records={records}
            onCancel={() => setEditing(undefined)}
            onSave={handleSave}
          />
        </div>
      </div>
    </div>
  );
}

export function AdminLogsPage() {
  const logs = useAdminOperationLogs(160);
  return (
    <div className="admin-flow">
      <AdminTitle title="操作日志" />
      <section className="admin-section">
        <SectionTitle
          title="最近操作"
          action={
            <span className="log-title-note">
              <History size={15} aria-hidden />
              最近 {logs.data?.length ?? 0} 条
            </span>
          }
        />
        <OperationLogList logs={logs.data ?? []} loading={logs.loading} error={logs.error} />
      </section>
    </div>
  );
}

export function AdminDataAuditPage() {
  const audit = useAdminDataAudit();
  const issues = audit.data?.issues ?? [];
  const seriousIssues = issues.filter((issue) => issue.severity !== "info");

  return (
    <div className="admin-flow">
      <AdminTitle title="数据巡检" />
      {audit.error ? <Notice tone="danger">{audit.error}</Notice> : null}
      <section className="admin-section audit-overview-section">
        <SectionTitle
          title="巡检总览"
          action={
            audit.data ? (
              <span className="log-title-note">
                <ShieldCheck size={15} aria-hidden />
                {formatDateTime(audit.data.generatedAt)}
              </span>
            ) : null
          }
        />
        {audit.loading ? (
          <InlineLoading />
        ) : audit.data ? (
          <div className="audit-summary-grid">
            <AuditSummaryCard label="记录总数" value={audit.data.totalRecords} />
            <AuditSummaryCard label="巡检项" value={audit.data.issueCount} />
            <AuditSummaryCard label="需关注" value={audit.data.attentionCount} tone={seriousIssues.length > 0 ? "warn" : "ok"} />
          </div>
        ) : null}
      </section>

      {!audit.loading && audit.data && issues.length === 0 ? (
        <Notice tone="success">当前没有发现需要关注的数据问题。</Notice>
      ) : null}

      {issues.length > 0 ? (
        <section className="audit-issue-grid" aria-label="数据巡检结果">
          {issues.map((issue) => (
            <AuditIssueCard issue={issue} key={issue.id} />
          ))}
        </section>
      ) : null}
    </div>
  );
}

export function AuditSummaryCard({
  label,
  value,
  tone = "neutral"
}: {
  label: string;
  value: number;
  tone?: "neutral" | "ok" | "warn";
}) {
  return (
    <article className={`audit-summary-card ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

export function AuditIssueCard({ issue }: { issue: DataAuditIssue }) {
  const visibleRecords = issue.birthdays.slice(0, 8);
  const extraCount = issue.birthdays.length - visibleRecords.length;
  return (
    <article className={`audit-card ${issue.severity}`}>
      <div className="audit-card-head">
        <span>{auditSeverityLabel(issue.severity)}</span>
        <strong>{issue.title}</strong>
        <em>{issue.count} 条</em>
      </div>
      <p>{issue.description}</p>
      <div className="audit-record-list">
        {visibleRecords.map((birthday) => (
          <div className="audit-record" key={birthday.id}>
            <strong>{birthday.name}</strong>
            <span>{birthdayDateText(birthday)}</span>
            <small>{auditRecordMeta(birthday)}</small>
            <Link className="audit-record-action" to={`/admin?q=${encodeURIComponent(birthday.name)}`}>
              处理
            </Link>
          </div>
        ))}
        {extraCount > 0 ? <span className="audit-more">还有 {extraCount} 条</span> : null}
      </div>
    </article>
  );
}

export function auditSeverityLabel(severity: DataAuditIssue["severity"]): string {
  if (severity === "bad") {
    return "需处理";
  }
  if (severity === "warn") {
    return "建议复核";
  }
  return "留意";
}

export function auditRecordMeta(birthday: BirthdayView): string {
  return [
    birthday.group ?? "未分组",
    birthday.visible ? "公开" : "隐藏",
    birthday.tags.length > 0 ? birthday.tags.join(" / ") : undefined
  ]
    .filter(Boolean)
    .join(" · ");
}

export function AdminBatchToolbar({
  selectedCount,
  groupOptions,
  tagOptions,
  onShow,
  onHide,
  onDelete,
  onSetGroup,
  onClearGroup,
  onAddTags,
  onRemoveTags,
  onClearTags,
  onClear
}: {
  selectedCount: number;
  groupOptions: string[];
  tagOptions: string[];
  onShow: () => void;
  onHide: () => void;
  onDelete: () => void;
  onSetGroup: (group: string) => void;
  onClearGroup: () => void;
  onAddTags: (tags: string[]) => void;
  onRemoveTags: (tags: string[]) => void;
  onClearTags: () => void;
  onClear: () => void;
}) {
  const [organizeOpen, setOrganizeOpen] = useState(false);
  const [groupValue, setGroupValue] = useState("");
  const [tagValue, setTagValue] = useState("");
  const [tagMode, setTagMode] = useState<BatchTagMode>("add");
  const parsedTags = useMemo(() => parseAdminTagInput(tagValue), [tagValue]);
  const selected = selectedCount > 0;

  useEffect(() => {
    if (!selected) {
      setOrganizeOpen(false);
    }
  }, [selected]);

  const appendTagValue = (tag: string) => {
    setTagValue((current) => {
      const tags = parseAdminTagInput(current);
      return tags.includes(tag) ? current : [...tags, tag].join("|");
    });
  };

  const applyGroup = () => {
    const group = groupValue.trim();
    if (group) {
      onSetGroup(group);
    }
  };

  const applyTags = () => {
    if (parsedTags.length === 0) {
      return;
    }
    if (tagMode === "add") {
      onAddTags(parsedTags);
      return;
    }
    onRemoveTags(parsedTags);
  };

  return (
    <div className={`batch-toolbar ${selected ? "active" : ""}`}>
      <div className="batch-summary">
        <strong>{selected ? `已选 ${selectedCount} 条` : "批量操作"}</strong>
        <span>{selected ? "可调整公开状态、分组和标签" : "勾选记录后可批量处理"}</span>
      </div>
      <div className="batch-actions">
        <button className="secondary-button" type="button" onClick={onShow} disabled={!selected}>
          <Eye size={16} aria-hidden />
          公开
        </button>
        <button className="secondary-button" type="button" onClick={onHide} disabled={!selected}>
          <EyeOff size={16} aria-hidden />
          隐藏
        </button>
        <button
          aria-expanded={organizeOpen}
          className="secondary-button"
          type="button"
          onClick={() => setOrganizeOpen((current) => !current)}
          disabled={!selected}
        >
          <Tags size={16} aria-hidden />
          整理
        </button>
        <button className="secondary-button danger-text" type="button" onClick={onDelete} disabled={!selected}>
          <Trash2 size={16} aria-hidden />
          删除
        </button>
        {selected ? (
          <button className="ghost-button" type="button" onClick={onClear}>
            <X size={16} aria-hidden />
            取消选择
          </button>
        ) : null}
      </div>
      {organizeOpen && selected ? (
        <div className="batch-organize-panel">
          <div className="batch-organize-block">
            <div className="batch-organize-head">
              <Users size={16} aria-hidden />
              <div>
                <strong>分组</strong>
                <small>设置分组会覆盖已选记录原有分组</small>
              </div>
            </div>
            <div className="batch-input-row">
              <input
                value={groupValue}
                onChange={(event) => setGroupValue(event.target.value)}
                placeholder="输入分组名称"
              />
              <button className="secondary-button" type="button" onClick={applyGroup} disabled={!groupValue.trim()}>
                设置分组
              </button>
              <button className="ghost-button danger-text" type="button" onClick={onClearGroup}>
                清除分组
              </button>
            </div>
            {groupOptions.length > 0 ? (
              <div className="batch-choice-row" aria-label="已有分组">
                {groupOptions.slice(0, 8).map((group) => (
                  <button key={group} type="button" onClick={() => setGroupValue(group)}>
                    {group}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="batch-organize-block">
            <div className="batch-organize-head">
              <Tags size={16} aria-hidden />
              <div>
                <strong>标签</strong>
                <small>添加会保留原标签并去重，移除只删除指定标签</small>
              </div>
            </div>
            <div className="batch-tag-mode" role="group" aria-label="批量标签模式">
              <button
                className={tagMode === "add" ? "active" : ""}
                type="button"
                onClick={() => setTagMode("add")}
              >
                添加标签
              </button>
              <button
                className={tagMode === "remove" ? "active" : ""}
                type="button"
                onClick={() => setTagMode("remove")}
              >
                移除标签
              </button>
            </div>
            <div className="batch-input-row">
              <input
                value={tagValue}
                onChange={(event) => setTagValue(event.target.value)}
                placeholder="多个标签用 |、;、逗号或换行分隔"
              />
              <button className="secondary-button" type="button" onClick={applyTags} disabled={parsedTags.length === 0}>
                {tagMode === "add" ? "添加" : "移除"}
              </button>
              <button className="ghost-button danger-text" type="button" onClick={onClearTags}>
                清空标签
              </button>
            </div>
            {tagOptions.length > 0 ? (
              <div className="batch-choice-row" aria-label="已有标签">
                {tagOptions.slice(0, 10).map((tag) => (
                  <button key={tag} type="button" onClick={() => appendTagValue(tag)}>
                    {tag}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AdminViewTabs({
  value,
  onChange
}: {
  value: AdminListView;
  onChange: (value: AdminListView) => void;
}) {
  const options: Array<{ value: AdminListView; label: string; icon: ReactNode }> = [
    { value: "records", label: "明细", icon: <ListFilter size={16} aria-hidden /> },
    { value: "groups", label: "分组", icon: <Users size={16} aria-hidden /> },
    { value: "tags", label: "标签", icon: <Tags size={16} aria-hidden /> }
  ];
  return (
    <div className="admin-view-tabs" role="tablist" aria-label="生日记录视图">
      {options.map((option) => (
        <button
          key={option.value}
          className={value === option.value ? "active" : ""}
          type="button"
          onClick={() => onChange(option.value)}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function AdminFacetView({
  records,
  kind,
  onApply
}: {
  records: BirthdayView[];
  kind: "group" | "tag";
  onApply: (value: string) => void;
}) {
  const rows = useMemo(() => buildFacetRows(records, kind), [kind, records]);
  if (rows.length === 0) {
    return <EmptyState title={kind === "group" ? "暂无分组" : "暂无标签"} />;
  }
  return (
    <div className="facet-grid">
      {rows.map((row) => (
        <button
          className="facet-item"
          key={row.name}
          type="button"
          onClick={() => onApply(row.name === "未分组" || row.name === "无标签" ? "" : row.name)}
        >
          <span>{row.name}</span>
          <strong>{row.count}</strong>
          <small>
            公开 {row.visible} · 隐藏 {row.hidden} · 30天内 {row.upcoming30}
          </small>
          {row.examples.length > 0 ? <em>{row.examples.join("、")}</em> : null}
        </button>
      ))}
    </div>
  );
}

export function ImportExportPage() {
  const [csv, setCsv] = useState("");
  const [jsonImport, setJsonImport] = useState("");
  const [jsonMode, setJsonMode] = useState<JsonImportMode>("append");
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [lastImportUndo, setLastImportUndo] = useState<{ ids: string[]; label: string } | undefined>();
  const [selectedFileName, setSelectedFileName] = useState("");
  const [preview, setPreview] = useState<ImportPreview | undefined>();
  const [jsonPreview, setJsonPreview] = useState<ImportPreview | undefined>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const templateHref = useMemo(
    () => `data:text/csv;charset=utf-8,${encodeURIComponent(csvTemplate())}`,
    []
  );

  const handleFile = async (file?: File) => {
    if (!file) {
      return;
    }
    setSelectedFileName(file.name);
    setCsv(await file.text());
    setPreview(undefined);
    setLastImportUndo(undefined);
    setMessage("");
    setError("");
  };

  const handlePreview = async () => {
    setError("");
    try {
      const result = await api.previewCsv(csv, { skipDuplicates });
      setPreview(result.preview);
      setLastImportUndo(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV 校验失败");
    }
  };

  const handleImport = async () => {
    setError("");
    try {
      const result = await api.importCsv(csv, { skipDuplicates });
      setPreview(result.preview);
      setLastImportUndo(
        result.created.length > 0
          ? { ids: result.created.map((item) => item.id), label: "CSV 导入" }
          : undefined
      );
      setMessage(importResultMessage(result.created.length, result.preview.skippedCount));
    } catch (err) {
      setError(err instanceof Error ? err.message : "导入失败");
    }
  };

  const handleJsonPreview = async () => {
    setError("");
    try {
      const result = await api.previewJson(jsonImport, jsonMode, { skipDuplicates });
      setJsonPreview(result.preview);
      setLastImportUndo(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "JSON 校验失败");
    }
  };

  const handleJsonImport = async () => {
    setError("");
    if (
      jsonMode === "replace" &&
      !window.confirm("确认用 JSON 内容替换全部生日记录吗？当前记录会被清空。")
    ) {
      return;
    }
    try {
      const result = await api.importJson(jsonImport, jsonMode, { skipDuplicates });
      setJsonPreview(result.preview);
      setLastImportUndo(
        result.mode === "append" && result.created.length > 0
          ? { ids: result.created.map((item) => item.id), label: "JSON 追加" }
          : undefined
      );
      setMessage(
        result.mode === "replace"
          ? `已恢复 ${result.created.length} 条记录`
          : importResultMessage(result.created.length, result.preview.skippedCount)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "JSON 导入失败");
    }
  };

  const handleUndoLastImport = async () => {
    if (!lastImportUndo || !window.confirm(`确认撤回本次${lastImportUndo.label}的 ${lastImportUndo.ids.length} 条记录吗？`)) {
      return;
    }
    setError("");
    try {
      const result = await api.batchBirthdays({ ids: lastImportUndo.ids, action: "delete" });
      setLastImportUndo(undefined);
      setMessage(`已撤回 ${result.count} 条记录`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "撤回失败");
    }
  };

  return (
    <div className="admin-flow">
      <AdminTitle title="导入备份" />
      {message ? <Notice tone="success">{message}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {lastImportUndo ? (
        <div className="undo-import-bar">
          <span>{lastImportUndo.label}刚新增 {lastImportUndo.ids.length} 条记录</span>
          <button className="secondary-button danger-text" type="button" onClick={handleUndoLastImport}>
            <RotateCcw size={16} aria-hidden />
            撤回本次导入
          </button>
        </div>
      ) : null}
      <section className="admin-section import-grid">
        <div className="upload-box">
          <FileUp size={28} aria-hidden />
          <label className="file-picker" htmlFor="birthday-csv-upload">
            <Upload size={17} aria-hidden />
            选择 CSV 文件
          </label>
          <input
            id="birthday-csv-upload"
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <span className="file-name">{selectedFileName || "未选择文件"}</span>
        </div>
        <label className="import-text-field" htmlFor="csv-import-textarea">
          <span>CSV 内容</span>
          <textarea
            id="csv-import-textarea"
            value={csv}
            onChange={(event) => {
              setCsv(event.target.value);
              setPreview(undefined);
              setLastImportUndo(undefined);
            }}
            placeholder="name,calendarType,birthday,year,month,day,isLeapMonth,leapMonthPolicy,displayAge,group,tags,note,visible"
          />
        </label>
        <ImportOptionsBar skipDuplicates={skipDuplicates} onSkipDuplicatesChange={setSkipDuplicates} />
        <div className="button-row">
          <button className="secondary-button" onClick={handlePreview}>
            <Check size={17} aria-hidden />
            校验
          </button>
          <button className="primary-button" onClick={handleImport}>
            <Upload size={17} aria-hidden />
            导入
          </button>
          <a className="secondary-button" href={adminExportUrl("csv")}>
            <Download size={17} aria-hidden />
            CSV
          </a>
          <a className="secondary-button" href={adminExportUrl("json")}>
            <Download size={17} aria-hidden />
            JSON
          </a>
          <a
            className="secondary-button"
            href={templateHref}
            download="birthday-template.csv"
          >
            <Download size={17} aria-hidden />
            模板
          </a>
          <button
            className="ghost-button"
            type="button"
            onClick={() => {
              setCsv(csvTemplate());
              setPreview(undefined);
              setMessage("已填入 CSV 模板");
            }}
          >
            <Plus size={17} aria-hidden />
            填入模板
          </button>
        </div>
      </section>
      {preview ? <ImportPreviewTable preview={preview} title="CSV 校验结果" /> : null}
      <section className="admin-section json-import-panel">
        <SectionTitle title="JSON 恢复" />
        <div className="json-import-controls">
          <CustomSelect
            ariaLabel="JSON 恢复模式"
            value={jsonMode}
            onChange={setJsonMode}
            options={[
              { value: "append", label: "追加导入" },
              { value: "replace", label: "替换全部" }
            ]}
          />
          <button className="secondary-button" type="button" onClick={handleJsonPreview}>
            <Check size={17} aria-hidden />
            校验 JSON
          </button>
          <button className="primary-button" type="button" onClick={handleJsonImport}>
            <Upload size={17} aria-hidden />
            执行恢复
          </button>
        </div>
        <label className="import-text-field" htmlFor="json-import-textarea">
          <span>JSON 内容</span>
          <textarea
            id="json-import-textarea"
            value={jsonImport}
            onChange={(event) => {
              setJsonImport(event.target.value);
              setJsonPreview(undefined);
              setLastImportUndo(undefined);
            }}
            placeholder='{"birthdays":[{"name":"小玉","calendarType":"新历","birthday":"1月28日"}]}'
          />
        </label>
        <ImportOptionsBar skipDuplicates={skipDuplicates} onSkipDuplicatesChange={setSkipDuplicates} />
      </section>
      {jsonPreview ? <ImportPreviewTable preview={jsonPreview} title="JSON 校验结果" /> : null}
    </div>
  );
}

export function ImportOptionsBar({
  skipDuplicates,
  onSkipDuplicatesChange
}: {
  skipDuplicates: boolean;
  onSkipDuplicatesChange: (value: boolean) => void;
}) {
  return (
    <div className="import-options-bar">
      <label className="check-line">
        <input
          type="checkbox"
          checked={skipDuplicates}
          onChange={(event) => onSkipDuplicatesChange(event.target.checked)}
        />
        跳过重复记录
      </label>
    </div>
  );
}

export function importResultMessage(createdCount: number, skippedCount: number): string {
  return skippedCount > 0
    ? `已导入 ${createdCount} 条记录，跳过 ${skippedCount} 条重复记录`
    : `已导入 ${createdCount} 条记录`;
}

export function AdminSettingsPage() {
  const settings = useAdminSettings();
  const [form, setForm] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings.data) {
      setForm(settings.data);
    }
  }, [settings.data]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const result = await api.updateSettings(form);
      setForm(result.settings);
      setMessage("设置已保存");
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-flow">
      <AdminTitle title="设置" />
      {message ? <Notice tone="success">{message}</Notice> : null}
      {error || settings.error ? (
        <Notice tone="danger">{error || settings.error}</Notice>
      ) : null}
      <form className="admin-section settings-form" onSubmit={handleSave}>
        <label>
          站点名称
          <input
            value={form.siteName}
            onChange={(event) => setForm((current) => ({ ...current, siteName: event.target.value }))}
          />
        </label>
        <label>
          默认近期天数
          <input
            inputMode="numeric"
            min={1}
            max={366}
            type="number"
            value={form.defaultUpcomingDays}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                defaultUpcomingDays: Number(event.target.value)
              }))
            }
          />
        </label>
        <label className="wide-field">
          公开纠错说明
          <textarea
            value={form.correctionContact}
            onChange={(event) =>
              setForm((current) => ({ ...current, correctionContact: event.target.value }))
            }
          />
        </label>
        <div className="wide-field template-field">
          <span className="field-heading">
            <label htmlFor="birthday-greeting-templates">生日祝福模板</label>
            <button
              className="ghost-button"
              type="button"
              onClick={() => {
                setForm((current) => ({
                  ...current,
                  birthdayGreetingTemplates: [...DEFAULT_SITE_SETTINGS.birthdayGreetingTemplates]
                }));
                setMessage("已恢复默认祝福模板，保存后生效");
                setError("");
              }}
            >
              <RotateCcw size={16} aria-hidden />
              恢复默认
            </button>
          </span>
          <textarea
            id="birthday-greeting-templates"
            value={form.birthdayGreetingTemplates.join("\n")}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                birthdayGreetingTemplates: templatesFromTextarea(event.target.value)
              }))
            }
            placeholder="祝 {names} 生日快乐！"
          />
          <small className="field-hint">
            当前 {form.birthdayGreetingTemplates.length} / 30 条，每行一条。
          </small>
        </div>
        <div className="settings-grid">
          <SettingLine label="访问路径" value="/xingxing" />
          <SettingLine label="后台路径" value="/xingxing/admin" />
          <SettingLine label="API 路径" value="/xingxing/api" />
          <SettingLine label="默认时区" value="Asia/Shanghai" />
        </div>
        <button className="primary-button" disabled={saving || settings.loading}>
          <Save size={17} aria-hidden />
          {saving ? "保存中" : "保存设置"}
        </button>
      </form>
    </div>
  );
}
