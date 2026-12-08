---
name: stepped-admin-forms
description: >-
  Builds Grace Connect admin create and edit dialogs one question at a time.
  Use when adding or changing admin forms for announcements, note share,
  sermons, worship videos, live broadcast, gallery, prayer wall, greetings,
  daily verses, library, highlights cards, requests, attendance, ePass scanner,
  QR codes, members, activity logs, or settings (campuses and groups).
---

# Stepped admin forms

Admin create and edit dialogs ask one question at a time. Do not show every field when the dialog opens.

Reference: `src/components/admin/admin-step-flow.tsx` and the New Group / New Campus dialogs in `src/app/admin/settings/page.tsx`.

## Flow

1. Open on the first question the current role is allowed to answer.
2. Show only that question. Keep earlier answers in a one-line recap, not as extra fields.
3. **Continue** advances. **Back** returns to the previous question. The last step's button is the real action (`Create Group`, `Save`).
4. Block Continue while the current question is required and empty. Optional questions can continue blank.
5. Skip a question when this role has only one possible answer. Campus pastors skip scope; their group or campus is already fixed. Do not show a disabled scope field.
6. The next question can depend on the previous answer. Example: Core scope goes to the name. A campus scope asks "link to a core group" or "create without a core group" before the name or core-group picker.
7. Changing an earlier answer clears the answers that depended on it.

## What shares a step

One decision is one step. A map pin (latitude and longitude) is one step. A service time (day plus times) is one step. Phone and email are separate steps. Scope choices are buttons, not a dropdown mixed with other fields.

## Dialog

Use `adminStepDialogClass` so the dialog stays centered on a phone. Use `AdminStepHeader`, `AdminStepOption`, and `AdminStepFooter`.

Delete confirms, scanners, and read-only detail views stay as they are. This applies to create and edit forms only.
