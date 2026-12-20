/**
 * ชิ้นส่วนหน้าตาแบบ 3D (ธันวาคม 2569)
 * ภาพตัวการ์ตูนสร้างจาก ChatGPT แบบพื้นหลังโปร่งใส เก็บไว้ที่ public/img/char-*.webp
 */
import React from "react";
import { IMG_BASE } from "./school-config";

export type CharName =
  | "students"
  | "council"
  | "teacher"
  | "director"
  | "trophy"
  | "tools";

const BASE = IMG_BASE;

export function Char({
  name,
  className = "",
  bob = true,
}: {
  name: CharName;
  className?: string;
  bob?: boolean;
}) {
  return (
    <img
      src={`${BASE}char-${name}.webp`}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      className={`pointer-events-none select-none object-contain ${bob ? "char-bob" : ""} ${className}`}
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).style.display = "none";
      }}
    />
  );
}

export function StepHeader({
  step,
  title,
  hint,
}: {
  step: number;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="step-badge flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base font-bold text-white">
        {step}
      </span>
      <div className="min-w-0">
        <p className="font-bold text-emerald-900 leading-tight">{title}</p>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
  );
}

/**
 * หัวการ์ดพร้อมตัวการ์ตูนด้านขวา (ธ.ค. 2569)
 * ตัวการ์ตูนอยู่ในแถวเดียวกับหัวข้อ ไม่ลอยทับ ช่องวันที่/ปุ่ม/ข้อความด้านล่าง และไม่ถูกขอบการ์ดตัด
 * ใช้ได้ทุกขนาดจอ (มือถือ iPad โน้ตบุ๊ก)
 */
export function CardHead({
  char,
  small = false,
  className = "",
  children,
}: {
  char: CharName;
  small?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="min-w-0 flex-1">{children}</div>
      <Char
        name={char}
        className={`w-auto shrink-0 self-end ${small ? "h-12 sm:h-14" : "h-16 sm:h-20 lg:h-24"}`}
      />
    </div>
  );
}

/** กล่องหัวหน้าเพจสีเขียวพร้อมตัวการ์ตูนด้านขวา */
export function PageHero({
  title,
  subtitle,
  char,
  icon,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  char?: CharName;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative mb-4 flex min-h-[7rem] flex-col justify-center overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 p-4 pr-24 text-white shadow-[0_14px_28px_-16px_rgba(4,120,87,0.8)] sm:p-5 sm:pr-36">
      <div className="absolute -left-6 -top-10 h-28 w-28 rounded-full bg-white/10" />
      <div className="absolute bottom-[-30px] right-20 h-20 w-20 rounded-full bg-white/10" />
      <div className="relative flex items-center gap-3">
        {icon && (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 shadow-inner">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-base font-bold leading-tight sm:text-xl">{title}</h2>
          {subtitle && <div className="mt-0.5 text-sm text-emerald-50">{subtitle}</div>}
        </div>
      </div>
      {children && <div className="relative mt-3">{children}</div>}
      {char && (
        <Char
          name={char}
          className="absolute bottom-0 right-2 h-[92%] max-h-36 w-auto sm:right-4 sm:max-h-44"
        />
      )}
    </section>
  );
}
