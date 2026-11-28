import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Verity — Borrower insurance verification" },
      {
        name: "description",
        content: "AI-assisted verification of borrower insurance documents for banks and insurers.",
      },
      { property: "og:title", content: "Verity" },
      { property: "og:description", content: "AI-assisted borrower insurance verification." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
