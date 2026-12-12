import { Eye, EyeOff, Info, Pencil, Save, Settings, Trash2, X } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { BirthdayInput, BirthdayWriteOptions, BirthdayView, ImportPreview } from "../../shared/types.js";
import { api } from "../api.js";
import { CustomSelect } from "../components/controls.js";
import { emptyForm, type BirthdayFormState, type DuplicateFormInfo } from "../model.js";
import { birthdayDuplicateKey, normalizedPersonName } from "../utils.js";
import { birthdayDateText, formatCountdown } from "./public-pages.js";
import { SectionTitle, EmptyState, formatDateTime } from "./ui.js";

export function BirthdayForm({
  editing,
  records,
  onSave,
  onCancel
}: {
  editing?: BirthdayView;
  records: BirthdayView[];
  onSave: (input: BirthdayInput, options?: BirthdayWriteOptions) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<BirthdayFormState>(
    editing ? formFromBirthday(editing) : emptyForm
  );
  const [advancedOpen, setAdvancedOpen] = useState(() =>
    editing ? hasAdvancedFormValues(formFromBirthday(editing)) : false
  );
  const [preview, setPreview] = useState<BirthdayView | undefined>();
  const [previewError, setPreviewError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof BirthdayFormState>(key: K, value: BirthdayFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const duplicateInfo = useMemo(
    () => duplicateInfoForForm(form, records, editing?.id),
    [editing?.id, form, records]
  );

  useEffect(() => {
    if (!form.name.trim() || !form.month.trim() || !form.day.trim()) {
      setPreview(undefined);
      setPreviewError("");
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      api
        .previewBirthday(formToInput(form))
        .then((result) => {
          if (active) {
            setPreview(result.birthday);
            setPreviewError("");
          }
        })
        .catch((err) => {
          if (active) {
            setPreview(undefined);
            setPreviewError(err instanceof Error ? err.message : "日期暂不可预览");
          }
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [form]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const allowDuplicate = duplicateInfo.exact.length > 0;
    if (allowDuplicate) {
      if (!hasDuplicateDistinguishingInfo(form)) {
        setAdvancedOpen(true);
        window.alert("已有同名同日期记录。若确实是不同的人，请先填写分组、标签或备注用于区分。");
        return;
      }
      if (!window.confirm("已有同名同日期记录，确认作为不同的人保留吗？")) {
        return;
      }
    }
    setSubmitting(true);
    try {
      await onSave(formToInput(form), { allowDuplicate });
      setForm(emptyForm);
      setAdvancedOpen(false);
    } catch {
      // Parent pages own the user-facing error message; keep current form values intact.
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="admin-section birthday-form" onSubmit={handleSubmit}>
      <SectionTitle
        title={editing ? "编辑生日" : "新增生日"}
        action={
          editing ? (
            <button type="button" className="icon-button" onClick={onCancel} aria-label="取消编辑">
              <X size={17} aria-hidden />
            </button>
          ) : null
        }
      />
      {editing ? (
        <div className="edit-context">
          <span>正在编辑</span>
          <strong>{editing.name}</strong>
          <small>{editing.originalDateText}</small>
        </div>
      ) : null}
      {editing ? <RecordStoragePanel birthday={editing} /> : null}
      <div className="form-grid">
        <label>
          姓名
          <input value={form.name} onChange={(event) => set("name", event.target.value)} />
        </label>
        <div className="field-label">
          <span>类型</span>
          <CustomSelect
            ariaLabel="生日类型"
            value={form.calendarType}
            onChange={(value) => set("calendarType", value)}
            options={[
              { value: "gregorian", label: "公历" },
              { value: "lunar", label: "农历" }
            ]}
          />
        </div>
        <label>
          月
          <input
            inputMode="numeric"
            min={1}
            max={12}
            type="number"
            value={form.month}
            onChange={(event) => set("month", event.target.value)}
          />
        </label>
        <label>
          日
          <input
            inputMode="numeric"
            min={1}
            max={31}
            type="number"
            value={form.day}
            onChange={(event) => set("day", event.target.value)}
          />
        </label>
      </div>
      <DuplicateNameNotice info={duplicateInfo} />
      <button
        className="secondary-button advanced-toggle"
        type="button"
        onClick={() => setAdvancedOpen((current) => !current)}
      >
        <Settings size={17} aria-hidden />
        {advancedOpen ? "收起更多设置" : "更多设置"}
      </button>
      {advancedOpen ? (
        <div className="form-grid advanced-fields">
          <label>
            年份
            <input
              inputMode="numeric"
              min={1}
              max={9999}
              type="number"
              value={form.year}
              onChange={(event) => set("year", event.target.value)}
              placeholder="可不填"
            />
          </label>
          {form.calendarType === "lunar" ? (
            <>
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={form.isLeapMonth}
                  onChange={(event) => set("isLeapMonth", event.target.checked)}
                />
                闰月
              </label>
              {form.isLeapMonth ? (
                <div className="field-label">
                  <span>闰月规则</span>
                  <CustomSelect
                    ariaLabel="闰月规则"
                    value={form.leapMonthPolicy}
                    onChange={(value) => set("leapMonthPolicy", value)}
                    options={[
                      { value: "normalMonthIfNoLeap", label: "无闰月按普通月" },
                      { value: "onlyLeapMonth", label: "只在闰月年份展示" }
                    ]}
                  />
                </div>
              ) : null}
            </>
          ) : null}
          <label>
            分组
            <input value={form.group} onChange={(event) => set("group", event.target.value)} />
          </label>
          <label>
            标签
            <input
              value={form.tags}
              onChange={(event) => set("tags", event.target.value)}
              placeholder="用 | 分隔"
            />
          </label>
          <label className="wide-field">
            备注
            <textarea value={form.note} onChange={(event) => set("note", event.target.value)} />
          </label>
          <label className="check-line">
            <input
              type="checkbox"
              checked={form.displayAge}
              onChange={(event) => set("displayAge", event.target.checked)}
            />
            展示年龄
          </label>
          <label className="check-line">
            <input
              type="checkbox"
              checked={form.visible}
              onChange={(event) => set("visible", event.target.checked)}
            />
            公开显示
          </label>
        </div>
      ) : null}
      <BirthdayPreviewPanel preview={preview} error={previewError} />
      <button className="primary-button" disabled={submitting}>
        <Save size={17} aria-hidden />
        {submitting ? "保存中" : "保存"}
      </button>
    </form>
  );
}

export function BirthdayPreviewPanel({
  preview,
  error
}: {
  preview?: BirthdayView;
  error: string;
}) {
  if (error) {
    return <div className="form-preview error">{error}</div>;
  }
  if (!preview) {
    return <div className="form-preview muted">填写姓名、月份和日期后显示预览</div>;
  }
  return (
    <div className="form-preview">
      <span>公开预览</span>
      <strong>{preview.name || "未命名"}</strong>
      <small>
        {birthdayDateText(preview)} · 下次 {preview.occurrenceDateText} ·{" "}
        {formatCountdown(preview.occurrence?.daysUntil)}
      </small>
      {preview.occurrence?.note ? <small>{preview.occurrence.note}</small> : null}
    </div>
  );
}

export function DuplicateNameNotice({ info }: { info: DuplicateFormInfo }) {
  if (info.sameName.length === 0) {
    return null;
  }
  const exact = info.exact.length > 0;
  const examples = info.sameName.slice(0, 3).map(duplicateRecordSummary).join("；");
  return (
    <div className={`duplicate-notice ${exact ? "strong" : ""}`}>
      <strong>{exact ? "发现同名同日期记录" : "已有同名记录"}</strong>
      <small>
        {exact
          ? "保存前会再次确认。若确实是不同的人，建议补充分组或备注。"
          : "同名可以保留，但建议补充分组、标签或备注，方便公开列表和后台维护时区分。"}
      </small>
      <span>{examples}</span>
    </div>
  );
}

export function RecordStoragePanel({ birthday }: { birthday: BirthdayView }) {
  const fields = recordStorageFields(birthday);
  return (
    <details className="record-storage-panel">
      <summary>
        <span>
          <Info size={15} aria-hidden />
          数据库存储摘要
        </span>
        <small>birthday_people</small>
      </summary>
      <dl className="record-storage-grid">
        {fields.map((field) => (
          <div className="storage-field" key={field.label}>
            <dt>{field.label}</dt>
            <dd>{field.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function AdminTable({
  birthdays,
  selectedIds,
  onSelect,
  onSelectAll,
  onEdit,
  onDelete,
  onVisibility
}: {
  birthdays: BirthdayView[];
  selectedIds?: Set<string>;
  onSelect?: (id: string, checked: boolean) => void;
  onSelectAll?: (ids: string[], checked: boolean) => void;
  onEdit?: (birthday: BirthdayView) => void;
  onDelete?: (birthday: BirthdayView) => void;
  onVisibility?: (birthday: BirthdayView) => void;
}) {
  if (birthdays.length === 0) {
    return <EmptyState title="暂无记录" />;
  }
  const selectable = Boolean(selectedIds && onSelect && onSelectAll);
  const visibleIds = birthdays.map((item) => item.id);
  const allSelected =
    selectable && visibleIds.length > 0 && visibleIds.every((id) => selectedIds?.has(id));
  return (
    <div className="table-wrap">
      <table className="admin-table birthday-admin-table">
        <thead>
          <tr>
            <th>
              {selectable ? (
                <label className="table-select-all">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(event) => onSelectAll?.(visibleIds, event.target.checked)}
                  />
                  姓名
                </label>
              ) : (
                "姓名"
              )}
            </th>
            <th>生日</th>
            <th>下次日期</th>
            <th>倒计时</th>
            <th>公开</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {birthdays.map((item) => (
            <tr key={item.id}>
              <td className={selectable ? "person-cell selectable-person-cell" : "person-cell"} data-label="姓名">
                {selectable ? (
                  <label className="row-select-control">
                    <input
                      aria-label={`选择 ${item.name}`}
                      className="row-select-checkbox"
                      type="checkbox"
                      checked={selectedIds?.has(item.id) ?? false}
                      onChange={(event) => onSelect?.(item.id, event.target.checked)}
                    />
                    <span className="row-select-mark" aria-hidden />
                  </label>
                ) : null}
                <span className="person-cell-body">
                  <strong>{item.name}</strong>
                  <small>
                    {item.group ?? "未分组"}
                    <span className="mobile-row-state"> · {item.visible ? "公开" : "隐藏"}</span>
                  </small>
                  <small className="updated-line">
                    更新 {formatDateTime(item.updatedAt)}
                    {item.updatedBy ? ` · ${item.updatedBy}` : ""}
                  </small>
                </span>
              </td>
              <td data-label="生日">{birthdayDateText(item)}</td>
              <td data-label="下次日期">{item.occurrenceDateText}</td>
              <td data-label="倒计时">{formatCountdown(item.occurrence?.daysUntil)}</td>
              <td data-label="公开">{item.visible ? "显示" : "隐藏"}</td>
              <td data-label="操作">
                <div className="table-actions">
                  <button className="icon-button" onClick={() => onEdit?.(item)} aria-label="编辑">
                    <Pencil size={16} aria-hidden />
                  </button>
                  <button
                    className="icon-button"
                    onClick={() => onVisibility?.(item)}
                    aria-label={item.visible ? "隐藏" : "显示"}
                  >
                    {item.visible ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                  </button>
                  <button className="icon-button danger" onClick={() => onDelete?.(item)} aria-label="删除">
                    <Trash2 size={16} aria-hidden />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ImportPreviewTable({
  preview,
  title = "校验结果"
}: {
  preview: ImportPreview;
  title?: string;
}) {
  return (
    <section className="admin-section">
      <SectionTitle title={`${title}：${preview.importableCount} 条将导入，${preview.skippedCount} 条会跳过`} />
      <ImportPreviewSummary preview={preview} />
      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>行号</th>
              <th>姓名</th>
              <th>生日</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {preview.rows.map((row) => (
              <tr key={row.rowNumber}>
                <td data-label="行号">{row.rowNumber}</td>
                <td data-label="姓名">{previewValue(row.input.name)}</td>
                <td data-label="生日">
                  {previewCalendarType(row.input.calendarType)} {previewValue(row.input.month)} / {previewValue(row.input.day)}
                </td>
                <td data-label="状态">{importPreviewStatus(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ImportPreviewSummary({ preview }: { preview: ImportPreview }) {
  const items = [
    { label: "将导入", value: preview.importableCount, tone: "ok" },
    { label: "会跳过", value: preview.skippedCount, tone: "warn" },
    { label: "有错误", value: preview.invalidCount, tone: "bad" },
    { label: "库内疑似重复", value: preview.duplicateExistingCount, tone: "warn" },
    { label: "文件内重复", value: preview.duplicateInImportCount, tone: "warn" }
  ];
  return (
    <div className="import-preview-summary" aria-label="导入预览摘要">
      {items.map((item) => (
        <div className={`import-preview-stat ${item.tone}`} key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

export function importPreviewStatus(row: ImportPreview["rows"][number]) {
  if (row.errors.length > 0) {
    return <span className="table-error">{row.errors.join("；")}</span>;
  }
  if (row.skipped) {
    const reason = row.duplicateCandidate
      ? `库内已有：${row.duplicateCandidate.name}`
      : row.duplicateInImportRow
        ? `与第 ${row.duplicateInImportRow} 行重复`
        : "重复记录";
    return <span className="table-warn">将跳过：{reason}</span>;
  }
  const warnings = [
    row.duplicateCandidate ? `可能重复：${row.duplicateCandidate.name}` : undefined,
    row.duplicateInImportRow ? `与第 ${row.duplicateInImportRow} 行重复` : undefined
  ].filter(Boolean);
  if (warnings.length > 0) {
    return <span className="table-warn">{warnings.join("；")}</span>;
  }
  return <span className="table-ok">可导入</span>;
}

export function previewValue(value: unknown): string {
  if (value === undefined || value === null || value === "") {
    return "-";
  }
  return String(value);
}

export function previewCalendarType(value: unknown): string {
  if (value === "gregorian") {
    return "公历";
  }
  if (value === "lunar") {
    return "农历";
  }
  return previewValue(value);
}

export function csvTemplate(): string {
  return [
    "name,calendarType,birthday,year,month,day,isLeapMonth,leapMonthPolicy,displayAge,group,tags,note,visible",
    "示例星星,新历,12月20日,,,,false,,false,星星,北斗星|生日,示例备注,true",
    "农历示例,农历,4月8日,,,,false,,false,家人,农历,农历生日示例,true",
    "闰月示例,农历,闰6月1日,,,,true,normalMonthIfNoLeap,false,示例,闰月,无闰月时按普通月,true"
  ].join("\n");
}

export function formFromBirthday(birthday: BirthdayView): BirthdayFormState {
  return {
    name: birthday.name,
    calendarType: birthday.calendarType,
    year: birthday.year ? String(birthday.year) : "",
    month: String(birthday.month),
    day: String(birthday.day),
    isLeapMonth: birthday.isLeapMonth,
    leapMonthPolicy: birthday.leapMonthPolicy ?? "normalMonthIfNoLeap",
    displayAge: birthday.displayAge,
    group: birthday.group ?? "",
    tags: birthday.tags.join("|"),
    note: birthday.note ?? "",
    visible: birthday.visible
  };
}

export function hasAdvancedFormValues(form: BirthdayFormState): boolean {
  return Boolean(
    form.year ||
      form.isLeapMonth ||
      form.group ||
      form.tags ||
      form.note ||
      form.displayAge ||
      !form.visible
  );
}

export function hasDuplicateDistinguishingInfo(form: BirthdayFormState): boolean {
  return Boolean(form.group.trim() || form.note.trim() || form.tags.split(/[;|]/).some((tag) => tag.trim()));
}

export function formToInput(form: BirthdayFormState): BirthdayInput {
  const isLunar = form.calendarType === "lunar";
  const isLeapMonth = isLunar && form.isLeapMonth;
  return {
    name: form.name,
    calendarType: form.calendarType,
    year: form.year.trim() ? Number(form.year) : undefined,
    month: Number(form.month),
    day: Number(form.day),
    isLeapMonth,
    leapMonthPolicy: isLeapMonth ? form.leapMonthPolicy : undefined,
    displayAge: form.displayAge,
    group: form.group,
    tags: form.tags
      .split(/[;|]/)
      .map((tag) => tag.trim())
      .filter(Boolean),
    note: form.note,
    visible: form.visible
  };
}

export function duplicateInfoForForm(
  form: BirthdayFormState,
  records: BirthdayView[],
  editingId?: string
): DuplicateFormInfo {
  const nameKey = normalizedPersonName(form.name);
  if (!nameKey) {
    return { sameName: [], exact: [] };
  }
  const candidates = records.filter(
    (item) => item.id !== editingId && normalizedPersonName(item.name) === nameKey
  );
  const formKey = birthdayDuplicateKeyFromForm(form);
  return {
    sameName: candidates,
    exact: formKey ? candidates.filter((item) => birthdayDuplicateKey(item) === formKey) : []
  };
}

export function birthdayDuplicateKeyFromForm(form: BirthdayFormState): string | undefined {
  const nameKey = normalizedPersonName(form.name);
  const month = Number(form.month);
  const day = Number(form.day);
  if (!nameKey || !Number.isInteger(month) || !Number.isInteger(day)) {
    return undefined;
  }
  return [
    nameKey,
    form.calendarType,
    form.calendarType === "lunar" && form.isLeapMonth ? "leap" : "normal",
    month,
    day
  ].join("|");
}

export function duplicateRecordSummary(record: BirthdayView): string {
  return `${record.name}（${birthdayDateText(record)}${record.group ? `，${record.group}` : ""}）`;
}

export function recordStorageFields(birthday: BirthdayView): Array<{ label: string; value: string }> {
  return [
    { label: "id", value: birthday.id },
    { label: "name", value: birthday.name },
    {
      label: "calendar_type",
      value: `${birthday.calendarType} / ${birthday.calendarLabel}`
    },
    { label: "year", value: storageOptional(birthday.year) },
    { label: "month / day", value: `${birthday.month} / ${birthday.day}` },
    { label: "is_leap_month", value: storageBoolean(birthday.isLeapMonth) },
    { label: "leap_month_policy", value: storageOptional(birthday.leapMonthPolicy) },
    { label: "display_age", value: storageBoolean(birthday.displayAge) },
    { label: "person_group", value: storageOptional(birthday.group) },
    { label: "tags_json", value: JSON.stringify(birthday.tags) },
    { label: "note", value: storageOptional(birthday.note) },
    { label: "visible", value: storageBoolean(birthday.visible) },
    { label: "created_at", value: birthday.createdAt },
    { label: "updated_at", value: birthday.updatedAt },
    { label: "updated_by", value: storageOptional(birthday.updatedBy) }
  ];
}

export function storageOptional(value: string | number | undefined): string {
  return value === undefined || value === "" ? "NULL" : String(value);
}

export function storageBoolean(value: boolean): string {
  return value ? "1 / true" : "0 / false";
}
