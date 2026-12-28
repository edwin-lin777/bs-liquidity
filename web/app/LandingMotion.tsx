"use client";

import { useEffect } from "react";
import { startLanding } from "./landing-motion";

/** Starts the landing page's canvases and scroll effects, and stops them when the visitor leaves the page. */
export default function LandingMotion() {
  useEffect(() => startLanding(), []);
  return null;
}
