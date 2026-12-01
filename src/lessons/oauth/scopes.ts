import type { IconName } from "../../kit/icons";

export const APP = "print.test";
export const AUTH = "photos.test";
export const API = "api.photos.test";
export const CLIENT_ID = "print-test";
export const CALLBACK = `https://${APP}/callback`;

// Each scope and the tag its route has in code.ts. What the consent screen says about it lives in copy.ts
export const SCOPES: { id: string; icon: IconName; tag: string }[] = [
  { id: "profile", icon: "user", tag: "profile" },
  { id: "email", icon: "inbox", tag: "email" },
  { id: "photos.read", icon: "layers", tag: "pread" },
  { id: "photos.write", icon: "file-text", tag: "pwrite" },
];

export const ENDPOINTS = [
  { method: "GET", path: "/me", scope: "profile" },
  { method: "GET", path: "/me/email", scope: "email" },
  { method: "GET", path: "/photos", scope: "photos.read" },
  { method: "POST", path: "/photos", scope: "photos.write" },
];
