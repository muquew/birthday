import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  EyeOff,
  LockKeyhole,
  LogOut,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { api, ApiError } from "../lib/api.js";
import { useAdminData } from "../lib/admin.js";
import type { CalendarType, LeapMonthPolicy, PersonInput, PersonView } from "../lib/model.js";
import { nextOccurrence, todayLocal, lunarDayName } from "../../shared/calendar.js";
import { useToast } from "../lib/store.js";
import { AdminNav } from "../components/layout.js";
import { Avatar, CalendarBadge } from "../components/person.js";
import { BigDipper } from "../components/stars.js";
import { ConfirmDialog, EmptyState, ErrorState, LoadingState, Modal, Segmented, Toggle } from "../components/ui.js";

/* ---------------- login ---------------------------------------------- */

export function AdminLoginPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api.login(username.trim(), password);
      toast("欢迎回来");
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "用户名或密码不对，再试一次。" : err instanceof Error ? err.message : "登录失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <div className="login-sky" aria-hidden>
        <BigDipper compact />
      </div>
      <form className="login-card" onSubmit={submit}>
        <span className="panel-icon" aria-hidden>
          <LockKeyhole size={20} />
        </span>
        <h1>管理员登录</h1>

        <label className="field">
          <span>用户名</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required

          />
        </label>
        <label className="field">
          <span>管理密码</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            placeholder="••••••••"
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy || !password || !username.trim()}>
          {busy ? "登录中…" : "登录"}
        </button>
      </form>
    </div>
  );
}

/* ---------------- person form ---------------------------------------- */

interface FormState {
  name: string;
  calendarType: CalendarType;
  year: string;
  month: number;
  day: number;
  isLeapMonth: boolean;
  leapMonthPolicy: LeapMonthPolicy;
  displayAge: boolean;
  group: string;
  tags: string;
  note: string;
  visible: boolean;
}

function toForm(person?: PersonView): FormState {
  return {
    name: person?.name ?? "",
    calendarType: person?.calendarType ?? "gregorian",
    year: person?.year ? String(person.year) : "",
    month: person?.month ?? 1,
    day: person?.day ?? 1,
    isLeapMonth: person?.isLeapMonth ?? false,
    leapMonthPolicy: person?.leapMonthPolicy ?? "normalMonthIfNoLeap",
    displayAge: person?.displayAge ?? false,
    group: person?.group ?? "",
    tags: person?.tags.join("、") ?? "",
    note: person?.note ?? "",
    visible: person?.visible ?? true
  };
}

function PersonForm({
  person,
  groups,
  onClose,
  onSaved
}: {
  person?: PersonView;
  groups: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<FormState>(() => toForm(person));
  const [error, setError] = useState<string>();
  const [duplicate, setDuplicate] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    // Any identity change invalidates a previous duplicate warning.
    if (["name", "calendarType", "year", "month", "day", "isLeapMonth", "leapMonthPolicy"].includes(key)) {
      setDuplicate(false);
      setError(undefined);
    }
    setForm((current) => ({ ...current, [key]: value }));
  };

  const save = async (allowDuplicate: boolean) => {
    const year = form.year.trim() ? Number(form.year) : undefined;
    if (year !== undefined && (!Number.isInteger(year) || year < 1900 || year > 2100)) {
      setError("出生年份请填写 1900–2100 之间的整数，或留空。");
      return;
    }
    const input = {
      name: form.name.trim(),
      calendarType: form.calendarType,
      year,
      month: form.month,
      day: form.day,
      isLeapMonth: form.calendarType === "lunar" ? form.isLeapMonth : false,
      leapMonthPolicy: form.calendarType === "lunar" && form.isLeapMonth ? form.leapMonthPolicy : undefined,
      displayAge: form.displayAge,
      group: form.group.trim() || undefined,
      tags: form.tags.split(/[、,，\s]+/).map((t) => t.trim()).filter(Boolean),
      note: form.note.trim() || undefined,
      visible: form.visible,
      ...(allowDuplicate ? { allowDuplicate: true } : {})
    } as unknown as PersonInput & { allowDuplicate?: boolean };

    setBusy(true);
    setError(undefined);
    try {
      if (person) await api.updatePerson(person.id, input);
      else await api.createPerson(input);
      toast(person ? `已保存 ${input.name}` : `已添加 ${input.name}`);
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && !allowDuplicate) {
        setDuplicate(true);
        setError(err.message || "已有一条相同姓名与日期的记录。");
      } else {
        setError(err instanceof Error ? err.message : "保存失败");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={person ? `编辑 · ${person.name}` : "新增生日"} onClose={onClose} wide>
      <form
        className="person-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save(false);
        }}
      >
        <label className="field">
          <span>姓名</span>
          <input value={form.name} onChange={(e) => set("name", e.target.value)} required maxLength={40} placeholder="例如：小星" />
        </label>

        <div className="field">
          <span>历法</span>
          <Segmented
            label="历法"
            value={form.calendarType}
            onChange={(value) => set("calendarType", value)}
            options={[
              { value: "gregorian", label: "公历" },
              { value: "lunar", label: "农历" }
            ]}
          />
        </div>

        <div className="field-grid">
          <label className="field">
            <span>出生年份（可空）</span>
            <input inputMode="numeric" value={form.year} onChange={(e) => set("year", e.target.value.replace(/[^\d]/g, "").slice(0, 4))} placeholder="2000" />
          </label>
          <label className="field">
            <span>{form.calendarType === "lunar" ? "农历月" : "月"}</span>
            <select value={form.month} onChange={(e) => set("month", Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {form.calendarType === "lunar" ? ["正月","二月","三月","四月","五月","六月","七月","八月","九月","十月","冬月","腊月"][i] : `${i + 1} 月`}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{form.calendarType === "lunar" ? "农历日" : "日"}</span>
            <select value={form.day} onChange={(e) => set("day", Number(e.target.value))}>
              {Array.from({ length: form.calendarType === "lunar" ? 30 : [31,29,31,30,31,30,31,31,30,31,30,31][form.month - 1] }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {form.calendarType === "lunar" ? lunarDayName(i + 1) : `${i + 1} 日`}
                </option>
              ))}
            </select>
          </label>
        </div>

        {form.calendarType === "lunar" && (
          <div className="form-subpanel">
            <Toggle
              label="闰月出生"
              hint="生日在农历闰月里"
              checked={form.isLeapMonth}
              onChange={(value) => set("isLeapMonth", value)}
            />
            {form.isLeapMonth && (
              <div className="field">
                <span>没有对应闰月的年份</span>
                <Segmented
                  label="闰月策略"
                  value={form.leapMonthPolicy}
                  onChange={(value) => set("leapMonthPolicy", value)}
                  options={[
                    { value: "normalMonthIfNoLeap", label: "按普通月过" },
                    { value: "onlyLeapMonth", label: "只在闰月过" }
                  ]}
                />
              </div>
            )}
          </div>
        )}

        <div className="field-grid">
          <label className="field">
            <span>分组（可空）</span>
            <input value={form.group} onChange={(e) => set("group", e.target.value)} list="group-options" placeholder="如：家人 / 同学" maxLength={30} />
            <datalist id="group-options">
              {groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </label>
          <label className="field">
            <span>标签（可空）</span>
            <input value={form.tags} onChange={(e) => set("tags", e.target.value)} placeholder="用、分隔" />
          </label>
        </div>

        <label className="field">
          <span>备注（仅管理员可见）</span>
          <input value={form.note} onChange={(e) => set("note", e.target.value)} maxLength={2000} />
        </label>

        <div className="form-subpanel">
          <Toggle label="公开显示" hint="关闭后不在公开页面与日历订阅中出现" checked={form.visible} onChange={(v) => set("visible", v)} />
          <Toggle label="显示年龄" hint="需要填写出生年份" checked={form.displayAge} onChange={(v) => set("displayAge", v)} />
        </div>

        {(() => {
          const occ = nextOccurrence(
            { calendarType: form.calendarType, month: form.month, day: form.day, isLeapMonth: form.calendarType === "lunar" && form.isLeapMonth, leapMonthPolicy: form.leapMonthPolicy },
            todayLocal()
          );
          return occ ? (
            <p className="form-preview">
              下次生日：{occ.date.year} 年 {occ.date.month} 月 {occ.date.day} 日
              {occ.daysUntil === 0 ? "（就是今天）" : `（还有 ${occ.daysUntil} 天）`}
              {occ.observed ? ` · ${occ.observed}` : ""}
            </p>
          ) : null;
        })()}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {(() => {
          const occ = nextOccurrence(
            { calendarType: form.calendarType, month: form.month, day: form.day, isLeapMonth: form.calendarType === "lunar" && form.isLeapMonth, leapMonthPolicy: form.leapMonthPolicy },
            todayLocal()
          );
          return occ ? (
            <p className="form-preview">
              下次生日：{occ.date.year} 年 {occ.date.month} 月 {occ.date.day} 日
              {occ.daysUntil === 0 ? "（就是今天）" : `（还有 ${occ.daysUntil} 天）`}
              {occ.observed ? ` · ${occ.observed}` : ""}
            </p>
          ) : null;
        })()}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            取消
          </button>
          {duplicate ? (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save(true)}>
              {busy ? "保存中…" : "确认是两个人，仍要保存"}
            </button>
          ) : (
            <button type="submit" className="btn btn-primary" disabled={busy || !form.name.trim()}>
              {busy ? "保存中…" : person ? "保存修改" : "添加生日"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- workbench ------------------------------------------ */

type VisibilityFilter = "all" | "visible" | "hidden";

export function AdminPage() {
  const { data, error, loading, reload } = useAdminData();
  const navigate = useNavigate();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [visibility, setVisibility] = useState<VisibilityFilter>("all");
  const [group, setGroup] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<PersonView | "new" | null>(null);
  const [deleting, setDeleting] = useState<PersonView | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchGroup, setBatchGroup] = useState("");
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);

  const people = useMemo(() => data?.people ?? [], [data]);
  const groups = useMemo(
    () => [...new Set(people.map((p) => p.group).filter((g): g is string => Boolean(g)))].sort((a, b) => a.localeCompare(b, "zh-CN")),
    [people]
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter((person) => {
      if (visibility === "visible" && !person.visible) return false;
      if (visibility === "hidden" && person.visible) return false;
      if (group && person.group !== group) return false;
      if (!q) return true;
      return [person.name, person.group ?? "", person.note ?? "", ...person.tags].some((f) => f.toLowerCase().includes(q));
    });
  }, [people, query, visibility, group]);

  const stats = {
    total: people.length,
    visible: people.filter((p) => p.visible).length,
    hidden: people.filter((p) => !p.visible).length,
    today: people.filter((p) => p.next?.daysUntil === 0).length
  };

  const toggleSelect = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const runBatch = async (action: string, extra: { group?: string } = {}, label: string) => {
    setBatchBusy(true);
    try {
      await api.batch({ ids: [...selected], action, ...extra });
      toast(`已${label} ${selected.size} 位`);
      setSelected(new Set());
      setBatchGroup("");
      await reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : "批量操作失败");
    } finally {
      setBatchBusy(false);
    }
  };

  const logout = async () => {
    try {
      await api.logout();
    } finally {
      navigate("/", { replace: true });
    }
  };

  return (
    <div className="page-stack">
      <header className="page-head admin-head">
        <div>
          <h1>工作台</h1>
          <p className="page-lede">{data ? `${stats.total} 条记录 · ${stats.visible} 公开 · ${stats.hidden} 隐藏${stats.today ? ` · 今日 ${stats.today} 位生日` : ""}` : " "}</p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void logout()}>
            <LogOut size={15} /> 退出登录
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
            <Plus size={16} /> 新增生日
          </button>
        </div>
      </header>
      <AdminNav />

      {loading && !data ? (
        <LoadingState label="正在打开工作台…" />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : (
        <>
          <div className="filter-bar">
            <label className="search-field">
              <Search size={16} aria-hidden />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索姓名、分组、标签或备注" aria-label="搜索记录" />
            </label>
            <div className="filter-row">
              <Segmented
                label="可见性筛选"
                value={visibility}
                onChange={setVisibility}
                options={[
                  { value: "all", label: "全部" },
                  { value: "visible", label: "公开" },
                  { value: "hidden", label: "隐藏" }
                ]}
              />
              {groups.length > 0 && (
                <select className="select" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="按分组筛选">
                  <option value="">所有分组</option>
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {selected.size > 0 && (
            <div className="batch-bar" role="region" aria-label="批量操作">
              <span>已选 {selected.size} 位</span>
              <button type="button" className="btn btn-ghost btn-sm" disabled={batchBusy} onClick={() => void runBatch("show", {}, "公开")}>
                公开
              </button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={batchBusy} onClick={() => void runBatch("hide", {}, "隐藏")}>
                隐藏
              </button>
              <span className="batch-group">
                <input value={batchGroup} onChange={(e) => setBatchGroup(e.target.value)} placeholder="设为分组…" aria-label="批量分组名称" />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={batchBusy || !batchGroup.trim()}
                  onClick={() => void runBatch("setGroup", { group: batchGroup.trim() }, "分组")}
                >
                  应用
                </button>
              </span>
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                disabled={batchBusy}
onClick={() => setConfirmBatchDelete(true)}
              >
                删除
              </button>
              <button type="button" className="text-link" onClick={() => setSelected(new Set())}>
                取消选择
              </button>
            </div>
          )}

          {filtered.length === 0 ? (
            <EmptyState
              title={people.length === 0 ? "还没有任何记录" : "没有符合条件的记录"}
              hint={people.length === 0 ? "点「新增生日」添加第一位，或去导入导出批量导入。" : "换个关键词试试。"}
              action={
                people.length === 0 ? (
                  <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
                    <Plus size={15} /> 新增生日
                  </button>
                ) : undefined
              }
            />
          ) : (
            <ul className="admin-list">
              {filtered.map((person) => (
                <li key={person.id} className={`admin-row${selected.has(person.id) ? " is-selected" : ""}${!person.visible ? " is-hidden" : ""}`}>
                  <label className="row-check">
                    <input
                      type="checkbox"
                      checked={selected.has(person.id)}
                      onChange={() => toggleSelect(person.id)}
                      aria-label={`选择 ${person.name}`}
                    />
                  </label>
                  <Avatar person={person} size="sm" />
                  <div className="person-main">
                    <p className="person-name">
                      {person.name}
                      {person.age !== undefined && <span className="person-age">{person.age} 岁</span>}
                      {!person.visible && (
                        <span className="hidden-tag">
                          <EyeOff size={12} /> 已隐藏
                        </span>
                      )}
                    </p>
                    <p className="person-meta">
                      <CalendarBadge person={person} />
                      <span>{person.originalText}</span>
                      {person.group && <span className="person-group">{person.group}</span>}
                      {person.tags.map((tag) => (
                        <span key={tag} className="person-tag">
                          {tag}
                        </span>
                      ))}
                      {person.note && <span className="person-note-inline">{person.note}</span>}
                    </p>
                  </div>
                  <div className="row-actions">
                    <button type="button" className="icon-btn" onClick={() => setEditing(person)} aria-label={`编辑 ${person.name}`} title="编辑">
                      <Pencil size={16} />
                    </button>
                    <button type="button" className="icon-btn is-danger" onClick={() => setDeleting(person)} aria-label={`删除 ${person.name}`} title="删除">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editing && (
        <PersonForm
          person={editing === "new" ? undefined : editing}
          groups={groups}
          onClose={() => setEditing(null)}
          onSaved={() => void reload()}
        />
      )}
      {confirmBatchDelete && (
        <ConfirmDialog
          title={`删除已选的 ${selected.size} 位？`}
          body={`将删除：${people.filter((p) => selected.has(p.id)).map((p) => p.name).join("、")}。此操作不可恢复。`}
          confirmLabel="删除"
          danger
          busy={batchBusy}
          onClose={() => setConfirmBatchDelete(false)}
          onConfirm={async () => {
            await runBatch("delete", {}, "删除");
            setConfirmBatchDelete(false);
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`删除 ${deleting.name}？`}
          body={`将删除 ${deleting.name} 的生日记录（${deleting.originalText}），此操作不可恢复。`}
          confirmLabel="删除"
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            try {
              await api.deletePerson(deleting.id);
              toast(`已删除 ${deleting.name}`);
              setDeleting(null);
              await reload();
            } catch (err) {
              toast(err instanceof Error ? err.message : "删除失败");
            }
          }}
        />
      )}
    </div>
  );
}
