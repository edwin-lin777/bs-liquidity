import type { MetadataRoute } from "next";

const SITE = "https://www.bs-liquidity.com";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/board", "/privacy", "/terms"].map((path) => ({ url: SITE + path }));
}
