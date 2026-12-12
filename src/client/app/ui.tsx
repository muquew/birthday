import { Eye } from "lucide-react";
import { type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AdminOperationLog, BirthdayView } from "../../shared/types.js";
import { type AdminBatchRequest, type AdminBirthdaySummary, type FacetRow } from "../model.js";
import { matchRange } from "./public-pages.js";

export function PageTitle({ eyebrow, title, meta }: { eyebrow?: string; title: string; meta?: string }) {
  return (
    <header className="page-title">
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <div className="page-title-row">
        <h1>{title}</h1>
        {meta ? <span className="page-title-meta">{meta}</span> : null}
      </div>
    </header>
  );
}

export function AdminTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="admin-title">
      <h1>{title}</h1>
      <div className="admin-title-actions">
        {action}
        <Link className="secondary-button" to="/">
          <Eye size={17} aria-hidden />
          查看前台
        </Link>
      </div>
    </header>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {action}
    </div>
  );
}

export function AdminStatusRail({
  summary,
  loading
}: {
  summary: AdminBirthdaySummary;
  loading: boolean;
}) {
  const items = [
    { label: "库内", value: loading ? "..." : summary.total },
    { label: "公开", value: loading ? "..." : summary.total - summary.hidden },
    { label: "隐藏", value: loading ? "..." : summary.hidden },
    { label: "复核", value: loading ? "..." : summary.duplicateRecordCount + summary.lunarAttention }
  ];
  return (
    <section className="admin-status-rail" aria-label="生日库状态">
      {items.map((item) => (
        <div key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </div>
      ))}
    </section>
  );
}

export function OperationLogList({
  logs,
  loading,
  error
}: {
  logs: AdminOperationLog[];
  loading: boolean;
  error?: string;
}) {
  if (loading) {
    return <InlineLoading />;
  }
  if (error) {
    return <Notice tone="danger">{error}</Notice>;
  }
  if (logs.length === 0) {
    return <EmptyState title="暂无操作记录" />;
  }
  return (
    <div className="operation-log-list">
      {logs.map((log) => {
        const detail = formatLogDetail(log.detail);
        return (
          <article className="operation-log-item" key={log.id}>
            <span>{operationActionLabel(log.action)}</span>
            <strong>{log.entityName ?? operationEntityLabel(log.entityType)}</strong>
            <small>
              {log.actorName ?? "系统"} · {formatLogTimestamp(log.createdAt)}
            </small>
            {detail ? <em>{detail}</em> : null}
          </article>
        );
      })}
    </div>
  );
}

export function SettingLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="setting-line">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function EmptyState({ title }: { title: string }) {
  return <div className="empty-state">{title}</div>;
}

export function InlineLoading() {
  return <div className="empty-state">加载中</div>;
}

export function LoadingScreen({ label }: { label: string }) {
  return <main className="loading-screen">{label}</main>;
}

export function Notice({ children, tone }: { children: ReactNode; tone: "danger" | "success" }) {
  return <div className={`notice ${tone}`}>{children}</div>;
}

export function buildFacetRows(records: BirthdayView[], kind: "group" | "tag"): FacetRow[] {
  const rows = new Map<string, FacetRow>();
  const add = (name: string, record: BirthdayView) => {
    const row =
      rows.get(name) ??
      {
        name,
        count: 0,
        visible: 0,
        hidden: 0,
        upcoming30: 0,
        examples: []
      };
    row.count += 1;
    row.visible += record.visible ? 1 : 0;
    row.hidden += record.visible ? 0 : 1;
    row.upcoming30 += matchRange(record, "30") ? 1 : 0;
    if (row.examples.length < 4) {
      row.examples.push(record.name);
    }
    rows.set(name, row);
  };

  for (const record of records) {
    if (kind === "group") {
      add(record.group || "未分组", record);
      continue;
    }
    const tags = record.tags.length > 0 ? record.tags : ["无标签"];
    for (const tag of tags) {
      add(tag, record);
    }
  }

  return Array.from(rows.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN"));
}

export function uniqueSortedValues(values: Array<string | undefined>): string[] {
  return Array.from(new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value)))).sort((left, right) =>
    left.localeCompare(right, "zh-CN")
  );
}

export function parseAdminTagInput(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(/[;|,，、\n]/)
        .map((tag) => tag.trim())
        .filter((value): value is string => Boolean(value))
    )
  );
}

export function confirmAdminBatchRequest(request: AdminBatchRequest, count: number): boolean {
  if (request.action === "delete") {
    return window.confirm(`确认删除已选 ${count} 条生日记录吗？`);
  }
  if (request.action === "setGroup") {
    return window.confirm(`确认把已选 ${count} 条记录设置为「${request.group}」分组吗？这会覆盖原分组。`);
  }
  if (request.action === "clearGroup") {
    return window.confirm(`确认清除已选 ${count} 条记录的分组吗？`);
  }
  if (request.action === "clearTags") {
    return window.confirm(`确认清空已选 ${count} 条记录的全部标签吗？`);
  }
  return true;
}

export function adminBatchResultMessage(request: AdminBatchRequest, count: number): string {
  if (count === 0) {
    return "所选记录无需更新";
  }
  return `已批量${adminBatchActionText(request)} ${count} 条记录`;
}

export function adminBatchActionText(request: AdminBatchRequest): string {
  switch (request.action) {
    case "show":
      return "公开";
    case "hide":
      return "隐藏";
    case "delete":
      return "删除";
    case "setGroup":
      return `设置分组「${request.group}」`;
    case "clearGroup":
      return "清除分组";
    case "addTags":
      return `添加标签「${request.tags.join("、")}」`;
    case "removeTags":
      return `移除标签「${request.tags.join("、")}」`;
    case "clearTags":
      return "清空标签";
  }
}

export function operationActionLabel(action: string): string {
  const labels: Record<string, string> = {
    create_birthday: "新增生日",
    update_birthday: "更新生日",
    delete_birthday: "删除生日",
    show_birthday: "公开生日",
    hide_birthday: "隐藏生日",
    batch_show_birthday: "批量公开",
    batch_hide_birthday: "批量隐藏",
    batch_delete_birthday: "批量删除",
    batch_set_group: "批量设置分组",
    batch_clear_group: "批量清除分组",
    batch_add_tags: "批量添加标签",
    batch_remove_tags: "批量移除标签",
    batch_clear_tags: "批量清空标签",
    replace_birthdays: "替换生日库",
    import_csv_birthdays: "CSV 导入",
    import_json_append: "JSON 追加",
    import_json_replace: "JSON 替换",
    update_settings: "更新设置"
  };
  return labels[action] ?? action;
}

export function operationEntityLabel(entityType: string): string {
  const labels: Record<string, string> = {
    birthday: "生日记录",
    birthday_batch: "多条生日记录",
    site_settings: "站点设置"
  };
  return labels[entityType] ?? entityType;
}

export function formatLogDetail(detail?: string): string {
  if (!detail) {
    return "";
  }
  try {
    const parsed = JSON.parse(detail) as {
      count?: number;
      names?: string[];
      templates?: number;
      defaultUpcomingDays?: number;
      previousName?: string;
      changedFields?: string[];
      group?: string;
      tags?: string[];
    };
    const parts = [
      parsed.changedFields?.length ? `修改：${parsed.changedFields.join("、")}` : undefined,
      parsed.count !== undefined ? `${parsed.count} 条` : undefined,
      parsed.group ? `分组：${parsed.group}` : undefined,
      parsed.tags?.length ? `标签：${parsed.tags.join("、")}` : undefined,
      parsed.names?.length ? parsed.names.join("、") : undefined,
      parsed.templates !== undefined ? `${parsed.templates} 条祝福模板` : undefined,
      parsed.defaultUpcomingDays !== undefined ? `近期 ${parsed.defaultUpcomingDays} 天` : undefined,
      parsed.previousName ? `原姓名 ${parsed.previousName}` : undefined
    ].filter((value): value is string => Boolean(value));
    return parts.join(" · ");
  } catch {
    return detail;
  }
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

export function formatLogTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  const pad = (part: number, size = 2) => String(part).padStart(size, "0");
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
  ].join(" ");
}

export function templatesFromTextarea(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((value): value is string => Boolean(value));
}
