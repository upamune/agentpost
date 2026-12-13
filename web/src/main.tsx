import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { mailRouter } from "./router";
import { demo } from "./mail/demo";
import "./app.css";

const mode = new URLSearchParams(location.search).get("data") || "demo";
const preview = import.meta.env.DEV ? await import("./mail/fixtures") : undefined;
const router = mailRouter(preview ? preview.fixture(mode) : demo());
const element = document.getElementById("root");
if (!element) throw new Error("Mail root unavailable");
if (preview) element.classList.add("preview");
document.addEventListener("keydown", () => document.body.classList.add("keyboard"));
document.addEventListener("pointerdown", () => document.body.classList.remove("keyboard"));
createRoot(element).render(
  <>
    <RouterProvider router={router} />
    {preview && <preview.FixtureSwitch value={mode} />}
  </>,
);
