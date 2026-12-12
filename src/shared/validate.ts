import { z } from "zod";
import { Lunar } from "lunar-javascript";
import { daysInGregorianMonth, lunarLeapMonth } from "./calendar.js";
import type { Settings } from "./model.js";

/** 20 greeting templates. Placeholders: {names} (all of today's people),
 * {subject} (pronoun-ish subject for the group), {count} (how many). */
export const DEFAULT_GREETINGS: string[] = [
  "祝 {names} 生日快乐！愿新的一岁眼里有光、心里有路，平安喜乐，也常有好消息抵达。",
  "今天把最亮的一颗星留给 {names}。愿{subject}被认真对待，被温柔记得，所行皆顺，所遇皆暖。",
  "{names}，生日快乐！愿这一岁有热爱撑腰，有朋友同行，有越来越多值得期待的明天。",
  "愿 {names} 的今天被快乐填满，愿新的一岁自在、笃定、闪闪发光。生日快乐！",
  "{names}，生日快乐！愿{subject}一路有晴天，也有可依靠的人；有小确幸，也有大收获。",
  "祝 {names} 新的一岁，心想有回音，努力有结果，日子有盼头，生活有热气。",
  "今天有 {count} 位星星被点亮。愿 {names} 在新的一岁里平安顺遂，万事可期。",
  "{names}，愿今天的祝福都落到实处：快乐是真的，健康是真的，被爱也是真的。",
  "生日快乐，{names}！愿{subject}保持热爱，也被生活温柔托住，慢慢靠近想去的地方。",
  "把最好的祝愿送给 {names}：愿新的一岁有自由、有底气、有明亮的心情。",
  "{names}，生日快乐！愿{subject}在普通日子里也能常常遇见惊喜，常常感到值得。",
  "愿 {names} 的新一岁少些烦恼，多些从容；少些赶路，多些风景。",
  "祝 {names} 生日快乐！愿{subject}做喜欢的事，见想见的人，成为更自在的自己。",
  "今天属于 {names}。愿{subject}被好运偏爱，被温暖围绕，被未来温柔以待。",
  "{names}，愿新的一岁所有认真都不被辜负，所有期待都慢慢开花。",
  "生日快乐，{names}！愿{subject}心里有星光，脚下有方向，身边有真诚的陪伴。",
  "祝 {names} 在新的一岁里，健康常在，笑意常在，好消息也常常在路上。",
  "愿 {names} 今天被祝福包围，也愿往后的每一天都有值得开心的小瞬间。",
  "{names}，生日快乐！愿{subject}有迎风生长的勇气，也有安稳放松的生活。",
  "把一整天的明亮送给 {names}。愿{subject}新岁胜旧岁，所念皆如愿。"
];

export const DEFAULT_SETTINGS: Settings = {
  siteName: "星星生日墙",
  correctionContact: "如发现姓名、日期或农历规则有误，请联系管理员修正。",
  defaultUpcomingDays: 30,
  greetingTemplates: [...DEFAULT_GREETINGS]
};

// Optional text: trims, and empty/null become undefined so partial updates
// and CSV/JSON imports can clear a field with "" or null.
const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => value?.trim() || undefined);

export const personInputSchema = z
  .object({
    name: z.string().trim().min(1, "姓名不能为空").max(80, "姓名过长"),
    calendarType: z.enum(["gregorian", "lunar"]),
    year: z
      .number()
      .int()
      .min(1)
      .max(9999)
      .nullish()
      .transform((value) => value ?? undefined),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
    isLeapMonth: z.boolean().optional().default(false),
    leapMonthPolicy: z
      .enum(["onlyLeapMonth", "normalMonthIfNoLeap"])
      .nullish()
      .transform((value) => value ?? undefined),
    displayAge: z.boolean().optional().default(false),
    group: optionalText(80),
    tags: z
      .array(z.string().trim().min(1).max(32, "标签过长"))
      .max(50, "标签过多")
      .optional()
      .default([])
      .transform((tags) => [...new Set(tags)]),
    note: optionalText(2000),
    visible: z.boolean().optional().default(true)
  })
  .superRefine((value, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });

    if (value.calendarType === "gregorian") {
      // Without a birth year, validate against a leap year so 2月29日 is
      // accepted (it is observed on 2月28日 in non-leap years).
      if (value.day > daysInGregorianMonth(value.year ?? 2024, value.month)) {
        issue("day", "公历日期不存在");
      }
      if (value.isLeapMonth) issue("isLeapMonth", "公历生日不能设置闰月");
      if (value.leapMonthPolicy) issue("leapMonthPolicy", "公历生日不需要闰月规则");
      return;
    }

    if (value.day > 30) issue("day", "农历日期不能超过三十");
    if (value.isLeapMonth && !value.leapMonthPolicy) {
      issue("leapMonthPolicy", "闰月生日需要选择处理规则");
    }
    if (!value.isLeapMonth && value.leapMonthPolicy) {
      issue("leapMonthPolicy", "非闰月生日不需要闰月规则");
    }
    if (!value.year || value.day > 30) return;

    if (value.isLeapMonth && lunarLeapMonth(value.year) !== value.month) {
      issue("isLeapMonth", "该年份没有对应农历闰月");
      return;
    }
    try {
      Lunar.fromYmd(value.year, value.isLeapMonth ? -value.month : value.month, value.day);
    } catch {
      issue("day", "该农历日期在所选年份不存在");
    }
  });

export type PersonInputParsed = z.infer<typeof personInputSchema>;

export const settingsSchema = z.object({
  siteName: z.string().trim().min(1, "站点名称不能为空").max(40, "站点名称过长"),
  correctionContact: z
    .string()
    .trim()
    .max(160, "纠错说明过长")
    .optional()
    .default(DEFAULT_SETTINGS.correctionContact),
  defaultUpcomingDays: z.number().int().min(1).max(366).optional().default(30),
  greetingTemplates: z
    .array(z.string().trim().min(1, "祝福模板不能为空").max(180, "祝福模板过长"))
    .min(1, "至少保留一条祝福模板")
    .max(30, "祝福模板最多 30 条")
    .optional()
    .default([...DEFAULT_GREETINGS])
});

const batchIds = z.array(z.string().trim().min(1)).min(1).max(500);
const batchTags = z
  .array(z.string().trim().min(1).max(32))
  .min(1, "标签不能为空")
  .max(50, "一次最多处理 50 个标签")
  .transform((tags) => [...new Set(tags)]);

export const batchSchema = z.discriminatedUnion("action", [
  z.object({ ids: batchIds, action: z.literal("show") }),
  z.object({ ids: batchIds, action: z.literal("hide") }),
  z.object({ ids: batchIds, action: z.literal("delete") }),
  z.object({
    ids: batchIds,
    action: z.literal("setGroup"),
    group: z.string().trim().min(1, "分组不能为空").max(80, "分组过长")
  }),
  z.object({ ids: batchIds, action: z.literal("clearGroup") }),
  z.object({ ids: batchIds, action: z.literal("addTags"), tags: batchTags }),
  z.object({ ids: batchIds, action: z.literal("removeTags"), tags: batchTags }),
  z.object({ ids: batchIds, action: z.literal("clearTags") })
]);

export type BatchInput = z.infer<typeof batchSchema>;

export const loginSchema = z.object({
  username: z.string().trim().min(1, "用户名不能为空").max(80),
  password: z.string().min(1, "密码不能为空").max(200)
});
