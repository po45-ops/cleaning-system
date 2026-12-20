import React, { StrictMode, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import CouncilCredentialNames from "./CouncilCredentialNames";
import CouncilScheduleWidget from "./CouncilScheduleWidget";
import SemesterLeaderboard from "./SemesterLeaderboard";
import StudentScorePrivacy from "./StudentScorePrivacy";
import { installDateInputGuard } from "./date-input-guard";
import { installInspectionSyncGuard } from "./inspection-sync-guard";
import { installServerAuth } from "./server-auth";
import { API_URL } from "./school-config";
import { CACHED_ZONES_RAW, refreshZones } from "./zones";
import "./styles.css";

function DefaultLoginEntry() {
  const didOpenLogin = useRef(false);

  useLayoutEffect(() => {
    if (didOpenLogin.current) return;

    const loginButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("เข้าสู่ระบบเจ้าหน้าที่")
    );

    if (!loginButton) return;

    didOpenLogin.current = true;
    loginButton.click();
  }, []);

  useLayoutEffect(() => {
    const currentLabel = "กลับไปดูภาพรวมสาธารณะ";
    const newLabel = "ดูภาพรวมวันนี้";

    const updatePublicOverviewButton = () => {
      Array.from(document.querySelectorAll<HTMLButtonElement>("button")).forEach(
        (button) => {
          if (!button.textContent?.includes(currentLabel)) return;

          Array.from(button.childNodes).forEach((node) => {
            if (
              node.nodeType === Node.TEXT_NODE &&
              node.textContent?.includes(currentLabel)
            ) {
              node.textContent = ` ${newLabel}`;
            }
          });
        }
      );
    };

    updatePublicOverviewButton();

    const observer = new MutationObserver(updatePublicOverviewButton);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, []);

  return <App />;
}

installServerAuth();
installDateInputGuard();
installInspectionSyncGuard();

const rootElement = document.getElementById("root");
const root = createRoot(rootElement!);

root.render(
  <StrictMode>
    <DefaultLoginEntry />
    <CouncilCredentialNames />
    <CouncilScheduleWidget />
    <SemesterLeaderboard />
    <StudentScorePrivacy />
  </StrictMode>
);

// เช็กว่าแอดมินแก้เขตพื้นที่ไว้หรือไม่ ถ้ามีการเปลี่ยน โหลดหน้าใหม่ 1 ครั้งให้ใช้ค่าล่าสุด
refreshZones(API_URL, CACHED_ZONES_RAW).then((changed) => {
  if (changed) window.location.reload();
});
