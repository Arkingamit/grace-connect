"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { RegistrationForm } from "@/components/ui/registration-form";

/**
 * Registration stays on the current screen after a QR scan.
 * The sheet scrolls on its own so iOS can still move and type after the camera.
 */
export function RegistrationSheet({
  campusId,
  credential,
  provider,
  onClose,
}: {
  campusId: string;
  credential?: string;
  provider?: "google" | "apple";
  onClose: () => void;
}) {
  useEffect(() => {
    document.body.classList.remove("screen-capture-obscured");
    document.body.classList.add("grace-blocking-overlay");
    return () => {
      document.body.classList.remove("grace-blocking-overlay");
    };
  }, []);

  const sheet = (
    <div
      data-grace-overlay
      className="fixed inset-0 z-[200] overflow-y-auto overscroll-y-contain bg-[#FAF7F2]"
      role="dialog"
      aria-modal="true"
      aria-label="Create your account"
    >
      <div className="sticky top-0 z-10 flex justify-end bg-[#FAF7F2] px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close registration"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E5D5C5] bg-white text-[#1A202C]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <RegistrationForm
        lockedCampusId={campusId}
        preVerifiedCredential={credential}
        preVerifiedProvider={provider}
      />
    </div>
  );

  if (typeof document === "undefined") return sheet;
  return createPortal(sheet, document.body);
}
