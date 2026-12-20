import { describe, expect, it } from "vitest";
import { computeMonthly, minDaysFor, monthlyAwards, monthRange, prevMonth } from "./monthly46";

const insp = (date: string, zoneId: number, score: number, status = "approved") => ({ date, zoneId, score, status });

describe("monthly46", () => {
  it("month helpers", () => {
    expect(monthRange("2026-02")).toEqual(["2026-02-01", "2026-02-28"]);
    expect(monthRange("2026-12")).toEqual(["2026-12-01", "2026-12-31"]);
    expect(prevMonth("2027-01")).toBe("2026-12");
    expect(minDaysFor(20)).toBe(8);
    expect(minDaysFor(9)).toBe(5);
    expect(minDaysFor(2)).toBe(3);
  });

  it("weights 50/30/20 and reweights missing parts", () => {
    const rows = computeMonthly(
      [insp("2026-12-01", 1, 3), insp("2026-12-02", 1, 3), insp("2026-12-01", 2, 3), insp("2026-12-02", 2, 3, "pending")],
      [{ date: "2026-12-01", zoneId: 1, teacherId: "T1", items: [1, 1, 1, 1], total: 4, note: "" }],
      [{ date: "2026-12-01", zoneId: 1, present: 8, total: 10 }],
      "2026-12-01",
      "2026-12-31",
      2
    );
    // เขต 1: สภา 100, ครู 50, มา 80 -> (5000+1500+1600)/100 = 81
    expect(rows[0]).toMatchObject({ council: 100, teacher: 50, attendance: 80, total: 81, eligible: true });
    // เขต 2: มีแต่สภา (pending ไม่นับ) -> 100 แต่วันตรวจไม่ถึงขั้นต่ำ
    expect(rows[1]).toMatchObject({ council: 100, councilDays: 1, teacher: null, total: 100, eligible: false });
    // เขตที่ไม่มีผลตรวจสภาเลย ไม่มีคะแนนรวม
    expect(rows[2].total).toBeNull();
  });

  it("awards: top 3 with ties and improvement excluding top rooms", () => {
    const mk = (zone: number, total: number | null, eligible = true) => ({
      zone, grade: "", council: total, councilDays: 8, teacher: null, teacherCount: 0, attendance: null, attendanceDays: 0, total, eligible,
    });
    const cur = [mk(1, 90), mk(2, 90), mk(3, 80), mk(4, 70), mk(5, 60), mk(6, 75), mk(7, 50), mk(8, null, false), mk(9, 95, false)];
    const prev = [mk(1, 50), mk(2, 85), mk(3, 70), mk(4, 40), mk(5, 30), mk(6, 70), mk(7, 49), mk(8, 10), mk(9, 10)];
    const { top, improved } = monthlyAwards(cur, prev);
    expect(top.map((t) => [t.row.zone, t.rank])).toEqual([[1, 1], [2, 1], [3, 2], [6, 3]]);
    // เขต 1 เพิ่มมากสุดแต่ติดอันดับแล้ว -> เขต 4 และ 5 เพิ่ม 30 เท่ากัน
    expect(improved.map((i) => i.row.zone)).toEqual([4, 5]);
  });
});
