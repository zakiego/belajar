import type { IconName } from "../../kit/icons";

export const APP = "print.test";
export const AUTH = "photos.test";
export const API = "api.photos.test";
export const CLIENT_ID = "print-test";
export const CALLBACK = `https://${APP}/callback`;

// Each scope, what the consent screen says about it, and the tag its route has in code.ts
export const SCOPES: { id: string; text: string; icon: IconName; tag: string }[] = [
  { id: "profile", text: "See your name", icon: "user", tag: "profile" },
  { id: "email", text: "See your email address", icon: "inbox", tag: "email" },
  { id: "photos.read", text: "See your photos", icon: "layers", tag: "pread" },
  { id: "photos.write", text: "Add and delete your photos", icon: "file-text", tag: "pwrite" },
];

export const ENDPOINTS = [
  { method: "GET", path: "/me", scope: "profile" },
  { method: "GET", path: "/me/email", scope: "email" },
  { method: "GET", path: "/photos", scope: "photos.read" },
  { method: "POST", path: "/photos", scope: "photos.write" },
];
