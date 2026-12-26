import type { Metadata } from "next";
import { Experience } from "@/components/experience/Experience";
import { getSiteConfig } from "@/lib/site-config";

export async function generateMetadata(): Promise<Metadata> {
  const config = await getSiteConfig();
  const description = config.siteDescription || undefined;
  return {
    title: config.siteTitle,
    description,
    openGraph: { title: config.siteTitle, description, type: "website" },
    twitter: { card: "summary_large_image", title: config.siteTitle, description },
  };
}

export default async function Home() {
  const config = await getSiteConfig();
  return <Experience config={config} />;
}
