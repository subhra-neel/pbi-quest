import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PBI Quest",
    short_name: "PBI Quest",
    description: "Hands-on DAX, M, SQL, Python and R for Power BI.",
    start_url: "/",
    display: "standalone",
    background_color: "#eef1f4",
    theme_color: "#14202b",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
